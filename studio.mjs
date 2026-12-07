import { collectionPlan } from "./src/collection.mjs";
import { defineCampaign, placementFor } from "./src/campaign.mjs";
import { mountPublisher } from "./src/publisher.mjs";
import { issueReceipt, verifyReceipt } from "./src/issuer.mjs";
import { createWallet, creditWallet } from "./src/protocol.mjs";
import {
  deliveryStatement,
  compareCohorts,
  invoiceSummary,
} from "./src/pilot.mjs";
import { film, pilotCampaign } from "./examples/campaign.mjs";

const $ = (id) => document.getElementById(id);
const campaigns = new Map();
const maxAds = 3;
const model = pilotCampaign.model;
let wallet = createWallet({ [model]: 0 });
let selected;
let player;

function notice(message) {
  $("notice").textContent = message;
}

function cinema(enabled) {
  document.body.classList.toggle("cinema", enabled);
  $("cinema").setAttribute("aria-pressed", String(enabled));
  $("cinema").textContent = enabled ? "Back to studio" : "Cinema view";
  if (!enabled) window.scrollTo(0, 0);
}
$("cinema").onclick = () => {
  const enabled = !document.body.classList.contains("cinema");
  cinema(enabled);
  if (!enabled && selected.completed) $("report").focus();
};
document.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    document.body.classList.contains("cinema") &&
    !document.querySelector("dialog[open]")
  ) {
    cinema(false);
    $("cinema").focus();
  }
});
function frame(elapsed) {
  const fraction = Math.min(1, elapsed / film.durationMs);
  $("playhead").style.left = 100 * fraction + "%";
  $("counter").textContent =
    "00:" +
    String(Math.floor((fraction * film.durationMs) / 1000)).padStart(2, "0");
}
$("slot").addEventListener("matinee:progress", (event) =>
  frame(event.detail.elapsedMs),
);
function render() {
  const { terms, active, completed, receipt } = selected;
  const done = completed >= terms.goal;
  const capped = wallet.adsWatched >= maxAds;
  const status = done ? "Complete" : active ? "Active" : "Paused";
  $("title").textContent = terms.name;
  $("film-name").textContent = terms.name;
  const lastSpace = terms.name.lastIndexOf(" ");
  if (lastSpace > 0) {
    const accent = document.createElement("em");
    accent.textContent = terms.name.slice(lastSpace + 1);
    $("title").replaceChildren(terms.name.slice(0, lastSpace + 1), accent);
  }
  frame(
    player.card.status === "completed"
      ? film.durationMs
      : player.card.elapsedMs,
  );
  $("toggle").hidden = done;
  $("toggle").toggleAttribute("data-paused", !active);
  $("report").classList.toggle("primary", completed > 0);
  $("status").textContent = status;
  $("status").dataset.state = status;
  $("goal").textContent = "of " + terms.goal.toLocaleString();
  $("count").textContent = completed.toLocaleString();
  $("progress").max = terms.goal;
  $("progress").value = completed;
  $("reward").textContent = terms.reward + " credits";
  $("issued").textContent = (completed * terms.reward).toLocaleString();
  $("receipt").hidden = !receipt;
  $("report").hidden = !terms.pilot;
  $("toggle").textContent = active ? "Pause campaign" : "Activate campaign";
  $("toggle").disabled = done;
  $("session").hidden = !capped || done || !active;
  $("cover").hidden = active && (!done || player.card.status === "completed");
  $("cover").textContent = done ? "Campaign complete" : "Campaign paused";
  $("slot").inert = !active || capped || done;
  player.setEnabled(active && !done && !capped);
}

function select(id) {
  player?.destroy();
  selected = campaigns.get(id);
  $("campaign").value = id;
  const record = selected;
  const { terms } = record;
  const placement = placementFor(terms, film);
  player = mountPublisher($("slot"), {
    campaign: terms,
    creative: film,
    publisherId: pilotCampaign.publisherId,
    model,
    // Public demo issuer only. Production hosts supply their backend callback.
    async submit(claim, { signal }) {
      const receipt = await issueReceipt(claim);
      await verifyReceipt(receipt);
      signal.throwIfAborted();
      if (!record.active || record.completed >= terms.goal)
        throw new Error("Campaign unavailable. No credits issued.");
      wallet = creditWallet(wallet, receipt, placement, { maxAds }).state;
      record.completed++;
      record.receipt = receipt;
      return { ok: true, receipt };
    },
    onResult({ receipt }) {
      render();
      if (document.body.classList.contains("cinema")) {
        $("cinema").textContent = "Review delivery";
        $("cinema").focus({ preventScroll: true });
      }
      notice(`Demo receipt verified. +${receipt.reward} ${model} credits.`);
    },
    onError(error) {
      notice(error.message);
    },
  });
  render();
  notice(
    record.active
      ? "Play the film to test delivery."
      : "Activate the campaign to test delivery.",
  );
  if (record.completed === terms.goal) notice("Campaign complete.");
  else if (record.active && wallet.adsWatched >= maxAds)
    notice("Session limit reached. Start another test session to continue.");
}

function add(input, active = false) {
  const terms = defineCampaign(input);
  if (
    terms.model !== model ||
    terms.publisherId !== pilotCampaign.publisherId ||
    terms.creativeId !== film.id
  )
    throw new Error("Choose a Still campaign for Sage Mini.");
  if (campaigns.has(terms.id))
    throw new Error("That campaign is already in this session.");
  campaigns.set(terms.id, {
    terms,
    active,
    completed: 0,
    receipt: null,
    inputs: {},
    invoices: [],
    settled: 0,
    payment: null,
    corrected: false,
  });
  $("campaign").add(new Option(terms.name, terms.id));
  select(terms.id);
}

function pauseFilm() {
  if (player.card.status === "playing") player.card.pause("user");
}

$("campaign").onchange = () => select($("campaign").value);
$("toggle").onclick = () => {
  pauseFilm();
  selected.active = !selected.active;
  render();
  notice(
    selected.active
      ? "Campaign active. Press play to continue."
      : "Delivery paused. Existing credits are preserved.",
  );
};
$("session").onclick = () => {
  wallet = createWallet({ [model]: 0 });
  player.card.reset();
  render();
  notice("New test session. Campaign totals are preserved.");
};

function updatePreview() {
  const total = $("amount").valueAsNumber * $("target").valueAsNumber;
  $("preview").textContent = $("form").matches(":valid")
    ? total.toLocaleString() + " credits at full delivery"
    : "";
}
$("new").onclick = () => {
  pauseFilm();
  $("form").reset();
  updatePreview();
  $("editor").showModal();
};
$("form").oninput = updatePreview;
$("form").onsubmit = (event) => {
  event.preventDefault();
  add({
    ...pilotCampaign,
    id: crypto.randomUUID(),
    name: $("name").value,
    reward: $("amount").valueAsNumber,
    goal: $("target").valueAsNumber,
    pilot: {
      providerId: "synthetic",
      priceMicros: Math.round($("price").valueAsNumber * 1000),
      feeBps: Math.round($("share").valueAsNumber * 100),
    },
  });
  $("editor").close();
  $("toggle").focus();
};

function inspect(title, content) {
  pauseFilm();
  $("detail-title").textContent = title;
  $("detail-body").textContent = content;
  $("detail").showModal();
}
$("receipt").onclick = () =>
  inspect("Demo receipt", JSON.stringify(selected.receipt, null, 2));
$("transcript").onclick = () =>
  inspect("Still · Transcript", film.transcript.join("\n"));
for (const close of document.querySelectorAll("[data-close]"))
  close.onclick = () => close.closest("dialog").close();

$("export").onclick = () => {
  pauseFilm();
  download(selected.terms.id, selected.terms);
};

function download(filename, data) {
  const link = document.createElement("a");
  link.download = filename + ".json";
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

$("import").onclick = () => {
  pauseFilm();
  $("file").click();
};
$("file").onchange = async () => {
  const file = $("file").files[0];
  if (!file) return;
  $("file").value = "";
  try {
    if (file.size > 16384)
      throw new Error("Choose a campaign file under 16 KB.");
    add(JSON.parse(await file.text()));
  } catch (error) {
    notice(
      error instanceof SyntaxError
        ? "Choose a valid campaign JSON file."
        : error.message,
    );
  }
};
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 6,
});
const money = (micros) => usd.format(micros / 1000000);

function readCohort(group) {
  const values = selected.inputs;
  return {
    eligible: Number(values[group + "Users"]),
    subscriptionMicros: Math.round(Number(values[group + "Subs"]) * 1000000),
    costMicros: Math.round(Number(values[group + "Costs"]) * 1000000),
  };
}

function setReportTab(id) {
  for (const button of document.querySelectorAll(".basis button"))
    button.setAttribute("aria-pressed", String(button.id === id));
  $("billing").hidden = id !== "billing-tab";
  $("economics").hidden = id === "billing-tab";
}

function unbilledCount() {
  return (
    selected.completed -
    selected.invoices.reduce((sum, invoice) => sum + invoice.completed, 0)
  );
}

function renderBilling() {
  setReportTab("billing-tab");
  const { terms, completed, invoices } = selected;
  const pending = unbilledCount();
  $("budget").textContent = money(terms.pilot.priceMicros * terms.goal);
  $("inventory").textContent = (terms.goal - completed).toLocaleString();
  $("unbilled").textContent = money(terms.pilot.priceMicros * pending);
  $("unbilled-count").textContent =
    pending === 1 ? "1 watch" : pending.toLocaleString() + " watches";
  $("billing-note").textContent =
    completed === 0
      ? "Complete a film to preview billing."
      : pending
        ? "Test invoices use simulated delivery. No money moves."
        : "All completed watches have been invoiced.";
  const { payment, settled } = selected;
  const plan = collectionPlan(invoices.slice(settled));
  const paid = payment && !payment.sent;
  const finished = payment?.sent && !plan && settled === invoices.length;
  $("review").hidden = !finished || pending > 0;
  $("review").open = false;
  $("case-note").textContent =
    "Choose a simulated case. The original invoice stays on file.";
  $("issue").disabled = pending === 0;
  $("issue").hidden = !pending && invoices.length > 0;
  $("collect").hidden = !plan || paid || pending > 0;
  $("payout").hidden = !paid || pending > 0;
  $("billing-stage").textContent = "Unbilled delivery";
  if (!pending && invoices.length) {
    const batch = paid || finished ? payment : plan;
    if (batch) {
      const gross = money(batch.amount * 10000);
      const proceeds = money(batch.publisherAmount * 10000);
      const share = money((batch.amount - batch.publisherAmount) * 10000);
      $("billing-stage").textContent = finished
        ? "Publisher payout simulated"
        : paid
          ? "Payment simulated"
          : "Ready to collect";
      $("unbilled").textContent = finished ? proceeds : gross;
      $("unbilled-count").textContent = finished
        ? "Sent to Sage · Demo only"
        : "Sage " + proceeds + " · Matinee " + share;
      $("billing-note").textContent = finished
        ? "Still paid " +
          gross +
          ". Matinee retained " +
          share +
          ". No money moved."
        : "Local simulation. No money moves.";
      $("collect").textContent = "Simulate payment · " + gross;
      $("payout").textContent = "Simulate payout · " + proceeds;
    } else {
      $("billing-note").textContent =
        "Waiting for at least $0.50 with whole cents for both parties. Small invoices carry forward.";
    }
  }
  const compare = selected === betaRecord && !!plan && !pending && !paid;
  const mismatch = compare && !selected.corrected;
  $("comparison-film").hidden = !compare;
  $("billing").querySelector("dl").hidden = compare;
  $("correct").hidden = !mismatch;
  if (compare) {
    $("comparison-film").classList.toggle("mismatch", mismatch);
    $("observed").textContent = mismatch ? "6.2 s" : "8.0 s";
    $("billing-stage").textContent = mismatch
      ? "Payment on hold"
      : "Watch times match";
    $("unbilled-count").textContent = mismatch
      ? "1 watch · 1.8 seconds unconfirmed"
      : "1 watch · Sage $0.80 · Matinee $0.20";
    $("billing-note").textContent = mismatch
      ? "The test report is short. Payment waits for a match. Your credits stay available."
      : "The corrected test report confirms the full watch.";
    $("collect").hidden = mismatch;
  }
  $("invoices").replaceChildren();
  for (const invoice of invoices) {
    const button = document.createElement("button");
    button.className = "link";
    button.textContent =
      "Download " + invoice.id + " · " + money(invoice.grossMicros) + " ↓";
    button.onclick = () => download(terms.id + "-" + invoice.id, invoice);
    $("invoices").prepend(button);
  }
}

$("refund-example").onclick = () => {
  const { amount, publisherAmount } = selected.payment;
  $("case-note").textContent =
    "If approved, Still receives " +
    money(amount * 10000) +
    ". The refund reverses " +
    money(publisherAmount * 10000) +
    " from Sage and " +
    money((amount - publisherAmount) * 10000) +
    " from Matinee. Watch credits stay unchanged.";
};
$("dispute-example").onclick = () => {
  $("case-note").textContent =
    "Still questions " +
    money(selected.payment.amount * 10000) +
    ". Compare the invoice with the provider report and respond before the evidence deadline. The outcome is pending.";
};
function advanceBilling() {
  renderBilling();
  const next = ["correct", "collect", "payout"].find((id) => !$(id).hidden);
  (next ? $(next) : $("invoices").firstElementChild).focus();
}
$("correct").onclick = () => {
  if ($("correct").hidden) return;
  selected.corrected = true;
  advanceBilling();
};
$("collect").onclick = () => {
  if ($("collect").hidden) return;
  const batch = collectionPlan(selected.invoices.slice(selected.settled));
  if (!batch || selected.payment?.sent === false) return;
  selected.payment = { ...batch, sent: false };
  selected.settled += batch.count;
  advanceBilling();
};
$("payout").onclick = () => {
  if (selected.payment?.sent !== false) return;
  selected.payment.sent = true;
  advanceBilling();
};
$("billing-tab").onclick = renderBilling;
$("issue").onclick = () => {
  const { terms, invoices } = selected;
  const count = unbilledCount();
  if (!count) return;
  invoices.push({
    source: "Local simulation",
    ...invoiceSummary(terms, count, {
      id: "demo-" + String(invoices.length + 1).padStart(3, "0"),
      advertiserId: "still",
      issuedAt: Date.now(),
    }),
  });
  advanceBilling();
};

function renderReport(forecast) {
  const { terms, completed } = selected;
  const count = forecast ? terms.goal : completed;
  const statement = deliveryStatement(terms, count);
  $("pilot-name").textContent =
    terms.name + " · " + money(terms.pilot.priceMicros) + " per watch";
  setReportTab(forecast ? "forecast" : "delivered");
  $("proceeds").textContent = money(statement.publisherMicros);
  $("volume").textContent =
    count.toLocaleString() + (count === 1 ? " watch" : " watches");
  $("gross").textContent = money(statement.grossMicros);
  $("fee-label").textContent =
    "Platform share · " + terms.pilot.feeBps / 100 + "%";
  $("fee").textContent = money(statement.feeMicros);
  $("total-credits").textContent = statement.credits.toLocaleString();
  $("publisher-bar").style.width = statement.grossMicros
    ? (100 * statement.publisherMicros) / statement.grossMicros + "%"
    : "0%";
  $("publisher-bar").parentElement.classList.toggle("empty", count === 0);
  $("cohorts").hidden = forecast;
  const report = {
    source: "Local simulation",
    basis: forecast ? "goal" : "test delivery",
    currency: "USD",
    terms,
    statement,
  };
  $("lift").textContent = "Enter all six values to compare the groups.";
  if (!forecast && $("comparison").matches(":valid")) {
    const offer = readCohort("offer");
    const control = readCohort("control");
    const comparison = compareCohorts(statement, offer, control);
    report.cohorts = { offer, control, ...comparison };
    $("lift").textContent =
      money(comparison.liftPerUser) +
      " per eligible user · Offer " +
      money(comparison.offerPerUser) +
      " · Control " +
      money(comparison.controlPerUser);
  }
  $("download-report").onclick = () => download(terms.id + "-report", report);
}

$("report").onclick = () => {
  pauseFilm();
  for (const input of $("comparison").querySelectorAll("input"))
    input.value = selected.inputs[input.name] ?? "";
  $("cohorts").open = false;
  renderReport(false);
  $("pilot").showModal();
};
$("delivered").onclick = () => renderReport(false);
$("forecast").onclick = () => renderReport(true);
$("comparison").oninput = () => {
  selected.inputs = Object.fromEntries(new FormData($("comparison")));
  renderReport(false);
};
$("comparison").onsubmit = (event) => event.preventDefault();
const beta = new URLSearchParams(location.search).has("beta");
if (beta) {
  $("report").textContent = "Delivery & billing";
  $("pilot-title").textContent = "Delivery & billing";
  document.querySelector("main .fine").textContent =
    "Closed beta simulation · $1 per watch. No money moves. Reload to reset.";
}
add(
  beta
    ? {
        ...pilotCampaign,
        id: "still-beta",
        goal: 1,
        pilot: { ...pilotCampaign.pilot, priceMicros: 1000000 },
      }
    : pilotCampaign,
  true,
);

const betaRecord = beta ? selected : null;
if (beta) cinema(true);
