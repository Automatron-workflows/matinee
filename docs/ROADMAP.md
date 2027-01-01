# Roadmap

For a local review, use the [cofounder walkthrough](PITCH.md) and
[developer onboarding](../CONTRIBUTING.md). The next product decision
depends on the placement study, publisher costs and sponsor demand.

## v0.6, review branch

- Added a [placement study](PLACEMENTS.md#placement-study) with two local
  starting views. The offer appears on arrival or after the first reply.
- Added service accounts, scheduled inventory, expiring holds and advertiser usage invoices.

- Added provider event binding, pilot reconciliation, pricing and cohort comparisons.
- Built the standalone publisher SDK, campaign studio and durable SQLite grant store.
- Added dismissal and explicit recovery. The poster shows the reward in replies.
- Added a synthetic provider for optional signed completion proof verification.
- Made credit activity inspectable, added session restart and verified real tab switching.
- Added atomic session updates, idle expiry and concurrent redemption tests.
- Fitted the film to compact screens and added a playback countdown.
- Added a pure wallet with separate balances and a shared cap and receipt history.
- Tied film credit to playback and 35 percent visibility. Added retry and disclosure flows.
- Tested the four formats, keyboard playback, the session cap and responsive layouts.

## v0.5, public reference

- Introduced the quiet chat simulation, red play identity and creative switcher.

## v0.4, verifier

- Added a small Node HTTP verifier in `server/` that owns a server secret,
  validates a completion claim against the published ad, checks a session and
  credits a ledger transactionally.
- Added an in memory session store with per session used receipts, nonces and a
  cap. A rejected credit leaves the session unchanged.
- Added `POST /matinee/verify`, `POST /matinee/redeem` and `GET /health`, with
  machine readable error codes and status mapping.
- Added Node tests for the happy path, replay, nonce reuse, cap, short watch,
  tampered receipt, demo issuer refusal and malformed requests.
- Kept the verifier separate from the browser demo and the deployed Pages site.

## v0.3, shipped as a reference

- Renamed the project to **Matinee** and moved the package, CLI, custom element,
  events, exports and CSS prefix to the new name.
- Replaced the typographic sun card with a real 8 second Still film, a clean
  poster and a real video player.
- Rebuilt the demo as a light, familiar LLM app shell with a quiet sidebar, a
  chat header, a model scoped credit chip and a composer.
- Added `src` and `poster` support to `<matinee-card>`, plus a sound control and
  a custom progress bar. The film starts muted.
- Rebuilt the host previews as Claude, ChatGPT and Gemini style windows with a
  generic display card (Before) and a host-native film card (After).
- Refreshed the demo screenshot, host screenshot and social image.
- Recorded the film provenance and license in `assets/film/SOURCES.md`.

## v0.2, shipped as a reference

- Added illustrative host previews and refreshed the demo and social assets.
- Kept the working inline sponsored credit flow and the single use receipt.

## v0.1, shipped as a reference

- Portable `<matinee-card>` custom element with a pausable watch, visibility and
  offscreen pause, progress events and a completion claim.
- Inline placement inside the conversation with an 8 second demo watch, a model
  scoped credit chip and a transcript.
- Pure claim validation and a single use credit ledger.
- Demo HMAC issuer and verifier.
- Working host demo with chat, credits, transcript, event trace and receipt.
- Inline placement rules for logo, image, video and text creatives.
- CLI for sample, verify, credit and demo.
- Node tests, static checks and a real Chrome browser check.
- Static site build and a GitHub Pages workflow.

## Closed beta release gate

The local rehearsal checks actual Chrome playback, holds collection for a
mismatched report and retires a shared Checkout link after a late correction.
A replacement requires matching evidence and confirmed expiry. A payment
during retirement goes to operator review. The rehearsal compares local
processor records with payment, refund, dispute and payout history.
Next verify a separately collected measurement export against a pilot invoice.
When external testing is approved, run one hosted onboarding and payment in an isolated
Stripe sandbox with a consenting publisher. Reconcile the destination transfer
and payout against Stripe, then rehearse an expired Checkout, a delayed failure,
a refund and a dispute before considering real funds.

## Next, in order

1. **Placement study.** Run the [two starting views](PLACEMENTS.md#placement-study)
   with five first time visitors. Record recovery and reward comprehension
   before choosing a default. Keep the demo free of tracking.
2. **Provider pilot.** Agree on evidence binding with a pilot publisher and
   measurement provider. Run the same event reconciliation with provider
   fixtures, including reservation signatures, session rotation and invoice
   line reconciliation. Agree on missing event handling before live delivery.
   Have an advertiser locate a shorter visibility reading in the portal,
   inspect the signed correction and verify that the original payment still
   appears exactly once in the statement.
3. **Consent record.** Define what the person agreed to, when, and how to
   withdraw. Do not infer consent from a watch.
4. **Comprehension study.** Test whether a first time visitor can explain the
   placement, the model scope, the exchange and the receipt without opening How
   it works.
5. **Accessibility review.** Run a VoiceOver walkthrough and a full keyboard
   journey across browsers. Record the findings.

## Commercial pilot proposal

The public reference uses a fictional sponsor, scripted replies and a public
issuer. A commercial pilot would be a separate product decision. The following
numbers are assumptions for a negotiation, with no live campaign behind them.

Start with independent writing tools where a publisher can cap the length and
cost of a rewrite. Offer extra rewrites at the free limit. Keep the existing
reset and subscription choices available. Sell a single short film directly to
a sponsor that wants to reach writers. Choose inventory by application category.
Keep prompts, outputs and personal identifiers with the publisher.

| Period | Decision | Evidence to collect |
| --- | --- | --- |
| Days 1 to 30 | Can a sponsor fund the work? | Two publishers provide aggregate eligible volume, marginal costs and paid conversion. One sponsor agrees to a price per verified completion and an outcome such as incremental aided recall. |
| Days 31 to 60 | Can both sides reconcile delivery? | Start with one host. Match a provider signed completion ID to one durable credit grant and one billable entry. Reconcile retries and disputes daily. Report aggregate redemption separately. |
| Days 61 to 90 | Does the offer create incremental value? | Compare randomly assigned eligible users with the normal free limit. Include people who dismiss. Compare contribution per eligible user, seven day return and paid conversion. Use a voluntary brand survey in both groups. |

At an illustrative $20 per thousand verified completions, a 20% platform share
leaves the publisher $0.016 per completion. After $0.002 of other variable
costs, four fully used replies break even at $0.0035 each before subscription
effects. Budget against the cost of a long permitted request. Reduce the
reward or raise the price if the margin disappears.

Compute incremental publisher contribution as the difference between groups
in sponsor proceeds plus subscription contribution less inference and other
variable costs, per eligible user over the same period. Count each cost once.
Agree on sample size, a minimum lift and acceptable retention and conversion
losses before launch. Treat an inconclusive test as a reason to keep testing.

Expand when a sponsor renews, publisher contribution improves within those
limits and a second host can use the same reconciliation contract. At $0.004
in platform revenue per completion, $1 million requires 250 million completions.
Check reachable volume before building an exchange. If volume is too small,
test a publisher software fee for sponsored credits.

For implementation precedents see [rewarded ad rules](https://support.google.com/admob/answer/7313578?hl=en),
[provider verification](https://developers.google.com/admob/android/ssv)
and [independent measurement](https://iabtechlab.com/standards/open-measurement-sdk/).
A signed reward event establishes its source. Measuring viewability and
estimating sponsor impact require separate evidence.

## Explicitly not planned for the public reference

- Targeting or behavioural profiles.
- Real advertising inventory.
- Real money, payouts or financial claims.
- A hosted service.
- Automatic play or background earning.
- A separate side rail.
- Obscuring the sponsor or the credit scope.

## Open questions

- Should the host or the ad network own the completion timer?
- Can a receipt be transferred between sessions? The current answer is no.
- What is the right cap for a free tier? The demo uses three watches, not a
  researched policy.
- Should a paused watch keep its partial progress after a reload? The demo does
  not persist it.
- Should a brand suggestion have a destination, or is the creative enough?
- What placement frequency is useful rather than noisy?
