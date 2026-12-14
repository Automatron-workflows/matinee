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

const partner = new URLSearchParams(location.search).has("partner");
const START_BALANCE = partner ? 0 : 10;
document.body.classList.toggle("partner", partner);
const MESSAGE_COST = 10;
const MAX_ADS = 3;

const MODEL = "Sage Mini";
const AD = { ...stillAd, model: MODEL };

const FILM = {
  src: "assets/still-matinee.mp4",
  poster: "assets/still-matinee.jpg",
};

const CREATIVES = {
  logo: `<div class="mt-creative mt-creative-logo" role="img" aria-label="Still brand mark">
  <span class="mt-creative-mark">still</span>
  <span class="mt-creative-copy">A quieter way to start.</span>
</div>`,
  image: `<div class="mt-creative mt-creative-image" role="img" aria-label="Still campaign frame"></div>`,
  text: `<div class="mt-creative mt-creative-text">
  <span class="mt-creative-sponsor">Still</span>
  <span class="mt-creative-copy">A quieter way to start.</span>

</div>`,
};

const COPY = {
  earn: "Earn 40 credits",
  restore: "Show sponsored placement",
  replies: {
    cost: "10 credits per reply. A film earns 40.",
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
let trace = [];
let receipt = null;
let replayNote = "";
let busy = false;
let generation = 0;
let copied = false;
let copyTimer;
let traceId = 0;
let messageId = 0;
let startedAtEpoch = Date.now();
let startedAtMono = performance.now();
let milestone = -1;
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
  el.thread.textContent = "";
  for (const message of messages) {
    if (message.role === "system") {
      const row = document.createElement("div");
      row.className = "mt-system";
      row.dataset.tone = message.tone ?? "credit";
      row.textContent = message.body;
      if (message.filmReceipt) {
        row.classList.add("mt-grant");
        const report = document.createElement("button");
        report.type = "button";
        report.setAttribute("aria-haspopup", "dialog");
        report.textContent = "View sponsor report";
        report.onclick = () => {
          if (el.player.status === "playing") el.player.pause("user");
          showSponsorReport(message.filmReceipt);
        };
        row.append(report);
      } else {
        row.setAttribute("aria-label", message.body);
        row.title = message.body;
      }
      el.thread.append(row);
      continue;
    }
    el.thread.append(createMessageRow(message));
  }
  if (scroll) scrollChat();
}

function updateSend() {
  const locked = modelBalance(ledger, MODEL) < MESSAGE_COST;
  const canEarn = remainingAds(ledger, MAX_ADS) > 0;
  let label = "Send";
  if (locked) {
    label = el.placement.hidden ? COPY.restore : COPY.earn;
    if (!canEarn) label = "Session limit reached";
  }
  el.send.setAttribute("aria-label", label);
  el.send.setAttribute("title", label);
  el.send.disabled =
    (!locked && !el.message.value.trim()) || (locked && !canEarn);
}

function renderBalance() {
  const balance = modelBalance(ledger, MODEL);
  const locked = balance < MESSAGE_COST;
  const left = remainingAds(ledger, MAX_ADS);
  el.player.disabled = left === 0;
  el.balance.textContent = formatCredits(balance);
  el.credits.setAttribute(
    "aria-label",
    `${MODEL} · ${balance} credits. View credit activity`,
  );
  el.restart.hidden = !(locked && left === 0);
  el.send.hidden = !el.restart.hidden;
  $("#remaining").textContent =
    `${left} of ${MAX_ADS} sponsored watches remaining this session.`;
  el.message.placeholder = "Message Sage · 10 credits";
  if (locked) {
    el.message.placeholder = el.placement.hidden
      ? COPY.restore
      : "Watch to earn 40 credits";
    if (partner && !el.placement.hidden)
      el.message.placeholder = "10 credits needed for a reply";
    if (!left) el.message.placeholder = "Session limit reached";
  }
  el.message.disabled = locked;
  el.send.classList.toggle("is-earn", locked && left > 0);
  updateSend();
  if ($("#credits-dialog").open) renderCredits();
}

function renderCredits() {
  const balance = modelBalance(ledger, MODEL);
  const replies = Math.floor(balance / MESSAGE_COST);
  const total = (kind) =>
    ledger.entries
      .filter((entry) => entry.model === MODEL && entry.kind === kind)
      .reduce((sum, entry) => sum + entry.amount, 0);
  const earned = total("grant");
  const spent = total("spend");
  $("#wallet-total").textContent = formatCredits(balance);
  $("#wallet-replies").textContent =
    `${replies} ${replies === 1 ? "reply" : "replies"} available · ${MESSAGE_COST} credits each`;
  $("#wallet-start").textContent = formatCredits(START_BALANCE);
  $("#wallet-earned").textContent = earned ? `+${formatCredits(earned)}` : "0";
  $("#wallet-spent").textContent = spent ? `−${formatCredits(-spent)}` : "0";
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
}

function renderChrome() {
  renderBalance();
  renderTrace();
  renderReceipt();
}

function setFormat(next) {
  if (!CREATIVES[next] && next !== "film") return;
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
  }
  for (const button of el.adTools.querySelectorAll("[data-format]"))
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.format === format),
    );
  addTrace("format:changed", format);
}

function setDismissed(dismissed) {
  el.toolbar.hidden = dismissed;
  el.placement.hidden = dismissed;
  el.restore.hidden = !dismissed;
}

function restorePlacement() {
  setDismissed(false);
  renderBalance();
  addTrace("placement:restored", format);
  el.placement.focus({ preventScroll: true });
  el.placement.scrollIntoView({ block: "center", behavior: "instant" });
}

el.dismiss.addEventListener("click", () => {
  if (el.player.status === "playing") el.player.pause("user");
  // A completed claim may still be awaiting verification.
  if (el.player.status !== "completed") el.player.reset();
  setDismissed(true);
  renderBalance();
  addTrace("placement:dismissed", format);
  el.announcer.textContent = "Sponsored placement dismissed.";
  el.restore.focus();
});
el.restore.addEventListener("click", restorePlacement);

function startPlayer(source) {
  if (remainingAds(ledger, MAX_ADS) === 0) return;
  if (el.placement.hidden) return restorePlacement();
  addTrace("player:start", source);
  el.player.scrollIntoView({ block: "center", behavior: "instant" });
  el.player.start();
}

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
    renderThread({ scroll: true });
    renderChrome();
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
    addTrace(
      "ledger:credited",
      `+${nextReceipt.reward} · ${nextReceipt.receiptId}`,
    );
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      el.balance.parentElement.animate(
        [
          { backgroundColor: "#d5e8d5", transform: "scale(1.04)" },
          { transform: "scale(1)" },
        ],
        { duration: 650, easing: "ease-out" },
      );
    const filmReceipt = partner && format === "film" ? nextReceipt : null;
    const resultText = filmReceipt
      ? "+" +
        nextReceipt.reward +
        " credits · " +
        nextReceipt.reward / MESSAGE_COST +
        " replies"
      : COPY.credited;
    el.announcer.textContent = filmReceipt
      ? COPY.credited + " Four replies added."
      : COPY.credited;
    appendMessage("system", resultText, { tone: "credit", filmReceipt });
    if (remainingAds(ledger, MAX_ADS) === 0) {
      addTrace("session:cap", `${MAX_ADS} of ${MAX_ADS}`);
      appendMessage("system", COPY.cap);
    }
    renderThread({ scroll: true });
    renderChrome();
  } catch (error) {
    if (generation !== current || claim !== el.player.claim) return;
    const code = error?.code ? String(error.code) : "claim_invalid";
    ledger = rejectReceipt(ledger, error);
    addTrace("ledger:rejected", code);
    const message = `Receipt rejected. ${code}. The balance did not move.`;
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
    replayNote = "Credited twice. This is a failure.";
    el.replayNote.dataset.state = "error";
    el.replayNote.textContent = replayNote;
    addTrace("replay:accepted", "duplicate credited");
    renderChrome();
  } catch (error) {
    const code = error?.code ? String(error.code) : "receipt_used";
    ledger = rejectReceipt(ledger, error);
    replayNote = `Rejected · ${code}. The balance did not move.`;
    el.replayNote.dataset.state = "error";
    el.replayNote.textContent = replayNote;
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
  busy = false;
  ledger = createWallet({ [MODEL]: START_BALANCE });
  messages = [];
  trace = [];
  traceId = 0;
  receipt = null;
  replayNote = "The ledger must refuse a replayed receipt.";
  copied = false;
  startedAtEpoch = Date.now();
  startedAtMono = performance.now();
  milestone = -1;
  el.message.value = "";
  el.announcer.textContent = "";
  setDismissed(false);
  if (format === "film") el.player.reset();
  else setFormat("film");
  el.replayNote.dataset.state = "idle";
  el.replayNote.textContent = replayNote;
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
  if (modelBalance(ledger, MODEL) < MESSAGE_COST) {
    startPlayer("composer");
    return;
  }
  send(el.message.value);
});

el.message.addEventListener("input", updateSend);
el.replay.addEventListener("click", replayReceipt);
el.reset.addEventListener("click", reset);
el.credits.addEventListener("click", () => {
  renderCredits();
  openDialog($("#credits-dialog"));
});
el.restart.addEventListener("click", () => {
  reset();
  (partner ? el.placement : el.message).focus({ preventScroll: true });
  el.announcer.textContent = `New session. ${START_BALANCE} ${MODEL} credits available.`;
});
el.copy.addEventListener("click", copyReceipt);
el.how.addEventListener("click", () => openDialog(el.howDialog));
el.developer.addEventListener("click", () => openDialog(el.developerDialog));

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

for (const button of el.adTools.querySelectorAll("[data-format]")) {
  button.addEventListener("click", () => setFormat(button.dataset.format));
}

el.player.addEventListener("matinee:started", (event) => {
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
  addTrace(
    "matinee:completed",
    `${event.detail.claim.elapsedMs}ms · nonce ${event.detail.claim.nonce.slice(0, 8)}`,
  );
  void onClaim(event.detail.claim);
});
el.player.addEventListener("matinee:reset", () => {
  addTrace("matinee:reset", "film returned to start");
});

el.player.setAttribute("reward-detail", `${AD.reward / MESSAGE_COST} replies`);
addTrace("component:mounted", `${START_BALANCE} credits · ${MAX_ADS} watches`);
renderThread();
renderChrome();
