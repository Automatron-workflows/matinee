# Matinee

**One optional film buys four more rewrites in the demo.** A writing app can
offer someone at their free limit another way to finish a draft. The app
grants credits for a specific model. A later dispute about sponsor billing
leaves the writer’s balance intact.

**Local proof of concept.** Chrome plays a real eight second film. The host
checks a receipt, refuses replay and deducts credit for each scripted edit.
Still is fictional. Anyone can use the demo signing key. The browser simulates
measurement and payment. No account, paid model, API key or ad network is needed.

[Try the writing demo](https://automatron-workflows.github.io/matinee/index.html?partner&task=rewrite) · [Contribute](CONTRIBUTING.md) · [Integrate](docs/INTEGRATION.md) · [Pitch script](docs/PITCH.md) · [Watch the recording](assets/matinee-writing.mp4)

![A client email at zero credits. The optional Still film offers four Sage Mini rewrites.](assets/writing-demo.png)

## Run it locally

Use Node 22.12 or newer. With nvm, run `nvm install` and `nvm use` in the
checkout to select the version in `.nvmrc` (24.16.0).

```sh
npm ci --ignore-scripts
npm run dev
```

Open the **Writing demo** link printed by the server. Keep that
terminal running while you use the local links below.

| Goal | Open or run | Expected result |
| --- | --- | --- |
| Show an edit | [Writing demo](http://127.0.0.1:4173/index.html?partner&task=rewrite) | Play Still, choose **Rewrite**, compare the text and open the sponsor report. |
| Mount the SDK | [Minimal publisher](http://127.0.0.1:4173/publisher.html) | Earn 40 once, dismiss and check the balance. |
| Explore the abstract chat | [Partner walkthrough](http://127.0.0.1:4173/index.html?partner) | Start at 0, earn 40, spend 10, refuse a replay at 30. |
| Compare placement timing | [On arrival](http://127.0.0.1:4173/) or [at the free limit](http://127.0.0.1:4173/index.html?placement=limit) | Both start at 10. Only the second waits for the first reply. |
| Review the design | `npm run review:placements` | Open `output/placements/index.html` to compare each step on desktop and two phone widths. |
| Trace the server contract | `npm run demo:verifier` in another terminal | Missing proof fails. A signed fixture earns 40 once. |
| Check the whole PoC | `npm run check:poc` with Google Chrome installed | Tests, static audit, SDK build, server rehearsals and Chrome checks pass. |

## Writing demo

The [writing example](examples/rewrites.mjs) starts at zero. One film
earns four rewrites for Sage Mini. The screen dims during playback. Once
the host verifies the watch, the receipt replaces the film and the draft
returns to focus. **Rewrite** spends 10 credits and cuts
the first email from 20 words to eight. **Copy** takes only the revised
sentence. **Next example** selects an unused draft for free. Revisit
completed edits from the menu without spending again. After four edits,
**Start over** resets the examples, receipt and balance. The demo limits
this route to one film. The other chat routes still allow three.

Open **Sage Mini** and expand **Balance history**. After the first edit
you can see the 40 credit grant, the 10 credit spend and the 30 credits
left for three more rewrites. A measurement disagreement in the sponsor
report can hold payment while the writer keeps the credits. Use **Developer**
to replay a receipt or reset early. See the [architecture](docs/ARCHITECTURE.md)
and [founding sprint](docs/PILOT.md).

## Partner walkthrough

1. Play Still for eight seconds. Open the **Sage Mini** chip to see 40 credits
   and four available replies. Close it and send a message. The balance is 30.
2. Open **Developer** and choose **Replay the last receipt**. The host refuses
   it with `receipt_used`. Close the dialog. The balance is still 30.
3. Choose **View sponsor report** beside the original grant. Compare 8.0 seconds
   of playback with 6.2 seconds of simulated visibility. Payment goes on hold.
   The grant stays in place. Reload for the next person.

For the optional billing walkthrough, choose **Load corrected report**, then
**Confirm test link expiry**. Simulate payment and payout. The **fictional $1**
shows the split in one watch, with $0.80 for Sage and $0.20 for Matinee before
costs. The [pilot model](docs/ROADMAP.md#commercial-pilot-proposal) separately
assumes **$0.02 per completion**. Neither figure is a customer quote.

## What this proves

| Evidence | Limit |
| --- | --- |
| The local player pauses out of view. A single receipt cannot credit the same wallet twice. | The browser key is public. Reload clears the wallet. A receipt cannot prove human attention. |
| The separate Node examples exercise signed fixtures, transactional grants and invoice reconciliation. | A real provider must independently measure delivery. No sponsor or processor has validated these fixtures. |
| The studio models contribution per eligible user and exports test invoices. | Demand, retention and willingness to pay remain open. The [first visitor study](docs/PLACEMENTS.md#placement-study) is ready to run. |

[Integrate the component](docs/INTEGRATION.md) · [Protocol](docs/PROTOCOL.md) · [Server verifier](docs/VERIFIER.md) · [Security boundary](docs/SECURITY.md) · [Project layout](#project-layout) · [Roadmap](docs/ROADMAP.md)

## Chat behavior

Tap the playing picture to pause and see how much time is left. Press
**Resume** to continue. Move the pointer or use Tab to reveal the controls.
**Dismiss & clear** discards unfinished progress and keeps earned credits.
**Show offer** above the composer restores the poster and waits for you
to press play.

Compare [the ordinary chat](http://127.0.0.1:4173/) with
[the offer at the free limit](http://127.0.0.1:4173/index.html?placement=limit).
Both start with 10 credits. In the second version, the first offer appears
after the first reply. Reset restores the starting view for that link.
Use the [Matinee placement skill](.agents/skills/matinee-placement/SKILL.md)
to review layout and keyboard recovery in this checkout. See the
[placement study](docs/PLACEMENTS.md#placement-study) for the visitor tasks.

The player pauses when the tab is hidden or
the film leaves the view. Completion produces a claim; the host verifies a
signed receipt and updates the credit chip. Open the chip to see the starting
balance, watch grants, reply costs and remaining watches. Replaying a receipt
leaves these totals unchanged. When the credits and watches run out, choose
**Start over** for a fresh session.

The [design](docs/DESIGN.md) puts the film inside the chat. **How it works**
explains the exchange. **Developer** shows the balance, receipt and event
trace. Expand **Integration code** for the embed and verification example.
Open **Examples and source** for host previews, related demos and GitHub.
See the [Functional Minimalism review](docs/FUNCTIONAL-MINIMALISM.md)
for the design decisions and their limits.

## The film

The Still spot lasts eight seconds. Coffee pours, a hand writes and a woman
settles at her desk. The poster matches the first frame. The film ends on
the last shot, with no titles or closing slate. See the [footage and edit
notes](assets/film/SOURCES.md).

The sponsor, duration and reward appear before Play. The film starts muted.
Sound sits at the lower left. Play, Pause, Resume and Replay share the lower
right. During uninterrupted playback the controls fade, leaving the sponsor
and a thin progress line. Chat confirms the grant below the last frame.

Use the picker below the card to try the logo, image or text. All four
formats share a frame so the conversation stays in place. Switching clears
unfinished watch time and keeps earned credits. **Film transcript** and
**Why this ad?** are also below the card.
The creative is local. The page keeps `media-src 'self'` and `connect-src 'none'`.

The sponsor and the product are fictional.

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

## Terminal walkthrough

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

Each CLI run starts a fresh ledger. Use the server rehearsal to test replay.

```sh
node bin/matinee.mjs sample --out claim.json
node bin/matinee.mjs verify claim.json
node bin/matinee.mjs credit claim.json
```

## One component

`<matinee-card>` is a framework independent custom element. It tracks visible playback.
It never changes a balance. It can play a film through `src` and `poster`, or
accept a host supplied creative in the default slot.

The [film](https://automatron-workflows.github.io/matinee/),
[logo](https://automatron-workflows.github.io/matinee/?format=logo),
[image](https://automatron-workflows.github.io/matinee/?format=image) and
[text](https://automatron-workflows.github.io/matinee/?format=text) share
one watch contract. Each link opens a stopped offer in chat. Choose another
format below the card to clear unfinished progress. Reduced motion holds
the artwork still while the same visible watch runs.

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
| `title`    | `A short sponsored film.` | Video description and fallback title.            |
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

Anyone with the public demo key can sign a claim. The signature alone cannot
establish that a person watched. See the [server verifier](docs/VERIFIER.md).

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

## Campaign studio

[Watch the studio walkthrough](assets/matinee-studio.mp4) · [Try the billing demo](http://127.0.0.1:4173/studio.html?beta)

In the closed beta demo, play the film and choose **Review delivery**.
The frame at 6.2 seconds marks the end of simulated visibility. Drag the
filmstrip or use the arrow keys to inspect the missing 1.8 seconds.
Moving the playhead never earns more credits.

Choose **Load corrected report** to follow the expiry and replacement path.
The recording follows **Test early payment** instead. Still pays while the
first link is closing. Load the correction and simulate operator approval to
keep the original payment. Both paths finish with one payout.

Reopen the same report from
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
npm run test:publisher
```

To try a studio export, run `npm run demo:campaign -- ./my-campaign.json`
with the path to your exported campaign. The rehearsal matches a signed
synthetic event to one grant, checks the pilot statement and exercises replay
refusal in an isolated database. The publisher test plays the film in Chrome and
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

## Boundary

The static demo and the Node examples run independently. The static demo
uses local media and keeps `connect-src 'none'` and `media-src 'self'`. It
uses no targeting, telemetry, cookies or persistence. Credits have no cash
value. The publisher SDK delegates verification to the host.

The [standalone verifier](docs/VERIFIER.md) holds a server secret and uses
transactional in memory sessions. The separate campaign store supports
SQLite persistence. Real deployment still needs an authenticated binding
between account, model and session, independent measurement, a consent
policy, commercial agreements and security review. See the
[production checklist](docs/SECURITY.md#production-checklist).

## Verify

```sh
npm run check:poc
```

This checks your Node version, installed development packages and Chrome.
The latest result goes to `output/poc/verification.json`, including the date,
the first failed step or a list of passing browser checks. Run it in a second
terminal while developing. It runs `npm run check`, both Node rehearsals and `npm run test:browser`.
The Chrome tests build `_site/`, check the partner walkthrough, host previews,
real tab switching and the publisher flow. Set `CHROME_PATH` to the Chrome
executable if needed. Screenshots and the static demo summary go to
`output/browser/`. See [developer onboarding](CONTRIBUTING.md) for individual
checks and troubleshooting.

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
index.html             chat and scripted writing walkthrough
publisher.html         minimal host for examples/publisher.mjs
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
examples/              creative, campaign terms and Node verifier rehearsal
docs/                  protocol, placements, integration, verifier, security, roadmap
test/                  Node tests
scripts/               dev server, static check, site build, browser check
```

[Maintaining](MAINTAINING.md) records the release and rollback loop.

## Status

GitHub Pages serves the [public demo](https://automatron-workflows.github.io/matinee/)
from `main`. The Node verifier and account service run locally. The npm
package stays private.

The [mobile demo screenshot](assets/demo-mobile.png) shows the 390 pixel
layout. The next task is to test placement frequency, dismissal and recovery
with first time visitors. See the [roadmap](docs/ROADMAP.md).
