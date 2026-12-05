import { createMarket } from "./market.mjs";
import { deliveryStatement } from "../src/pilot.mjs";
import { DatabaseSync } from "node:sqlite";
import { defineCampaign, placementFor } from "../src/campaign.mjs";
import {
  createLedger,
  creditReceipt,
  isMatineeError,
} from "../src/protocol.mjs";
import { DEMO_ISSUER_SECRET } from "../src/issuer.mjs";
import { createMatineeVerifier, DEFAULT_MAX_ADS } from "./verifier.mjs";

function refused(code, message) {
  return { ok: false, code, message };
}

// Called by a trusted publisher backend. The host session spans many card watches.
// A single grant row is both the credit movement and the campaign delivery record.
export function openCampaignStore({
  path,
  secret = process.env.MATINEE_SERVER_SECRET,
  verifyCompletion,
  verifyAudit,
  payments,
  independent = false,
  maxAds = DEFAULT_MAX_ADS,
  now = Date.now,
}) {
  if (!path || typeof path !== "string")
    throw new TypeError("Choose a database path.");
  if (
    typeof secret !== "string" ||
    !secret.trim() ||
    secret === DEMO_ISSUER_SECRET
  )
    throw new TypeError("Supply a private server issuer secret.");
  if (typeof verifyCompletion !== "function")
    throw new TypeError("A completion proof verifier is required.");
  if (!Number.isSafeInteger(maxAds) || maxAds < 1)
    throw new RangeError("Choose a positive session cap.");

  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY, terms TEXT NOT NULL, placement TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS grants (
      receipt_id TEXT PRIMARY KEY, nonce TEXT UNIQUE NOT NULL,
      campaign TEXT NOT NULL REFERENCES campaigns(id), publisher TEXT NOT NULL,
      host_session TEXT NOT NULL, model TEXT NOT NULL, credits INTEGER NOT NULL,
      granted_at INTEGER NOT NULL, receipt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS provider_events (
      provider TEXT NOT NULL, event_id TEXT NOT NULL,
      receipt_id TEXT UNIQUE NOT NULL REFERENCES grants(receipt_id),
      PRIMARY KEY(provider, event_id)
    );
    CREATE INDEX IF NOT EXISTS grant_window ON grants(campaign, granted_at);
    CREATE INDEX IF NOT EXISTS delivery ON grants(campaign);
    CREATE INDEX IF NOT EXISTS history ON grants(publisher, host_session);
  `);

  const lookup = db.prepare("SELECT * FROM campaigns WHERE id = ?");
  const totals = db.prepare(`
    SELECT count(*) AS completed, coalesce(sum(credits), 0) AS credits
    FROM grants WHERE campaign = ?
  `);

  function report(id) {
    const row = lookup.get(id);
    if (!row) throw new RangeError("Unknown campaign.");
    const campaign = JSON.parse(row.terms);
    const { completed, credits } = totals.get(id);
    const remaining = campaign.goal - completed;
    const status =
      remaining === 0 ? "complete" : row.active ? "active" : "paused";
    return { campaign, status, completed, remaining, credits };
  }

  function register(input, creative) {
    const campaign = defineCampaign(input);
    const terms = JSON.stringify(campaign);
    const placement = JSON.stringify(placementFor(campaign, creative));
    db.prepare(
      `INSERT INTO campaigns(id, terms, placement) VALUES (?, ?, ?)
      ON CONFLICT(id) DO NOTHING`,
    ).run(campaign.id, terms, placement);
    const saved = lookup.get(campaign.id);
    if (saved.terms !== terms || saved.placement !== placement)
      throw new Error("Changed campaign terms require a new campaign ID.");
    return report(campaign.id);
  }

  function setActive(id, active) {
    if (typeof active !== "boolean")
      throw new TypeError("Expected active or paused.");
    db.prepare("UPDATE campaigns SET active = ? WHERE id = ?").run(
      Number(active),
      id,
    );
    return report(id);
  }

  // Report half open UTC windows using the grant time. Session identifiers
  // and the signed receipt stay in the store.
  function reportingWindow(
    id,
    { from = 0, to = Number.MAX_SAFE_INTEGER } = {},
  ) {
    if (
      !Number.isSafeInteger(from) ||
      !Number.isSafeInteger(to) ||
      from < 0 ||
      from >= to
    )
      throw new RangeError("Choose a valid reporting window.");
    const row = lookup.get(id);
    if (!row) throw new RangeError("Unknown campaign.");
    const campaign = JSON.parse(row.terms);
    if (!campaign.pilot)
      throw new TypeError("This campaign has no pilot terms.");
    return { campaign, from, to };
  }

  function statement(id, window) {
    const { campaign, from, to } = reportingWindow(id, window);
    const { completed } = db
      .prepare(
        `
      SELECT count(*) AS completed FROM grants JOIN provider_events USING(receipt_id)
      WHERE campaign = ? AND granted_at >= ? AND granted_at < ?
    `,
      )
      .get(id, from, to);
    return { ...deliveryStatement(campaign, completed), from, to };
  }

  function reconcile(id, eventIds, window) {
    if (
      !Array.isArray(eventIds) ||
      eventIds.some(
        (value) =>
          typeof value !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(value),
      )
    )
      throw new TypeError("Supply unique provider event IDs.");
    const expected = new Set(eventIds);
    if (expected.size !== eventIds.length)
      throw new TypeError("Duplicate provider event IDs.");
    const { from, to } = reportingWindow(id, window);
    const missingAtProvider = [];
    let matched = 0;
    const events = db
      .prepare(
        `
      SELECT event_id FROM grants JOIN provider_events USING(receipt_id)
      WHERE campaign = ? AND granted_at >= ? AND granted_at < ? ORDER BY event_id
    `,
      )
      .all(id, from, to);
    for (const { event_id } of events) {
      if (expected.delete(event_id)) matched++;
      else missingAtProvider.push(event_id);
    }
    return { matched, missingAtProvider, missingAtPublisher: [...expected] };
  }

  function grant(receipt, placement, publisherId, hostSession, event) {
    const prior = db
      .prepare(
        "SELECT receipt_id FROM grants WHERE receipt_id = ? OR nonce = ?",
      )
      .get(receipt.receiptId, receipt.nonce);
    if (prior)
      return refused("receipt_used", "This watch has already been credited.");
    if (
      event &&
      db
        .prepare(
          "SELECT 1 FROM provider_events WHERE provider = ? AND event_id = ?",
        )
        .get(event.providerId, event.eventId)
    )
      return refused("event_used", "This provider event already has a grant.");
    const { status } = report(receipt.adId);
    if (status !== "active")
      return refused("campaign_" + status, "The campaign is " + status + ".");
    const history = db
      .prepare(
        `
      SELECT count(*) AS watches,
        coalesce(sum(CASE WHEN model = ? THEN credits ELSE 0 END), 0) AS earned
      FROM grants WHERE publisher = ? AND host_session = ?
    `,
      )
      .get(placement.model, publisherId, hostSession);
    const ledger = {
      ...createLedger(history.earned),
      adsWatched: history.watches,
    };
    const at = now();
    const { state } = creditReceipt(ledger, receipt, placement, {
      maxAds,
      now: at,
    });
    db.prepare("INSERT INTO grants VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
      receipt.receiptId,
      receipt.nonce,
      receipt.adId,
      publisherId,
      hostSession,
      placement.model,
      receipt.reward,
      at,
      JSON.stringify(receipt),
    );
    if (event)
      db.prepare(
        "INSERT INTO provider_events(provider, event_id, receipt_id) VALUES (?, ?, ?)",
      ).run(event.providerId, event.eventId, receipt.receiptId);
    return {
      ok: true,
      receipt,
      model: placement.model,
      earned: state.balance,
      adsWatched: state.adsWatched,
      delivery: report(receipt.adId),
    };
  }

  async function complete({ publisherId, hostSession, claim, proof }, access) {
    if (
      typeof hostSession !== "string" ||
      !/^[a-zA-Z0-9_-]{8,128}$/.test(hostSession)
    )
      return refused("session_invalid", "Supply an opaque publisher session.");
    if (
      typeof claim?.adId !== "string" ||
      typeof claim.sessionId !== "string" ||
      typeof claim.nonce !== "string"
    )
      return refused("claim_invalid", "Supply a completion claim.");
    const row = lookup.get(claim.adId);
    const campaign = row && JSON.parse(row.terms);
    if (!campaign || campaign.publisherId !== publisherId)
      return refused("ad_mismatch", "Unknown placement for this publisher.");
    const placement = JSON.parse(row.placement);
    let event;
    const verifier = createMatineeVerifier({
      ads: [placement],
      secret,
      now,
      async verifyCompletion(value, evidence) {
        const result = await verifyCompletion(value, evidence, {
          publisherId,
          hostSession,
          ...(access ? { reservationId: access.reservationId } : {}),
          ...(access?.measurement ? { measurement: access.measurement } : {}),
        });
        if (!campaign.pilot) return result === true;
        if (
          result?.providerId !== campaign.pilot.providerId ||
          typeof result.eventId !== "string" ||
          !/^[a-zA-Z0-9_-]{1,128}$/.test(result.eventId)
        )
          return false;
        event = { providerId: result.providerId, eventId: result.eventId };
        return true;
      },
    });
    // Only persist the v1 fields. Publisher data never travels in the receipt.
    const {
      version,
      adId,
      sessionId,
      nonce,
      startedAt,
      completedAt,
      elapsedMs,
      reward,
    } = claim;
    const issued = await verifier.issue(
      {
        version,
        adId,
        sessionId,
        nonce,
        startedAt,
        completedAt,
        elapsedMs,
        reward,
      },
      proof,
    );
    if (!issued.ok) return issued;

    // No await inside the transaction. Recheck eligibility after provider latency.
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = grant(
        issued.receipt,
        placement,
        publisherId,
        hostSession,
        event,
      );
      if (result.ok) {
        const captured = market.capture(issued.receipt, access);
        if (!captured.ok) {
          db.exec("ROLLBACK");
          return captured;
        }
      }
      db.exec(result.ok ? "COMMIT" : "ROLLBACK");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      if (isMatineeError(error)) return refused(error.code, error.message);
      throw error;
    }
  }

  function findGrant(publisherId, hostSession, nonce) {
    const row = db
      .prepare(
        `SELECT receipt, model FROM grants
      WHERE publisher = ? AND host_session = ? AND nonce = ?`,
      )
      .get(publisherId, hostSession, nonce);
    if (row) return { model: row.model, receipt: JSON.parse(row.receipt) };
  }

  const market = createMarket(db, {
    register,
    report,
    verifyAudit,
    setActive,
    complete,
    independent,
    payments,
    now,
    maxAds,
  });
  return {
    market: market.api,
    register,
    setActive,
    report,
    statement,
    reconcile,
    complete: (input) => complete(input),
    findGrant,
    close: () => db.close(),
  };
}
