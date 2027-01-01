// A local, illustrative invoice for one film already credited by the host.
// Each receipt keeps its place across dialog visits. Nothing crosses pages.
import { invoiceSummary } from "./src/pilot.mjs";
import { collectionPlan } from "./src/collection.mjs";
import { film, screeningCampaign } from "./examples/campaign.mjs";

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

// This is an inspection of the local creative. Seeking here is independent
// of the player that issued the original claim.
function frameInspector(dialog, duration, cutoff) {
  const preview = dialog.querySelector("video");
  const slider = dialog.querySelector(".sr-scrub");
  const time = dialog.querySelector(".sr-time");
  const caption = dialog.querySelector(".sr-position");
  slider.max = duration;
  slider.value = cutoff;
  preview.poster = film.poster;
  preview.src = film.src;
  function inspect() {
    const position = slider.valueAsNumber;
    const limit = dialog.hasAttribute("data-short") ? cutoff : duration;
    time.textContent = seconds(position) + " / " + seconds(duration);
    caption.textContent =
      position === limit
        ? "End of reported visibility"
        : position > limit
          ? "Outside reported time"
          : "Within reported time";
    slider.setAttribute(
      "aria-valuetext",
      seconds(position) +
        " of " +
        seconds(duration) +
        ". " +
        caption.textContent,
    );
    dialog.style.setProperty("--position", (100 * position) / duration + "%");
    if (preview.readyState >= 1)
      preview.currentTime = Math.min(position / 1000, preview.duration - 0.001);
  }
  slider.addEventListener("input", inspect);
  preview.addEventListener("loadedmetadata", inspect);
  function unavailable() {
    preview.hidden = true;
    caption.textContent = "Frame preview unavailable";
    slider.disabled = true;
  }
  preview.addEventListener("error", unavailable);
  preview.addEventListener("seeked", () => {
    if (
      !preview.seeking &&
      Math.abs(preview.currentTime * 1000 - slider.valueAsNumber) > 100
    )
      unavailable();
  });
  return () => {
    if (slider.disabled) return;
    if (["closing", "review"].includes(dialog.dataset.state))
      slider.value = duration;
    inspect();
  };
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
      <span id="sponsor-name">Sponsor report<span class="sr-brand"> · Still</span></span>
      <button class="sr-close" type="button" aria-label="Close sponsor report">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>
      </button>
    </div>
    <figure class="sr-screen">
      <figcaption><span>Still · Sponsored film</span><em>A quieter morning</em></figcaption>
      <video muted playsinline preload="auto" aria-hidden="true"></video>
      <div class="sr-track">
        <div class="sr-frames" aria-hidden="true"></div>
        <input class="sr-scrub" type="range" min="0" step="100" aria-label="Inspect film frames">
      </div>
      <div class="sr-meta"><span class="sr-position"></span><span class="sr-time"></span></div>
    </figure>
    <div class="sr-body">
      <h2 id="sponsor-title"></h2>
      <div class="sr-readings">
        <div class="sr-label">Sage playback <span class="sr-watch"></span></div>
        <div class="sr-meter" aria-hidden="true"></div>
        <div class="sr-label">Simulated visibility <span class="sr-observed"></span></div>
        <div class="sr-meter sr-measured" aria-hidden="true"></div>
      </div>
      <div class="sr-receipt" hidden>
        <div class="sr-label">Still · Sponsor <b class="sr-total"></b></div>
        <div class="sr-split" aria-hidden="true"></div>
        <div class="sr-label">Sage · Publisher <b class="sr-publisher"></b></div>
        <div class="sr-label">Matinee · Platform <b class="sr-fee"></b></div>
      </div>
      <p id="sponsor-note" role="status"></p>
      <div class="sr-balance"><span>Sage Mini balance</span><strong></strong></div>
      <button class="sr-next" type="button" autofocus></button>
      <details class="sr-cases" hidden>
        <summary>Explore a refund or dispute</summary>
        <button type="button" class="sr-refund">Refund</button>
        <button type="button" class="sr-dispute">Dispute</button>
        <p role="status"></p>
      </details>
      <div class="sr-foot">
        <span>Simulation · No money moves</span>
        <button class="sr-early" type="button">Test early payment</button>
        <button class="sr-invoice" type="button">Test invoice ↓</button>
      </div>
    </div>`;
  const find = (selector) => dialog.querySelector(selector);
  const updatePreview = frameInspector(dialog, receipt.elapsedMs, short);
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
  const steps = {
    hold: {
      title: "Payment on hold",
      note: "The last 1.8 seconds are missing. We’re closing the payment link. Your credit grant still stands.",
      action: "Load corrected report",
      next: "closing",
    },
    closing: {
      title: "Watch times match",
      note: "The corrected report confirms all eight seconds. Payment waits for the first link to expire.",
      action: "Confirm test link expiry",
      next: "ready",
    },
    ready: {
      title: "Ready for payment",
      note:
        "The first link expired unpaid. The new link covers one watch at a fictional " +
        gross +
        " price.",
      action: "Simulate payment · " + gross,
      next: "paid",
    },
    early: {
      title: "Payment in review",
      note:
        "Still paid " +
        gross +
        " before the link closed. The invoice stays paid while we check the missing 1.8 seconds.",
      action: "Load corrected report",
      next: "review",
    },
    review: {
      title: "One payment found",
      note:
        "All eight seconds now match. The operator can confirm the original " +
        gross +
        " payment and close the review.",
      action: "Simulate operator approval",
      next: "paid",
    },
    paid: {
      title: "Still paid " + gross,
      note: "One payment covers this watch. Sage’s share is ready for payout.",
      action: "Simulate payout · " + publisher,
      next: "sent",
    },
    sent: {
      title: "Sage received " + publisher,
      note: "Sage’s payout and Matinee’s share add up to the invoice total before processing fees.",
      action: "Done",
    },
  };
  const next = find(".sr-next");
  const early = find(".sr-early");
  function render(state) {
    const { title, note, action } = steps[state];
    const missing = state === "hold" || state === "early";
    dialog.dataset.state = state;
    dialog.toggleAttribute("data-short", missing);
    early.hidden = state !== "hold" && state !== "closing";
    updatePreview();
    find("#sponsor-title").textContent = title;
    find("#sponsor-note").textContent = note;
    find(".sr-observed").textContent = seconds(
      missing ? short : receipt.elapsedMs,
    );
    const showSplit = state === "paid" || state === "sent";
    find(".sr-readings").hidden = showSplit;
    find(".sr-receipt").hidden = !showSplit;
    find(".sr-cases").hidden = state !== "sent";
    find(".sr-invoice").hidden = !showSplit;
    next.textContent = action;
  }
  next.onclick = () => {
    const target = steps[dialog.dataset.state].next;
    if (!target) return dialog.close();
    render(target);
  };
  early.onclick = () => {
    render(dialog.dataset.state === "hold" ? "early" : "review");
    next.focus();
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
      " from Matinee. The credit grant stays in place.";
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
  render("hold");
  return dialog;
}

export function showSponsorReport(receipt, balance) {
  if (!reports.has(receipt)) reports.set(receipt, createReport(receipt));
  const dialog = reports.get(receipt);
  dialog.querySelector(".sr-balance strong").textContent = balance + " credits";
  document.body.append(dialog);
  dialog.showModal();
  dialog.scrollTop = 0;
  return dialog;
}
