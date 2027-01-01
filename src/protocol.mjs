/**
 * Matinee protocol.
 *
 * Portable and side effect free. The browser component, the demo host, the CLI
 * and the tests share these rules. The component produces a completion claim.
 * A host verifies that claim, turns it into a single use receipt and only then
 * moves the credit ledger. Nothing here trusts a balance supplied by a client.
 */

export const MATINEE_VERSION = 1;

/**
 * @typedef {Object} AdDefinition
 * @property {string} id
 * @property {string} sponsor
 * @property {string} title
 * @property {number} durationMs
 * @property {number} reward
 * @property {readonly string[]} transcript
 */

/**
 * @typedef {Object} CompletionClaim
 * @property {1} version
 * @property {string} adId
 * @property {string} sessionId
 * @property {number} startedAt
 * @property {number} completedAt
 * @property {number} elapsedMs
 * @property {number} reward
 * @property {string} nonce
 */

/**
 * @typedef {CompletionClaim & {
 *   receiptId: string,
 *   issuedAt: number,
 *   signature: string
 * }} CreditReceipt
 */

/**
 * @typedef {"grant" | "spend" | "reject"} LedgerEntryKind
 */

/**
 * @typedef {Object} LedgerEntry
 * @property {string} id
 * @property {LedgerEntryKind} kind
 * @property {number} amount
 * @property {number} at
 * @property {string} label
 * @property {string} [receiptId]
 */

/**
 * @typedef {Object} LedgerState
 * @property {number} balance
 * @property {number} adsWatched
 * @property {readonly LedgerEntry[]} entries
 * @property {readonly string[]} usedReceipts
 */

/**
 * @typedef {"claim_invalid" | "signature_invalid" | "receipt_invalid" |
 *   "receipt_used" | "session_cap" | "reward_mismatch" | "ad_mismatch" |
 *   "insufficient_credits" | "invalid_amount" | "unknown_model"} MatineeErrorCode
 */

export class MatineeError extends Error {
  /**
   * @param {MatineeErrorCode} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "MatineeError";
    this.code = code;
  }
}

/**
 * @param {MatineeErrorCode} code
 * @param {string} message
 * @returns {never}
 */
function fail(code, message) {
  throw new MatineeError(code, message);
}

const TIMER_TOLERANCE_MS = 250;
const CLAIM_FRESHNESS_MS = 5 * 60 * 1000;
const CLOCK_SKEW_MS = 60 * 1000;
const SESSION_ID = /^[a-zA-Z0-9_-]{8,64}$/;
const NONCE = /^[a-zA-Z0-9_-]{16,64}$/;

/**
 * @param {unknown} error
 * @returns {error is MatineeError}
 */
export function isMatineeError(error) {
  return error instanceof MatineeError;
}

/**
 * Validate a completion claim against the published ad definition.
 *
 * @param {CompletionClaim} claim
 * @param {AdDefinition} definition
 * @param {number} [now]
 * @returns {void}
 */
export function assertValidClaim(claim, definition, now = Date.now()) {
  if (!claim || typeof claim !== "object")
    fail("claim_invalid", "A completion claim must be an object.");
  if (claim.version !== MATINEE_VERSION)
    fail("claim_invalid", "The completion claim version is not supported.");
  if (claim.adId !== definition.id)
    fail("ad_mismatch", "The claim belongs to a different sponsored message.");
  if (claim.reward !== definition.reward)
    fail(
      "reward_mismatch",
      "The claim reward does not match the published reward.",
    );
  if (!SESSION_ID.test(String(claim.sessionId)))
    fail("claim_invalid", "The session id is missing or malformed.");
  if (!NONCE.test(String(claim.nonce)))
    fail("claim_invalid", "The completion nonce is missing or malformed.");
  if (!Number.isFinite(claim.startedAt) || claim.startedAt <= 0)
    fail("claim_invalid", "The claim start time is invalid.");
  if (
    !Number.isFinite(claim.completedAt) ||
    claim.completedAt < claim.startedAt
  )
    fail("claim_invalid", "The claim completed before it started.");
  if (
    !Number.isFinite(claim.elapsedMs) ||
    claim.elapsedMs < definition.durationMs - TIMER_TOLERANCE_MS
  )
    fail(
      "claim_invalid",
      "The sponsored message was not watched for its full duration.",
    );
  if (claim.elapsedMs > definition.durationMs + 60_000)
    fail(
      "claim_invalid",
      "The claim duration does not match the sponsored message.",
    );
  // Apply one timer boundary to both clocks, never one discount per clock.
  const requiredWindow =
    Math.max(claim.elapsedMs, definition.durationMs) - TIMER_TOLERANCE_MS;
  if (claim.completedAt - claim.startedAt < requiredWindow)
    fail("claim_invalid", "The claim timestamps do not cover the watch.");
  // Wall clock drift is possible, but a claim from the future is not.
  if (claim.completedAt - now > CLOCK_SKEW_MS)
    fail("claim_invalid", "The claim completion time is in the future.");
  if (now - claim.completedAt > CLAIM_FRESHNESS_MS)
    fail(
      "claim_invalid",
      "The completion claim has expired. Watch the message again.",
    );
}

/**
 * @param {number} startBalance
 * @returns {LedgerState}
 */
export function createLedger(startBalance) {
  if (!Number.isInteger(startBalance) || startBalance < 0)
    fail(
      "invalid_amount",
      "The starting balance must be a non negative integer.",
    );
  return {
    balance: startBalance,
    adsWatched: 0,
    entries: [],
    usedReceipts: [],
  };
}

/**
 * @param {LedgerState} state
 * @param {number} cost
 * @param {string} label
 * @param {number} [at]
 * @returns {{ state: LedgerState, entry: LedgerEntry }}
 */
export function spendCredits(state, cost, label, at = Date.now()) {
  if (!Number.isInteger(cost) || cost <= 0)
    fail("invalid_amount", "A spend must be a positive integer.");
  if (state.balance < cost)
    fail(
      "insufficient_credits",
      "There are not enough credits for this action.",
    );
  /** @type {LedgerEntry} */
  const entry = {
    id: `spend_${at}_${state.entries.length}`,
    kind: "spend",
    amount: -cost,
    at,
    label,
  };
  return {
    state: {
      ...state,
      balance: state.balance - cost,
      entries: [entry, ...state.entries],
    },
    entry,
  };
}

/**
 * Credit a verified receipt exactly once.
 *
 * @param {LedgerState} state
 * @param {CreditReceipt} receipt
 * @param {AdDefinition} definition
 * @param {{ maxAds: number, now?: number }} options
 * @returns {{ state: LedgerState, entry: LedgerEntry }}
 */
export function creditReceipt(state, receipt, definition, options) {
  const now = options.now ?? Date.now();
  assertValidClaim(receipt, definition, now);
  if (state.usedReceipts.includes(receipt.receiptId))
    fail("receipt_used", "This receipt has already been credited.");
  if (state.adsWatched >= options.maxAds)
    fail(
      "session_cap",
      "This session has reached its sponsored message limit.",
    );
  if (receipt.issuedAt - now > CLOCK_SKEW_MS)
    fail("claim_invalid", "The receipt was issued in the future.");
  /** @type {LedgerEntry} */
  const entry = {
    id: receipt.receiptId,
    kind: "grant",
    amount: receipt.reward,
    at: now,
    label: `Sponsor watch · ${definition.sponsor}`,
    receiptId: receipt.receiptId,
  };
  return {
    state: {
      ...state,
      balance: state.balance + receipt.reward,
      adsWatched: state.adsWatched + 1,
      entries: [entry, ...state.entries],
      usedReceipts: [receipt.receiptId, ...state.usedReceipts],
    },
    entry,
  };
}

/**
 * Record a rejection without changing the balance.
 *
 * @param {LedgerState} state
 * @param {unknown} error
 * @param {number} [at]
 * @returns {LedgerState}
 */
export function rejectReceipt(state, error, at = Date.now()) {
  const code = isMatineeError(error) ? error.code : "claim_invalid";
  /** @type {LedgerEntry} */
  const entry = {
    id: `reject_${at}_${state.entries.length}`,
    kind: "reject",
    amount: 0,
    at,
    label: `Rejected · ${code}`,
  };
  return { ...state, entries: [entry, ...state.entries] };
}

/**
 * @param {LedgerState} state
 * @param {number} maxAds
 * @returns {number}
 */
export function remainingAds(state, maxAds) {
  return Math.max(0, maxAds - state.adsWatched);
}

/**
 * @param {LedgerState} state
 * @param {number} cost
 * @returns {boolean}
 */
export function canSpend(state, cost) {
  return state.balance >= cost;
}

/**
 * @param {number} value
 * @returns {string}
 */
export function formatCredits(value) {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(
    value,
  );
}

// A wallet shares receipt history and the watch cap across model balances.
// Model names and placement definitions come from the host.
export function createWallet(startingBalances) {
  const balances = Object.fromEntries(
    Object.entries(startingBalances).map(([model, amount]) => {
      if (!model.trim()) fail("unknown_model", "A model name is required.");
      return [model, createLedger(amount).balance];
    }),
  );
  return { balances, adsWatched: 0, entries: [], usedReceipts: [] };
}

export function modelBalance(wallet, model) {
  if (typeof model !== "string" || !Object.hasOwn(wallet.balances, model))
    fail("unknown_model", "This model has no wallet balance.");
  return wallet.balances[model];
}

function updateModel(wallet, model, operation) {
  const { balances, ...history } = wallet;
  const result = operation({
    ...history,
    balance: modelBalance(wallet, model),
  });
  const { balance, ...next } = result.state;
  const entry = { ...result.entry, model };
  return {
    state: {
      ...next,
      balances: { ...balances, [model]: balance },
      entries: [entry, ...wallet.entries],
    },
    entry,
  };
}

// The host must verify the signature before calling this pure operation.
export function creditWallet(wallet, receipt, placement, options) {
  return updateModel(wallet, placement.model, (ledger) =>
    creditReceipt(ledger, receipt, placement, options),
  );
}

export function spendWallet(wallet, model, cost, label, at = Date.now()) {
  return updateModel(wallet, model, (ledger) =>
    spendCredits(ledger, cost, label, at),
  );
}
