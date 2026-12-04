# Roadmap

## v0.6, review branch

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

## Next, in order

1. **Placement policy.** Study frequency, dismissal and recovery. The demo
   shows the remaining count in Why this ad.
2. **Package build.** Produce a versioned ESM bundle and a single file component
   build for hosts that do not use a bundler. Keep the package private until
   the owner chooses a distribution route.
3. **Consent record.** Define what the person agreed to, when, and how to
   withdraw. Do not infer consent from a watch.
4. **Comprehension study.** Test whether a first time visitor can explain the
   placement, the model scope, the exchange and the receipt without opening How
   it works.
5. **Accessibility review.** Run a VoiceOver walkthrough and a full keyboard
   journey across browsers. Record the findings.

## Explicitly not planned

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
