# Where one watch goes

The film produces a claim. The host decides whether to grant credit. An
invoice records a different decision, whether the sponsor owes for delivery.
That separation lets a writer spend earned credit during a billing review.

## Choose a path

| Try this | Where the trust decision lives | What survives a reload |
| --- | --- | --- |
| [Writing demo](http://127.0.0.1:4173/index.html?partner&task=rewrite) | The browser checks a receipt using a public key shared by everyone. The sponsor report is a simulation. | Nothing. |
| [Minimal publisher](http://127.0.0.1:4173/publisher.html) | The SDK checks the shape of the host result. The sample host signs and credits locally. | Nothing. |
| `npm run demo:verifier` | A separate Node HTTP verifier requires synthetic proof and redeems once against its own in memory session. | The session lasts only within the exercise. |
| `npm run demo:campaign` | Node verifies a synthetic provider event and commits a model grant in SQLite. | The exercise uses a temporary in memory database. A configured database file preserves grants across restarts. |
| `npm run test:publisher` | A Chrome watch reaches the Node account service through a local test bridge. It exercises inventory, grants, invoices and simulated payments. | The test discards the database. |

These exercises run independently. A browser demo receipt never enters the
server ledger. An existing account database is unnecessary for onboarding.

## From play to an edit

1. The host places [the card](../src/element.mjs) outside the model answer.
   A click starts playback. The clock stops while the tab is hidden, the
   video stalls or visibility falls below 35%. Resuming takes another action.
   Keep the same element mounted through the watch.
2. On completion the card emits a [version 1 claim](PROTOCOL.md#completion-claim).
   The [host](../app.mjs) checks the published terms, verifies a demo receipt
   and calls `creditWallet` for Sage Mini. The host owns the model binding.
   A duplicate records a refusal without changing the balance.
3. The writing route allows one film for four [fixed drafts](../examples/rewrites.mjs).
   One call to `spendWallet` reveals a selected edit. Revisiting a finished
   example reads the result again without spending. The ordinary chat and
   partner chat allow three watches. A reset discards the receipt and wallet.
4. The [report](../sponsor.mjs) follows the receipt across dialog visits.
   The 6.2 seconds and the dollar payment are fixtures. The report never
   adjusts the wallet. No conversation content enters a claim or invoice.

## Replacing the demo host

The [publisher SDK](INTEGRATION.md) takes a host callback. The application
authenticates its own users and keeps customer IDs, service tokens, signing
keys and private text off the placement. Map a reservation to an opaque
host session on the backend. On success refresh the authoritative balance.
Never add the grant to that balance a second time.

In [independent mode](VERIFIER.md#require-provider-measurement), the
provider submits its own signed observation. The campaign service commits
the event, reservation and grant together. Recover a lost response by
reservation ID with the original session. A pending observation grants
nothing. After invoicing, a separate signed report can put collection on
hold. Wait for matching evidence and confirmed link expiry before replacing
an issued payment link. Escalate an intervening payment for review.

The [standalone verifier](../examples/verifier.mjs) demonstrates the smaller
two step HTTP contract. It has no campaign billing. For commercial work,
start with the [account API](VERIFIER.md#account-api) and review the
[remaining controls](SECURITY.md#production-checklist).
