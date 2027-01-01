// Signed corrections and payment events arrive independently. Once a shared
// Checkout has been flagged, a later report can never make that link reusable.
export function checkoutHolds(
  db,
  { write, now, paymentAdapter, bindSession, expire, retryWindow },
) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS checkout_holds(
      batch TEXT PRIMARY KEY REFERENCES collections(id), revision INTEGER NOT NULL,
      retry_at INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS checkout_findings(
      batch TEXT NOT NULL REFERENCES checkout_holds(batch), invoice TEXT NOT NULL REFERENCES invoices(id),
      issued INTEGER NOT NULL, PRIMARY KEY(batch,invoice,issued)
    );
    CREATE TABLE IF NOT EXISTS checkout_reviews(
      batch TEXT NOT NULL REFERENCES checkout_holds(batch), revision INTEGER NOT NULL,
      outcome TEXT NOT NULL, note TEXT NOT NULL, reviewed INTEGER NOT NULL,
      PRIMARY KEY(batch,revision)
    );
    CREATE VIEW IF NOT EXISTS checkout_cases AS
      SELECT c.id AS collectionId,c.campaign,c.state,c.amount,h.revision,h.attempts,h.retry_at AS retryAt,
        r.outcome FROM checkout_holds h JOIN collections c ON c.id=h.batch
        LEFT JOIN checkout_reviews r ON r.batch=h.batch AND r.revision=h.revision;
  `);
  const flag = db.prepare("SELECT 1 FROM checkout_holds WHERE batch=?");
  function record(batch, invoice, issued) {
    db.prepare(
      "INSERT OR IGNORE INTO checkout_holds(batch,revision) VALUES(?,0)",
    ).run(batch);
    const added = db
      .prepare("INSERT OR IGNORE INTO checkout_findings VALUES(?,?,?)")
      .run(batch, invoice, issued);
    if (added.changes) {
      db.prepare(
        "UPDATE checkout_holds SET revision=revision+1 WHERE batch=?",
      ).run(batch);
      db.prepare("UPDATE collections SET url=NULL WHERE id=?").run(batch);
    }
  }
  function review(id, revision, note, matched) {
    if (typeof id !== "string" || !Number.isSafeInteger(revision))
      return { ok: false, code: "invalid_request" };
    return write(() => {
      const row = db
        .prepare("SELECT * FROM checkout_cases WHERE collectionId=?")
        .get(id);
      if (!row || row.state !== "paid" || row.revision !== revision)
        return { ok: false, code: "review_stale" };
      if (row.outcome) return { ok: true, outcome: row.outcome };
      if (typeof note !== "string" || !note.trim() || note.length > 500)
        return { ok: false, code: "review_note_required" };
      const { amount } = db
        .prepare(
          "SELECT coalesce(sum(amount),0) AS amount FROM adjustments WHERE batch=? AND kind='refund' AND status='succeeded'",
        )
        .get(id);
      const outcome =
        amount === row.amount
          ? "refunded"
          : matched(row.campaign, id)
            ? "evidence_confirmed"
            : null;
      if (!outcome) return { ok: false, code: "measurement_unresolved" };
      db.prepare("INSERT INTO checkout_reviews VALUES(?,?,?,?,?)").run(
        id,
        revision,
        outcome,
        note.trim(),
        now(),
      );
      return { ok: true, outcome };
    });
  }
  // A signed refund failure can arrive after a successful refund was reviewed.
  function reopenRefund(batch) {
    db.prepare(
      `UPDATE checkout_holds SET revision=revision+1 WHERE batch=?
      AND EXISTS(SELECT 1 FROM checkout_reviews r WHERE r.batch=checkout_holds.batch
        AND r.revision=checkout_holds.revision AND r.outcome='refunded')`,
    ).run(batch);
  }
  // Claim a bounded slice before network I/O. Backoff and the lease survive
  // restarts. Two processes may retry a remote call using the same stable key.
  async function process() {
    if (!paymentAdapter) return { ok: false, code: "payments_disabled" };
    const jobs = write(() => {
      const rows = db
        .prepare(
          `SELECT c.*,h.attempts FROM checkout_holds h JOIN collections c ON c.id=h.batch
        WHERE h.retry_at<=? AND (c.state='open' OR (c.state='creating' AND c.started>?))
        ORDER BY h.retry_at,c.started,c.id LIMIT 8`,
        )
        .all(now(), now() - retryWindow);
      const lease = db.prepare(
        "UPDATE checkout_holds SET attempts=attempts+1,retry_at=? WHERE batch=?",
      );
      for (const row of rows)
        lease.run(
          now() + Math.min(300000, 30000 * 2 ** Math.min(row.attempts, 4)),
          row.id,
        );
      return { ok: true, rows };
    });
    const results = [];
    for (const job of jobs.rows) {
      try {
        // Earlier jobs may have taken time or a webhook may have won the race.
        let batch = db
          .prepare("SELECT * FROM collections WHERE id=?")
          .get(job.id);
        if (
          batch.state === "creating" &&
          now() - batch.started >= retryWindow
        ) {
          results.push({
            collectionId: job.id,
            ok: false,
            code: "collection_review",
          });
          continue;
        }
        if (batch.state === "creating") batch = await bindSession(batch);
        if (batch.state !== "open") continue;
        const remote = await paymentAdapter.retireCheckout(batch);
        const result = expire(batch, remote);
        results.push({ collectionId: batch.id, ...result });
      } catch {
        results.push({
          collectionId: job.id,
          ok: false,
          code: "retirement_retry",
        });
      }
    }
    return { ok: results.every((r) => r.ok), results };
  }
  return { record, has: (id) => !!flag.get(id), process, review, reopenRefund };
}
