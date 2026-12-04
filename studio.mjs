import { defineCampaign, placementFor } from "./src/campaign.mjs";
import { mountPublisher } from "./src/publisher.mjs";
import { issueReceipt, verifyReceipt } from "./src/issuer.mjs";
import { createWallet, creditWallet } from "./src/protocol.mjs";
import { deliveryStatement, compareCohorts } from "./src/pilot.mjs";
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

function render() {
  const { terms, active, completed, receipt } = selected;
  const done = completed >= terms.goal;
  const capped = wallet.adsWatched >= maxAds;
  const status = done ? "Complete" : active ? "Active" : "Paused";
  $("title").textContent = terms.name;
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
  $("toggle").textContent = done
    ? "Goal reached"
    : active
      ? "Pause campaign"
      : "Activate campaign";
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

function renderReport(forecast) {
  const { terms, completed } = selected;
  const count = forecast ? terms.goal : completed;
  const statement = deliveryStatement(terms, count);
  $("pilot-name").textContent =
    terms.name +
    " · " +
    money(terms.pilot.priceMicros * 1000) +
    " per 1,000 watches";
  $("forecast").setAttribute("aria-pressed", String(forecast));
  $("delivered").setAttribute("aria-pressed", String(!forecast));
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
add(pilotCampaign, true);
