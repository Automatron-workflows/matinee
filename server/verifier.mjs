import {
  MatineeError,
  assertValidClaim,
  createLedger,
  creditReceipt,
  isMatineeError,
} from "../src/protocol.mjs";
import { issueReceipt, verifyReceipt } from "../src/issuer.mjs";

export const DEFAULT_MAX_ADS = 3;

// Longer than claim freshness plus the permitted clock skew. A receipt from
// the previous session is always stale by the time its history is discarded.
export const SESSION_IDLE_MS = 30 * 60 * 1000;

/**
 * @typedef {{ledger: import("../src/protocol.mjs").LedgerState,
 *   nonces: readonly string[], expiresAt: number}} Session
 * @typedef {(current: Session | undefined, at: number) => Session} Update
 * @typedef {{transact: (id: string, update: Update) => Session | Promise<Session>}} SessionStore
 */

/**
 * An in memory example. A store serializes updates per session and commits
 * only on success. The synchronous callback runs after signature verification.
 * Reads and results are independent snapshots, including nested ledger entries.
 */
export function createSessionStore(now = Date.now) {
  const sessions = new Map();
  function read(id, at = now()) {
    const session = sessions.get(id);
    if (session && at < session.expiresAt) return structuredClone(session);
  }
  return {
    read,
    has: (id) => read(id) !== undefined,
    /** @param {string} id @param {Update} update */
    transact(id, update) {
      const at = now();
      const next = update(read(id, at), at);
      const snapshot = structuredClone(next);
      // Successful writes move to the tail in expiry order.
      for (const [key, value] of sessions) {
        if (value.expiresAt > at) break;
        sessions.delete(key);
      }
      sessions.delete(id);
      sessions.set(id, snapshot);
      return next;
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
 *   verifyCompletion?: import("./completion-proof.mjs").VerifyCompletion,
 *   store?: SessionStore,
 *   now?: () => number,
 * }} options
 */
export function createMatineeVerifier({
  ads,
  secret,
  verifyCompletion,
  maxAds = DEFAULT_MAX_ADS,
  now = Date.now,
  store = createSessionStore(now),
}) {
  if (!secret || typeof secret !== "string")
    throw new Error(
      "A server secret is required. Set MATINEE_SERVER_SECRET for the verifier.",
    );
  if (typeof store?.transact !== "function")
    throw new TypeError(
      "The session store must implement transact(id, update).",
    );
  if (verifyCompletion !== undefined && typeof verifyCompletion !== "function")
    throw new TypeError("verifyCompletion must be a function.");
  const adById = new Map(ads.map((ad) => [ad.id, ad]));

  /**
   * @param {unknown} claim
   * @param {unknown} [proof]
   * @returns {Promise<{ ok: true, receipt: import("../src/protocol.mjs").CreditReceipt } | { ok: false, code: string, message: string }>}
   */
  async function issue(claim, proof) {
    try {
      const ad =
        claim && typeof claim === "object" ? adById.get(claim.adId) : undefined;
      if (!ad)
        throw new MatineeError(
          "ad_mismatch",
          "The claim belongs to an unknown sponsored film.",
        );
      assertValidClaim(claim, ad, now());
      if (verifyCompletion) {
        claim = Object.freeze({ ...claim });
        if (proof == null || (await verifyCompletion(claim, proof)) !== true)
          return {
            ok: false,
            code: "proof_invalid",
            message: "A valid completion proof is required.",
          };
        // Provider verification may take time. Check freshness again before issuance.
        assertValidClaim(claim, ad, now());
      }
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
   * Verify first, then serialize the checks and ledger update per session.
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
      const { ledger } = await store.transact(
        receipt.sessionId,
        (current, at) => {
          const { ledger, nonces } = current ?? {
            ledger: createLedger(0),
            nonces: [],
          };
          if (ledger.usedReceipts.includes(receipt.receiptId))
            throw new MatineeError(
              "receipt_used",
              "This receipt has already been credited.",
            );
          if (nonces.includes(receipt.nonce))
            throw new MatineeError(
              "claim_invalid",
              "The completion nonce was already used.",
            );
          const result = creditReceipt(ledger, receipt, ad, {
            maxAds,
            now: at,
          });
          return {
            ledger: result.state,
            nonces: [...nonces, receipt.nonce],
            expiresAt: at + SESSION_IDLE_MS,
          };
        },
      );
      return {
        ok: true,
        balance: ledger.balance,
        adsWatched: ledger.adsWatched,
        receiptId: receipt.receiptId,
        state: ledger,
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
