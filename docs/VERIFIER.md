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

Validate a completion claim and issue a signed receipt.

```json
{
  "claim": {
    "version": 1,
    "adId": "still-matinee",
    "sessionId": "ses_example",
    "startedAt": 0,
    "completedAt": 8000,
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
    "startedAt": 0,
    "completedAt": 8000,
    "elapsedMs": 8000,
    "reward": 40,
    "nonce": "nonce_abcdefghijklmnop",
    "receiptId": "rcpt_...",
    "issuedAt": 0,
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

A rejected credit leaves the session unchanged. The read, nonce check, signature
check and write happen in one synchronous section.

## Security notes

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
