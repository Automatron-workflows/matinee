// Optional sandbox transport. The standalone SDK and static demos exclude Stripe.

export function stripeSandbox({
  stripe,
  origin,
  webhookSecret,
  connectSecret,
}) {
  const base = new URL(origin);
  if (
    base.protocol !== "https:" ||
    !webhookSecret ||
    !connectSecret ||
    webhookSecret === connectSecret
  )
    throw new Error(
      "Configure HTTPS return URLs and separate Stripe webhook secrets.",
    );
  const links = (path) => new URL(path, base.origin).href;
  return {
    async createRecipient({ id, name, email, country }, key) {
      const account = await stripe.v2.core.accounts.create(
        {
          display_name: name,
          contact_email: email,
          identity: { country },
          dashboard: "express",
          metadata: { publisher: id },
          defaults: {
            responsibilities: {
              fees_collector: "application",
              losses_collector: "application",
            },
          },
          configuration: {
            recipient: {
              capabilities: {
                stripe_balance: { stripe_transfers: { requested: true } },
              },
            },
          },
        },
        { idempotencyKey: key },
      );
      if (account.livemode !== false)
        throw new Error("Expected a sandbox account.");
      return account.id;
    },
    async onboarding(account) {
      const link = await stripe.v2.core.accountLinks.create({
        account,
        use_case: {
          type: "account_onboarding",
          account_onboarding: {
            refresh_url: links("/onboarding/refresh"),
            return_url: links("/onboarding/return"),
          },
        },
      });
      return link.url;
    },
    async ready(id) {
      const account = await stripe.v2.core.accounts.retrieve(id, {
        include: ["configuration.recipient"],
      });
      return (
        account.livemode === false &&
        account.configuration?.recipient?.capabilities?.stripe_balance
          ?.stripe_transfers?.status === "active"
      );
    },
    async checkout(batch) {
      const fee = batch.amount - batch.publisher_amount;
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          adaptive_pricing: { enabled: false },
          client_reference_id: batch.id,
          integration_identifier: "matinee_" + batch.suffix,
          metadata: { collection: batch.id },
          success_url: links("/billing/return"),
          cancel_url: links("/billing/cancel"),
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "usd",
                unit_amount: batch.amount,
                product_data: { name: "Matinee sponsored watches" },
              },
            },
          ],
          payment_intent_data: {
            transfer_data: { destination: batch.destination },
            ...(fee ? { application_fee_amount: fee } : {}),
            metadata: { collection: batch.id },
          },
        },
        { idempotencyKey: batch.id },
      );
      if (session.livemode !== false || !session.id || !session.url)
        throw new Error("Expected sandbox Checkout.");
      return { id: session.id, url: session.url };
    },
    async retireCheckout(batch) {
      const session = await stripe.checkout.sessions.retrieve(batch.session);
      if (
        session.livemode !== false ||
        session.id !== batch.session ||
        session.metadata?.collection !== batch.id ||
        session.client_reference_id !== batch.id ||
        session.mode !== "payment" ||
        session.currency !== "usd" ||
        session.amount_total !== batch.amount ||
        session.payment_status !== "unpaid" ||
        session.status !== "open"
      )
        return session;
      return stripe.checkout.sessions.expire(
        batch.session,
        {},
        { idempotencyKey: "expire_" + batch.id },
      );
    },
    refund(batch, key) {
      return stripe.refunds.create(
        {
          payment_intent: batch.intent,
          amount: batch.amount,
          reverse_transfer: true,
          ...(batch.amount > batch.publisher_amount
            ? { refund_application_fee: true }
            : {}),
          metadata: { request: key, collection: batch.id },
        },
        { idempotencyKey: key },
      );
    },
    verify(body, signature, connected) {
      return stripe.webhooks.constructEvent(
        body,
        signature,
        connected ? connectSecret : webhookSecret,
      );
    },
  };
}

export async function configuredSandbox(env) {
  const key = env.MATINEE_STRIPE_KEY;
  if (!key) return;
  if (!/^(rk|sk)_test_/.test(key))
    throw new Error("Only Stripe sandbox keys are accepted.");
  const { default: Stripe } = await import("stripe");
  return stripeSandbox({
    stripe: new Stripe(key, {
      apiVersion: "2026-11-18.endive",
      maxNetworkRetries: 2,
    }),
    origin: env.MATINEE_RETURN_ORIGIN,
    webhookSecret: env.MATINEE_STRIPE_WEBHOOK_SECRET,
    connectSecret: env.MATINEE_CONNECT_WEBHOOK_SECRET,
  });
}
