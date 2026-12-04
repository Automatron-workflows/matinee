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

  function grant(receipt, placement, publisherId, hostSession) {
    const prior = db
      .prepare(
        "SELECT receipt_id FROM grants WHERE receipt_id = ? OR nonce = ?",
      )
      .get(receipt.receiptId, receipt.nonce);
    if (prior)
      return refused("receipt_used", "This watch has already been credited.");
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
    return {
      ok: true,
      receipt,
      model: placement.model,
      earned: state.balance,
      adsWatched: state.adsWatched,
      delivery: report(receipt.adId),
    };
  }

  async function complete({ publisherId, hostSession, claim, proof }) {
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
    if (!row || JSON.parse(row.terms).publisherId !== publisherId)
      return refused("ad_mismatch", "Unknown placement for this publisher.");
    const placement = JSON.parse(row.placement);
    const verifier = createMatineeVerifier({
      ads: [placement],
      secret,
      now,
      verifyCompletion: (value, evidence) =>
        verifyCompletion(value, evidence, { publisherId, hostSession }),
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
      const result = grant(issued.receipt, placement, publisherId, hostSession);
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

  return {
    register,
    setActive,
    report,
    complete,
    findGrant,
    close: () => db.close(),
  };
}
