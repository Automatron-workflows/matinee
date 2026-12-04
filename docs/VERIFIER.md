# Server verifier

Matinee ships a small Node HTTP verifier as a working example. It is separate
from the browser demo. It owns a server secret, validates a completion claim
against the published ad definition, issues a signed receipt and credits a
session ledger exactly once.

This is a reference, not a production service. It has no accounts, no database,
no ad network proof and no billing. It shows the shape a production verifier
must have.

## Run it

Node 22.12 or newer is required.

```sh
MATINEE_SERVER_SECRET="a long random string" npm run serve
```

The verifier listens on `http://127.0.0.1:8787/`. Set `PORT` to change the port
and `MATINEE_MAX_ADS` to change the session cap. The default cap is 3.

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
The service records simulated proceeds only. It never initiates payments.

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
