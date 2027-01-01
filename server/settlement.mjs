import { createHash, randomUUID, randomInt } from "node:crypto";
import { measurementStatus } from "./finance.mjs";
import { adjustments } from "./adjustments.mjs";
import { checkoutHolds } from "./checkout-holds.mjs";
import { collectionPlan } from "../src/collection.mjs";

const refuse = (code) => ({ ok: false, code });
const retryWindow = 23 * 60 * 60 * 1000;

export function createSettlement(
  db,
  { payments, write, authenticate, now, requiresMeasurement },
) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS recipients(
      publisher TEXT PRIMARY KEY REFERENCES accounts(id), destination TEXT UNIQUE,
      attempt TEXT UNIQUE NOT NULL, fingerprint TEXT NOT NULL, started INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS collections(
      id TEXT PRIMARY KEY, campaign TEXT NOT NULL REFERENCES orders(campaign),
      destination TEXT NOT NULL, amount INTEGER NOT NULL, publisher_amount INTEGER NOT NULL,
      suffix TEXT NOT NULL, started INTEGER NOT NULL, state TEXT NOT NULL,
      session TEXT UNIQUE, url TEXT, intent TEXT UNIQUE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS pending_collection ON collections(campaign)
      WHERE state IN ('creating','open','processing');
    CREATE TABLE IF NOT EXISTS collected_invoices(
      invoice TEXT PRIMARY KEY REFERENCES invoices(id), batch TEXT NOT NULL REFERENCES collections(id)
    );
    CREATE TABLE IF NOT EXISTS payment_events(id TEXT PRIMARY KEY, received INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS payouts(
      id TEXT PRIMARY KEY, destination TEXT NOT NULL, status TEXT NOT NULL,
      amount INTEGER NOT NULL, currency TEXT NOT NULL, updated INTEGER NOT NULL
    );
  `);
  const changes = adjustments(db, { payments, write, now });
  const recipient = db.prepare("SELECT * FROM recipients WHERE publisher = ?");
  const batchById = db.prepare("SELECT * FROM collections WHERE id = ?");
  const owner = db.prepare(
    "SELECT * FROM orders WHERE campaign = ? AND advertiser = ?",
  );
  const holds = write(() => {
    const firstUpgrade = !db
      .prepare("SELECT 1 FROM sqlite_schema WHERE name='checkout_holds'")
      .get();
    const holds = checkoutHolds(db, {
      write,
      now,
      paymentAdapter: payments,
      retryWindow,
      bindSession,
      expire(batch, remote) {
        if (remote?.livemode !== false || !matchesSession(batch, remote))
          return refuse("session_mismatch");
        if (remote.status === "complete")
          return { ok: true, status: "awaiting_webhook" };
        if (remote.status !== "expired" || remote.payment_status !== "unpaid")
          return refuse("session_mismatch");
        return write(() => applyCheckout("checkout.session.expired", remote));
      },
    });

    // Existing shared links also need to be retired when upgrading this store.
    if (requiresMeasurement()) {
      // Older stores may already have a matching correction over a bad report.
      // Only scan that history on upgrade. Replacement sessions start clean.
      if (firstUpgrade) {
        const historical = db
          .prepare(
            `SELECT ci.batch,i.id,i.summary,a.issued,a.summary AS audit
        FROM collected_invoices ci JOIN invoices i ON i.id=ci.invoice
        JOIN collections c ON c.id=ci.batch JOIN audit_history a ON a.invoice=i.id
        WHERE a.issued>=c.started ORDER BY a.issued`,
          )
          .all();
        for (const row of historical)
          if (
            measurementStatus(
              JSON.parse(row.summary),
              JSON.parse(row.audit),
            ) !== "matched"
          )
            holds.record(row.batch, row.id, row.issued);
      }
      const rows = db
        .prepare(
          `SELECT ci.batch,i.id,i.summary,a.issued,a.summary AS audit
      FROM collected_invoices ci JOIN invoices i ON i.id=ci.invoice LEFT JOIN audits a ON a.invoice=i.id`,
        )
        .all();
      for (const row of rows)
        if (
          measurementStatus(JSON.parse(row.summary), JSON.parse(row.audit)) !==
          "matched"
        )
          holds.record(row.batch, row.id, row.issued ?? 0);
    }
    return { ok: true, holds };
  }).holds;

  function recordMeasurement(invoiceId, issued, status) {
    if (status === "matched") return;
    const row = db
      .prepare("SELECT batch FROM collected_invoices WHERE invoice=?")
      .get(invoiceId);
    if (row) holds.record(row.batch, invoiceId, issued);
  }

  async function onboard(account, input, token) {
    let row = recipient.get(account.id);
    if (!row?.destination) {
      const { email, country } = input;
      if (
        typeof email !== "string" ||
        email.length > 254 ||
        !/^[^@\s]+@[^@\s]+$/.test(email) ||
        typeof country !== "string" ||
        !/^[A-Z]{2}$/.test(country)
      )
        return refuse("invalid_request");
      const fingerprint = createHash("sha256")
        .update(JSON.stringify([email, country]))
        .digest("hex");
      db.prepare(
        "INSERT OR IGNORE INTO recipients(publisher,attempt,fingerprint,started) VALUES(?,?,?,?)",
      ).run(account.id, randomUUID(), fingerprint, now());
      row = recipient.get(account.id);
      if (row.fingerprint !== fingerprint || now() - row.started >= retryWindow)
        return refuse("onboarding_review");
      const id = await payments.createRecipient(
        { ...account, email, country },
        row.attempt,
      );
      db.prepare(
        "UPDATE recipients SET destination = ? WHERE publisher = ? AND destination IS NULL",
      ).run(id, account.id);
      row = recipient.get(account.id);
    }
    if (!authenticate(token)) return refuse("unauthorized");
    const url = await payments.onboarding(row.destination);
    return authenticate(token) ? { ok: true, url } : refuse("unauthorized");
  }

  function measurement(campaignId) {
    if (!requiresMeasurement()) return [];
    return db
      .prepare(
        `SELECT i.id AS invoiceId,i.summary,a.summary AS audit,ci.batch,c.state
      FROM invoices i LEFT JOIN audits a ON i.id=a.invoice
      LEFT JOIN collected_invoices ci ON ci.invoice=i.id LEFT JOIN collections c ON ci.batch=c.id
      WHERE i.campaign=? ORDER BY i.issued,i.rowid`,
      )
      .all(campaignId)
      .map(({ invoiceId, summary, audit, batch, state }) => {
        const status = measurementStatus(
          JSON.parse(summary),
          JSON.parse(audit),
        );
        return { invoiceId, status, batch, state };
      });
  }
  function hold(campaignId, batch, ids) {
    if (!requiresMeasurement()) return;
    const blocked = measurement(campaignId).find(
      (row) =>
        (ids ? ids.has(row.invoiceId) : row.batch === batch) &&
        row.status !== "matched",
    );
    if (blocked) return refuse("measurement_" + blocked.status);
  }
  function prepare(order, destination) {
    const pending = db
      .prepare(
        "SELECT * FROM collections WHERE campaign = ? AND state IN ('creating','open','processing')",
      )
      .get(order.campaign);
    if (pending)
      return (
        hold(order.campaign, pending.id) ??
        (holds.has(pending.id)
          ? refuse("checkout_retiring")
          : { ok: true, batch: pending })
      );
    const invoices = db
      .prepare(
        `SELECT id,summary FROM invoices WHERE campaign = ?
      AND NOT EXISTS (SELECT 1 FROM collected_invoices WHERE invoice = invoices.id)
      ORDER BY issued,rowid`,
      )
      .all(order.campaign);
    if (!invoices.length) return refuse("nothing_to_collect");
    const plan = collectionPlan(invoices.map((row) => JSON.parse(row.summary)));
    if (!plan) return refuse("collection_threshold");
    const blocked = hold(
      order.campaign,
      null,
      new Set(invoices.slice(0, plan.count).map((i) => i.id)),
    );
    if (blocked) return blocked;
    const id = randomUUID();
    const suffix = Array.from({ length: 8 }, () =>
      String.fromCharCode(97 + randomInt(26)),
    ).join("");
    db.prepare(
      `INSERT INTO collections(id,campaign,destination,amount,publisher_amount,suffix,started,state)
      VALUES(?,?,?,?,?,?,?,'creating')`,
    ).run(
      id,
      order.campaign,
      destination,
      plan.amount,
      plan.publisherAmount,
      suffix,
      now(),
    );
    const attach = db.prepare("INSERT INTO collected_invoices VALUES(?,?)");
    for (const invoice of invoices.slice(0, plan.count))
      attach.run(invoice.id, id);
    return { ok: true, batch: batchById.get(id) };
  }

  async function bindSession(batch) {
    const session = await payments.checkout(batch);
    db.prepare(
      `UPDATE collections SET state='open', session=?, url=CASE
        WHEN EXISTS(SELECT 1 FROM checkout_holds WHERE batch=collections.id) THEN NULL ELSE ? END
        WHERE id=? AND state='creating'`,
    ).run(session.id, session.url, batch.id);
    return batchById.get(batch.id);
  }

  async function checkout(order, token) {
    const destination = recipient.get(order.publisher)?.destination;
    if (!destination || !(await payments.ready(destination)))
      return refuse("publisher_not_ready");
    const result = write(() => {
      if (!authenticate(token)) return refuse("unauthorized");
      if (
        !db
          .prepare("SELECT 1 FROM accounts WHERE id = ? AND enabled = 1")
          .get(order.publisher)
      )
        return refuse("publisher_not_ready");
      return prepare(order, destination);
    });
    if (!result.ok) return result;
    let { batch } = result;
    if (batch.state === "creating") {
      if (now() - batch.started >= retryWindow)
        return refuse("collection_review");
      batch = await bindSession(batch);
    }
    if (!authenticate(token)) return refuse("unauthorized");
    return write(() => {
      batch = batchById.get(batch.id);
      const blocked = hold(order.campaign, batch.id);
      if (blocked) return blocked;
      if (holds.has(batch.id)) return refuse("checkout_retiring");
      return {
        ok: true,
        id: batch.id,
        status: batch.state,
        amount: batch.amount,
        url: batch.state === "open" ? batch.url : null,
      };
    });
  }

  async function request(token, action, input) {
    const account = authenticate(token);
    if (!account) return refuse("unauthorized");
    if (!payments) return refuse("payments_disabled");
    if (account.role === "publisher") {
      if (action === "onboard") return onboard(account, input, token);
      if (action !== "payouts") return refuse("forbidden");
      const destination = recipient.get(account.id)?.destination;
      if (!destination) return { ok: true, ready: false, payouts: [] };
      const ready = await payments.ready(destination);
      if (!authenticate(token)) return refuse("unauthorized");
      return {
        ok: true,
        ready,
        connected: true,
        payouts: db
          .prepare(
            "SELECT id,status,amount,currency,updated FROM payouts WHERE destination=? ORDER BY updated DESC",
          )
          .all(destination),
      };
    }
    if (!["checkout", "collections", "refund"].includes(action))
      return refuse("forbidden");
    const order =
      typeof input.campaignId === "string" &&
      owner.get(input.campaignId, account.id);
    if (!order) return refuse("unknown_campaign");
    if (action === "checkout") return checkout(order, token);
    if (action === "refund") return changes.request(order, input.collectionId);
    const rows = db
      .prepare(
        `SELECT c.id,c.state,c.amount,c.publisher_amount AS publisherAmount,
      i.id AS invoiceId FROM invoices i LEFT JOIN collected_invoices ci ON i.id=ci.invoice
      LEFT JOIN collections c ON c.id=ci.batch WHERE i.campaign=? ORDER BY i.issued,i.rowid`,
      )
      .all(order.campaign);
    return {
      ok: true,
      rows: rows.map((row) =>
        row.id ? { ...row, ...changes.details(row.id) } : row,
      ),
    };
  }

  function matchesSession(batch, session) {
    return (
      batch &&
      batch.session &&
      batch.session === session.id &&
      session.metadata?.collection === batch.id &&
      session.client_reference_id === batch.id &&
      session.currency === "usd" &&
      session.amount_total === batch.amount &&
      session.mode === "payment"
    );
  }
  function applyCheckout(type, session) {
    let batch = batchById.get(session.metadata?.collection ?? "");
    if (
      batch?.state === "creating" &&
      typeof session.id === "string" &&
      session.id &&
      matchesSession({ ...batch, session: session.id }, session)
    ) {
      // The signed callback can beat the create response, including after a crash.
      db.prepare(
        "UPDATE collections SET session=?,state='open' WHERE id=? AND state='creating'",
      ).run(session.id, batch.id);
      batch = batchById.get(batch.id);
    }
    if (!matchesSession(batch, session)) return refuse("session_mismatch");
    if (
      (type === "checkout.session.expired" ||
        type === "checkout.session.async_payment_failed") &&
      session.payment_status !== "unpaid"
    )
      return refuse("session_mismatch");
    if (
      ["expired", "failed"].includes(batch.state) &&
      session.payment_status === "paid"
    )
      return refuse("settlement_conflict");
    if (["paid", "expired", "failed"].includes(batch.state))
      return { ok: true };
    if (batch.intent && batch.intent !== session.payment_intent)
      return refuse("session_mismatch");
    let state;
    if (type === "checkout.session.expired") {
      if (batch.state !== "open") return refuse("session_mismatch");
      state = "expired";
    } else if (type === "checkout.session.async_payment_failed")
      state = "failed";
    else if (
      session.payment_status === "paid" &&
      typeof session.payment_intent === "string" &&
      session.payment_intent.length > 0
    )
      state = "paid";
    else if (
      type === "checkout.session.completed" &&
      session.payment_status === "unpaid"
    )
      state = "processing";
    else return refuse("session_mismatch");
    db.prepare(
      "UPDATE collections SET state=?, session=?, intent=?, url=NULL WHERE id=?",
    ).run(state, session.id, session.payment_intent ?? null, batch.id);
    if (state === "expired" || state === "failed")
      db.prepare("DELETE FROM collected_invoices WHERE batch=?").run(batch.id);
    return { ok: true };
  }

  function webhook(raw, signature, connected) {
    if (!payments) return refuse("payments_disabled");
    let event;
    try {
      event = payments.verify(raw, signature, connected);
    } catch {
      return refuse("signature_invalid");
    }
    if (event.livemode !== false || !!event.account !== connected)
      return refuse("event_scope");
    if (typeof event.id !== "string" || !event.id || !event.data?.object)
      return refuse("invalid_event");
    const object = event.data.object;
    return write(() => {
      if (db.prepare("SELECT 1 FROM payment_events WHERE id=?").get(event.id))
        return { ok: true };
      if (
        connected &&
        [
          "payout.created",
          "payout.updated",
          "payout.failed",
          "payout.paid",
          "payout.canceled",
        ].includes(event.type)
      ) {
        if (
          !db
            .prepare("SELECT 1 FROM recipients WHERE destination=?")
            .get(event.account)
        )
          return refuse("unknown_recipient");
        if (
          typeof object.id !== "string" ||
          !Number.isSafeInteger(object.amount) ||
          object.amount <= 0 ||
          typeof object.currency !== "string" ||
          !/^[a-z]{3}$/.test(object.currency) ||
          !Number.isSafeInteger(event.created) ||
          !["pending", "in_transit", "paid", "failed", "canceled"].includes(
            object.status,
          )
        )
          return refuse("payout_mismatch");
        const prior = db
          .prepare("SELECT destination,amount,currency FROM payouts WHERE id=?")
          .get(object.id);
        if (
          prior &&
          (prior.destination !== event.account ||
            prior.amount !== object.amount ||
            prior.currency !== object.currency)
        )
          return refuse("payout_mismatch");
        db.prepare(
          `INSERT INTO payouts VALUES(?,?,?,?,?,?)
          ON CONFLICT(id) DO UPDATE SET status=excluded.status,updated=excluded.updated
          WHERE payouts.destination=excluded.destination AND payouts.updated<=excluded.updated
          AND payouts.status NOT IN ('failed','canceled')
          AND (payouts.status!='paid' OR excluded.status='failed')`,
        ).run(
          object.id,
          event.account,
          object.status,
          object.amount,
          object.currency,
          event.created,
        );
      } else if (
        !connected &&
        [
          "checkout.session.completed",
          "checkout.session.async_payment_succeeded",
          "checkout.session.async_payment_failed",
          "checkout.session.expired",
        ].includes(event.type)
      ) {
        if (!object.metadata?.collection) return { ok: true };
        const result = applyCheckout(event.type, object);
        if (!result.ok) return result;
      } else {
        const adjustment = !connected && changes.apply(event);
        if (!adjustment) return { ok: true };
        if (!adjustment.ok) return adjustment;
        if (adjustment.reversedRefund)
          holds.reopenRefund(adjustment.reversedRefund);
      }
      db.prepare("INSERT INTO payment_events VALUES(?,?)").run(event.id, now());
      return { ok: true };
    });
  }

  return {
    request,
    webhook,
    measurement,
    recordMeasurement,
    retireCheckouts: holds.process,
    reviewMeasurement: (id, revision, note) =>
      holds.review(
        id,
        revision,
        note,
        (campaign, batch) => !hold(campaign, batch),
      ),
    reviewRefund: changes.review,
    reviewQueue: () => [
      ...changes.reviewQueue(),
      ...db
        .prepare(
          `SELECT k.*, 'measurement' AS kind,
        CASE WHEN k.state='creating' AND c.started<=? THEN 'collection_review'
          WHEN k.state='paid' THEN 'measurement_review'
          WHEN k.state='processing' THEN 'payment_processing'
          ELSE 'checkout_retiring' END AS reason
        FROM checkout_cases k JOIN collections c ON c.id=k.collectionId
        WHERE k.state IN ('creating','open','processing','paid') AND k.outcome IS NULL ORDER BY k.campaign,k.collectionId`,
        )
        .all(now() - retryWindow),
    ],
  };
}
