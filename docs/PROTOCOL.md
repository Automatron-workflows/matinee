# Protocol

The protocol has four roles. They are deliberately separate.

| Role      | Owns                                                                 | In this repository           |
| --------- | -------------------------------------------------------------------- | ---------------------------- |
| Component | Film playback, attention, visibility, elapsed time, completion claim | `src/element.mjs`            |
| Host      | User, balance, UI, session cap                                       | `app.mjs`                    |
| Issuer    | Validation, receipt identity, signature                              | `src/issuer.mjs` (demo only) |
| Ledger    | Single use credit movement                                           | `src/protocol.mjs`           |

The component never knows a balance. The host never trusts a balance supplied
by the component. The issuer signs a proof. The ledger refuses to use it twice.

## Sequence

```text
host                component                 host verifier              ledger
 |  start()             |                          |                       |
 |--------------------->|                          |                       |
 |  started             |                          |                       |
 |<---------------------|                          |                       |
 |  progress, pause, resume (visible time only)    |                       |
 |<---------------------|                          |                       |
 |  completed { claim } |                          |                       |
 |<---------------------|                          |                       |
 |  verify(claim) --------------------------------->|                       |
 |  receipt { id, issuedAt, signature } <----------|                       |
 |  credit(receipt) ------------------------------------------------------>|
 |  new ledger <-----------------------------------------------------------|
```

The host must keep the claim out of the balance until verification returns.

## Completion claim

```json
{
  "version": 1,
  "adId": "still-matinee",
  "sessionId": "ses_example",
  "startedAt": 1794926880661,
  "completedAt": 1794926895688,
  "elapsedMs": 8000,
  "reward": 40,
  "nonce": "80sDPOch2cgTN0d5c_uYfRZq"
}
```

Validation rejects:

| Rule                                       | Error             |
| ------------------------------------------ | ----------------- |
| Unknown version                            | `claim_invalid`   |
| Different ad                               | `ad_mismatch`     |
| Different reward                           | `reward_mismatch` |
| Session id or nonce shape                  | `claim_invalid`   |
| Elapsed time below duration minus 250ms    | `claim_invalid`   |
| Elapsed time above duration plus 60s       | `claim_invalid`   |
| Wall clock window outside timer tolerance | `claim_invalid`   |
| Completion more than 60s in the future     | `claim_invalid`   |
| Completion older than 5 minutes            | `claim_invalid`   |

The elapsed time and wall clock window share one 250ms tolerance. The window
must cover the greater of the required duration and reported active time,
allowing that single boundary. Pauses can lengthen the wall clock window.
The demo player sets elapsed time to the exact duration.

## Receipt

```json
{
  "version": 1,
  "adId": "still-matinee",
  "sessionId": "ses_example",
  "startedAt": 1794926880661,
  "completedAt": 1794926895688,
  "elapsedMs": 8000,
  "reward": 40,
  "nonce": "80sDPOch2cgTN0d5c_uYfRZq",
  "receiptId": "rcpt_mjzrBuiNBWzJlBOQizjLs3",
  "issuedAt": 1794926895689,
  "signature": "..."
}
```

The demo issuer derives `receiptId` from a SHA-256 digest of the claim and signs
the full receipt body with HMAC-SHA-256. Verification recomputes the id and
checks the signature.

This proves integrity through the demo code path. It does not prove that an ad
network served the message. See [SECURITY.md](SECURITY.md).

## Ledger

`creditReceipt` returns a new ledger. It does not mutate the input.

| Refusal                | Meaning                                         |
| ---------------------- | ----------------------------------------------- |
| `receipt_used`         | The receipt id is already in `usedReceipts`.    |
| `session_cap`          | `adsWatched` has reached the host cap.          |
| `reward_mismatch`      | The claim reward differs from the ad reward.    |
| `ad_mismatch`          | The claim belongs to another ad.                |
| `claim_invalid`        | The watch, freshness or timestamp rules failed. |
| `signature_invalid`    | The host verifier refused the receipt.          |
| `insufficient_credits` | A spend would go below zero.                    |

The demo host uses:

```text
starting balance  10 in the ordinary chat, 0 with ?partner
reply cost        10
watch reward      40
session cap       3 watches
```

A rejection is recorded with amount `0`. It never changes the balance.

## Model scoped wallet

The host configures a model for each placement. Model scope belongs to the
host and is absent from the version one wire format. A production host must
bind the model when the placement is issued and retain that binding through
redemption. A selection change cannot redirect the grant.

- `createWallet(startingBalances)` takes a record of model names and integer
  balances. `modelBalance(wallet, model)` reads only the requested scope.
- `creditWallet(wallet, verifiedReceipt, placement, options)` uses
  `placement.model`. Verify the signature first. The session cap and used
  receipt IDs are shared across all models.
- `spendWallet(wallet, model, cost, label, at?)` uses only that model's funds.
  An unconfigured scope raises `unknown_model`. An empty balance cannot borrow
  from another model.
- Each successful operation returns a new state and a model labelled entry.
  The original single balance operations remain available.

## Time

The player samples a monotonic clock every 100ms and caps each delta at
1000ms. A film starts counting on playback. Progress is bounded by media
position and active time. Buffering suspends the clock. At the media end,
the full required media duration must have played and the clock may differ
by at most 150ms at the last timer boundary. Missing media and rejected play
requests return to idle with a retry message and no claim.

An intentional slotted creative uses the visible timer. An empty card cannot
earn. A hidden document, a disabled card or less than 35 percent visible area
pauses the watch. Returning requires explicit resume. A new creative starts
from zero. This local policy supplies demo evidence only.

## Campaign attribution

The campaign SDK uses an immutable campaign ID as the version one ad ID.
The host approves the association with a specific creative, publisher and
model before delivery. The server uses a separate opaque publisher session
for the shared cap. It records the verified receipt, nonce and model grant
together. The campaign goal counts those grants across sessions. See the
[campaign store](VERIFIER.md#campaign-store) for recovery after a lost response.

For pilot campaigns the provider signature binds its event ID, publisher
and host session to the original claim. A unique provider event maps to one
grant. The provider link lives in the server database. Campaign pricing and
cohort inputs stay outside the version one claim and receipt.

For approved inventory the provider signs the reservation ID in the
`matinee.reservation.v1` domain before the original provider fields. The server
takes the publisher identity from the authenticated account. Capturing a hold,
crediting the grant and linking the event are one transaction. Invoice issuance
groups each captured hold exactly once. The card retains the version one claim.

## Provider measurement

The independent callback signs the UTF8 bytes of a compact JSON array with
Ed25519. Encode the signature as unpadded base64url. The exact field order is

```js
["matinee.measurement.v1", reservationId, visibleMs, playedMs,
 providerId, eventId, publisherId, hostSession, version, adId, sessionId,
 nonce, startedAt, completedAt, elapsedMs, reward]
```

Serialize with `JSON.stringify` without indentation. Both measured durations
must be integer milliseconds covering the approved film and within 250 ms of
the wall time upper bound. Pauses can make wall time longer. The reservation
supplies the publisher and session. Commit the evidence digest, observations,
event, receipt and captured hold together. Identical retries acknowledge the
original event without another grant. A signature proves who attested to the
observations. Their accuracy depends on the independent provider.

### Reservation and concurrent watch checks

Independent callbacks must fit the reservation and the server clock with
250 ms tolerance. Within the grant transaction, compare the candidate with
accepted playback in the same publisher session across campaigns. For every
span bounded by watch starts and completions, the total playback of all
watches contained in that span must fit its duration plus a single 250 ms
allowance. Paused windows may overlap. Impossible concurrent playback rolls
back the grant, receipt link and provider event. No fingerprint or conversation
content is needed. This test cannot detect coordinated activity across
different sessions or prove human attention.

## Invoice reconciliation

A provider report contains `providerId`, `campaignId`, `invoiceId`, `issuedAt`
in Unix milliseconds, `events` and `signature`. Sign the compact JSON bytes of
this array using the configured provider Ed25519 key and unpadded base64url.

```js
["matinee.invoice.v1", providerId, campaignId, invoiceId, issuedAt,
 events.map(({eventId, visibleMs, playedMs}) => [eventId, visibleMs, playedMs])]
```

Keep event order stable when signing. A report must be issued at or after the
invoice and at most 30 seconds ahead of the server clock. An identical retry is
safe. Older reports cannot overwrite corrections. Missing means an invoiced
event absent from the export. Extra means an exported event absent from the
invoice. Different means the two records disagree about visible or played time.
The comparison authenticates the provider's report. Independent observation
still requires a separate measurement system.

## Versioning

`MATINEE_VERSION` is `1`. A breaking claim or receipt shape requires a new
version and an explicit migration. Do not silently accept an older shape.
