export function measurementStatus(invoice, report) {
  if (!report) return "pending";
  return report.matched === invoice.completed &&
    !report.different.length &&
    !report.missing.length &&
    !report.extra.length
    ? "matched"
    : "mismatch";
}

// Collection totals are counted once per batch, never once per attached invoice.
export function campaignFinance(db, campaignId) {
  const checkoutCases = db
    .prepare(
      `SELECT collectionId,state,revision,outcome FROM checkout_cases
    WHERE campaign=? ORDER BY collectionId`,
    )
    .all(campaignId);
  const reviewed = new Set(
    checkoutCases.filter((row) => row.outcome).map((row) => row.collectionId),
  );
  const totals = {
    currency: "USD",
    invoicedMicros: 0,
    collected: 0,
    refunded: 0,
    disputed: 0,
    lost: 0,
    netCollected: 0,
    exceptions: [],
    checkoutCases,
  };
  const independent = db
    .prepare("SELECT required FROM measurement_policy")
    .get();
  const invoices = db
    .prepare(
      `SELECT i.id,i.summary,ci.batch,a.summary AS audit FROM invoices i LEFT JOIN collected_invoices ci ON ci.invoice=i.id LEFT JOIN audits a ON a.invoice=i.id WHERE i.campaign=?`,
    )
    .all(campaignId);
  const attached = new Map();
  for (const row of invoices) {
    const invoice = JSON.parse(row.summary);
    totals.invoicedMicros += invoice.grossMicros;
    if (!row.batch) continue;
    if (independent && !reviewed.has(row.batch)) {
      const status = measurementStatus(invoice, JSON.parse(row.audit));
      if (status !== "matched")
        totals.exceptions.push({
          collectionId: row.batch,
          invoiceId: row.id,
          reason: "measurement_" + status,
        });
    }
    const batch = attached.get(row.batch) ?? { gross: 0, publisher: 0 };
    batch.gross += invoice.grossMicros;
    batch.publisher += invoice.publisherMicros;
    attached.set(row.batch, batch);
  }
  const adjustments = db.prepare(
    "SELECT kind,status,amount FROM adjustments WHERE batch=?",
  );
  for (const batch of db
    .prepare(
      "SELECT * FROM collections WHERE campaign=? AND state IN ('creating','open','processing','paid')",
    )
    .all(campaignId)) {
    const values = attached.get(batch.id);
    if (
      values?.gross !== batch.amount * 10000 ||
      values?.publisher !== batch.publisher_amount * 10000
    )
      totals.exceptions.push({
        collectionId: batch.id,
        reason: "invoice_mismatch",
      });
    if (batch.state !== "paid") continue;
    totals.collected += batch.amount;
    let refunded = 0,
      lost = 0;
    for (const row of adjustments.all(batch.id)) {
      if (row.kind === "refund") {
        if (row.status === "succeeded") refunded += row.amount;
      } else if (row.status === "lost") lost += row.amount;
      else if (!["won", "warning_closed", "prevented"].includes(row.status))
        totals.disputed += row.amount;
    }
    if (refunded + lost > batch.amount)
      totals.exceptions.push({
        collectionId: batch.id,
        reason: "excess_adjustments",
      });
    totals.refunded += refunded;
    totals.lost += lost;
  }
  totals.netCollected = totals.collected - totals.refunded - totals.lost;
  for (const row of checkoutCases) {
    if (row.outcome || row.state === "expired" || row.state === "failed")
      continue;
    const reason =
      row.state === "paid"
        ? "measurement_review"
        : row.state === "processing"
          ? "payment_processing"
          : "checkout_retiring";
    totals.exceptions.push({ collectionId: row.collectionId, reason });
  }
  if (
    Object.values(totals).some(
      (n) => typeof n === "number" && !Number.isSafeInteger(n),
    )
  )
    throw new RangeError("Unsafe financial total.");
  return totals;
}

// Compare a complete offline processor snapshot. Payouts may pool many charges
// and are matched by connected account, never attributed to a single invoice.
export function reconcileFinance(db, statement) {
  if (!Array.isArray(statement))
    throw new TypeError("Supply a statement array.");
  const expected = db
    .prepare(
      `SELECT 'payment' kind,intent id,amount,'usd' currency,'paid' status,destination,publisher_amount publisherAmount FROM collections WHERE state='paid'
 UNION ALL SELECT a.kind,a.id,a.amount,'usd',a.status,c.intent,NULL FROM adjustments a JOIN collections c ON c.id=a.batch
 UNION ALL SELECT 'payout',id,amount,currency,status,destination,NULL FROM payouts ORDER BY kind,id`,
    )
    .all();
  const source = new Map();
  for (const row of statement) {
    if (
      !row ||
      !["payment", "refund", "dispute", "payout"].includes(row.kind) ||
      typeof row.id !== "string" ||
      !row.id ||
      typeof row.status !== "string" ||
      typeof row.currency !== "string" ||
      !Number.isSafeInteger(row.amount) ||
      row.amount < 0 ||
      typeof (row.kind === "refund" || row.kind === "dispute"
        ? row.paymentIntent
        : row.destination) !== "string" ||
      (row.kind === "payment" && !Number.isSafeInteger(row.publisherAmount))
    )
      throw new TypeError("Invalid statement row.");
    const key = row.kind + ":" + row.id;
    if (source.has(key)) throw new TypeError("Duplicate statement row.");
    source.set(key, row);
  }
  const missing = [],
    different = [],
    extra = [];
  let matched = 0;
  for (const item of expected) {
    const { kind, id } = item;
    const key = kind + ":" + id;
    const external = source.get(key);
    if (!external) {
      missing.push({ kind, id });
      continue;
    }
    source.delete(key);
    const fields = ["amount", "currency", "status"];
    if (kind === "payment") fields.push("publisherAmount");
    if (kind === "refund" || kind === "dispute") {
      item.paymentIntent = item.destination;
      fields.push("paymentIntent");
    } else fields.push("destination");
    const changed = fields.filter((f) => item[f] !== external[f]);
    if (changed.length) different.push({ kind, id, fields: changed });
    else matched++;
  }
  for (const { kind, id } of source.values()) extra.push({ kind, id });
  const exceptions = db
    .prepare("SELECT campaign FROM orders ORDER BY campaign")
    .all()
    .flatMap(({ campaign }) => campaignFinance(db, campaign).exceptions);
  return {
    ok: !(
      missing.length ||
      different.length ||
      extra.length ||
      exceptions.length
    ),
    matched,
    missing,
    different,
    extra,
    exceptions,
  };
}
