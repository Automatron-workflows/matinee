import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const styles = readFileSync(new URL("./portal.css", import.meta.url), "utf8");
const opaque = () => randomBytes(32).toString("base64url");
const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const usd = (cents) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  }).format(cents / 100);
const date = (seconds) =>
  new Date(seconds * 1000).toISOString().slice(0, 16).replace("T", " ");
const sheet = (body) =>
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Matinee · Partner portal</title><link rel="stylesheet" href="/partner/style.css"><main><header><b>matinee</b><span>Partner portal</span><small>Sandbox</small></header>' +
  body +
  "</main></html>";
const fields = (data) =>
  Object.entries(data)
    .map(
      ([name, value]) =>
        '<input type="hidden" name="' +
        name +
        '" value="' +
        escape(value) +
        '">',
    )
    .join("");
const form = (csrf, action, label, data = {}, extra = "") =>
  '<form method="post" action="/partner">' +
  fields({ csrf, action, ...data }) +
  extra +
  "<button>" +
  escape(label) +
  "</button></form>";
function auditLabel(row) {
  if (!row) return "Awaiting provider report";
  const count = row.different.length + row.missing.length + row.extra.length;
  return count
    ? row.missing.length +
        " missing · " +
        row.extra.length +
        " extra · " +
        row.different.length +
        " time differences"
    : row.matched + " matched";
}

async function dashboard(market, session, account) {
  const run = (action, data) => market.request(session.token, action, data);
  const act = (...args) => form(session.csrf, ...args);
  const { campaigns, independent } = await run("campaigns");
  let html =
    '<div class="row"><h1>' +
    escape(account.name) +
    "</h1>" +
    act("logout", "Sign out") +
    "</div><p>" +
    escape(account.role) +
    " · " +
    (independent
      ? "Provider measurements required"
      : "Publisher submissions enabled") +
    "</p>";
  if (session.message) {
    html += '<aside role="status">' + escape(session.message) + "</aside>";
    delete session.message;
  }
  if (account.role === "publisher") {
    const result = await run("payouts");
    html += "<section><h2>Bank payouts</h2>";
    if (!result.ok) html += "<p>Payments unavailable</p>";
    else {
      html +=
        "<p>" +
        (result.ready
          ? "Transfers enabled"
          : "Complete Stripe onboarding to receive transfers.") +
        "</p>";
      if (!result.ready)
        html += act(
          "onboard",
          "Continue with Stripe",
          {},
          result.connected
            ? ""
            : '<label>Contact email<input name="email" type="email" required></label><label>Country code<input name="country" placeholder="US" pattern="[A-Z]{2}" required></label>',
        );
      for (const row of result.payouts)
        html +=
          '<div class="line">' +
          escape(row.id) +
          "<span>" +
          escape(
            new Intl.NumberFormat("en-US", {
              style: "currency",
              currency: row.currency,
            }).format(
              row.amount /
                10 **
                  new Intl.NumberFormat("en-US", {
                    style: "currency",
                    currency: row.currency,
                  }).resolvedOptions().maximumFractionDigits,
            ),
          ) +
          " · " +
          escape(row.status) +
          "</span></div>";
    }
    html += "</section>";
  }
  if (!campaigns.length) html += "<p>No approved campaigns yet.</p>";
  for (const { campaign, status, completed } of campaigns) {
    const campaignId = campaign.id;
    html +=
      '<section><div class="row"><h2>' +
      escape(campaign.name) +
      "</h2><span>" +
      escape(status) +
      "</span></div><p>" +
      completed +
      " of " +
      campaign.goal +
      " watches · " +
      escape(campaign.model) +
      "</p>";
    if (account.role === "advertiser") {
      const report = await run("report", { campaignId });
      const collections = await run("collections", { campaignId });
      const holds = report.measurement.filter((r) => r.status !== "matched");
      const finance = report.finance;
      if (finance.collected)
        html +=
          "<details><summary>Net collected · " +
          usd(finance.netCollected) +
          "</summary><p>Collected " +
          usd(finance.collected) +
          " · Refunded " +
          usd(finance.refunded) +
          " · Lost disputes " +
          usd(finance.lost) +
          "</p><p>Open disputes " +
          usd(finance.disputed) +
          ". Before processing fees.</p></details>";
      if (
        finance.exceptions.some((e) =>
          ["invoice_mismatch", "excess_adjustments"].includes(e.reason),
        )
      )
        html += "<aside>Check collection totals before settlement.</aside>";
      const retiring = finance.checkoutCases.some((row) =>
        ["creating", "open"].includes(row.state),
      );
      if (retiring)
        html +=
          "<aside>Closing the previous Checkout link. Do not use it. A new link requires confirmed expiry and matching evidence. Refresh for updates or contact the operator if this persists.</aside>";
      if (finance.checkoutCases.some((row) => row.state === "processing"))
        html +=
          "<aside>A payment was already processing when the evidence changed. Waiting for the payment result.</aside>";
      if (
        finance.checkoutCases.some(
          (row) => row.state === "paid" && !row.outcome,
        )
      )
        html +=
          "<aside>Payment received. The provider report changed. Operator review required. Do not pay again.</aside>";
      html +=
        '<div class="row"><strong>' +
        usd(report.uninvoiced.grossMicros / 10000) +
        '</strong>Unbilled</div><div class="actions">';
      if (status !== "complete")
        html += act(
          "delivery",
          status === "active" ? "Pause delivery" : "Activate delivery",
          { campaignId, active: status !== "active" },
        );
      if (report.uninvoiced.completed)
        html += act("invoice", "Issue invoice", {
          campaignId,
          requestId: randomUUID(),
        });
      if (
        collections.ok &&
        !retiring &&
        !collections.rows.some((row) => row.state === "processing") &&
        !holds.some(
          (r) => !r.batch || ["creating", "open"].includes(r.state),
        ) &&
        collections.rows.some(
          (r) => !r.id || ["creating", "open"].includes(r.state),
        )
      )
        html += act("checkout", "Open Checkout", { campaignId });
      html += "</div>";
      const seen = new Set();
      for (const invoice of report.invoices) {
        const row = collections.rows?.find((r) => r.invoiceId === invoice.id);
        const audit = report.audits.find((r) => r.invoiceId === invoice.id);
        const outcome = finance.checkoutCases.find(
          (c) => c.collectionId === row?.id,
        )?.outcome;
        html +=
          '<article><div class="row"><b>Invoice ' +
          escape(invoice.id.slice(0, 8)) +
          "</b><span>" +
          usd(invoice.grossMicros / 10000) +
          " · " +
          escape(
            row?.adjustments
              ?.filter((a) => a.kind === "refund" && a.status === "succeeded")
              .reduce((sum, a) => sum + a.amount, 0) === row?.amount &&
              row?.amount
              ? "refunded"
              : (row?.state ?? "invoiced"),
          ) +
          "</span></div><p>" +
          escape(
            (outcome
              ? outcome === "refunded"
                ? "Review closed · Refunded · "
                : "Review closed · Evidence confirmed · "
              : holds.some((h) => h.invoiceId === invoice.id)
                ? "Review required · "
                : "") + auditLabel(audit),
          ) +
          "</p>";
        if (audit)
          for (const [key, label] of [
            ["missing", "Missing"],
            ["extra", "Extra"],
            ["different", "Times differ"],
          ])
            if (audit[key].length)
              html +=
                "<details><summary>" +
                label +
                "</summary>" +
                escape(audit[key].join(", ")) +
                "</details>";
        if (row?.state === "paid" && !seen.has(row.id)) {
          seen.add(row.id);
          html +=
            "<p>Collection " +
            escape(row.id.slice(0, 8)) +
            " · " +
            usd(row.amount) +
            "</p>";
          if (!row.refund && !row.adjustments.length)
            html += act("refund", "Request full refund · " + usd(row.amount), {
              campaignId,
              collectionId: row.id,
            });
          if (
            row.refund &&
            !row.adjustments.some(
              (a) => a.kind === "refund" && a.status === row.refund,
            )
          )
            html += "<p>Refund request · " + escape(row.refund) + "</p>";
          for (const a of row.adjustments)
            html +=
              '<div class="line">' +
              (a.kind === "refund" ? "Refund" : "Dispute") +
              " · " +
              usd(a.amount) +
              " · " +
              escape(a.status) +
              (a.reason ? " · " + escape(a.reason) : "") +
              (a.due && a.status.includes("needs_response")
                ? " · Respond by " + date(a.due) + " UTC"
                : "") +
              "</div>";
        }
        html += "</article>";
      }
    }
    html += "</section>";
  }
  return sheet(html);
}

export function createPortal(market, origin, now = Date.now) {
  const base = new URL(origin);
  const secure = base.protocol === "https:";
  if (
    base.origin !== origin ||
    (!secure && !(base.protocol === "http:" && base.hostname === "127.0.0.1"))
  )
    throw new Error("Use an HTTPS portal origin or loopback.");
  const name = secure ? "__Host-matinee" : "matinee_local";
  const codes = new Map(),
    sessions = new Map();
  function prune() {
    for (const map of [codes, sessions])
      for (const [key, value] of map)
        if (value.expires <= now()) map.delete(key);
  }
  async function issue(token) {
    prune();
    const result = await market.request(token, "account");
    if (!result.ok) return result;
    if (codes.size >= 1000) return { ok: false, code: "busy" };
    const code = opaque(),
      expires = now() + 60000;
    codes.set(code, { token, expires });
    return { ok: true, code, expires };
  }
  async function handle(req, res, url) {
    prune();
    const post = req.method === "POST";
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://checkout.stripe.com https://connect.stripe.com",
    );
    const send = (status, body, type = "text/html") => {
      res.writeHead(status, { "Content-Type": type + "; charset=utf-8" });
      res.end(body);
    };
    const redirect = (location = "/partner") => {
      res.writeHead(303, { Location: location });
      res.end();
    };
    const cookie = (id, age) =>
      res.setHeader(
        "Set-Cookie",
        name +
          "=" +
          id +
          "; HttpOnly; Path=/; SameSite=Lax; Max-Age=" +
          age +
          (secure ? "; Secure" : ""),
      );
    if (req.method === "GET" && url.pathname === "/partner/style.css")
      return send(200, styles, "text/css");
    if (!post && req.method !== "GET") return send(405, "Method unavailable");
    if (
      post &&
      (req.headers.origin !== origin ||
        url.pathname !== "/partner" ||
        req.headers["content-type"]?.split(";")[0] !==
          "application/x-www-form-urlencoded")
    )
      return send(403, "Invalid origin or form");
    let data = {};
    if (post) {
      const chunks = [];
      let length = 0;
      for await (const chunk of req) {
        length += chunk.length;
        if (length > 4096) return send(413, "Form too large");
        chunks.push(chunk);
      }
      data = Object.fromEntries(
        new URLSearchParams(Buffer.concat(chunks).toString()),
      );
    }
    const sid = req.headers.cookie
      ?.split(/; */)
      .find((s) => s.startsWith(name + "="))
      ?.slice(name.length + 1);
    if (post && data.action === "login") {
      const entry = codes.get(data.code);
      if (entry && entry.expires > now() && sessions.size < 1000) {
        codes.delete(data.code);
        sessions.delete(sid);
        const id = opaque();
        sessions.set(id, {
          token: entry.token,
          csrf: opaque(),
          expires: now() + 1800000,
        });
        cookie(id, 1800);
        return redirect();
      }
      return send(
        401,
        sheet(
          '<h1>Code expired or invalid</h1><a href="/partner">Use a fresh code</a>',
        ),
      );
    }
    const session = sessions.get(sid);
    const account =
      session && (await market.request(session.token, "account")).account;
    if (!account) {
      sessions.delete(sid);
      cookie("", 0);
      return send(
        post ? 401 : 200,
        sheet(
          "<h1>Partner access</h1><p>Use the one time code from your account administrator.</p>" +
            form(
              "",
              "login",
              "Sign in",
              {},
              '<label>Access code<input name="code" type="password" required autocomplete="one-time-code"></label>',
            ),
        ),
      );
    }
    if (!post) {
      const content = await dashboard(market, session, account);
      if (
        !sessions.has(sid) ||
        session.expires <= now() ||
        !(await market.request(session.token, "account")).ok
      )
        return redirect();
      return send(200, content);
    }
    if (data.csrf !== session.csrf)
      return send(403, "Refresh the portal to continue.");
    if (data.action === "logout") {
      sessions.delete(sid);
      cookie("", 0);
      return redirect();
    }
    const allowed =
      account.role === "publisher"
        ? ["onboard"]
        : ["delivery", "invoice", "checkout", "refund"];
    if (!allowed.includes(data.action)) return send(403, "Unavailable action");
    const result = await market.request(session.token, data.action, {
      ...data,
      active: data.active === "true",
    });
    if (result.url) {
      const target = new URL(result.url);
      if (
        ["https://checkout.stripe.com", "https://connect.stripe.com"].includes(
          target.origin,
        )
      )
        return redirect(target.href);
      return send(502, "Invalid payment destination");
    }
    session.message = result.ok
      ? {
          invoice: "Invoice issued.",
          refund: "Refund request recorded for review.",
          checkout: "Payment processing.",
          delivery: "Delivery updated.",
        }[data.action]
      : "Unable to continue. " + result.code.replaceAll("_", " ") + ".";
    return redirect();
  }
  return { issue, handle };
}
