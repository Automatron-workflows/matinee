import { createHash, randomBytes, randomUUID } from "node:crypto";
import { deliveryStatement, invoiceSummary } from "../src/pilot.mjs";

const key = /^[a-zA-Z0-9_-]{8,128}$/;
const validKey = (value) => typeof value === "string" && key.test(value);
const digest = (token) => createHash("sha256").update(token).digest("hex");
const refuse = (code) => ({ ok: false, code });
const holdMs = 5 * 60 * 1000;

// This module runs on the same SQLite connection as campaign redemption.
// Administrative methods are deliberately separate from the account API.
export function createMarket(
  db,
  { register, report, setActive, complete, now, maxAds },
) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY, role TEXT NOT NULL, name TEXT NOT NULL,
      token_hash TEXT UNIQUE, enabled INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS orders (
      campaign TEXT PRIMARY KEY REFERENCES campaigns(id),
      advertiser TEXT NOT NULL REFERENCES accounts(id),
      publisher TEXT NOT NULL REFERENCES accounts(id), model TEXT NOT NULL,
      starts INTEGER NOT NULL, ends INTEGER NOT NULL, goal INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS supply ON orders(publisher, model, ends);
    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY, advertiser TEXT NOT NULL REFERENCES accounts(id),
      request_id TEXT NOT NULL, campaign TEXT NOT NULL REFERENCES orders(campaign),
      issued INTEGER NOT NULL, summary TEXT NOT NULL, UNIQUE(advertiser, request_id)
    );
    CREATE TABLE IF NOT EXISTS reservations (
      id TEXT PRIMARY KEY, campaign TEXT NOT NULL REFERENCES orders(campaign),
      publisher TEXT NOT NULL, session TEXT NOT NULL, request_id TEXT NOT NULL,
      starts INTEGER NOT NULL, expires INTEGER NOT NULL, released INTEGER NOT NULL DEFAULT 0,
      receipt_id TEXT UNIQUE REFERENCES grants(receipt_id), invoice_id TEXT REFERENCES invoices(id),
      UNIQUE(publisher, request_id)
    );
    CREATE INDEX IF NOT EXISTS holds ON reservations(campaign, released, expires);
    CREATE INDEX IF NOT EXISTS session_holds ON reservations(publisher, session, expires);
    CREATE INDEX IF NOT EXISTS unbilled ON reservations(campaign, invoice_id, receipt_id);
    CREATE INDEX IF NOT EXISTS invoice_lines ON reservations(invoice_id, receipt_id);
  `);

  function write(operation) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      db.exec(result.ok ? "COMMIT" : "ROLLBACK");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function provision({ id, name, role }) {
    if (
      typeof id !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(id) ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 120 ||
      !["publisher", "advertiser"].includes(role)
    )
      throw new TypeError("Invalid account.");
    const token = randomBytes(32).toString("base64url");
    db.prepare(
      "INSERT INTO accounts(id, role, name, token_hash) VALUES (?, ?, ?, ?)",
    ).run(id, role, name.trim(), digest(token));
    return { id, role, token };
  }

  function rotate(id) {
    const token = randomBytes(32).toString("base64url");
    if (
      !db
        .prepare("UPDATE accounts SET token_hash = ?, enabled = 1 WHERE id = ?")
        .run(digest(token), id).changes
    )
      throw new RangeError("Unknown account.");
    return token;
  }

  function suspend(id) {
    return (
      db
        .prepare(
          "UPDATE accounts SET token_hash = NULL, enabled = 0 WHERE id = ?",
        )
        .run(id).changes === 1
    );
  }

  function authenticate(token) {
    if (typeof token !== "string" || token.length !== 43) return;
    return db
      .prepare(
        "SELECT id, role, name FROM accounts WHERE enabled = 1 AND token_hash = ?",
      )
      .get(digest(token));
  }

  function approve({ advertiserId, campaign, creative, starts, ends }) {
    if (
      !Number.isSafeInteger(starts) ||
      !Number.isSafeInteger(ends) ||
      starts < 0 ||
      ends <= starts
    )
      throw new RangeError("Choose a valid inventory window.");
    return write(() => {
      const {
        campaign: terms,
        completed,
        status,
      } = register(campaign, creative);
      if (!terms.pilot)
        throw new TypeError(
          "Approved inventory requires signed provider events and pricing.",
        );
      const role = db.prepare(
        "SELECT role FROM accounts WHERE id = ? AND enabled = 1",
      );
      if (
        role.get(advertiserId)?.role !== "advertiser" ||
        role.get(terms.publisherId)?.role !== "publisher"
      )
        throw new RangeError("Both accounts must be active.");
      const prior = order.get(terms.id);
      if (prior) {
        if (
          prior.advertiser !== advertiserId ||
          prior.starts !== starts ||
          prior.ends !== ends
        )
          throw new Error("Changed inventory terms require a new campaign ID.");
      } else {
        if (completed || status !== "paused")
          throw new Error("Approve an unused paused campaign.");
        db.prepare("INSERT INTO orders VALUES (?, ?, ?, ?, ?, ?, ?)").run(
          terms.id,
          advertiserId,
          terms.publisherId,
          terms.model,
          starts,
          ends,
          terms.goal,
        );
      }
      return { ok: true, campaign: terms };
    });
  }

  const order = db.prepare("SELECT * FROM orders WHERE campaign = ?");
  const activeHolds = "released = 0 AND receipt_id IS NULL AND expires > ?";
  const held = db.prepare(
    "SELECT count(*) AS n FROM reservations WHERE campaign = ? AND " +
      activeHolds,
  );
  const unbilled = db.prepare(
    "SELECT count(*) AS n FROM reservations WHERE campaign = ? AND receipt_id IS NOT NULL AND invoice_id IS NULL",
  );

  function reserve(publisher, { model, hostSession, requestId }) {
    if (
      !validKey(hostSession) ||
      !validKey(requestId) ||
      typeof model !== "string" ||
      !model.trim()
    )
      return refuse("invalid_request");
    const at = now();
    const prior = db
      .prepare(
        "SELECT * FROM reservations WHERE publisher = ? AND request_id = ?",
      )
      .get(publisher, requestId);
    if (prior) {
      const { campaign, status } = report(prior.campaign);
      if (prior.session !== hostSession || campaign.model !== model)
        return refuse("request_conflict");
      if (prior.released || prior.receipt_id || prior.expires <= at)
        return refuse("reservation_closed");
      if (status !== "active" || !advertiserActive(prior.campaign))
        return refuse("no_inventory");
      return {
        ok: true,
        reservationId: prior.id,
        expiresAt: prior.expires,
        campaign,
      };
    }
    const watched = db
      .prepare(
        "SELECT count(*) AS n FROM grants WHERE publisher = ? AND host_session = ?",
      )
      .get(publisher, hostSession).n;
    const pending = db
      .prepare(
        "SELECT count(*) AS n FROM reservations WHERE publisher = ? AND session = ? AND " +
          activeHolds,
      )
      .get(publisher, hostSession, at).n;
    if (watched + pending >= maxAds) return refuse("session_cap");
    const next = db
      .prepare(
        `
      SELECT o.campaign, o.ends, c.terms FROM orders o
      JOIN campaigns c ON c.id = o.campaign
      JOIN accounts a ON a.id = o.advertiser
      WHERE o.publisher = ? AND o.model = ? AND o.starts <= ?
        AND o.ends > ? + json_extract(c.placement, '$.durationMs')
        AND c.active = 1 AND a.enabled = 1
        AND (SELECT count(*) FROM grants WHERE campaign = o.campaign) +
            (SELECT count(*) FROM reservations WHERE campaign = o.campaign AND ${activeHolds}) < o.goal
      ORDER BY o.ends, o.campaign LIMIT 1
    `,
      )
      .get(publisher, model, at, at, at);
    if (!next) return refuse("no_inventory");
    const reservationId = randomUUID();
    const expiresAt = Math.min(at + holdMs, next.ends);
    db.prepare(
      `INSERT INTO reservations(id, campaign, publisher, session, request_id, starts, expires)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      reservationId,
      next.campaign,
      publisher,
      hostSession,
      requestId,
      at,
      expiresAt,
    );
    return {
      ok: true,
      reservationId,
      expiresAt,
      campaign: JSON.parse(next.terms),
    };
  }

  function advertiserActive(id) {
    return (
      db
        .prepare(
          "SELECT enabled FROM accounts JOIN orders ON advertiser = accounts.id WHERE campaign = ?",
        )
        .get(id)?.enabled === 1
    );
  }

  function issueInvoice(advertiser, campaignId, requestId) {
    if (!validKey(requestId)) return refuse("invalid_request");
    const prior = db
      .prepare("SELECT * FROM invoices WHERE advertiser = ? AND request_id = ?")
      .get(advertiser, requestId);
    if (prior)
      return prior.campaign === campaignId
        ? { ok: true, invoice: JSON.parse(prior.summary) }
        : refuse("request_conflict");
    const count = unbilled.get(campaignId).n;
    if (!count) return refuse("nothing_to_invoice");
    const campaign = report(campaignId).campaign;
    const invoice = invoiceSummary(campaign, count, {
      id: randomUUID(),
      advertiserId: advertiser,
      issuedAt: now(),
    });
    db.prepare("INSERT INTO invoices VALUES (?, ?, ?, ?, ?, ?)").run(
      invoice.id,
      advertiser,
      requestId,
      campaignId,
      invoice.issuedAt,
      JSON.stringify(invoice),
    );
    const lines = db
      .prepare(
        "UPDATE reservations SET invoice_id = ? WHERE campaign = ? AND invoice_id IS NULL AND receipt_id IS NOT NULL",
      )
      .run(invoice.id, campaignId);
    if (lines.changes !== count)
      throw new Error("Invoice total changed during issuance.");
    return { ok: true, invoice };
  }

  function invoiceLines(advertiser, { invoiceId, after = "" }) {
    if (
      !validKey(invoiceId) ||
      typeof after !== "string" ||
      !/^[a-zA-Z0-9_-]{0,128}$/.test(after)
    )
      return refuse("invalid_request");
    const row = db
      .prepare("SELECT summary FROM invoices WHERE id = ? AND advertiser = ?")
      .get(invoiceId, advertiser);
    if (!row) return refuse("unknown_invoice");
    const invoice = JSON.parse(row.summary);
    const rows = db
      .prepare(
        `
      SELECT e.event_id, g.granted_at FROM reservations r
      JOIN grants g ON g.receipt_id = r.receipt_id
      JOIN provider_events e ON e.receipt_id = r.receipt_id
      WHERE r.invoice_id = ? AND e.event_id > ? ORDER BY e.event_id LIMIT 101
    `,
      )
      .all(invoiceId, after);
    const lines = rows.slice(0, 100).map((row) => ({
      eventId: row.event_id,
      grantedAt: row.granted_at,
      unitMicros: invoice.unitMicros,
    }));
    return {
      ok: true,
      invoice,
      lines,
      next: rows.length > 100 ? rows[99].event_id : null,
    };
  }

  function manage(account, action, { campaignId, active, requestId }) {
    const booking = typeof campaignId === "string" && order.get(campaignId);
    if (!booking || booking.advertiser !== account.id)
      return refuse("unknown_campaign");
    if (action === "invoice")
      return issueInvoice(account.id, campaignId, requestId);
    if (action === "delivery") {
      if (typeof active !== "boolean") return refuse("invalid_request");
      setActive(campaignId, active);
    }
    const delivery = report(campaignId);
    const at = now();
    const reserved = held.get(campaignId, at).n;
    const duration = db
      .prepare(
        "SELECT json_extract(placement, '$.durationMs') AS ms FROM campaigns WHERE id = ?",
      )
      .get(campaignId).ms;
    const publisherActive = db
      .prepare("SELECT enabled FROM accounts WHERE id = ?")
      .get(booking.publisher).enabled;
    const open =
      publisherActive &&
      delivery.status === "active" &&
      booking.starts <= at &&
      at + duration < booking.ends;
    const invoices = db
      .prepare(
        "SELECT summary FROM invoices WHERE advertiser = ? AND campaign = ? ORDER BY issued, id",
      )
      .all(account.id, campaignId)
      .map((row) => JSON.parse(row.summary));
    return {
      ok: true,
      ...delivery,
      reserved,
      starts: booking.starts,
      ends: booking.ends,
      available: open ? delivery.remaining - reserved : 0,
      uninvoiced: deliveryStatement(
        delivery.campaign,
        unbilled.get(campaignId).n,
      ),
      invoices,
    };
  }

  function reservation(publisher, { reservationId, hostSession }) {
    if (!validKey(reservationId) || !validKey(hostSession)) return;
    return db
      .prepare(
        "SELECT * FROM reservations WHERE id = ? AND publisher = ? AND session = ?",
      )
      .get(reservationId, publisher, hostSession);
  }

  // Called synchronously inside the existing grant transaction, after proof verification.
  function capture(receipt, access) {
    if (!order.get(receipt.adId))
      return access ? refuse("unknown_campaign") : { ok: true };
    if (!access) return refuse("reservation_required");
    const account = authenticate(access.token);
    if (!account || account.id !== access.publisherId)
      return refuse("unauthorized");
    const hold = reservation(account.id, access);
    if (
      !hold ||
      hold.campaign !== receipt.adId ||
      hold.released ||
      hold.receipt_id ||
      hold.expires <= now() ||
      !advertiserActive(receipt.adId)
    )
      return refuse("reservation_closed");
    db.prepare("UPDATE reservations SET receipt_id = ? WHERE id = ?").run(
      receipt.receiptId,
      hold.id,
    );
    return { ok: true };
  }

  async function request(token, action, input = {}) {
    if (!input || typeof input !== "object" || Array.isArray(input))
      return refuse("invalid_request");
    if (action === "complete") {
      const account = authenticate(token);
      if (!account) return refuse("unauthorized");
      if (account.role !== "publisher") return refuse("forbidden");
      const hold = reservation(account.id, input);
      if (!hold || hold.campaign !== input.claim?.adId)
        return refuse("unknown_reservation");
      const access = {
        token,
        publisherId: account.id,
        hostSession: hold.session,
        reservationId: hold.id,
      };
      return complete(
        {
          publisherId: account.id,
          hostSession: hold.session,
          claim: input.claim,
          proof: input.proof,
        },
        access,
      );
    }
    return write(() => {
      const account = authenticate(token);
      if (!account) return refuse("unauthorized");
      if (action === "account") return { ok: true, account };
      if (action === "lines" && account.role === "advertiser")
        return invoiceLines(account.id, input);
      if (
        account.role === "advertiser" &&
        ["report", "delivery", "invoice"].includes(action)
      )
        return manage(account, action, input);
      if (account.role !== "publisher") return refuse("forbidden");
      if (action === "reserve") return reserve(account.id, input);
      if (action !== "release" && action !== "recover")
        return refuse("forbidden");
      const hold = reservation(account.id, input);
      if (!hold) return refuse("unknown_reservation");
      if (action === "recover") {
        if (!hold.receipt_id) return refuse("no_grant");
        const grant = db
          .prepare("SELECT receipt, model FROM grants WHERE receipt_id = ?")
          .get(hold.receipt_id);
        return {
          ok: true,
          receipt: JSON.parse(grant.receipt),
          model: grant.model,
        };
      }
      if (hold.receipt_id) return refuse("reservation_closed");
      db.prepare("UPDATE reservations SET released = 1 WHERE id = ?").run(
        hold.id,
      );
      return { ok: true };
    });
  }
  return { api: { provision, rotate, suspend, approve, request }, capture };
}
