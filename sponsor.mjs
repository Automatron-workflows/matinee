// A local, illustrative invoice for one film already credited by the host.
// Each receipt keeps its place across dialog visits. Nothing crosses pages.
import { invoiceSummary } from "./src/pilot.mjs";
import { collectionPlan } from "./src/collection.mjs";
import { screeningCampaign } from "./examples/campaign.mjs";

const reports = new WeakMap();
const money = (cents) => "$" + (cents / 100).toFixed(2);
const seconds = (ms) => (ms / 1000).toFixed(1) + " s";

export function downloadJSON(filename, data) {
  const link = document.createElement("a");
  link.download = filename + ".json";
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function createReport(receipt) {
  const invoice = {
    source: "Local simulation",
    ...invoiceSummary({ ...screeningCampaign, id: receipt.adId }, 1, {
      advertiserId: "still",
      issuedAt: receipt.issuedAt,
      id: "demo-" + receipt.receiptId.slice(-8),
    }),
  };
  const { amount, publisherAmount } = collectionPlan([invoice]);
  const gross = money(amount);
  const publisher = money(publisherAmount);
  const fee = money(amount - publisherAmount);
  const short = 6200;
  const dialog = document.createElement("dialog");
  dialog.className = "sponsor-report";
  dialog.setAttribute("aria-labelledby", "sponsor-name sponsor-title");
  dialog.setAttribute("aria-describedby", "sponsor-note");
  dialog.innerHTML = `
    <div class="sr-mast">
      <img src="assets/mark.svg" width="21" height="21" alt="Matinee">
      <span id="sponsor-name">Sponsor report</span>
      <button class="sr-close" type="button" aria-label="Close sponsor report">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>
      </button>
    </div>
    <div class="sr-body">
      <p class="sr-kicker">Still &nbsp; / &nbsp; A quieter morning</p>
      <h2 id="sponsor-title"></h2>
      <div class="sr-readings">
        <div class="sr-label">Sage playback <span class="sr-watch"></span></div>
        <div class="sr-frames" aria-hidden="true"></div>
        <div class="sr-label">Provider visibility <span class="sr-observed"></span></div>
        <div class="sr-frames sr-measured" aria-hidden="true"></div>
      </div>
      <div class="sr-receipt" hidden>
        <div class="sr-frames" aria-hidden="true"></div>
        <div class="sr-label">Still · Sponsor <b class="sr-total"></b></div>
        <div class="sr-split" aria-hidden="true"></div>
        <div class="sr-label">Sage · Publisher <b class="sr-publisher"></b></div>
        <div class="sr-label">Matinee · Platform <b class="sr-fee"></b></div>
      </div>
      <p id="sponsor-note" role="status"></p>
      <button class="sr-next" type="button" autofocus></button>
      <details class="sr-cases" hidden>
        <summary>Explore a refund or dispute</summary>
        <button type="button" class="sr-refund">Refund</button>
        <button type="button" class="sr-dispute">Dispute</button>
        <p role="status"></p>
      </details>
      <div class="sr-foot">
        <span>Simulation · No money moves</span>
        <button class="sr-invoice" type="button">Test invoice ↓</button>
      </div>
    </div>`;
  const find = (selector) => dialog.querySelector(selector);
  find(".sr-watch").textContent = seconds(receipt.elapsedMs);
  find(".sr-total").textContent = gross;
  find(".sr-publisher").textContent = publisher;
  find(".sr-fee").textContent = fee;
  dialog.style.setProperty(
    "--publisher",
    (publisherAmount / amount) * 100 + "%",
  );
  dialog.style.setProperty(
    "--shortfall",
    100 * (1 - short / receipt.elapsedMs) + "%",
  );

  // A revised test report arrives after the original link has been shared.
  // Matching evidence and confirmed expiry are distinct requirements.
  const steps = [
    [
      "hold",
      "Payment on hold",
      "The provider could not confirm the last 1.8 seconds. We’re closing the payment link. Your 40 credits stay available.",
      "Load corrected report",
    ],
    [
      "closing",
      "Watch times match",
      "The corrected report confirms all eight seconds. We can issue a new link once the first one expires.",
      "Confirm test link expiry",
    ],
    [
      "ready",
      "Ready for payment",
      "The first link expired without payment. A new link covers this watch once.",
      "Simulate payment · " + gross,
    ],
    [
      "paid",
      "Still paid " + gross,
      "One payment covers one watch. Sage’s share is ready for payout.",
      "Simulate payout · " + publisher,
    ],
    [
      "sent",
      "Sage received " + publisher,
      "One watch funded four Sage Mini replies. The platform share is shown before processing fees.",
      "Done",
    ],
  ];
  let step = 0;
  const next = find(".sr-next");
  function render() {
    const [state, title, note, action] = steps[step];
    dialog.dataset.state = state;
    find("#sponsor-title").textContent = title;
    find("#sponsor-note").textContent = note;
    find(".sr-observed").textContent = seconds(
      state === "hold" ? short : receipt.elapsedMs,
    );
    const showSplit = state === "paid" || state === "sent";
    find(".sr-readings").hidden = showSplit;
    find(".sr-receipt").hidden = !showSplit;
    find(".sr-cases").hidden = state !== "sent";
    find(".sr-invoice").hidden = !showSplit;
    next.textContent = action;
  }
  next.onclick = () => {
    if (step === steps.length - 1) return dialog.close();
    step++;
    render();
  };
  find(".sr-invoice").onclick = () => downloadJSON(invoice.id, invoice);
  find(".sr-refund").onclick = () => {
    find(".sr-cases p").textContent =
      "A full refund would return " +
      gross +
      " to Still and reverse " +
      publisher +
      " from Sage and " +
      fee +
      " from Matinee. Credits stay available.";
  };
  find(".sr-dispute").onclick = () => {
    find(".sr-cases p").textContent =
      "Still questions " +
      gross +
      ". Compare the invoice with the report before the evidence deadline. The outcome is pending.";
  };
  find(".sr-close").onclick = () => dialog.close();
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    if (!dialog.open) dialog.remove();
  });
  render();
  return dialog;
}

export function showSponsorReport(receipt) {
  if (!reports.has(receipt)) reports.set(receipt, createReport(receipt));
  const dialog = reports.get(receipt);
  document.body.append(dialog);
  dialog.showModal();
  dialog.scrollTop = 0;
}
