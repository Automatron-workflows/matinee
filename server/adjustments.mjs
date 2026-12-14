import { randomUUID } from "node:crypto";
const reject = (code) => ({ ok: false, code });
const refundEvents = new Set([
  "refund.created",
  "refund.updated",
  "refund.failed",
]);
const disputeEvents = new Set([
  "charge.dispute.created",
  "charge.dispute.updated",
  "charge.dispute.closed",
  "charge.dispute.funds_withdrawn",
  "charge.dispute.funds_reinstated",
]);
const terminal = new Set([
  "succeeded",
  "failed",
  "canceled",
  "won",
  "lost",
  "warning_closed",
  "prevented",
]);
export function adjustments(db, { payments, write, now }) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS refund_requests (
   batch TEXT PRIMARY KEY REFERENCES collections(id), request TEXT UNIQUE NOT NULL,
   state TEXT NOT NULL, started INTEGER, refund TEXT UNIQUE
 );
 CREATE TABLE IF NOT EXISTS adjustments (
   id TEXT PRIMARY KEY, batch TEXT NOT NULL REFERENCES collections(id), kind TEXT NOT NULL,
   amount INTEGER NOT NULL, status TEXT NOT NULL, updated INTEGER NOT NULL, due INTEGER, reason TEXT
 );
 CREATE INDEX IF NOT EXISTS by_collection ON adjustments(batch);
 `);
  const cases = db.prepare(
    "SELECT id,kind,amount,status,due,reason FROM adjustments WHERE batch=? ORDER BY updated DESC,id",
  );
  const pending = db.prepare("SELECT * FROM refund_requests WHERE batch=?");
  const lookup = db.prepare(
    "SELECT * FROM collections WHERE id=? AND state='paid'",
  );
  function details(id) {
    const request = pending.get(id);
    return { refund: request?.state ?? null, adjustments: cases.all(id) };
  }
  function request(order, id) {
    return write(() => {
      const row = typeof id === "string" && lookup.get(id);
      if (!row || row.campaign !== order.campaign)
        return reject("unknown_collection");
      if (pending.get(id)) return { ok: true, ...details(id) };
      if (cases.get(id)) return reject("adjustment_review");
      db.prepare(
        "INSERT INTO refund_requests(batch,request,state) VALUES(?,?,'requested')",
      ).run(id, randomUUID());
      return { ok: true, ...details(id) };
    });
  }
  // Only the trusted operator can approve. Retries never generate a fresh key.
  async function review(id, approve) {
    if (!payments) return reject("payments_disabled");
    const decision = write(() => {
      const row = lookup.get(id),
        ticket = pending.get(id);
      if (!row || !ticket || typeof approve !== "boolean")
        return reject("invalid_request");
      if (!["requested", "submitting"].includes(ticket.state))
        return { ok: true, ...details(id) };
      if (!approve) {
        if (ticket.state !== "requested") return reject("refund_in_progress");
        db.prepare(
          "UPDATE refund_requests SET state='declined' WHERE batch=?",
        ).run(id);
        return { ok: true, ...details(id) };
      }
      if (
        cases.get(id) ||
        (ticket.started !== null && now() - ticket.started >= 23 * 3600000)
      )
        return reject("adjustment_review");
      db.prepare(
        "UPDATE refund_requests SET state='submitting',started=coalesce(started,?) WHERE batch=?",
      ).run(now(), id);
      return { ok: true, row, key: ticket.request };
    });
    if (!decision.row) return decision;
    const result = await payments.refund(decision.row, decision.key);
    if (
      result.livemode !== false ||
      result.payment_intent !== decision.row.intent ||
      result.currency !== "usd" ||
      result.amount !== decision.row.amount ||
      !result.id
    )
      return reject("refund_mismatch");
    db.prepare(
      "UPDATE refund_requests SET state='submitted',refund=? WHERE batch=? AND state='submitting'",
    ).run(result.id, id);
    return { ok: true, ...details(id) };
  }
  function apply(event) {
    const obj = event.data.object;
    const kind = refundEvents.has(event.type)
      ? "refund"
      : disputeEvents.has(event.type)
        ? "dispute"
        : null;
    if (!kind) return;
    const batch =
      typeof obj.payment_intent === "string" &&
      db
        .prepare("SELECT * FROM collections WHERE intent=? AND state='paid'")
        .get(obj.payment_intent);
    if (!batch) return reject("unknown_collection");
    if (
      obj.currency !== "usd" ||
      !Number.isSafeInteger(obj.amount) ||
      obj.amount <= 0 ||
      obj.amount > batch.amount ||
      !Number.isSafeInteger(event.created) ||
      typeof obj.id !== "string" ||
      typeof obj.status !== "string"
    )
      return reject("adjustment_mismatch");
    const prior = db
      .prepare("SELECT * FROM adjustments WHERE id=?")
      .get(obj.id);
    if (prior) {
      if (
        prior.batch !== batch.id ||
        prior.kind !== kind ||
        prior.amount !== obj.amount
      )
        return reject("adjustment_mismatch");
      if (
        prior.updated > event.created ||
        (terminal.has(prior.status) &&
          !(prior.status === "succeeded" && obj.status === "failed"))
      )
        return { ok: true };
    }
    db.prepare(
      "INSERT OR REPLACE INTO adjustments VALUES(?,?,?,?,?,?,?,?)",
    ).run(
      obj.id,
      batch.id,
      kind,
      obj.amount,
      obj.status,
      event.created,
      obj.evidence_details?.due_by ?? null,
      obj.reason ?? null,
    );
    const ticket = pending.get(batch.id);
    if (
      kind === "refund" &&
      ticket &&
      (ticket.refund === obj.id ||
        (!ticket.refund &&
          ticket.state === "submitting" &&
          obj.metadata?.request === ticket.request)) &&
      obj.amount === batch.amount
    )
      db.prepare(
        "UPDATE refund_requests SET state=?,refund=? WHERE batch=?",
      ).run(obj.status, obj.id, batch.id);
    if (
      kind === "refund" &&
      prior?.status === "succeeded" &&
      obj.status === "failed"
    )
      return { ok: true, reversedRefund: batch.id };
    return { ok: true };
  }
  function reviewQueue() {
    return db
      .prepare(
        `SELECT c.id AS collectionId,c.campaign,c.amount,r.state AS refund,
      a.id AS dispute,a.status,a.due FROM collections c
      LEFT JOIN refund_requests r ON r.batch=c.id
      LEFT JOIN adjustments a ON a.batch=c.id AND a.kind='dispute' AND a.status IN ('needs_response','warning_needs_response','under_review','warning_under_review')
      WHERE r.state IN ('requested','submitting','submitted','pending','requires_action','failed') OR a.id IS NOT NULL
      ORDER BY a.due IS NULL,a.due,c.started`,
      )
      .all();
  }
  return { request, review, reviewQueue, details, apply };
}
