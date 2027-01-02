import { rewrites } from "./examples/rewrites.mjs";
import { stillAd } from "./examples/still-ad.mjs";
import { showSponsorReport } from "./sponsor.mjs";
import { registerMatinee } from "./src/element.mjs";
import {
  assertValidClaim,
  createWallet,
  modelBalance,
  creditWallet,
  spendWallet,
  formatCredits,
  rejectReceipt,
  remainingAds,
} from "./src/protocol.mjs";
import {
  DEMO_ISSUER_SECRET,
  issueReceipt,
  verifyReceipt,
} from "./src/issuer.mjs";

registerMatinee();

const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const params = new URLSearchParams(location.search);
const partner = params.has("partner");
const writing = partner && params.get("task") === "rewrite";
const INITIAL_OFFER =
  !partner && params.get("placement") === "limit" ? "waiting" : "visible";
const START_BALANCE = partner ? 0 : 10;
document.body.classList.toggle("partner", partner);
const MESSAGE_COST = 10;
const MAX_ADS = writing ? 1 : 3;
const actions = writing ? "rewrites" : "replies";

const MODEL = "Sage Mini";
const AD = { ...stillAd, model: MODEL };

const FILM = {
  src: "assets/still-matinee.mp4",
  poster: "assets/still-matinee.jpg",
};

const CREATIVES = {
  logo: `<div class="mt-creative mt-creative-logo" role="img" aria-label="Still wordmark with a golden sun above the i">
    <svg class="mt-still-mark" viewBox="0 0 174 100" fill="currentColor" aria-hidden="true">
      <path d="M37 39l1 14h-3c-2-9-6-13-15-13-6 0-10 4-10 9 0 13 31 11 31 30 0 10-9 17-22 17-6 0-12-1-17-4L1 76h3c2 11 8 16 16 16 7 0 11-4 11-10 0-13-30-10-30-30 0-9 8-16 20-16 6 0 11 1 16 3Z"/>
      <path d="M43 40c8-2 14-9 17-20h3v18h16l-1 5H63v35q0 17 16 9l2 3c-13 11-30 7-30-9V43h-8Z"/>
      <path d="M82 41l19-5v48q0 7 9 7v3H80v-3q9 0 9-7V52q0-8-7-8ZM112 9l20-6v81q0 7 9 7v3h-30v-3q9 0 9-7V20q0-8-8-8ZM144 9l20-6v81q0 7 9 7v3h-30v-3q9 0 9-7V20q0-8-8-8Z"/>
      <circle cx="95" cy="17" r="7.5" fill="#ffda91"/>
    </svg>
  </div>`,
  image: `<div class="mt-creative mt-creative-image">
    <span role="status">Loading image…</span>
    <img hidden src="assets/still-morning.jpg" alt="A woman at her desk in the morning light." />
  </div>`,
  text: `<div class="mt-creative mt-creative-text">
    <span class="mt-line">A <em>quieter</em> <span>way to start.</span></span>
  </div>`,
};

const COPY = {
  replies: {
    cost: "10 credits per reply. A full watch earns 40.",
    why: "A sponsor covers the model. You watch. The ledger moves.",
    verify: "The claim is checked. The receipt is single use.",
    fallback: "This demo answers from a script.",
  },
  credited: "Receipt verified. +40 Sage Mini credits.",
  cap: "Session limit reached.",
};

const $ = (selector) => document.querySelector(selector);

const el = {
  messages: $("#messages"),
  earlier: $("#earlier"),
  thread: $("#thread"),
  announcer: $("#announcer"),
  composer: $("#composer"),
  message: $("#message"),
  send: $("#send"),
  balance: $("#balance"),
  credits: $("#credits"),
  restart: $("#restart"),
  player: $("#player"),
  placement: $(".mt-ad"),
  toolbar: $(".mt-toolbar"),
  dismiss: $("#dismiss"),
  discard: $("#discard"),
  recovery: $("#recovery"),
  placementState: $("#placement-state"),
  restore: $("#restore"),
  trace: $("#trace"),
  receipt: $("#receipt"),
  replay: $("#replay"),
  reset: $("#reset"),
  copy: $("#copy"),
  replayNote: $("#replay-note"),
  how: $("#how"),
  developer: $("#developer"),
  howDialog: $("#how-dialog"),
  developerDialog: $("#developer-dialog"),
  adTools: $(".mt-ad-tools"),
};

let ledger = createWallet({ [MODEL]: START_BALANCE });
let messages = [];
let placementIndex = 0;
let offer = INITIAL_OFFER;
let inView = true;
let trace = [];
let receipt = null;
let busy = false;
let generation = 0;
let copied = false;
let copyTimer;
let traceId = 0;
let messageId = 0;
let startedAtEpoch = Date.now();
let startedAtMono = performance.now();
let milestone = -1;
const requestedFormat = params.get("format");
const initialFormat = !partner && Object.hasOwn(CREATIVES, requestedFormat)
  ? requestedFormat
  : "film";
let format = "film";

const formatOffset = (value) => `+${(Math.max(0, value) / 1000).toFixed(1)}s`;

const replyFor = (text) => {
  const value = text.toLowerCase();
  if (
    value.includes("cost") ||
    value.includes("credit") ||
    value.includes("price")
  )
    return COPY.replies.cost;
  if (
    value.includes("why") ||
    value.includes("business") ||
    value.includes("app")
  )
    return COPY.replies.why;
  if (
    value.includes("verify") ||
    value.includes("proof") ||
    value.includes("watch") ||
    value.includes("receipt") ||
    value.includes("film")
  )
    return COPY.replies.verify;
  return COPY.replies.fallback;
};

function addTrace(type, detail) {
  trace.unshift({
    id: (traceId += 1),
    offset: performance.now() - startedAtMono,
    type,
    detail,
  });
  trace = trace.slice(0, 14);
  renderTrace();
}

function appendMessage(role, body, options = {}) {
  messages.push({ role, body, id: (messageId += 1), ...options });
}

function scrollChat() {
  const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
  requestAnimationFrame(() => {
    el.messages.scrollTo({ top: el.messages.scrollHeight, behavior });
  });
}

function createMessageRow(message) {
  const row = document.createElement("div");
  row.className = `mt-msg mt-msg-${message.role}`;
  if (message.tone) row.dataset.tone = message.tone;
  if (message.role === "assistant") {
    const avatar = document.createElement("span");
    avatar.className = "mt-avatar";
    avatar.setAttribute("aria-hidden", "true");
    row.append(avatar);
  }
  const body = document.createElement("div");
  body.className = "mt-msg-body";
  const text = document.createElement("p");
  text.className = "mt-sr-only";
  text.textContent = message.body;
  body.append(text);
  const bars = message.role === "user" ? 1 : 2;
  for (let index = 0; index < bars; index += 1) {
    const bar = document.createElement("span");
    bar.className = `mt-bar ${index === 0 ? "w-70" : "w-40"}`;
    bar.setAttribute("aria-hidden", "true");
    body.append(bar);
  }
  row.append(body);
  return row;
}

function renderThread({ scroll = false } = {}) {
  el.earlier.textContent = "";
  el.thread.textContent = "";
  for (const [index, message] of messages.entries()) {
    const target = index < placementIndex ? el.earlier : el.thread;
    if (message.role === "system") {
      const row = document.createElement("div");
      row.className = "mt-system";
      row.dataset.tone = message.tone ?? "credit";
      row.textContent = message.body;
      if (message.filmReceipt) {
        row.classList.add("mt-grant");
        const grant = document.createElement("span");
        grant.textContent = writing && finished.size ? AD.sponsor : message.body;
        const report = document.createElement("button");
        report.type = "button";
        report.setAttribute("aria-haspopup", "dialog");
        report.textContent = "View sponsor report";
        report.onclick = () => {
          if (el.player.status === "playing") el.player.pause("user");
          showSponsorReport(message.filmReceipt, modelBalance(ledger, MODEL));
        };
        row.replaceChildren(grant, report);
      } else {
        row.setAttribute("aria-label", message.tone === "credit" ? COPY.credited : message.body);
      }
      target.append(row);
      continue;
    }
    target.append(createMessageRow(message));
  }
  if (scroll) scrollChat();
}

// The writing walkthrough spends the host wallet. Revisiting a finished
// example is free. The sample text never enters the receipt or the invoice.
const finished = new Set();
const example = $("#example");
const rewrite = $("#rewrite");
const wordCount = (line) => line.trim().split(/\s+/).length + " words";
const useUnit = (count) =>
  count === 1 ? (writing ? "rewrite" : "reply") : actions;
const availableUses = (balance) => {
  const count = Math.floor(balance / MESSAGE_COST);
  return `${count} ${useUnit(count)}`;
};

let editCopyTimer;
function clearEditCopy() {
  clearTimeout(editCopyTimer);
  $("#copy-edit span").textContent = "Copy";
  $("#copy-help").hidden = true;
}

async function copyEdit() {
  const result = $("#after");
  const line = result.textContent;
  if (!line) return;
  clearEditCopy();
  try {
    await navigator.clipboard.writeText(line);
    if (line !== result.textContent) return;
    $("#copy-edit span").textContent = "Copied";
    el.announcer.textContent = "Rewrite copied.";
    editCopyTimer = setTimeout(clearEditCopy, 1800);
  } catch {
    if (line !== result.textContent) return;
    window.getSelection()?.selectAllChildren(result);
    $("#copy-help").textContent = "Copy unavailable. Use Copy on the selected text.";
    $("#copy-help").hidden = false;
  }
}

function renderWriting(balance) {
  const index = example.selectedIndex;
  const done = finished.has(index);
  const allDone = finished.size === rewrites.length;
  const locked = !done && balance < MESSAGE_COST;
  const { before, after } = rewrites[index];
  if ($("#before").textContent !== before || !done) clearEditCopy();
  $("#before").textContent = before;
  $("#before-count").textContent = wordCount(before);
  $("#result").hidden = !done;
  $("#after").textContent = done ? after : "";
  $("#after-count").textContent = done ? wordCount(after) : "";
  $("#rewrite-price").textContent = allDone
    ? "All four rewrites complete"
    : locked
      ? `${MESSAGE_COST} credits needed`
      : `${availableUses(balance)} left · ${MESSAGE_COST} credits each`;
  rewrite.disabled = locked;
  rewrite.textContent = allDone
    ? "Start over"
    : done
      ? "Next example"
      : "Rewrite";
}

if (writing) {
  document.body.classList.add("writing");
  document.querySelectorAll("#log > .mt-msg").forEach((row) => row.remove());
  $(".mt-composer-row").hidden = true;
  $("#writing").hidden = $("#rewrite-bar").hidden = false;
  $("#log").setAttribute("aria-label", "Writing demo");
  el.adTools.hidden = true;
  $("#wallet-label").textContent = "Rewrites";
  $("#snippet-cap").textContent = MAX_ADS;
  $("#exchange").textContent =
    "Watch for 8 seconds to earn 40 Sage Mini credits. Each rewrite costs 10.";
  for (const item of rewrites) {
    example.add(new Option(item.name));
  }
  $("#copy-edit").onclick = copyEdit;
  example.onchange = () => renderWriting(modelBalance(ledger, MODEL));
  rewrite.onclick = () => {
    const index = example.selectedIndex;
    if (finished.size === rewrites.length) {
      reset();
      example.focus();
      return;
    }
    if (finished.has(index)) {
      example.selectedIndex = rewrites.findIndex((_, i) => !finished.has(i));
      renderWriting(modelBalance(ledger, MODEL));
      el.announcer.textContent = $("#before").textContent;
      return;
    }
    if (modelBalance(ledger, MODEL) < MESSAGE_COST) return;
    ledger = spendWallet(ledger, MODEL, MESSAGE_COST, "Rewrite").state;
    addTrace("ledger:spent", `-${MESSAGE_COST} · rewrite`);
    finished.add(index);
    // After spending, keep the sponsor report beside the draft.
    if (finished.size === 1) renderThread();
    renderBalance();
    el.messages.scrollTop = 0;
    el.announcer.textContent = `${rewrites[index].after} ${el.balance.textContent} credits left.`;
  };
}

function updateSend() {
  el.send.disabled = el.message.disabled || !el.message.value.trim();
}

function renderBalance() {
  const balance = modelBalance(ledger, MODEL);
  const locked = balance < MESSAGE_COST;
  const left = remainingAds(ledger, MAX_ADS);
  el.player.disabled = left === 0;
  el.balance.textContent = formatCredits(balance);
  $("#developer-balance").textContent = `${MODEL} · ${el.balance.textContent} credits`;
  const uses = partner && !writing && !locked ? availableUses(balance) : "";
  $("#available").hidden = !uses;
  $("#available").textContent = uses;
  el.credits.setAttribute(
    "aria-label",
    `${MODEL} · ${balance} credits. ${uses ? uses + " available. " : ""}View credit activity`,
  );
  el.restart.hidden = !(locked && left === 0);
  el.send.hidden = locked;
  $("#price").hidden = locked;
  $("#remaining").textContent =
    `${left} of ${MAX_ADS} sponsored watches remaining this session.`;
  el.message.placeholder = "Message";
  if (locked)
    el.message.placeholder = left
      ? `${MESSAGE_COST} credits needed for a reply`
      : "Session limit reached";
  el.message.disabled = locked;
  el.message.parentElement.dataset.lock = locked ? el.message.placeholder : "";
  el.message.setAttribute("aria-label", locked
    ? "Message Sage. " + el.message.placeholder
    : "Message Sage");
  if (locked) el.message.removeAttribute("aria-describedby");
  else el.message.setAttribute("aria-describedby", "price");
  el.toolbar.hidden = el.placement.hidden = offer !== "visible";
  if (writing) {
    $("#remaining").textContent = left
      ? "One sponsored film available."
      : "Sponsored film completed.";
    renderWriting(balance);
  }
  renderRecovery();
  updateSend();
  if ($("#credits-dialog").open) renderCredits();
}

function signedCredits(amount) {
  const sign = amount < 0 ? "−" : amount > 0 ? "+" : "";
  return sign + formatCredits(Math.abs(amount));
}

function renderCredits() {
  const balance = modelBalance(ledger, MODEL);
  const count = Math.floor(balance / MESSAGE_COST);
  // Only successful movements in this model belong on the statement.
  // Build the history in posting order and never render message labels.
  const entries = ledger.entries.filter(
    (entry) => entry.model === MODEL && entry.amount !== 0,
  );
  const history = $("#wallet-entries");
  history.replaceChildren();
  let running = START_BALANCE;
  let earned = 0;
  let spent = 0;
  for (const { kind, amount } of entries.reverse()) {
    const grant = kind === "grant";
    if (grant) earned += amount;
    else spent += amount;
    running += amount;
    const row = history.insertRow();
    row.insertCell().textContent = grant
      ? `Sponsored · ${AD.sponsor}`
      : writing
        ? "Rewrite"
        : "Reply";
    row.insertCell().textContent = signedCredits(amount);
    row.insertCell().textContent = formatCredits(running);
  }
  $(".mt-statement").hidden = entries.length === 0;
  $("#wallet-watches").parentElement.hidden = earned === 0;
  $("#wallet-uses").parentElement.hidden = spent === 0;
  $("#wallet-history").hidden = entries.length === 0;
  $("#wallet-total").textContent = formatCredits(balance);
  $("#wallet-count").textContent = count;
  $("#wallet-unit").textContent = useUnit(count);
  $("#wallet-start").textContent = formatCredits(START_BALANCE);
  $("#wallet-watches").textContent = `${earned / AD.reward} × ${AD.reward}`;
  $("#wallet-uses").textContent = `${-spent / MESSAGE_COST} × ${MESSAGE_COST}`;
  $("#wallet-earned").textContent = signedCredits(earned);
  $("#wallet-spent").textContent = signedCredits(spent);
  $("#wallet-remaining").textContent = $("#remaining").textContent;
}

function renderTrace() {
  el.trace.textContent = "";
  if (trace.length === 0) {
    const empty = document.createElement("li");
    empty.className = "mt-empty";
    empty.textContent = "The trace starts when the player mounts.";
    el.trace.append(empty);
    return;
  }
  for (const entry of trace) {
    const row = document.createElement("li");
    const time = document.createElement("span");
    time.className = "mt-trace-time";
    time.textContent = formatOffset(entry.offset);
    const type = document.createElement("span");
    type.className = "mt-trace-type";
    type.textContent = entry.type;
    row.append(time, type);
    if (entry.detail) {
      const detail = document.createElement("span");
      detail.className = "mt-trace-detail";
      detail.textContent = entry.detail;
      row.append(detail);
    }
    el.trace.append(row);
  }
}

function renderReceipt() {
  el.receipt.textContent = receipt
    ? JSON.stringify(receipt, null, 2)
    : "Complete a watch to inspect its receipt.";
  el.copy.textContent = copied ? "Copied" : "Copy";
  el.copy.disabled = !receipt;
  el.replay.disabled = !receipt;
  el.receipt.tabIndex = receipt ? 0 : -1;
}

function showReceiptStatus(state, message) {
  el.replayNote.dataset.state = state;
  el.replayNote.textContent = message;
}

function renderChrome() {
  renderBalance();
  renderTrace();
  renderReceipt();
}

function setFormat(next) {
  if (next !== "film" && !Object.hasOwn(CREATIVES, next)) return;
  if (busy || next === format) return;
  el.player.reset();
  $("#transcript").hidden = next !== "film";
  format = next;
  el.player.dataset.format = format;
  for (const child of [...el.player.children]) child.remove();
  if (format === "film") {
    el.player.setAttribute("src", FILM.src);
    el.player.setAttribute("poster", FILM.poster);
  } else {
    el.player.innerHTML = CREATIVES[format];
    el.player.removeAttribute("src");
    el.player.removeAttribute("poster");
    if (format === "image") {
      const photo = el.player.querySelector("img");
      const status = el.player.querySelector('[role="status"]');
      photo.decode().then(() => {
        status.remove();
        photo.hidden = false;
      }, () => {
        status.textContent = "Image unavailable. Choose another format.";
      });
    }
  }
  $("#format").value = format;
  addTrace("format:changed", format);
}

function renderRecovery() {
  const dismissed = offer === "dismissed";
  const offscreen = offer === "visible" && !inView && el.message.disabled;
  if ((!dismissed && !offscreen) || el.player.disabled) {
    el.recovery.hidden = true;
    return;
  }
  if (el.recovery.hidden) {
    // Keep the latest answer in view when the shortcut takes up space.
    const { scrollHeight, scrollTop, clientHeight } = el.messages;
    el.recovery.hidden = false;
    if (scrollHeight - scrollTop - clientHeight < 2)
      el.messages.scrollTop = scrollHeight;
  }
  if (!dismissed) el.placementState.textContent = `Sponsored · ${AD.sponsor}`;
  el.restore.querySelector("span").textContent =
    dismissed || el.player.status === "completed"
      ? "Show offer"
      : "Back to offer";
}

// A long conversation can push the only play control out of reach.
// Check the center button within the chat independently of the watch clock.
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      inView = entries.at(-1).intersectionRatio >= 0.6;
      renderRecovery();
      if (!el.recovery.hidden && document.activeElement === el.placement)
        el.restore.focus({ preventScroll: true });
    },
    { root: el.messages, threshold: 0.6 },
  );
  observer.observe(el.placement);
}

function showOffer() {
  const restored = offer === "dismissed";
  offer = "visible";
  inView = true;
  // Keep the last frame beside its receipt. A fresh offer follows the latest turn.
  if (el.player.status !== "completed") placementIndex = messages.length;
  renderThread();
  renderBalance();
  addTrace(restored ? "placement:restored" : "placement:shown", format);
}

function updateDismiss() {
  const unfinished = ["playing", "paused"].includes(el.player.status);
  const label = unfinished
    ? "Dismiss and clear watch progress"
    : "Dismiss sponsored placement";
  el.discard.hidden = !unfinished;
  for (const option of $("#format").options) {
    const name = option.value[0].toUpperCase() + option.value.slice(1);
    option.textContent = unfinished && option.value !== format
      ? name + " · clears watch progress"
      : name;
  }
  el.dismiss.title = label;
  el.dismiss.setAttribute("aria-label", label);
}

el.dismiss.addEventListener("click", () => {
  if (el.player.status === "playing") el.player.pause("user");
  const unfinished = el.player.status === "paused";
  // A completed claim may still be awaiting verification.
  if (el.player.status !== "completed") el.player.reset();
  offer = "dismissed";
  el.placementState.textContent = unfinished
    ? "Watch progress cleared"
    : "Sponsored offer hidden";
  renderBalance();
  addTrace("placement:dismissed", format);
  el.announcer.textContent = el.placementState.textContent + ".";
  if (!el.recovery.hidden) el.restore.focus();
  else if (writing) rewrite.focus();
  else (el.message.disabled ? el.restart : el.message).focus();
});
el.restore.addEventListener("click", () => {
  if (el.player.status === "completed" && el.message.disabled && !busy) {
    // The previous grant stays in the conversation. Show the next price and
    // reward before the person decides whether to watch again.
    el.player.reset();
    showOffer();
  } else if (offer === "dismissed") showOffer();
  el.placement.focus({ preventScroll: true });
  el.placement.scrollIntoView({ block: "center", behavior: "instant" });
});

function send(value) {
  const text = value.trim();
  if (!text) return;
  try {
    const result = spendWallet(
      ledger,
      MODEL,
      MESSAGE_COST,
      `Reply · ${text.slice(0, 48)}`,
    );
    ledger = result.state;
    addTrace("ledger:spent", `-${MESSAGE_COST} · reply`);
    appendMessage("user", text);
    const reply = replyFor(text);
    appendMessage("assistant", reply);
    el.announcer.textContent = reply;
    el.message.value = "";
    if (offer === "waiting" && modelBalance(ledger, MODEL) < MESSAGE_COST) {
      showOffer();
      el.announcer.textContent +=
        " Sponsored offer available. Playback is optional.";
    } else {
      renderThread();
      renderBalance();
    }
    scrollChat();
    if (el.message.disabled) {
      const target = !el.restart.hidden
        ? el.restart
        : !el.recovery.hidden
          ? el.restore
          : el.placement;
      target.focus({ preventScroll: true });
    }
  } catch (error) {
    addTrace("ledger:spend:rejected", error?.code ?? "unknown");
  }
}

async function onClaim(claim) {
  if (busy || claim !== el.player.claim || el.player.status !== "completed")
    return;
  const current = generation;
  busy = true;
  addTrace("claim:received", `${claim.adId} · ${claim.elapsedMs}ms`);
  try {
    assertValidClaim(claim, AD);
    const nextReceipt = await issueReceipt(claim, DEMO_ISSUER_SECRET);
    if (generation !== current || claim !== el.player.claim) return;
    addTrace("receipt:issued", nextReceipt.receiptId);
    await verifyReceipt(nextReceipt, DEMO_ISSUER_SECRET);
    if (generation !== current || claim !== el.player.claim) return;
    addTrace("receipt:verified", "signature valid");
    const result = creditWallet(ledger, nextReceipt, AD, { maxAds: MAX_ADS });
    ledger = result.state;
    receipt = nextReceipt;
    showReceiptStatus("verified", `Verified · ${AD.sponsor} · +${receipt.reward} credits`);
    addTrace(
      "ledger:credited",
      `+${nextReceipt.reward} · ${nextReceipt.receiptId}`,
    );
    // The writer returns to the draft only after the grant is verified.
    const playerFocused = document.activeElement === el.player;
    if (writing) offer = "finished";
    const filmReceipt = partner && format === "film" ? nextReceipt : null;
    const resultText = filmReceipt
      ? `+${nextReceipt.reward} credits earned`
      : `+${nextReceipt.reward} ${MODEL} credits`;
    el.announcer.textContent = filmReceipt
      ? COPY.credited + ` Four ${actions} added.`
      : COPY.credited;
    appendMessage("system", resultText, { tone: "credit", filmReceipt });
    if (!writing && remainingAds(ledger, MAX_ADS) === 0) {
      addTrace("session:cap", `${MAX_ADS} of ${MAX_ADS}`);
      appendMessage("system", COPY.cap);
    }
    renderThread({ scroll: !writing });
    renderChrome();
    if (writing) el.messages.scrollTop = 0;
    if (writing && motion.matches) {
      // Move the scroll container with its content so no line clips on entry.
      el.messages.animate(
        [{ transform: "translateY(-16px)", opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)" },
      );
    }
    if (playerFocused && !document.querySelector("dialog[open]")) {
      (writing ? rewrite : el.message).focus({ preventScroll: true });
    }
  } catch (error) {
    if (generation !== current || claim !== el.player.claim) return;
    const code = error?.code ? String(error.code) : "claim_invalid";
    ledger = rejectReceipt(ledger, error);
    addTrace("ledger:rejected", code);
    const message = `Receipt rejected. ${code}. The balance did not move.`;
    showReceiptStatus("error", message);
    el.announcer.textContent = message;
    appendMessage("system", message, { tone: "reject" });
    renderThread({ scroll: true });
    renderChrome();
  } finally {
    if (current === generation) busy = false;
  }
}

function replayReceipt() {
  if (!receipt) return;
  addTrace("replay:attempt", receipt.receiptId);
  try {
    const result = creditWallet(ledger, receipt, AD, { maxAds: MAX_ADS });
    ledger = result.state;
    showReceiptStatus("error", "Credited twice. This is a failure.");
    addTrace("replay:accepted", "duplicate credited");
    renderChrome();
  } catch (error) {
    const code = error?.code ? String(error.code) : "receipt_used";
    ledger = rejectReceipt(ledger, error);
    showReceiptStatus("rejected", `Replay rejected · ${code}. Balance unchanged.`);
    addTrace("replay:rejected", code);
    const message = `Replay rejected. ${code}. The balance did not move.`;
    el.announcer.textContent = message;
    appendMessage("system", message, { tone: "reject" });
    renderThread({ scroll: true });
    renderChrome();
  }
}

function reset() {
  generation += 1;
  if (writing) {
    finished.clear();
    example.selectedIndex = 0;
  }
  busy = false;
  ledger = createWallet({ [MODEL]: START_BALANCE });
  messages = [];
  trace = [];
  traceId = 0;
  receipt = null;
  copied = false;
  startedAtEpoch = Date.now();
  startedAtMono = performance.now();
  milestone = -1;
  el.message.value = "";
  el.announcer.textContent = "";
  offer = INITIAL_OFFER;
  placementIndex = 0;
  inView = true;
  if (format === initialFormat) el.player.reset();
  else setFormat(initialFormat);
  showReceiptStatus("idle", "Session reset. Complete a watch to test receipt replay.");
  addTrace("demo:reset", "balance restored");
  renderThread();
  renderChrome();
  el.messages.scrollTop = 0;
}

async function copyReceipt() {
  if (!receipt) return;
  try {
    await navigator.clipboard.writeText(JSON.stringify(receipt, null, 2));
    copied = true;
    markCopied();
    renderReceipt();
  } catch {
    copied = false;
    el.copy.textContent = "Copy failed";
    markCopied();
  }
}

function markCopied() {
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    copied = false;
    renderReceipt();
  }, 1600);
}

function openDialog(dialog) {
  if (el.player.status === "playing") el.player.pause("user");
  dialog.showModal();
}

el.composer.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!writing && !el.message.disabled) send(el.message.value);
});

el.message.addEventListener("input", updateSend);
el.replay.addEventListener("click", replayReceipt);
el.reset.addEventListener("click", reset);
el.credits.addEventListener("click", () => {
  $("#wallet-history").open = false;
  renderCredits();
  openDialog($("#credits-dialog"));
  $("#credits-dialog").scrollTop = 0;
});
$("#wallet-history").addEventListener("toggle", ({ currentTarget }) => {
  if (currentTarget.open)
    currentTarget.scrollIntoView({ block: "nearest", behavior: "instant" });
});
el.restart.addEventListener("click", () => {
  reset();
  (partner ? el.placement : el.message).focus({ preventScroll: true });
  el.announcer.textContent = `New session. ${START_BALANCE} ${MODEL} credits available.`;
});
el.copy.addEventListener("click", copyReceipt);
el.how.addEventListener("click", () => openDialog(el.howDialog));
el.developer.addEventListener("click", () => {
  openDialog(el.developerDialog);
  el.developerDialog.scrollTop = 0;
  el.trace.scrollTop = 0;
});

for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog")?.close());
}
$("#film-lines").textContent = AD.transcript.join("\n");
for (const id of ["why", "transcript"]) {
  const dialog = $(`#${id}-dialog`);
  $(`#${id}`).addEventListener("click", () => openDialog(dialog));
}
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}

// Only the card dissolves. Keep the picker, conversation and focus live.
// A later choice supersedes an earlier frame capture.
let formatChange;
$("#format").addEventListener("change", ({ target }) => {
  const next = target.value;
  formatChange?.skipTransition();
  const apply = () => {
    if (target.value !== next) return;
    setFormat(next);
    target.value = format;
    updateDismiss();
  };
  if (!motion.matches || !document.startViewTransition || busy) return apply();
  if (el.player.status === "playing") el.player.pause("user");
  const transition = document.startViewTransition(apply);
  formatChange = transition;
  // Skipping a pending capture rejects ready even though the update still runs.
  transition.ready.catch((error) => {
    if (error.name !== "AbortError") throw error;
  });
  transition.finished.then(() => {
    if (formatChange === transition) formatChange = undefined;
  });
});

el.player.addEventListener("matinee:started", (event) => {
  formatChange?.skipTransition();
  updateDismiss();
  el.player.style.setProperty("--watch", `${event.detail.durationMs}ms`);
  milestone = -1;
  addTrace(
    "matinee:started",
    `${Math.round(event.detail.durationMs / 1000)}s · +${event.detail.reward}`,
  );
});
el.player.addEventListener("matinee:progress", (event) => {
  const detail = event.detail;
  const bucket = Math.floor(detail.progress * 4) * 25;
  if (bucket > 0 && bucket > milestone) {
    milestone = bucket;
    addTrace("matinee:progress", `${bucket}%`);
  }
});
el.player.addEventListener("matinee:paused", (event) => {
  addTrace("matinee:paused", event.detail.reason);
});
el.player.addEventListener("matinee:resumed", () => {
  addTrace("matinee:resumed");
});
el.player.addEventListener("matinee:completed", (event) => {
  updateDismiss();
  addTrace(
    "matinee:completed",
    `${event.detail.claim.elapsedMs}ms · nonce ${event.detail.claim.nonce.slice(0, 8)}`,
  );
  void onClaim(event.detail.claim);
});
el.player.addEventListener("matinee:reset", () => {
  updateDismiss();
  addTrace("matinee:reset", "placement returned to start");
});

el.player.setAttribute(
  "reward-detail",
  `${AD.reward / MESSAGE_COST} ${actions}`,
);
addTrace(
  "component:mounted",
  `${START_BALANCE} credits · ${MAX_ADS} ${MAX_ADS === 1 ? "watch" : "watches"}`,
);
setFormat(initialFormat);
renderThread();
renderChrome();
