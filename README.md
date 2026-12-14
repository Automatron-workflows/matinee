# Matinee

**A sponsored film between turns.**

Watch the Still film for eight seconds. Earn 40 Sage Mini credits, enough for
four replies. See how the sponsor pays for the same watch. The sponsor,
credits, measurement reports and payments are fictional.

[Watch the partner walkthrough](assets/matinee-partner.mp4) · [Run it locally](#run-it-locally) · [Mobile preview](assets/partner-mobile.png)

![A Still film in the chat with the Sage Mini balance at zero](assets/partner.png)

## Partner walkthrough

After starting the local demo, open [the partner chat](http://127.0.0.1:4173/index.html?partner).
Play the film and watch the balance move from 0 to 40. Choose **View sponsor
report** beside the grant. Compare 8.0 seconds of playback with 6.2 seconds
of reported visibility. The payment goes on hold. The credits stay available.

Choose **Load corrected report**, then **Confirm test link expiry**. A new
link covers that watch once. Simulate the $1 payment and the $0.80 payout
to Sage. Matinee keeps $0.20 before processing costs. Download the test invoice
or explore a refund or dispute. Return to the chat and spend 10 credits on a
scripted reply. The report stays with the original grant until reset.

[Read the protocol](docs/PROTOCOL.md) · [Host previews](https://automatron-workflows.github.io/matinee/hosts.html)
· [Inline placements](docs/PLACEMENTS.md) · [Integrate the component](docs/INTEGRATION.md)
· [Server verifier](docs/VERIFIER.md) · [Security boundary](docs/SECURITY.md)
· [Functional Minimalism review](docs/FUNCTIONAL-MINIMALISM.md)
· [Design notes](docs/DESIGN.md) · [Commercial pilot proposal](docs/ROADMAP.md#commercial-pilot-proposal)

## Campaign studio

[Watch the studio walkthrough](assets/matinee-studio.mp4) · [Try the billing demo](http://127.0.0.1:4173/studio.html?beta)

In the closed beta demo, play the film and choose **Review delivery**.
The same report opens directly from cinema view. Reopen it from
**Delivery & billing** under **Billing**. Reload to reset the simulation.
Each demo runs independently in memory.

Open [Campaign studio](http://127.0.0.1:4173/studio.html) after starting the
[local demo](#run-it-locally). Choose **New campaign**, enter a completion goal
and credit reward, activate, then play the Still film. Inspect the last receipt
and switch campaigns using the title. The goal counts completed watches.
A test session permits three grants across campaigns. Starting another test
session preserves campaign totals in the page.

Open **Pilot pricing** when creating a campaign. The example assumes $20 USD
per thousand completed watches and a 20% platform share. Choose **Pilot report**
to see modeled proceeds from local watches. **At goal** calculates the projection
at full delivery. **Test delivery** lets you enter aggregate costs and
subscription contribution for eligible users in the offer and control groups.
The comparison shows a descriptive difference per eligible user. Exporting
the report includes any complete comparison entered for that campaign.

Choose **Pilot report** then **Billing** to inspect the remaining inventory
and issue a test invoice. Each invoice includes only new completed watches.
Download a copy from the billing history. All studio data resets on reload.

Export a JSON definition before reloading. Import restores the terms in a
paused state. Delivery history stays local to the open page. The studio uses
the public demo issuer. The Node service accepts the same definition and
keeps a durable grant history when configured with a database file.

```sh
npm run build:sdk
npm run demo:campaign
npm run demo:campaign -- ./my-campaign.json
npm run test:publisher
```

The rehearsal matches a signed synthetic event to one grant, checks the pilot
statement and exercises replay refusal in
an isolated database. The publisher test plays the actual film in Chrome and
submits its claim through a local test bridge to the Node service.

[Publisher SDK](docs/INTEGRATION.md#publisher-sdk) · [Campaign verification](docs/VERIFIER.md#campaign-store)

## Partner portal

The [partner portal](docs/VERIFIER.md#partner-portal) runs on the separate
account server at `/partner`. A publisher can complete onboarding and see
bank payouts. An advertiser can pause delivery, invoice watches, access
Checkout, review signed measurement differences and request a full refund.
The operator reviews requests and tracks open disputes.

Run `npm run demo:partners` to open fictional publisher and advertiser
accounts in two separate Chrome windows after the rehearsal. Close both
windows to discard the temporary database.

Run `npm run test:publisher` for a local rehearsal with Chrome, a synthetic
measurement provider and signed Stripe test events. The rehearsal creates no
external accounts and makes no calls to Stripe. The static demo never receives
a service credential, session cookie or provider key.

## Measurement and settlement

Independent mode checks watch timing across reservations in the same publisher
session. It holds Checkout until the provider report matches each invoice in
the collection. A later mismatch retires the shared link. A payment received
during retirement stays recorded for [operator review](docs/VERIFIER.md#closing-an-issued-checkout-link).
The [operator guide](docs/VERIFIER.md#offline-financial-reconciliation)
explains how to compare a normalized local statement with payment, refund,
dispute and payout records. The comparison runs with read only database access
and requires no Stripe connection.

## Publisher and advertiser accounts

The separate Node account API uses revocable service credentials. A trusted
operator approves the advertiser, publisher, model, creative, price and date
window. Advertisers activate delivery and issue invoices. Publisher backends
reserve available watches and submit independent evidence. The server writes
the grant, provider event and billable reservation in one SQLite transaction.

Use `npm run test:publisher` to exercise the full path with local accounts,
a real Chrome watch, a synthetic provider and one invoice. Use
`npm run serve:market` with the [account server configuration](docs/VERIFIER.md#account-api)
to accept requests on loopback. The public studio simulates invoices locally.
The [closed beta setup](docs/VERIFIER.md#closed-beta) adds single use
invitations, signed provider callbacks, sandbox Stripe Checkout and connected
account payout tracking. Real money is disabled. External measurement and
payment partners still need to validate the flow in their test environments.

[Reserved publisher placements](docs/INTEGRATION.md#reserved-inventory) · [Billing and delivery API](docs/VERIFIER.md#account-api)

## What this is

An LLM app can run out of credits. Matinee gives it one honest option: place a
labelled sponsored film between turns, verify that it was watched, and grant a
credit receipt the host can redeem exactly once.

The host places the film. Watching is optional. A signed demo receipt records
the credit movement. The model never selects or endorses the sponsor.

The demo is a working end to end reference. The chat is a working shell with a
model, a credit chip and a composer. A reply costs 10 credits. An 8 second film
earns 40 credits for **Sage Mini**, enough for four replies. Dismiss the card
to discard partial progress and keep earned credits. **Show sponsored placement**
restores the offer and waits for you to press play.

The player pauses when the tab is hidden or
the film leaves the view. Completion produces a claim; the host verifies a
signed receipt and updates the credit chip. Open the chip to see the starting
balance, watch grants, reply costs and remaining watches. Replaying a receipt
leaves these totals unchanged. When the credits and watches run out, choose
**Start over** for a fresh session.

The page follows the Functional Minimalism harness: the working chat, the film
card and the credit chip lead. **How it works** holds the optional explanation
and boundary. **Developer** holds the receipt, event trace, inline placement and
host verification. The first view does not require an introductory read. The
review and its limits are recorded in
[docs/FUNCTIONAL-MINIMALISM.md](docs/FUNCTIONAL-MINIMALISM.md).

No account, API key, ad network or backend is connected.

## The film

The working film is an 8 second fictional spot for **Still**, a focus app. It
moves from a coffee pour to handwriting to a home office, then lands on a
designed end card. It is cut from licensed Coverr footage; the source and
license notes are in [assets/film/SOURCES.md](assets/film/SOURCES.md).

The player is a real `<video>` element with a poster, a custom progress bar, a
pause control and a sound control. The film starts muted. The poster shows
the sponsor, duration and reward. The header names the model and its balance. The composer shows the price of a reply.
**Film transcript** and **Why this ad?** sit beside the format switcher.
The creative is local. The page keeps `media-src 'self'` and `connect-src 'none'`.

The sponsor, the product and `still.example` are fictional.

## Host previews

The same film in Claude, ChatGPT and Gemini style shells. The page pairs a
generic display card (Before) with a host-native film card (After), so the
adaptation is visible without pretending the hosts integrate it.

![An illustrative Claude-style host window with the Matinee film card](assets/hosts.png)

[Open the host previews](https://automatron-workflows.github.io/matinee/hosts.html)
· [Placement rules](docs/PLACEMENTS.md)

The host page is an authored illustration and is quiet by design: a host rail,
a Before and After comparison and the stage. It uses no official logos and
discloses that Claude, ChatGPT and Gemini are trademarks of their owners. The
working player and reward flow stay on the demo.

## Run it locally

Node 22.12 or newer is required for development (`.nvmrc` pins 24.16).

```sh
npm ci --ignore-scripts
npm run dev
```

Open `http://127.0.0.1:4173/`. The page is self contained. It uses no external
fonts, images, scripts or requests. The film and poster are local files.

The same contract is available in the terminal:

```sh
node bin/matinee.mjs demo
```

```text
Ad       still-matinee · Still · 8s · +40
Claim    valid · 8000ms · nonce 80sDPOch
Receipt  rcpt_mjzrBuiNBWzJlBOQizjLs3 · signature valid
Ledger   +40 · balance 50
Boundary demo issuer only · no advertiser or payment is connected
```

The CLI uses the bundled 8 second Still definition. The browser demo uses the
same definition and the local film.

The CLI writes fresh claims, validates them and credits a fresh ledger:

```sh
node bin/matinee.mjs sample --out claim.json
node bin/matinee.mjs verify claim.json
node bin/matinee.mjs credit claim.json
```

## One component

`<matinee-card>` is a framework independent custom element. It owns attention.
It never changes a balance. It can play a film through `src` and `poster`, or
accept a host supplied creative in the default slot.

The same contract can be shown as a film, a logo card, an image or a text
creative. The demo swaps between them with a small format switcher.

Place it between turns, not inside a model answer:

```html
<div class="conversation">
  <assistant-message>...</assistant-message>
  <matinee-card
    ad-id="still-matinee"
    sponsor="Still"
    title="A quieter way to start."
    src="assets/still-matinee.mp4"
    poster="assets/still-matinee.jpg"
    duration="8"
    reward="40"
  ></matinee-card>
  <assistant-message>...</assistant-message>
</div>
```

| Attribute  | Default                   | Meaning                                           |
| ---------- | ------------------------- | ------------------------------------------------- |
| `ad-id`    | `sponsored-message`       | The ad identity the claim is bound to.            |
| `sponsor`  | `Sponsor`                 | The sponsor label in the chrome.                  |
| `title`    | `A short sponsored film.` | The idle headline and fallback title.             |
| `src`      | absent                    | Local video source. The component renders a film. |
| `poster`   | absent                    | Poster frame shown before playback.               |
| `duration` | `15`                      | Seconds. Clamped to 5 through 120.                |
| `reward`   | `40`                      | Credits. Clamped to 1 through 1000.               |
| `disabled` | absent                    | Closes the player for this session.               |

Methods: `start()`, `pause(reason?)`, `resume()`, `reset()`, `toggleMute()`.

Properties: `status`, `elapsedMs`, `claim`, `durationMs`, `reward`, `muted`.

Events bubble and cross the shadow boundary:

| Event               | Detail                                      |
| ------------------- | ------------------------------------------- |
| `matinee:ready`     | `{ adId, durationMs, reward }`              |
| `matinee:started`   | `{ adId, durationMs, reward, attempt }`     |
| `matinee:progress`  | `{ adId, elapsedMs, durationMs, progress }` |
| `matinee:paused`    | `{ adId, elapsedMs, reason }`               |
| `matinee:resumed`   | `{ adId, elapsedMs }`                       |
| `matinee:completed` | `{ claim }`                                 |
| `matinee:reset`     | `{ adId }`                                  |

The clock pauses when the document is hidden, when less than 35 percent
of the placement remains visible and when the host disables the element. It does not auto
resume. A background tab cannot earn credits.

## One proof

A completed watch produces a completion claim:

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

The host checks the ad, reward, session, nonce, elapsed time, timestamps and
freshness. A claim older than five minutes is refused. The demo issuer then
returns a receipt with a `receiptId`, `issuedAt` and HMAC signature.

The signature proves the claim survived the code path. It does not prove an ad
network served the film. A server side verifier example ships in `server/`; see
[docs/VERIFIER.md](docs/VERIFIER.md).

## Model scoped wallet

The host supplies the placement model and verifies each signature before
calling the wallet. Version one claims and receipts stay unchanged. The
single balance ledger remains available for existing integrations.

```js
const placement = { ...stillAd, model: "Sage Mini" };
let wallet = createWallet({ "Sage Mini": 10 });
await verifyReceipt(receipt, DEMO_ISSUER_SECRET);
wallet = creditWallet(wallet, receipt, placement, { maxAds: 3 }).state;
wallet = spendWallet(wallet, "Sage Mini", 10, "Reply").state;
modelBalance(wallet, "Sage Mini"); // 40
```

The verifier, ledger and wallet together refuse the following cases.

- a receipt that was already credited (`receipt_used`)
- a claim for another ad (`ad_mismatch`)
- a reward that does not match the published reward (`reward_mismatch`)
- a short watch, expired claim or malformed nonce (`claim_invalid`)
- a tampered receipt (`signature_invalid`)
- a session beyond its cap (`session_cap`)
- a spend below zero (`insufficient_credits`)

The ordinary chat starts at 10 credits. The partner walkthrough starts at
zero. Both charge 10 per reply, reward 40 credits per
8 second watch and cap the session at 3 watches. Credits are scoped to
**Sage Mini** in the demo. **Replay the last receipt** proves the second credit
is refused while the balance stays unchanged.

## Boundary

This is a working reference, not an ad network. The sponsor is fictional. The
demo issuer runs in the browser and its key is public on purpose. The film is a
demo cut from licensed stock footage, not a real campaign.

A server side verifier example now ships in `server/`. It owns a server secret,
checks a session and credits a ledger transactionally. Server sessions expire
after 30 minutes without a successful grant. An optional synthetic provider
demonstrates signed completion proof verification entirely on the server. See
[docs/VERIFIER.md](docs/VERIFIER.md).

Production still needs two things this repository deliberately leaves to the
host:

1. A completion proof signed by the ad network, bound to one ad and one session.
2. A billing agreement with the sponsor. Credits are not money.

No targeting, telemetry, cookies or third party requests are used. The page CSP
sets `connect-src 'none'` and allows only local media with `media-src 'self'`.

## Verify

```sh
npm test          # protocol, issuer, CLI and export tests
npm run check     # tests plus static checks for network primitives and CSP
npm run test:browser  # Chrome film flow, pause, replay, host previews, mobile
npm run serve       # server verifier example on 127.0.0.1:8787
npm run build:site    # static site in _site/
```

The browser check covers the real film playback, the model scoped credit chip,
all five dialogs, missing media, keyboard playback, receipt replay, the session
cap, reset, offscreen pause, eight viewport widths and the three host previews. It needs
Google Chrome. Set `CHROME_PATH` if Chrome is not in its default location.

## Project layout

```text
src/protocol.mjs       claim validation, receipts, ledger
src/issuer.mjs         demo HMAC issuer and verifier
src/element.mjs        <matinee-card>, video player, timer and events
src/index.mjs          public exports
src/publisher.mjs      publisher SDK and placement lifecycle
src/campaign.mjs       campaign definition and creative binding
src/pilot.mjs          delivery estimates and cohort contribution
server/provider.mjs    provider event verification and isolated test signer
server/market.mjs      invitations, accounts, reservations and invoices
server/settlement.mjs  collection batches, payment events and payouts
server/finance.mjs     campaign totals and processor statement comparison
server/reconcile.mjs   local statement check with read only database access
server/adjustments.mjs refund review and dispute tracking
server/portal.mjs      partner pages, login codes and private sessions
server/stripe.mjs      optional sandbox Checkout and Connect transport
server/serve-market.mjs authenticated account API on loopback
studio.html            campaign manager and delivery preview
server/campaigns.mjs   transactional SQLite grants and reporting
bin/matinee.mjs        verify, credit, sample and demo commands
server/verifier.mjs    server side session ledger and verifier
server/index.mjs       Node HTTP verifier example
index.html             working host app, How it works and Developer dialogs
app.mjs                demo host state and DOM
styles.css             page, app shell and film card styles
sponsor.mjs            shared local sponsor report for the chat and studio
sponsor.css            report layout, filmstrips and payment split
hosts.html             illustrative host previews, not the working demo
hosts.css              host windows, Before and After cards
hosts.mjs              host selector and comparison state
assets/still-matinee.mp4  the working 8 second film
assets/still-matinee.jpg  a clean poster frame
assets/film/SOURCES.md    stock footage provenance and license
examples/              bundled ad definition and sample claim source
docs/                  protocol, placements, integration, verifier, security, roadmap
test/                  Node tests
scripts/               dev server, static check, site build, browser check
```

[Maintaining](MAINTAINING.md) records the release and rollback loop.

## Status

Version 0.6.0 is prepared for review. The [public demo](https://automatron-workflows.github.io/matinee/)
remains on its previous release until approval. The npm package stays private.

The [mobile demo screenshot](assets/demo-mobile.png) shows the 390 pixel
layout. The next task is to test placement frequency, dismissal and recovery
with first time visitors. See the [roadmap](docs/ROADMAP.md).
