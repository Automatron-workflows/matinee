import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import Stripe from "stripe";
import { stripeSandbox, configuredSandbox } from "../server/stripe.mjs";
import { collectionPlan } from "../src/collection.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openCampaignStore } from "@automatron/matinee/server/campaigns";
import { createMarketServer } from "@automatron/matinee/server/http";
import { createPilotFixture } from "../server/provider.mjs";
import { film, pilotCampaign } from "../examples/campaign.mjs";

async function setup(
  t,
  {
    goal = 3,
    gate,
    payments,
    independent = false,
    priceMicros = 20000,
    startsIn = 0,
    endsIn = 600000,
  } = {},
) {
  const folder = mkdtempSync(join(tmpdir(), "matinee-market-"));
  const path = join(folder, "db.sqlite");
  const provider = createPilotFixture();
  const secret = randomUUID();
  let time = Date.now();
  const stores = [];
  function open() {
    const store = openCampaignStore({
      path,
      payments,
      independent,
      secret,
      now: () => time,
      verifyAudit: provider.verifyAudit,
      async verifyCompletion(...args) {
        if (gate) await gate.promise;
        return provider.verifyCompletion(...args);
      },
    });
    stores.push(store);
    return store;
  }
  t.after(() => {
    for (const store of stores) store.close();
    rmSync(folder, { recursive: true, force: true });
  });
  const store = open();
  const { market } = store;
  const campaign = {
    ...pilotCampaign,
    goal,
    pilot: { ...pilotCampaign.pilot, priceMicros },
  };
  const campaignId = campaign.id;
  const publisher = market.provision({
    id: "sage",
    role: "publisher",
    name: "Sage",
  });
  const advertiser = market.provision({
    id: "still",
    role: "advertiser",
    name: "Still",
  });
  const terms = {
    advertiserId: "still",
    campaign,
    creative: film,
    starts: time + startsIn,
    ends: time + endsIn,
  };
  market.approve(terms);
  const publish = (action, body) =>
    market.request(publisher.token, action, body);
  const manage = (action, body = {}) =>
    market.request(advertiser.token, action, { campaignId, ...body });
  await manage("delivery", { active: true });
  const input = {
    hostSession: randomUUID(),
    model: campaign.model,
    requestId: randomUUID(),
  };
  function watch(reservation, hostSession = input.hostSession) {
    time += film.durationMs;
    const claim = {
      version: 1,
      adId: campaignId,
      sessionId: randomUUID(),
      nonce: randomUUID(),
      startedAt: time - film.durationMs,
      completedAt: time,
      elapsedMs: film.durationMs,
      reward: campaign.reward,
    };
    const context = {
      publisherId: publisher.id,
      hostSession,
      reservationId: reservation.reservationId,
      ...(independent
        ? {
            measurement: {
              visibleMs: film.durationMs,
              playedMs: film.durationMs,
            },
          }
        : {}),
    };
    return {
      ...context,
      claim,
      proof: provider.signCompletion(claim, context),
    };
  }
  return {
    path,
    market,
    provider,
    store,
    publisher,
    advertiser,
    publish,
    manage,
    input,
    terms,
    open,
    watch,
    advance(ms) {
      time += ms;
    },
  };
}

test("market HTTP uses server credentials, roles and account scoped access", async (t) => {
  const { market, publisher, advertiser, terms, input } = await setup(t);
  const other = market.provision({
    id: "outside",
    role: "advertiser",
    name: "Other",
  });
  const server = createMarketServer(market);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  async function post(action, token, body = {}) {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/v1/" + action,
      {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    return { status: response.status, data: await response.json() };
  }
  const invitation = market.invite({ id: "newpartner", role: "publisher" });
  const joined = await post("join", invitation.token, { name: "Partner" });
  assert.equal(joined.status, 200);
  assert.equal(
    (await post("payouts", joined.data.token)).data.code,
    "payments_disabled",
  );
  assert.equal(
    (await post("join", invitation.token, { name: "Again" })).status,
    401,
  );
  const target = { campaignId: terms.campaign.id };
  assert.equal((await post("report", other.token, target)).status, 404);
  assert.equal((await post("invoice", publisher.token, target)).status, 403);
  assert.equal((await post("reserve", advertiser.token, input)).status, 403);
  const next = market.rotate(publisher.id);
  assert.equal((await post("account", publisher.token)).status, 401);
  const account = await post("account", next);
  assert.deepEqual(account.data.account, {
    id: "sage",
    role: "publisher",
    name: "Sage",
  });
  const held = await post("reserve", next, { ...input, publisherId: "other" });
  assert.equal(held.data.campaign.publisherId, "sage");
  market.suspend("sage");
  assert.equal((await post("account", next)).status, 401);
});

test("inventory respects windows, session, model, pause, release and the final slot across stores", async (t) => {
  const { publisher, publish, manage, input, open, advance } = await setup(t, {
    goal: 1,
    startsIn: 1000,
  });
  assert.equal((await publish("reserve", input)).code, "no_inventory");
  advance(1000);
  assert.equal(
    (await publish("reserve", { ...input, model: "Other" })).code,
    "no_inventory",
  );
  const second = open().market;
  const [held, other] = await Promise.all([
    publish("reserve", input),
    second.request(publisher.token, "reserve", {
      ...input,
      requestId: randomUUID(),
    }),
  ]);
  assert.equal(held.ok, true);
  assert.equal(other.code, "no_inventory");
  assert.deepEqual(await publish("reserve", input), held);
  assert.equal((await manage("report")).reserved, 1);
  const release = { ...input, reservationId: held.reservationId };
  assert.equal(
    (await publish("release", { ...release, hostSession: randomUUID() })).code,
    "unknown_reservation",
  );
  assert.ok((await publish("release", release)).ok);
  await manage("delivery", { active: false });
  const next = { ...input, requestId: randomUUID() };
  assert.equal((await publish("reserve", next)).code, "no_inventory");
  await manage("delivery", { active: true });
  assert.ok((await publish("reserve", next)).ok);
  advance(300000);
  assert.equal((await manage("report")).reserved, 0);
  assert.ok(
    (await publish("reserve", { ...input, requestId: randomUUID() })).ok,
  );
  advance(300000);
  assert.equal(
    (await publish("reserve", { ...input, requestId: randomUUID() })).code,
    "no_inventory",
  );
});

test("a signed reservation grants once and invoice retries survive reopening", async (t) => {
  const { store, open, manage, publish, input, watch, advertiser, terms } =
    await setup(t);
  const first = await publish("reserve", input);
  const second = await publish("reserve", {
    ...input,
    requestId: randomUUID(),
  });
  const body = watch(first);
  assert.equal(
    (
      await publish("complete", {
        ...body,
        reservationId: second.reservationId,
      })
    ).code,
    "proof_invalid",
  );
  const grant = await publish("complete", body);
  assert.ok(grant.ok);
  assert.equal(
    (await publish("recover", body)).receipt.receiptId,
    grant.receipt.receiptId,
  );
  assert.equal((await publish("complete", body)).code, "receipt_used");
  assert.equal(
    (await publish("complete", watch(first))).code,
    "reservation_closed",
  );
  assert.equal(store.report(terms.campaign.id).completed, 1);
  const args = { requestId: randomUUID(), campaignId: terms.campaign.id };
  const bill = await manage("invoice", args);
  assert.equal(bill.invoice.grossMicros, 20000);
  assert.equal(bill.invoice.publisherMicros, 16000);
  const details = await manage("lines", { invoiceId: bill.invoice.id });
  assert.equal(details.lines[0].eventId, body.proof.eventId);
  assert.equal(details.lines[0].unitMicros, bill.invoice.grossMicros);
  assert.equal(details.next, null);
  assert.doesNotMatch(JSON.stringify(details), /hostSession|nonce|signature/);
  assert.equal(
    (await publish("lines", { invoiceId: bill.invoice.id })).code,
    "forbidden",
  );
  assert.ok((await publish("complete", watch(second))).ok);
  assert.deepEqual(
    await open().market.request(advertiser.token, "invoice", args),
    bill,
  );
  const next = await manage("invoice", { requestId: randomUUID() });
  assert.equal(next.invoice.completed, 1);
  assert.equal(
    (await manage("invoice", { requestId: randomUUID() })).code,
    "nothing_to_invoice",
  );
  assert.equal((await manage("report")).invoices.length, 2);
});

test("revocation during verification rolls back the event, grant and charge", async (t) => {
  const gate = Promise.withResolvers();
  const { market, manage, publish, input, watch } = await setup(t, { gate });
  const held = await publish("reserve", input);
  const request = watch(held);
  const result = publish("complete", request);
  market.suspend("sage");
  gate.resolve();
  assert.equal((await result).code, "unauthorized");
  assert.equal((await manage("report")).uninvoiced.completed, 0);
  const token = market.rotate("sage");
  assert.ok((await market.request(token, "complete", request)).ok);
});

test("expired holds and direct redemption cannot bypass booking or create a charge", async (t) => {
  const { store, advance, publish, input, watch, manage } = await setup(t);
  const held = await publish("reserve", input);
  advance(300001);
  assert.equal(
    (await publish("complete", watch(held))).code,
    "reservation_closed",
  );
  const raw = watch({});
  assert.equal((await store.complete(raw)).code, "reservation_required");
  assert.equal((await manage("report")).completed, 0);
});

test("HTTP callbacks authenticate the exact Stripe bytes and provider measurements", async (t) => {
  const stripe = new Stripe(randomUUID());
  const webhookSecret = randomUUID(),
    connectSecret = randomUUID();
  const payments = stripeSandbox({
    stripe,
    webhookSecret,
    connectSecret,
    origin: "https://example.org",
  });
  const { market, watch, publish, input } = await setup(t, {
    payments,
    independent: true,
  });
  const server = createMarketServer(market);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const post = async (action, body, signature = "") => {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/v1/" + action,
      {
        method: "POST",
        body,
        headers: {
          "content-type": "application/json",
          "stripe-signature": signature,
        },
      },
    );
    return { status: response.status, body: await response.json() };
  };
  const payload = JSON.stringify(
    {
      id: randomUUID(),
      livemode: false,
      type: "checkout.session.completed",
      data: { object: { metadata: {} } },
    },
    null,
    2,
  );
  const sig = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: webhookSecret,
  });
  assert.equal((await post("stripe", payload, sig)).status, 200);
  assert.equal(
    (await post("stripe", payload + " ", sig)).body.code,
    "signature_invalid",
  );
  assert.equal(
    (await post("connect", payload, sig)).body.code,
    "signature_invalid",
  );
  const live = payload.replace("false", "true");
  assert.equal(
    (
      await post(
        "stripe",
        live,
        stripe.webhooks.generateTestHeaderString({
          payload: live,
          secret: webhookSecret,
        }),
      )
    ).body.code,
    "event_scope",
  );
  const { reservationId, measurement, claim, proof } = watch(
    await publish("reserve", input),
  );
  const callback = { reservationId, measurement, claim, proof };
  assert.equal(
    (await post("measurement", JSON.stringify({ ...callback, proof: null })))
      .status,
    422,
  );
  assert.deepEqual(await post("measurement", JSON.stringify(callback)), {
    status: 200,
    body: { ok: true },
  });
  assert.ok((await publish("recover", { ...input, reservationId })).receipt);
});

test("closed beta invitations bind identity and expire after one day", async (t) => {
  const { market, advance, open } = await setup(t);
  const invite = () => market.invite({ id: "reader", role: "publisher" });
  const old = invite(),
    fresh = invite();
  const join = (token) =>
    market.request(token, "join", {
      name: "Reader",
      role: "advertiser",
      id: "still",
    });
  assert.equal((await join(old.token)).code, "unauthorized");
  const account = await join(fresh.token);
  assert.equal(account.id, "reader");
  assert.equal(account.role, "publisher");
  assert.notEqual(account.token, fresh.token);
  assert.equal(
    (await open().market.request(fresh.token, "join", { name: "Again" })).code,
    "unauthorized",
  );
  assert.equal(invite().code, "account_exists");
  assert.equal(
    (await market.request(account.token, "payouts")).code,
    "payments_disabled",
  );
  const expired = market.invite({ id: "late", role: "advertiser" });
  advance(86400000);
  assert.equal((await join(expired.token)).code, "unauthorized");
});

test("provider evidence binds both watch metrics and produces one auditable invoice line", async (t) => {
  const { market, publish, manage, input, watch, advance, open } = await setup(
    t,
    { independent: true },
  );
  const body = watch(await publish("reserve", input));
  assert.equal((await publish("complete", body)).code, "measurement_required");
  for (const visibleMs of [0, 7999, 8001, 9999, "8000"]) {
    assert.equal(
      (
        await market.measure({
          ...body,
          measurement: { ...body.measurement, visibleMs },
        })
      ).ok,
      false,
    );
  }
  assert.equal((await publish("recover", body)).code, "no_grant");
  assert.deepEqual(await market.measure(body), { ok: true });
  assert.deepEqual(await market.measure(body), { ok: true });
  assert.ok((await publish("recover", body)).receipt);
  const { invoice } = await manage("invoice", { requestId: randomUUID() });
  const { lines } = await manage("lines", { invoiceId: invoice.id });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].visibleMs, film.durationMs);
  assert.equal(lines[0].playedMs, film.durationMs);
  advance(86400000);
  assert.deepEqual(await open().market.measure(body), { ok: true });
  assert.equal(
    (
      await market.measure({
        ...body,
        proof: { ...body.proof, eventId: randomUUID() },
      })
    ).ok,
    false,
  );
});

test("USD collections preserve fractional shares and only include whole invoices", () => {
  const line = {
    currency: "USD",
    grossMicros: 20000,
    publisherMicros: 16000,
    feeMicros: 4000,
  };
  assert.equal(collectionPlan([line]), null);
  assert.deepEqual(collectionPlan(Array(26).fill(line)), {
    count: 25,
    amount: 50,
    publisherAmount: 40,
  });
  assert.throws(() => collectionPlan([{ ...line, feeMicros: 1 }]));
});

test("sandbox settlement verifies signed callbacks, retries and connected payout reversals", async (t) => {
  await assert.rejects(
    configuredSandbox({ MATINEE_STRIPE_KEY: "invalid" }),
    /sandbox/,
  );
  const stripe = new Stripe(randomUUID());
  const webhookSecret = randomUUID(),
    connectSecret = randomUUID();
  const payments = stripeSandbox({
    stripe,
    origin: "https://example.org",
    webhookSecret,
    connectSecret,
  });
  let active = false,
    creating = 0,
    session,
    attempt;
  stripe.v2.core.accounts.create = async (data) => {
    assert.equal(data.metadata.publisher, "sage");
    creating++;
    return { livemode: false, id: "acct_sage" };
  };
  stripe.v2.core.accounts.retrieve = async () => ({
    livemode: false,
    configuration: {
      recipient: {
        capabilities: {
          stripe_balance: {
            stripe_transfers: { status: active ? "active" : "pending" },
          },
        },
      },
    },
  });
  stripe.v2.core.accountLinks.create = async ({ account }) => ({
    url: "https://example.org/" + account,
  });
  stripe.checkout.sessions.create = async (data, opts) => {
    assert.equal(
      data.payment_intent_data.transfer_data.destination,
      "acct_sage",
    );
    assert.equal(data.payment_intent_data.application_fee_amount, 20);
    assert.equal(opts.idempotencyKey, data.client_reference_id);
    if (!attempt) {
      attempt = opts.idempotencyKey;
      throw Error("transport error");
    }
    session = {
      ...data,
      id: randomUUID(),
      currency: "usd",
      amount_total: data.line_items[0].price_data.unit_amount,
      livemode: false,
      url: "https://example.org/checkout",
      payment_status: "unpaid",
    };
    return session;
  };
  const { market, publish, manage, watch, input, open, advertiser } =
    await setup(t, { payments, priceMicros: 1000000 });
  assert.equal((await publish("checkout", {})).code, "forbidden");
  assert.equal((await manage("checkout")).code, "publisher_not_ready");
  assert.ok(
    (
      await publish("onboard", {
        email: "publisher@example.org",
        country: "US",
      })
    ).url,
  );
  assert.ok((await publish("onboard", {})).url);
  assert.equal(creating, 1);
  assert.equal((await publish("payouts", {})).ready, false);
  active = true;
  assert.equal((await manage("checkout")).code, "nothing_to_collect");
  assert.ok(
    (await publish("complete", watch(await publish("reserve", input)))).ok,
  );
  const { invoice } = await manage("invoice", { requestId: randomUUID() });
  await assert.rejects(manage("checkout"), /transport/);
  const first = await manage("checkout");
  assert.equal(first.id, attempt);
  assert.deepEqual(await manage("checkout"), first);
  function send(type, object, account, id = randomUUID(), created = 123) {
    const payload = JSON.stringify({
      id,
      type,
      account,
      created,
      livemode: false,
      data: { object },
    });
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: account ? connectSecret : webhookSecret,
    });
    return market.webhook(Buffer.from(payload), signature, !!account);
  }
  assert.equal(
    market.webhook(Buffer.from("{}"), "bad", false).code,
    "signature_invalid",
  );
  assert.equal(
    send("checkout.session.completed", { ...session, amount_total: 5 }).code,
    "session_mismatch",
  );
  assert.ok(send("checkout.session.expired", session).ok);
  const second = await manage("checkout");
  assert.notEqual(first.id, second.id);
  assert.equal(second.amount, 100);
  assert.ok(send("checkout.session.completed", session).ok);
  assert.equal((await manage("checkout")).status, "processing");
  assert.equal(
    send("checkout.session.expired", session).code,
    "session_mismatch",
  );
  assert.equal(
    send("checkout.session.async_payment_succeeded", session).code,
    "session_mismatch",
  );
  const paid = {
    ...session,
    payment_status: "paid",
    payment_intent: "pi_test",
  };
  for (let i = 0; i < 2; i++)
    assert.ok(
      send(
        "checkout.session.async_payment_succeeded",
        paid,
        undefined,
        "evt_paid",
      ).ok,
    );
  assert.ok(send("checkout.session.completed", session).ok);
  assert.equal((await manage("checkout")).code, "nothing_to_collect");
  const { rows } = await open().market.request(
    advertiser.token,
    "collections",
    { campaignId: pilotCampaign.id },
  );
  assert.equal(rows[0].invoiceId, invoice.id);
  assert.equal(rows[0].state, "paid");
  assert.equal(rows[0].publisherAmount, 80);
  const collectionId = rows[0].id;
  assert.equal((await publish("refund", { collectionId })).code, "forbidden");
  assert.equal(
    (await manage("refund", { collectionId: randomUUID() })).code,
    "unknown_collection",
  );
  assert.equal((await manage("refund", { collectionId })).refund, "requested");
  assert.equal((await manage("refund", { collectionId })).refund, "requested");
  assert.equal(market.reviewQueue()[0].collectionId, collectionId);
  let attempts = 0,
    request;
  const refund = {
    id: "re_test",
    amount: 100,
    currency: "usd",
    payment_intent: "pi_test",
    livemode: false,
    status: "pending",
  };
  stripe.refunds.create = async (data, opts) => {
    assert.equal(data.amount, 100);
    assert.equal(data.reverse_transfer, true);
    assert.equal(data.refund_application_fee, true);
    assert.equal(data.payment_intent, paid.payment_intent);
    if (!attempts++) {
      request = opts.idempotencyKey;
      throw Error("timeout");
    }
    assert.equal(opts.idempotencyKey, request);
    return refund;
  };
  await assert.rejects(market.reviewRefund(collectionId, true), /timeout/);
  assert.equal(
    (await open().market.reviewRefund(collectionId, true)).refund,
    "submitted",
  );
  assert.equal(
    (await market.reviewRefund(collectionId, true)).refund,
    "submitted",
  );
  assert.equal(attempts, 2);
  assert.equal(
    send("refund.created", { ...refund, amount: 120 }).code,
    "adjustment_mismatch",
  );
  assert.ok(send("refund.created", refund).ok);
  assert.ok(
    send(
      "refund.updated",
      { ...refund, status: "succeeded" },
      undefined,
      "ref_done",
      126,
    ).ok,
  );
  assert.ok(send("refund.created", refund).ok);
  const dispute = {
    id: "dp_test",
    amount: 60,
    currency: "usd",
    payment_intent: "pi_test",
    status: "needs_response",
    evidence_details: { due_by: 100000 },
    reason: "fraudulent",
  };
  assert.ok(send("charge.dispute.created", dispute).ok);
  assert.equal(market.reviewQueue()[0].due, 100000);
  assert.ok(
    send(
      "charge.dispute.closed",
      { ...dispute, status: "won" },
      undefined,
      "dp_close",
      130,
    ).ok,
  );
  assert.ok(send("charge.dispute.updated", dispute).ok);
  const [adjusted] = (await manage("collections")).rows;
  assert.equal(adjusted.refund, "succeeded");
  assert.deepEqual(market.reviewQueue(), []);
  assert.deepEqual(
    adjusted.adjustments.map((a) => a.status),
    ["won", "succeeded"],
  );
  assert.equal((await manage("checkout")).code, "nothing_to_collect");
  const payout = { id: "po_test", amount: 80, currency: "usd", status: "paid" };
  assert.equal(
    send("payout.paid", payout, "acct_other").code,
    "unknown_recipient",
  );
  assert.ok(send("payout.paid", payout, "acct_sage").ok);
  assert.equal(
    send("payout.updated", { ...payout, amount: 79 }, "acct_sage").code,
    "payout_mismatch",
  );
  const snapshot = [
    {
      kind: "payment",
      id: "pi_test",
      status: "paid",
      amount: 100,
      publisherAmount: 80,
      currency: "usd",
      destination: "acct_sage",
    },
    {
      kind: "refund",
      id: refund.id,
      status: "succeeded",
      amount: 100,
      currency: "usd",
      paymentIntent: "pi_test",
    },
    {
      kind: "dispute",
      id: dispute.id,
      status: "won",
      amount: 60,
      currency: "usd",
      paymentIntent: "pi_test",
    },
    { kind: "payout", ...payout, destination: "acct_sage" },
  ];
  assert.equal(market.reconcileFinance(snapshot).matched, 4);
  assert.ok(open().market.reconcileFinance(snapshot).ok);
  assert.throws(
    () => market.reconcileFinance([...snapshot, snapshot[0]]),
    /Duplicate/,
  );
  const broken = market.reconcileFinance([
    { ...snapshot[0], publisherAmount: 75 },
    snapshot[1],
    { ...snapshot[2], id: "other" },
  ]);
  assert.deepEqual(broken.different[0].fields, ["publisherAmount"]);
  assert.equal(broken.missing.length, 2);
  assert.equal(broken.extra[0].id, "other");
  assert.equal((await manage("report")).finance.netCollected, 0);
  assert.ok(
    send(
      "payout.failed",
      { ...payout, status: "failed" },
      "acct_sage",
      randomUUID(),
      124,
    ).ok,
  );
  assert.ok(send("payout.paid", payout, "acct_sage", randomUUID(), 125).ok);
  assert.equal((await publish("payouts", {})).payouts[0].status, "failed");
  assert.deepEqual(market.reconcileFinance(snapshot).different[0].fields, [
    "status",
  ]);
});

test("independently signed exports reconcile event identity and both measured durations", async (t) => {
  const {
    provider,
    market,
    input,
    watch,
    publish,
    manage,
    advance,
    open,
    advertiser,
  } = await setup(t, { independent: true });
  const body = watch(await publish("reserve", input));
  assert.ok((await market.measure(body)).ok);
  const { invoice } = await manage("invoice", { requestId: randomUUID() });
  const event = { eventId: body.proof.eventId, ...body.measurement };
  const sign = (events, delta = 0) =>
    provider.signAudit({
      campaignId: invoice.campaignId,
      invoiceId: invoice.id,
      issuedAt: invoice.issuedAt + delta,
      events,
    });
  const first = sign([
    { ...event, playedMs: 1 },
    { ...event, eventId: "other" },
  ]);
  assert.equal(
    market.audit({ ...first, events: [event] }).code,
    "proof_invalid",
  );
  assert.equal(market.audit(sign([event, event])).code, "invalid_request");
  assert.ok(market.audit(first).ok);
  assert.ok(market.audit(first).ok);
  const [result] = (await manage("report")).audits;
  assert.deepEqual(result.different, [event.eventId]);
  assert.deepEqual(result.extra, ["other"]);
  advance(5);
  assert.ok(market.audit(sign([], 1)).ok);
  assert.deepEqual((await manage("report")).audits[0].missing, [event.eventId]);
  assert.ok(market.audit(sign([event], 2)).ok);
  assert.equal(market.audit(first).code, "audit_stale");
  assert.equal(
    (
      await open().market.request(advertiser.token, "report", {
        campaignId: invoice.campaignId,
      })
    ).audits[0].matched,
    1,
  );
});

test("partner codes are single use and sessions enforce origin, CSRF, expiry and credential rotation", async (t) => {
  const { market, advertiser, publisher, terms } = await setup(t);
  let now = 0;
  const origin = "https://portal.example.org";
  const server = createMarketServer(market, { origin, now: () => now });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const code = async (token) =>
    (
      await (
        await fetch(base + "/v1/portal", {
          method: "POST",
          headers: { authorization: "Bearer " + token },
        })
      ).json()
    ).code;
  const post = (data, cookie = "", site = origin) =>
    fetch(base + "/partner", {
      method: "POST",
      body: new URLSearchParams(data),
      headers: { origin: site, cookie },
      redirect: "manual",
    });
  const read = async (cookie) =>
    (await fetch(base + "/partner", { headers: { cookie } })).text();
  const login = async (token) => {
    const data = { action: "login", code: await code(token) };
    const res = await post(data);
    assert.equal(res.status, 303);
    assert.equal((await post(data)).status, 401);
    const cookie = res.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly.*SameSite=Lax.*Secure/);
    return cookie.split(";")[0];
  };
  const stale = await code(publisher.token);
  now = 61000;
  assert.equal((await post({ action: "login", code: stale })).status, 401);
  const session = await login(advertiser.token);
  const page = await read(session);
  assert.ok(!page.includes(advertiser.token));
  assert.match(page, /Pause delivery/);
  const csrf = page.match(/name="csrf" value="([^"]+)"/)[1];
  const fields = {
    action: "delivery",
    campaignId: terms.campaign.id,
    active: "false",
    csrf,
  };
  assert.equal(
    (await post(fields, session, "https://example.org")).status,
    403,
  );
  assert.equal((await post({ ...fields, csrf: "" }, session)).status, 403);
  assert.equal((await post(fields, session)).status, 303);
  assert.match(await read(session), /Activate delivery/);
  const pub = await login(publisher.token);
  assert.match(await read(pub), /Bank payouts/);
  assert.doesNotMatch(await read(pub), /Activate delivery/);
  market.rotate(publisher.id);
  assert.match(await read(pub), /Partner access/);
  now += 1800000;
  assert.match(await read(session), /Partner access/);
});

test("signed watches must fit the reservation and cannot double count the same time", async (t) => {
  const { input, watch, publish, market, open, provider, advance, manage } =
    await setup(t, { independent: true });
  const reserve = () =>
    publish("reserve", { ...input, requestId: randomUUID() });
  const one = await reserve(),
    two = await reserve();
  const original = watch(one);
  function change(body, claim) {
    return { ...body, claim, proof: provider.signCompletion(claim, body) };
  }
  const early = change(original, {
    ...original.claim,
    startedAt: original.claim.startedAt - 1000,
  });
  assert.equal((await market.measure(early)).code, "watch_outside_reservation");
  advance(-film.durationMs);
  const overlap = watch(two);
  const results = await Promise.all([
    market.measure(original),
    open().market.measure(overlap),
  ]);
  assert.equal(results.filter((x) => x.ok).length, 1);
  assert.ok(results.some((x) => x.code === "watch_overlap"));
  assert.equal((await manage("report")).completed, 1);
  const retry = watch(results[0].ok ? two : one);
  assert.ok((await market.measure(retry)).ok);
  assert.equal((await manage("report")).completed, 2);
});

test("independent collections require matching evidence and retain every signed correction", async (t) => {
  let created = 0;
  const payments = {
    createRecipient: async () => "acct_test",
    onboarding: async () => "https://example.org",
    ready: async () => true,
    checkout: async () => ({
      id: "cs_" + ++created,
      url: "https://example.org/pay/" + created,
    }),
    retireCheckout: async (batch) => ({
      ...checkoutObject(batch),
      status: "expired",
    }),
  };
  const { input, watch, publish, market, open, provider, manage, advertiser } =
    await setup(t, { independent: true, payments, priceMicros: 1000000 });
  await publish("onboard", { email: "sage@example.org", country: "US" });
  const body = watch(await publish("reserve", input));
  assert.ok((await market.measure(body)).ok);
  const { invoice } = await manage("invoice", { requestId: randomUUID() });
  const entry = { eventId: body.proof.eventId, ...body.measurement };
  const report = (n, events) =>
    provider.signAudit({
      invoiceId: invoice.id,
      campaignId: invoice.campaignId,
      issuedAt: invoice.issuedAt + n,
      events,
    });
  assert.equal((await manage("checkout")).code, "measurement_pending");
  const bad = report(1, [{ ...entry, visibleMs: 4200 }]);
  assert.ok(market.audit(bad).ok);
  assert.equal((await manage("checkout")).code, "measurement_mismatch");
  assert.equal(created, 0);
  assert.ok(market.audit(report(2, [entry])).ok);
  const session = await manage("checkout");
  assert.equal(session.url, "https://example.org/pay/1");
  assert.ok(market.audit(report(3, [])).ok);
  assert.equal((await manage("checkout")).code, "measurement_mismatch");
  assert.equal(
    market.reconcileFinance([]).exceptions[0].reason,
    "measurement_mismatch",
  );
  const history = await open().market.request(
    advertiser.token,
    "auditHistory",
    { invoiceId: invoice.id },
  );
  assert.deepEqual(
    history.reports.map((r) => r.matched),
    [0, 1, 0],
  );
  assert.equal(history.reports[2].different[0], entry.eventId);
  assert.ok(market.audit(report(4, [entry])).ok);
  assert.equal((await manage("checkout")).code, "checkout_retiring");
  assert.equal(created, 1);
  assert.ok((await open().market.retireCheckouts()).ok);
  const replacement = await manage("checkout");
  assert.notEqual(replacement.id, session.id);
  assert.equal(replacement.url, "https://example.org/pay/2");
  assert.deepEqual(
    await open().market.request(advertiser.token, "checkout", {
      campaignId: invoice.campaignId,
    }),
    replacement,
  );
  assert.equal(created, 2);
  assert.deepEqual(market.reviewQueue(), []);
  assert.equal((await manage("report")).credits, 40);
});

test("a combined payment is counted once and the offline comparison is read only", async (t) => {
  const payments = {
    createRecipient: async () => "acct_test",
    onboarding: async () => "https://example.org",
    ready: async () => true,
    checkout: async () => ({ id: "cs_test", url: "https://example.org/pay" }),
    verify: (event) => event,
  };
  const { market, path, watch, publish, manage, input } = await setup(t, {
    priceMicros: 250000,
    payments,
  });
  await publish("onboard", { email: "sage@example.org", country: "US" });
  for (let n = 0; n < 2; n++) {
    assert.ok(
      (
        await publish(
          "complete",
          watch(
            await publish("reserve", { ...input, requestId: randomUUID() }),
          ),
        )
      ).ok,
    );
    await manage("invoice", { requestId: randomUUID() });
  }
  const batch = await manage("checkout");
  assert.equal(batch.amount, 50);
  const session = {
    id: "cs_test",
    mode: "payment",
    client_reference_id: batch.id,
    metadata: { collection: batch.id },
    amount_total: 50,
    currency: "usd",
    payment_status: "paid",
    payment_intent: "pi_two",
  };
  assert.ok(
    market.webhook(
      {
        id: "evt_test",
        livemode: false,
        type: "checkout.session.completed",
        data: { object: session },
      },
      null,
      false,
    ).ok,
  );
  const { finance, invoices } = await manage("report");
  assert.equal(invoices.length, 2);
  assert.equal(finance.invoicedMicros, 500000);
  assert.equal(finance.netCollected, 50);
  const file = path + ".json";
  const run = (data) => {
    writeFileSync(file, JSON.stringify(data));
    return spawnSync(
      process.execPath,
      ["--experimental-sqlite", "server/reconcile.mjs", file],
      { encoding: "utf8", env: { ...process.env, MATINEE_MARKET_DB: path } },
    );
  };
  const payment = {
    kind: "payment",
    id: "pi_two",
    amount: 50,
    status: "paid",
    currency: "usd",
    publisherAmount: 40,
    destination: "acct_test",
  };
  assert.equal(run([payment]).status, 0);
  const mismatch = run([{ ...payment, amount: 51 }]);
  assert.equal(mismatch.status, 2);
  assert.deepEqual(JSON.parse(mismatch.stdout).different[0].fields, ["amount"]);
  assert.equal((await manage("report")).finance.netCollected, 50);
});

test("reopening with a missing independent flag cannot downgrade provider requirements", async (t) => {
  const { path, provider, publisher } = await setup(t, { independent: true });
  const other = openCampaignStore({
    path,
    secret: randomUUID(),
    verifyCompletion: provider.verifyCompletion,
  });
  try {
    assert.equal(
      (await other.market.request(publisher.token, "complete", {})).code,
      "measurement_required",
    );
  } finally {
    other.close();
  }
});

function checkoutObject(batch) {
  return {
    id: batch.session,
    livemode: false,
    mode: "payment",
    client_reference_id: batch.id,
    metadata: { collection: batch.id },
    amount_total: batch.amount,
    currency: "usd",
    payment_status: "unpaid",
    status: "open",
  };
}

// Stripe signs the raw callback bytes locally. Only the transport is stubbed.
async function correctionFixture(t) {
  const stripe = new Stripe(randomUUID());
  const secret = randomUUID();
  const payments = stripeSandbox({
    stripe,
    origin: "https://example.org",
    webhookSecret: secret,
    connectSecret: randomUUID(),
  });
  payments.createRecipient = async () => "acct_test";
  payments.onboarding = async () => "https://example.org";
  payments.ready = async () => true;
  let session;
  const creates = [];
  stripe.checkout.sessions.create = async (data, options) => {
    creates.push(options.idempotencyKey);
    const id = data.client_reference_id;
    session = {
      ...checkoutObject({ id, amount: 100, session: "cs_" + id }),
      url: "https://example.org/pay/" + id,
    };
    return session;
  };
  stripe.checkout.sessions.retrieve = async () => session;
  stripe.checkout.sessions.expire = async (id, body, { idempotencyKey }) => {
    if (
      id !== session.id ||
      idempotencyKey !== "expire_" + session.metadata.collection
    )
      throw Error("wrong session");
    return { ...session, status: "expired", url: null };
  };
  function send(type, object = session, id = randomUUID()) {
    const payload = JSON.stringify({
      id,
      type,
      created: 123,
      livemode: false,
      data: { object },
    });
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret,
    });
    return market.webhook(Buffer.from(payload), signature, false);
  }
  const fixture = await setup(t, {
    payments,
    independent: true,
    priceMicros: 1000000,
  });
  const { publish, manage, input, provider, market, watch } = fixture;
  await publish("onboard", { email: "sage@example.org", country: "US" });
  const body = watch(await publish("reserve", input));
  assert.ok((await market.measure(body)).ok);
  const { invoice } = await manage("invoice", { requestId: randomUUID() });
  const report = (revision, visibleMs = 8000) =>
    provider.signAudit({
      invoiceId: invoice.id,
      campaignId: invoice.campaignId,
      issuedAt: invoice.issuedAt + revision,
      events: [{ eventId: body.proof.eventId, playedMs: 8000, visibleMs }],
    });
  assert.ok(market.audit(report(1)).ok);
  return { ...fixture, report, creates, send, stripe, session: () => session };
}

test("a late report during creation hides the link and retries retirement across stores", async (t) => {
  const { stripe, manage, market, report, session, open, advance, creates } =
    await correctionFixture(t);
  const api = stripe.checkout.sessions;
  const create = api.create;
  api.create = async (...args) => {
    const row = await create(...args);
    assert.ok(market.audit(report(2, 6200)).ok);
    return row;
  };
  assert.deepEqual(await manage("checkout"), {
    ok: false,
    code: "measurement_mismatch",
  });
  assert.ok(market.audit(report(2, 6200)).ok);
  assert.equal(market.reviewQueue()[0].revision, 1);
  assert.ok(market.audit(report(3)).ok);
  const retrieve = api.retrieve;
  api.retrieve = async () => {
    throw Error("transport");
  };
  const retry = await market.retireCheckouts();
  assert.equal(retry.results[0].code, "retirement_retry");
  const other = open().market;
  assert.deepEqual((await other.retireCheckouts()).results, []);
  advance(30000);
  const expire = api.expire;
  let calls = 0;
  api.expire = async (...args) => {
    calls++;
    return expire(...args);
  };
  api.retrieve = async () => ({ ...session(), amount_total: 9 });
  assert.equal(
    (await other.retireCheckouts()).results[0].code,
    "session_mismatch",
  );
  assert.equal(calls, 0);
  assert.equal((await manage("checkout")).code, "checkout_retiring");
  advance(60000);
  api.retrieve = retrieve;
  const jobs = await Promise.all([
    market.retireCheckouts(),
    other.retireCheckouts(),
  ]);
  assert.ok(jobs.every((r) => r.ok));
  assert.equal(calls, 1);
  assert.equal(creates.length, 1);
  assert.deepEqual(other.reviewQueue(), []);
  assert.ok(market.reconcileFinance([]).ok);
});

test("signed payment during retirement stays attached and review is specific to the finding", async (t) => {
  const { market, manage, report, session, send, stripe, open, creates } =
    await correctionFixture(t);
  const batch = await manage("checkout");
  assert.ok(market.audit(report(2, 6200)).ok);
  const processing = {
    ...session(),
    status: "complete",
    payment_intent: "pi_race",
  };
  stripe.checkout.sessions.retrieve = async () => processing;
  assert.equal(
    (await market.retireCheckouts()).results[0].status,
    "awaiting_webhook",
  );
  assert.ok(send("checkout.session.completed", processing).ok);
  assert.equal(market.reviewQueue()[0].reason, "payment_processing");
  const paid = { ...processing, payment_status: "paid" };
  for (let n = 0; n < 2; n++)
    assert.ok(
      send("checkout.session.async_payment_succeeded", paid, "evt_paid").ok,
    );
  const rows = [
    {
      kind: "payment",
      id: "pi_race",
      currency: "usd",
      status: "paid",
      amount: 100,
      destination: "acct_test",
      publisherAmount: 80,
    },
  ];
  assert.equal(market.reconcileFinance(rows).ok, false);
  assert.equal(market.reviewQueue()[0].reason, "measurement_review");
  assert.equal(
    market.reviewMeasurement(batch.id, 1, " ").code,
    "review_note_required",
  );
  assert.equal(
    market.reviewMeasurement(batch.id, 1, "Check").code,
    "measurement_unresolved",
  );
  assert.equal(
    (await manage("reviewMeasurement", { id: batch.id })).code,
    "forbidden",
  );
  assert.ok(market.audit(report(3)).ok);
  assert.equal(market.reconcileFinance(rows).ok, false);
  const again = open().market;
  for (let n = 0; n < 2; n++)
    assert.equal(
      again.reviewMeasurement(batch.id, 1, "Matched signed history").outcome,
      "evidence_confirmed",
    );
  assert.ok(market.reconcileFinance(rows).ok);
  assert.deepEqual(again.reviewQueue(), []);
  assert.ok(market.audit(report(4, 6200)).ok);
  assert.equal(
    market.reviewMeasurement(batch.id, 1, "Prior result").code,
    "review_stale",
  );
  assert.equal(again.reviewQueue()[0].revision, 2);
  const refund = {
    id: "re_race",
    payment_intent: "pi_race",
    amount: 100,
    currency: "usd",
    status: "succeeded",
  };
  assert.ok(send("refund.updated", refund).ok);
  assert.equal(
    market.reviewMeasurement(batch.id, 2, "Refund confirmed").outcome,
    "refunded",
  );
  assert.deepEqual(again.reviewQueue(), []);
  assert.ok(send("refund.failed", { ...refund, status: "failed" }).ok);
  assert.equal(again.reviewQueue()[0].revision, 3);
  assert.equal((await manage("checkout")).code, "nothing_to_collect");
  assert.equal(creates.length, 1);
  const { finance, credits } = await manage("report");
  assert.equal(finance.netCollected, 100);
  assert.equal(credits, 40);
});

test("creation timeouts reuse the same key and respect the retry window", async (t) => {
  const { market, manage, report, stripe, advance, creates } =
    await correctionFixture(t);
  const create = stripe.checkout.sessions.create;
  stripe.checkout.sessions.create = async (...args) => {
    await create(...args);
    throw Error("lost response");
  };
  await assert.rejects(manage("checkout"), /lost response/);
  assert.ok(market.audit(report(2, 6200)).ok);
  assert.equal(
    (await market.retireCheckouts()).results[0].code,
    "retirement_retry",
  );
  assert.equal(creates.length, 2);
  assert.equal(creates[0], creates[1]);
  advance(23 * 3600000);
  assert.deepEqual((await market.retireCheckouts()).results, []);
  assert.equal(market.reviewQueue()[0].reason, "collection_review");
  assert.equal(creates.length, 2);
});

test("a signed webhook can bind the original session before Checkout creation returns", async (t) => {
  const { market, manage, report, stripe, send, session } =
    await correctionFixture(t);
  const create = stripe.checkout.sessions.create;
  stripe.checkout.sessions.create = async (...args) => {
    const row = await create(...args);
    market.audit(report(2, 6200));
    assert.ok(
      send("checkout.session.completed", {
        ...row,
        payment_status: "paid",
        payment_intent: "pi_first",
      }).ok,
    );
    return row;
  };
  assert.equal((await manage("checkout")).code, "measurement_mismatch");
  assert.deepEqual((await market.retireCheckouts()).results, []);
  assert.equal(market.reviewQueue()[0].state, "paid");
  assert.equal(
    send("checkout.session.expired", { ...session(), id: "wrong" }).code,
    "session_mismatch",
  );
  assert.equal((await manage("report")).finance.netCollected, 100);
});

test("a signed expiry cannot free a mismatched invoice for a second charge", async (t) => {
  const { market, manage, report, send, session } = await correctionFixture(t);
  const first = await manage("checkout");
  market.audit(report(2, 6200));
  const old = session();
  assert.ok(send("checkout.session.expired", { ...old, status: "expired" }).ok);
  assert.equal((await manage("checkout")).code, "measurement_mismatch");
  market.audit(report(3));
  const fresh = await manage("checkout");
  assert.notEqual(fresh.id, first.id);
  assert.equal(
    send("checkout.session.completed", {
      ...old,
      payment_status: "paid",
      payment_intent: "pi_conflict",
    }).code,
    "settlement_conflict",
  );
  assert.deepEqual(await manage("checkout"), fresh);
});
