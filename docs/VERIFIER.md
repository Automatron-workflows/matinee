# Server verifier

Matinee ships a small Node HTTP verifier as a working example. It is separate
from the browser demo. It owns a server secret, validates a completion claim
against the published ad definition, issues a signed receipt and credits a
session ledger exactly once.

The standalone verifier uses in memory sessions. The separate
[account API](#account-api) adds durable grants, service accounts, signed
evidence and optional sandbox billing.

## Run it

Use Node 22.12 or newer. After `npm ci --ignore-scripts`, run
`npm run demo:verifier` to exercise both endpoints on an ephemeral loopback
port with a synthetic provider. [The example](../examples/verifier.mjs)
expects a missing proof to fail with 422, one grant to succeed and replay to
fail with 409. It checks that rejection leaves the session unchanged and
closes the server. No secret file or configuration is needed.

For a longer running instance, start the standalone server with a fresh
process secret. This shell command works in bash and zsh.

```sh
MATINEE_SERVER_SECRET="$(node -p "require('node:crypto').randomUUID()")" npm run serve
```

The standalone command accepts claims without provider evidence by default.
See [optional completion proof](#optional-completion-proof) for the provider
hook. The default address is `http://127.0.0.1:8787/`. Set `PORT=0` to use
an available port. Append `health` to the printed address to check the server.
Set `MATINEE_MAX_ADS` to change the session cap. The default cap is 3.

The bundled ad definition is `examples/ad.json`, the same 8 second Still film
the demo uses.

## Endpoints

### `GET /health`

```json
{ "ok": true }
```

### `POST /matinee/verify`

Validate a completion claim and issue a signed receipt. The example timestamps
are illustrative. Generate a fresh claim with `node bin/matinee.mjs sample`
and use the actual returned receipt for redemption.

```json
{
  "claim": {
    "version": 1,
    "adId": "still-matinee",
    "sessionId": "ses_example",
    "startedAt": 1794926880000,
    "completedAt": 1794926888000,
    "elapsedMs": 8000,
    "reward": 40,
    "nonce": "nonce_abcdefghijklmnop"
  }
}
```

Responses:

- `200` `{ "ok": true, "receipt": { ... } }`
- `404` `{ "ok": false, "code": "ad_mismatch", "message": "..." }`
- `422` `{ "ok": false, "code": "claim_invalid", "message": "..." }`

### `POST /matinee/redeem`

Verify a receipt signature and credit a session ledger once.

```json
{
  "receipt": {
    "version": 1,
    "adId": "still-matinee",
    "sessionId": "ses_example",
    "startedAt": 1794926880000,
    "completedAt": 1794926888000,
    "elapsedMs": 8000,
    "reward": 40,
    "nonce": "nonce_abcdefghijklmnop",
    "receiptId": "rcpt_...",
    "issuedAt": 1794926888001,
    "signature": "..."
  }
}
```

Responses:

- `200` `{ "ok": true, "balance": 40, "adsWatched": 1, "receiptId": "rcpt_..." }`
- `401` `{ "ok": false, "code": "signature_invalid", "message": "..." }`
- `409` `{ "ok": false, "code": "receipt_used", "message": "..." }`
- `409` `{ "ok": false, "code": "session_cap", "message": "..." }`
- `422` `{ "ok": false, "code": "claim_invalid", "message": "..." }`

Malformed requests are rejected with `400`, `405`, `413`, `415` or `404`.

## What the verifier checks

- The claim belongs to a published ad and reward.
- The session id and nonce have a bounded shape.
- The active watch covers the duration.
- The claim is fresh and not from the future.
- The receipt signature verifies with the server secret, not the demo key.
- The receipt id matches the claim digest.
- The receipt is credited once per session.
- The completion nonce is used once per session.
- The session cap is enforced on the server.

## Optional completion proof

The default reference accepts a claim alone. To require separate evidence,
pass a `verifyCompletion(claim, proof)` function to `createMatineeVerifier` or
`createMatineeServer`. The callback may be asynchronous. Only an explicit
`true` allows issuance. An absent or refused proof returns `proof_invalid`
with HTTP 422. An unavailable provider stops issuance. Claim freshness is
checked again after the callback.

```js
import { createSyntheticProvider } from "./server/completion-proof.mjs";
import { createMatineeVerifier } from "./server/verifier.mjs";
import { stillAd } from "./examples/still-ad.mjs";

const provider = createSyntheticProvider();
const verifier = createMatineeVerifier({
  ads: [stillAd],
  secret: process.env.MATINEE_SERVER_SECRET,
  verifyCompletion: provider.verifyCompletion,
});
// The test fixture supplies a fresh claim.
const proof = provider.signCompletion(claim);
const result = await verifier.issue(claim, proof);
```

HTTP callers include `proof` beside `claim` on the verification endpoint.
Redemption and the version one receipt are unchanged. The synthetic fixture
uses a fresh Ed25519 key pair in memory and signs all eight claim fields.
Its signing helper has no HTTP route. The browser receives neither the
provider nor its keys. This tests a verifier interface only. A synthetic
signature does not establish independent viewing evidence.

## Session store contract

The verifier checks the signature before entering the transaction. The host
can pass a store to `createMatineeServer` or `createMatineeVerifier`. Custom
stores must implement `transact(sessionId, update)` in place of the earlier
separate read and write calls.

1. Serialize transactions for the same session across all workers. Supply
   `update(current, at)` with an isolated snapshot and the store's current
   time in milliseconds. Missing or expired records supply `undefined`.
2. The synchronous update checks receipt identity, nonce, freshness and cap.
   It returns a new record with the ledger, used nonces and `expiresAt`.
   The ledger includes balance, watch count, entries and used receipt IDs.
3. Commit the whole record atomically and return an independent snapshot,
   directly or through a promise. An exception discards every change.
   Rejections never refresh the deadline.

The example expires a session after 30 minutes without a successful grant.
This demo default exceeds the five minute claim lifetime plus clock skew.
The next successful write prunes expired records. A fresh claim can start a
new balance under the same ID after expiry. Old receipts remain stale.
The optional `read` and `has` helpers inspect the in memory example for tests.
Restarting the process clears the example store.

The browser demo runs independently and resets its wallet on reload or
explicit reset. It does not use the server's idle deadline.

## Account API

Run `npm run serve:market` on a trusted backend. Set `MATINEE_MARKET_DB` to
a private SQLite path outside the served project, `MATINEE_SERVER_SECRET` to the
issuer secret, `MATINEE_PROVIDER_ID` to the approved measurement provider and
`MATINEE_PROVIDER_PUBLIC_KEY_FILE` to its Ed25519 public PEM file. The server
listens on `127.0.0.1:8788` by default. Keep the loopback service behind a
trusted transport when connecting separate machines. The original
`npm run serve` remains a standalone verifier example.

Use a trusted administrative process with the same database and verifier
configuration to provision service accounts and approve reviewed terms.
The following example assumes a configured `store` from the campaign store
section and an operator supplied secure credential sink.

```js
const { market } = store;
const publisher = market.provision({ id: "sage", name: "Sage", role: "publisher" });
const advertiser = market.provision({ id: "still", name: "Still", role: "advertiser" });
await saveCredential(publisher.id, publisher.token);
await saveCredential(advertiser.id, advertiser.token);
market.approve({
  advertiserId: advertiser.id,
  campaign: reviewedCampaign,
  creative: approvedFilm,
  starts: startUtcMs,
  ends: endUtcMs,
});
```

Each account receives one random 256 bit bearer token. Store only its digest
in SQLite. `market.suspend(id)` disables the account. `market.rotate(id)`
returns a replacement token, invalidates the old token and enables the account.
These operator actions are local. Clients use a backend service account.
Keep tokens outside browser code, creative files and campaign exports.

Approve an unused, paused campaign whose publisher matches the account and
whose pilot provider matches the configured verifier. The studio uses a
synthetic provider by default. For a real provider, assign new approved terms
and a fresh campaign ID. Start and end times use Unix milliseconds.

Every action accepts JSON with `POST /v1/<action>` and an
`Authorization: Bearer <token>` header. The in process equivalent is
`await market.request(token, action, body)`. Send an empty object to
`account` to retrieve the account identity. Use unique opaque request IDs and
host session IDs of 8 to 128 letters, digits, underscores or hyphens.

| Role | Action | Body fields | Result |
| --- | --- | --- | --- |
| Advertiser | `delivery` | `campaignId, active` | Activate or pause owned inventory |
| Advertiser | `report` | `campaignId` | Schedule, available and reserved units, grants, unbilled totals and invoice history |
| Advertiser | `invoice` | `campaignId, requestId` | Invoice eligible watches, up to 250 per independent batch |
| Advertiser | `lines` | `invoiceId, after?` | Up to 100 provider event IDs, grant times and unit prices. Pass `next` as `after` until null |
| Publisher | `reserve` | `model, hostSession, requestId` | An approved campaign, reservation ID and expiry |
| Publisher | `release` | `hostSession, reservationId` | Return unused inventory |
| Publisher | `complete` | `hostSession, reservationId, claim, proof` | Grant credits once after verification |
| Publisher | `recover` | `hostSession, reservationId` | Retrieve the original receipt and model after a lost response |

The server selects the earliest ending eligible placement, with campaign ID
as the tie breaker. Holds last five minutes at most and end with the booking.
Both active holds and completed grants count toward the session cap and goal.
Retry a reservation with its original request ID. A closed reservation needs
a new opportunity. A pause stops fulfillment. Existing holds expire or can
be released. The provider signs the reservation ID with the publisher and
host session using the `matinee.reservation.v1` payload defined in
`server/provider.mjs`. Plain pilot signatures remain valid for unbooked pilots.

A successful grant creates one billable delivery. Its receipt, provider link
and reservation commit together. Invoice issuance attaches open deliveries
transactionally. In independent mode the oldest 250 eligible deliveries form
one invoice. Use fresh request IDs for subsequent batches. Retry with the same request ID to recover
the original invoice, even after new delivery. A fresh request with no open
deliveries returns `nothing_to_invoice`. The ledger uses integer USD millionths.
Invoices document usage and amounts due. The optional sandbox handles collection
and records connected account payouts separately.

## Closed beta

### Activate an account

From a trusted process call `market.invite({id, role})`. Choose `publisher` or
`advertiser`. Deliver the token once through a secure channel. Reissuing an
invitation invalidates the previous token. An invitation expires in 24 hours.

The partner backend sends `POST /v1/join` with the invitation as a bearer
token and a JSON body containing `name`. Save the returned service token
immediately. The operator controls identity and role. Activation consumes
the invitation in the account transaction. Use operator rotation if the
response is lost. There is no public account directory.

### Partner portal

Set `MATINEE_RETURN_ORIGIN` to the exact HTTPS origin, without a trailing
slash or path, to enable the server rendered portal. Serve the account server
behind a trusted TLS proxy. Use a dedicated host separate from the static site.
Local tests can use `http://127.0.0.1:8788` with payments disabled.

1. From the trusted partner backend, send `POST /v1/portal` with the service
   bearer token. Deliver the returned `code` privately to the authorized user.
   The code expires in 60 seconds. Never include it in a URL or access log.
2. Visit `/partner`, paste the code and sign in. The portal exchanges the code
   once and sets an opaque HttpOnly cookie. Sessions expire after 30 minutes.
   Each request rechecks account access. Rotation and suspension revoke access.
3. Advertisers can manage their campaigns, invoices, payment and refund requests.
   Publishers can open hosted onboarding and inspect payout history.
   `POST /v1/campaigns` returns only the caller's approved campaigns.
4. The return routes display current server records. If onboarding expires,
   reopen **Continue with Stripe**. Returning from Checkout alone grants nothing.

The portal has no client scripts. It checks the exact origin and a session
form token on changes. The portal keeps codes, sessions and their underlying
service credentials in process memory. Restarting clears them. Run one
instance until shared session storage and per person access controls exist.
Limit traffic at the proxy and keep request bodies and credentials out of logs.

### Require provider measurement

Set `MATINEE_INDEPENDENT=1` on every account server for the same database.
Use a dedicated database for this mode. After activation the database remembers
the requirement even when a server restarts without the flag. Restore the flag
to accept callbacks. Historical invoices without measurements require manual
review and cannot pass this check. For a separate report signing authority,
set `MATINEE_AUDIT_PUBLIC_KEY_FILE` to its Ed25519 public PEM file. Otherwise
the server uses the watch provider key. The local fixture uses two key pairs.
Embedded users pass `independent: true` with a provider signature verifier.
This blocks publisher completion submissions. Have the measurement service
send `POST /v1/measurement` with JSON fields `reservationId`, `claim`,
`measurement: {visibleMs, playedMs}` and `proof: {providerId, eventId, signature}`.
The signature authenticates this callback. Use the signed byte order in
[the protocol](PROTOCOL.md#provider-measurement). Provide the service with the
opaque host session and reservation over a trusted channel. Never send a
conversation or signing key. The provider must observe playback and visibility
itself. The included signer uses synthetic observations for testing.

An accepted callback returns only `{ok:true}`. Repeat identical submissions
safely. Use authenticated `recover` to get the original grant. Only show credit
after recovery succeeds. Invoice lines include both measured times when
available. Reconcile the event IDs with a separate provider export.

Send the measurement provider the invoice and campaign identifiers through a
trusted channel. Have the provider sign an export of its own observations and
post it to `/v1/audit`. See the [signed report format](PROTOCOL.md#invoice-reconciliation).
Embedded deployments also pass `verifyAudit` from `createAuditVerifier`. Reports
are limited to 500 unique events and 64 KiB. Keep beta invoice batches within
both limits. The advertiser report exposes `audits` with counts and event IDs
for missing, extra or differing observations. Only a full match permits
creation or retrieval of Checkout for the batch. The server checks again
after creating the session. A late mismatch flags the entire collection in
the same transaction as the report. The server immediately stops returning
the URL. A previously shared link may still work until the processor confirms
expiry. Correcting the report never restores that link. Watch grants remain
intact throughout.

### Closing an issued Checkout link

Upgrade with all old writers stopped. Open a backup copy of the database with
this version first. Startup creates the case tables and flags attached invoices
with missing or inconsistent evidence. On the first upgrade it also checks
retained discrepancies dated from the start of each collection. Review older
records separately if provider clocks differ or historical reports are missing.

The account server checks at startup and every five seconds. Embedded operators
call `await store.market.retireCheckouts()` on the same schedule. Each pass
claims up to eight jobs, retrieves the matching test session, and requests
expiry only for an open, unpaid session. Retry delays start at 30 seconds and
double to five minutes. Creation retries reuse the original key for at most
23 hours. A `collection_review` in the operator queue means investigate the
original attempt with the processor and recover its signed event before
retrying. Never create a second charge to resolve an uncertain outcome.

The advertiser sees `measurement_mismatch` while the report differs and
`checkout_retiring` if corrected evidence arrives before closure. Confirmed
unpaid expiry or failed payment releases the invoices. Request Checkout again
once all included reports match. A completed session waits for its signed
webhook. Processing and paid invoices stay attached.

Use the authenticated operator environment with private database access.
These methods are local to the trusted Node process. Partner credentials
cannot call them through HTTP. Inspect `store.market.reviewQueue()` for
`kind === "measurement"`, read the signed revisions and compare the payment
statement. For a paid collection only, record the decision with
`store.market.reviewMeasurement(collectionId, revision, note)`. Supply the
current revision and a nonempty note of at most 500 characters. The result is
`evidence_confirmed` after a full match or `refunded` after a confirmed full
refund. Unresolved evidence keeps the case open. A new mismatch or reversed
refund reopens review under a new revision. Reload before retrying a stale
review. The advertiser report exposes outcomes in `finance.checkoutCases`.
Notes stay private. Unresolved cases keep offline reconciliation open.

Use advertiser action `auditHistory` with `invoiceId` to read signed revisions
in descending order. Original payloads are available for new reports. Migrated
summaries retain their signatures but may have a null report. Preserve the
provider originals separately. This history is stored in SQLite and depends
on operator access controls.

In the partner portal, sign in as the advertiser and choose **Inspect
measurements** on an invoice. Compare the original callback with the signed
invoice report. The table puts discrepancies first and displays visible and
played time separately, down to milliseconds. An absent event has no timing
value. Use **Previous report** and **Next report** to inspect corrections.
The view is read only. An earlier revision never changes the current decision.
The portal checks invoice ownership on every request and omits the signature.

The Chrome rehearsal observes native video played ranges and subtracts
playback while the tab is hidden or less than half the card is in view.
It exercises a deliberately shortened export followed by a corrected export.
The test observer and signer are local and do not constitute third party
certification.

### Connect a Stripe sandbox

Run `npm ci --ignore-scripts` including development tools on the sandbox
server. Stripe is an optional development adapter. It stays out of both
browser builds. Without a key the account API returns `payments_disabled`.

| Setting | Value |
| --- | --- |
| `MATINEE_STRIPE_KEY` | Restricted test key with access to Accounts v2, Account Links and Checkout. Live keys are rejected. |
| `MATINEE_RETURN_ORIGIN` | HTTPS origin of your authenticated partner portal |
| `MATINEE_STRIPE_WEBHOOK_SECRET` | Platform event secret for `POST /v1/stripe` |
| `MATINEE_CONNECT_WEBHOOK_SECRET` | Separate connected account event secret for `POST /v1/connect` |

Forward the original body and Stripe signature over trusted transport.
Subscribe the platform to `checkout.session.completed`,
`checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`
and `checkout.session.expired`. For connected accounts receive `payout.created`,
`payout.updated`, `payout.paid`, `payout.failed` and `payout.canceled`.
Use snapshot events. Keep the database and secrets outside any served folder.

1. The publisher calls `onboard` with `email` and a two letter uppercase
   `country`. Open the returned Stripe hosted link only for that partner.
   The Express recipient uses platform responsibility for fees and losses.
   After account creation call `onboard` with an empty object to refresh.
   The portal handles `/onboarding/refresh` and `/onboarding/return`.
2. Call `payouts` with an empty object. The ready flag means transfers are
   active. A bank payout may still fail. Amounts use the currency's minor units.
3. The advertiser issues usage invoices, then calls `checkout` with
   `campaignId`. Follow the returned URL if present. The server combines the
   oldest whole invoices up to the largest exact cent split of at least
   $0.50 USD. Twenty five watches at two cents yield forty cents for Sage.
   `collection_threshold` leaves all invoices available for a later batch.
4. The partner portal handles `/billing/return` and `/billing/cancel`.
   Read `collections` for the campaign. Each invoice row repeats its batch
   totals in cents. Group by collection ID before summing. A signed paid
   Checkout event confirms payment. Expiry or failure releases invoices.
   Retries reuse the original creation key. Investigate ambiguous attempts
   after 23 hours before retrying with a new identity.
5. A destination charge routes the publisher share to its connected balance.
   Stripe schedules bank payouts separately and may pool several transfers.
   Read `payouts` for account history. A later failure can reverse paid status.

### Offline financial reconciliation

Initialize the market database with this version first. Work on a consistent
snapshot and keep the database, statement and output outside any served folder.
Supply a complete JSON array normalized to the following record shapes. The IDs
and amounts below are fictional. Omit records that do not exist.

```json
[
  {"kind":"payment","id":"pi_example","currency":"usd","amount":100,"status":"paid","destination":"acct_example","publisherAmount":80},
  {"kind":"refund","id":"re_example","currency":"usd","amount":10,"status":"succeeded","paymentIntent":"pi_example"},
  {"kind":"dispute","id":"dp_example","currency":"usd","amount":20,"status":"won","paymentIntent":"pi_example"},
  {"kind":"payout","id":"po_example","currency":"usd","amount":80,"status":"paid","destination":"acct_example"}
]
```

Run `MATINEE_MARKET_DB=/private/market.sqlite npm run reconcile -- /private/statement.json`.
The command reads a local file and opens SQLite in read only mode. Exit 0
means records match. Exit 2 means review the missing, extra or differing rows
and collection exceptions. Malformed input and duplicate identifiers fail the
run. Missing means Matinee has the record and the supplied statement does not.
No provider account or connection is used. An operator can also call
`market.reconcileFinance(rows)` with the same array.

Include each paid PaymentIntent once with its original publisher share. Use
minor units and lowercase currency codes. Include current refund and dispute
states and each connected payout separately. Do not allocate a pooled bank
payout to individual invoices. This compares supplied records and identifies
internal inconsistencies. It cannot attest to the statement source, verify
bank deposits, or calculate processing fees, taxes or reserves.

The authenticated campaign report includes `finance`. Invoice amounts use
USD millionths in `invoicedMicros`. Other monetary totals use cents. Net
collected deducts succeeded refunds and lost disputes from paid collections.
Open disputes appear separately. Investigate excess adjustments or mismatched
invoice and collection totals before relying on the net amount.

### Refunds and disputes

Subscribe the platform endpoint to `refund.created`, `refund.updated`,
`refund.failed` and `charge.dispute.created`, `charge.dispute.updated`,
`charge.dispute.closed`, `charge.dispute.funds_withdrawn` and
`charge.dispute.funds_reinstated`. Use a dedicated sandbox. An event for an
unknown payment returns an error so an early notification can be retried.

An advertiser posts `campaignId` and `collectionId` to `/v1/refund`. This
requests review of the entire paid collection, including all attached invoices.
The server derives the amount. Publisher accounts cannot request refunds.
Use the trusted administrative store with the same payment adapter and database.

```js
const queue = store.market.reviewQueue();
const result = await store.market.reviewRefund(collectionId, approved);
```

The operator supplies a reviewed collection ID and boolean decision. Approval
requests a full refund with transfer reversal and application fee refund when
present. The same request key protects retries. After 23 hours, investigate
uncertain requests in Stripe. A signed refund event confirms the result.
A dispute or earlier adjustment blocks automatic refund submission. Record
partial external refunds as separate events. Handle failed refunds manually.

The portal shows dispute state, amount and response date in UTC. Review the
original evidence and submit any response in Stripe. Dispute fees, automatic
recovery from publishers, evidence submission and bank reconciliation remain
operator work. Neither a refund nor a dispute releases the invoice for another
charge or removes model credits.

The operator must provide TLS and secure event forwarding.
Before accepting money, validate partner eligibility,
fees, refunds, disputes, tax, bank reconciliation and provider evidence.
No real transaction or external measurement is part of the local rehearsal.

See [Stripe destination charges](https://docs.stripe.com/connect/destination-charges)
and [Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment).

## Campaign store

Use the Node package export from a trusted host backend. The original HTTP
example uses its own in memory session store. This separate campaign API
requires proof verification and persists grants in SQLite. Node 22.12 needs
`--experimental-sqlite`. The npm scripts supply the flag.

```js
import { openCampaignStore } from "@automatron/matinee/server/campaigns";
import { film, sampleCampaign } from "./examples/campaign.mjs";

const store = openCampaignStore({
  path: databasePath,
  verifyCompletion: provider.verifyCompletion,
});
store.register(sampleCampaign, film);
store.setActive(sampleCampaign.id, true);
const result = await store.complete({ publisherId, hostSession, claim, proof });
const delivery = store.report(sampleCampaign.id);
store.close();
```

Configure `MATINEE_SERVER_SECRET` outside the repository. Supply a private
database path outside the served directory. The host resolves publisher and
opaque session from its own authenticated context. Keep this session stable
across card resets. The host defines its lifetime and rotates it on expiry.
The callback `verifyCompletion(claim, proof, { publisherId, hostSession })`
returns true for a legacy campaign after verifying the watch. A campaign
with pilot terms requires a verified provider ID and event ID. A real
provider integration and authenticated transport remain host responsibilities.

Register reviewed definitions through a trusted administrative path. Initial
registration pauses delivery. Repeating registration preserves state and
rejects changed terms for an existing ID. Activate once after approval, then
use `setActive(id, false)` to pause. Edited terms require a fresh ID.
Studio exports contain terms only. The server owns activation and counts.

After proof verification, a SQLite write transaction checks delivery status,
receipt ID, nonce, claim freshness and the publisher session cap across models.
One row records both delivery and the model credit grant. Reports derive their
totals from those rows. `earned` is cumulative session grants for that model.
The publisher accounts for spending separately. Apply downstream updates
idempotently by receipt ID. For an uncertain response call
`store.findGrant(publisherId, hostSession, claim.nonce)` to recover the
committed receipt and model. A replay returns `receipt_used`. Other refusals
include `campaign_paused`, `campaign_complete`, `proof_invalid` and `session_cap`.
Provider and storage failures can reject the promise. Retain the original
nonce for reconciliation. The reference retains rows until the database is
removed. It targets one local SQLite database.

### Pilot events and statements

A campaign may specify immutable `pilot` terms. Use a fresh ID for a new
provider, price or platform share. `priceMicros` is USD millionths per watch
and `feeBps` is the platform share in basis points. The studio example uses
`{ providerId: "synthetic", priceMicros: 20000, feeBps: 2000 }`.

```js
import { createProviderVerifier } from "@automatron/matinee/server/provider";
import { openCampaignStore } from "@automatron/matinee/server/campaigns";

const verifyCompletion = createProviderVerifier({ providerId, publicKey });
const store = openCampaignStore({ path: databasePath, verifyCompletion });
const window = { from: startUtcMs, to: endUtcMs };
const statement = store.statement(campaignId, window);
const differences = store.reconcile(campaignId, providerEventIds, window);
store.close();
```

Provide the trusted Ed25519 public KeyObject on the server. The proof
contains `providerId`, `eventId` and a base64url signature over the bytes
returned by `providerPayload(claim, context, providerId, eventId)`. This binds
the ordered version one fields to the provider event, publisher and host
session. Event IDs contain 1 to 128 ASCII letters, digits, underscores or
hyphens. The adapter returns `{ providerId, eventId }` on success. A provider
with its own signature format can supply a callback with that return shape.
Use `createPilotFixture()` only to rehearse this exchange locally.

The database writes the event link and grant atomically. Reusing a provider
event for a distinct grant returns `event_used`. Existing databases gain a
separate event table when opened. Legacy campaigns retain their original
grant history and use `report()`. Pilot statements count matched grant rows
by server grant time. The start is inclusive and the end exclusive, both in
Unix milliseconds. Omitting the window covers the entire campaign.
Reconciliation takes unique event IDs for the same campaign and window. It
returns the match count and IDs missing from either participant.

The modeled fee rounds to the nearest USD millionth per event, with ties
rounded up. `grossMicros` equals `feeMicros` plus `publisherMicros`.
The rehearsal records simulated proceeds only. It never initiates payments.

## Security notes for the HTTP example

- The server secret never reaches a client. It is read from
  `MATINEE_SERVER_SECRET` at start.
- The store is in memory. A production deployment must replace it with a
  transactional store keyed by account and session, with durable rows for used
  receipts, nonces, caps and expiry.
- A production verifier still needs the ad network's completion proof. A signed
  claim alone does not prove a person watched.
- A production verifier must bind the receipt to an authenticated account, a
  server session and a model scope. This example does not.
- The verifier never serves the demo site and never trusts a client supplied
  balance, reward or duration.

## How it relates to the demo issuer

The demo issuer in `src/issuer.mjs` is public on purpose so the whole contract
is inspectable in the browser. It is not a security boundary. The verifier uses
its own secret and the same pure protocol rules. A production host should run
the verifier and treat the demo issuer as a teaching tool.
