import {
  MatineeError,
  assertValidClaim,
  createLedger,
  creditReceipt,
  isMatineeError,
} from "../src/protocol.mjs";
import { issueReceipt, verifyReceipt } from "../src/issuer.mjs";

export const DEFAULT_MAX_ADS = 3;

/**
 * An in memory session store.
 *
 * Node runs one JavaScript thread, so a synchronous read, check and write is
 * atomic here. A production deployment must replace this with a transactional
 * store keyed by session, with durable rows for used receipts, nonces and caps.
 *
 * @returns {{
 *   read: (sessionId: string) => { ledger: import("../src/protocol.mjs").LedgerState, nonces: string[] } | undefined,
 *   write: (sessionId: string, session: { ledger: import("../src/protocol.mjs").LedgerState, nonces: string[] }) => void,
 *   has: (sessionId: string) => boolean,
 * }}
 */
export function createSessionStore() {
  const sessions = new Map();
  return {
    read(sessionId) {
      return sessions.get(sessionId);
    },
    write(sessionId, session) {
      sessions.set(sessionId, session);
    },
    has(sessionId) {
      return sessions.has(sessionId);
    },
  };
}

/**
 * A server side verifier.
 *
 * It owns a server secret that is never shipped to a client, validates a
 * completion claim against the published ad definition, issues a signed receipt
 * and credits a session ledger exactly once.
 *
 * @param {{
 *   ads: readonly import("../src/protocol.mjs").AdDefinition[],
 *   secret: string,
 *   maxAds?: number,
 *   store?: ReturnType<typeof createSessionStore>,
 *   now?: () => number,
 * }} options
 */
export function createMatineeVerifier({
  ads,
  secret,
  maxAds = DEFAULT_MAX_ADS,
  store = createSessionStore(),
  now = Date.now,
}) {
  if (!secret || typeof secret !== "string")
    throw new Error(
      "A server secret is required. Set MATINEE_SERVER_SECRET for the verifier.",
    );
  const adById = new Map(ads.map((ad) => [ad.id, ad]));

  /**
   * @param {unknown} claim
   * @returns {Promise<{ ok: true, receipt: import("../src/protocol.mjs").CreditReceipt } | { ok: false, code: string, message: string }>}
   */
  async function issue(claim) {
    try {
      const ad =
        claim && typeof claim === "object" ? adById.get(claim.adId) : undefined;
      if (!ad)
        throw new MatineeError(
          "ad_mismatch",
          "The claim belongs to an unknown sponsored film.",
        );
      assertValidClaim(claim, ad, now());
      const receipt = await issueReceipt(claim, secret, now());
      await verifyReceipt(receipt, secret);
      return { ok: true, receipt };
    } catch (error) {
      if (isMatineeError(error))
        return { ok: false, code: error.code, message: error.message };
      throw error;
    }
  }

  /**
   * Credit a verified receipt exactly once. The read, nonce check, signature
   * check and write happen in one synchronous section, so a rejected credit
   * leaves the session unchanged.
   *
   * @param {unknown} receipt
   * @returns {Promise<{ ok: true, balance: number, adsWatched: number, receiptId: string, state: import("../src/protocol.mjs").LedgerState } | { ok: false, code: string, message: string }>}
   */
  async function redeem(receipt) {
    try {
      if (!receipt || typeof receipt !== "object")
        throw new MatineeError(
          "receipt_invalid",
          "A completion receipt is required.",
        );
      const ad = adById.get(receipt.adId);
      if (!ad)
        throw new MatineeError(
          "ad_mismatch",
          "The receipt belongs to an unknown sponsored film.",
        );
      await verifyReceipt(receipt, secret);
      const sessionId = receipt.sessionId;
      const session = store.read(sessionId) ?? {
        ledger: createLedger(0),
        nonces: [],
      };
      if (session.ledger.usedReceipts.includes(receipt.receiptId))
        throw new MatineeError(
          "receipt_used",
          "This receipt has already been credited.",
        );
      if (session.nonces.includes(receipt.nonce))
        throw new MatineeError(
          "claim_invalid",
          "The completion nonce was already used.",
        );
      const result = creditReceipt(session.ledger, receipt, ad, {
        maxAds,
        now: now(),
      });
      store.write(sessionId, {
        ledger: result.state,
        nonces: [...session.nonces, receipt.nonce],
      });
      return {
        ok: true,
        balance: result.state.balance,
        adsWatched: result.state.adsWatched,
        receiptId: receipt.receiptId,
        state: result.state,
      };
    } catch (error) {
      if (isMatineeError(error))
        return { ok: false, code: error.code, message: error.message };
      throw error;
    }
  }

  return {
    ads: [...adById.values()],
    store,
    issue,
    redeem,
  };
}
