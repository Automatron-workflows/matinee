# Changelog

## Local founder walkthrough

* Simplified the header and format picker. The action bar shows remaining
  rewrites. The balance and reply price reflow with larger text.
* Added receipt replay to the placement review. Developer keeps the result
  beside the button. The publisher returns focus to the balance after a
  grant or dismissal and pauses while the transcript is opened.
* Added a repository skill and a local Chrome review for placement timing,
  keyboard recovery and the writing example. The 320 pixel toolbar keeps
  **Dismiss & clear** visible and the player labels the remaining time.
* Added a separate scripted writing example with four drafts and one sponsor report.
* Added a minimal publisher host and prerequisite checks with a dated local report.
* Added an architecture guide, starter contributions and a 30 day pilot decision guide.

## Closed beta preview

* Added a cinema walkthrough with a keyboard accessible filmstrip, the current
  model balance and a simulated payment during link closure. The local server
  supports precise video seeking.
* Advertisers can inspect watch times and signed report history on the invoice.
  The portal calls out missing events and the size of timing differences.
* Added developer onboarding, a cofounder walkthrough, an updated recording
  and `npm run check:poc`.
  The new verifier rehearsal checks missing proof, successful redemption and
  rejection of a repeated receipt against a temporary local server.
* Limited the development server to the static site allowlist and added
  direct links to the walkthrough and placement study. The sponsor report
  now distinguishes a grant from the remaining balance after spending.
* Added a local comparison at `?placement=limit`. The chat keeps the price
  visible while typing, labels Resume and restores a dismissed offer from
  one action above the composer.
* Added a partner chat starting at zero. One credited film opens the same
  sponsor report as the cinema demo. The report explains the hold, correction,
  link expiry, simulated payment and publisher payout.
* Retire affected Checkout links even after measurement recovers. Persist
  retries and require review for payments received during retirement.

* Added transactional watch timing checks, signed report history, separate
  report verification keys and a measurement hold before collection.
* Added local financial statement comparison and campaign totals that count
  a payment once across invoiced watches.
* Added a filmstrip comparison to the screening demo and a Chrome observer
  that measures playback separately from the SDK clock.

* Added a partner portal with one time access codes, campaign controls,
  onboarding, invoice comparisons, refund requests and dispute deadlines.
* Added operator review and signed local payment fixtures. Independent
  invoice reports compare event identity, visibility and playback time.
* Added a cinema view with a timed filmstrip and simulated payment cases.

* Added invitation redemption, independent provider callbacks and signed
  observation reconciliation on invoice lines.
* Added optional sandbox onboarding, batched advertiser Checkout, destination
  charges and publisher payout events.
* Reworked the studio around a timed filmstrip and a one watch billing demo.

## 0.6.0 · Review

- Added authenticated publisher and advertiser service accounts, scheduled
  delivery, reserved SDK placements, usage invoices and the billing demo.

- Added provider event reconciliation, pilot pricing and an exportable
  comparison of modeled publisher contribution in Campaign Studio.

- Added the standalone publisher SDK, local campaign studio, portable campaign
  definitions and durable SQLite verification with a synthetic rehearsal.

- Added voluntary dismissal and recovery. The poster shows how many replies a watch earns.

- Added credit activity to the model chip and Start over to an exhausted session.
- Verified real tab switching in Chrome with native focus behavior.
- Added an optional server proof callback and an isolated synthetic signer.
- Added a transactional verifier store with isolated snapshots, a 30 minute
  idle deadline and concurrency tests. Custom stores now implement `transact`.
- Added a muted walkthrough, a watch countdown and compact landscape layouts.
- Applied a single 250ms timer tolerance to active and wall time.
- Added a model scoped wallet with shared replay protection and a session cap.
- Fixed a missing film awarding credits. Playback, visible area and active time
  now govern the watch. A failed film offers a retry.
- Refined the chat, disclosure dialogs, film controls, completion and host previews.
  The poster names Still, the duration and the reward. The header names Sage Mini.
- Added browser coverage for recovery, keyboard playback, static creatives,
  three watches, reduced motion and responsive layouts.

## 0.5.5

- Restored the red play mark.
- Made the film card quiet: the sponsor name, watch copy and reward copy are
  gone from the card. A small sponsored marker and the duration remain.
- Moved the reward to the credit chip and the accessible labels, so credits
  accrue behind the scene.
- Made the completion and sound controls icon only.
- Reduced the host preview cards to the same quiet treatment.
- Updated the placement, design and review notes.

## 0.5.4

- Replaced the ticket mark with a quiet green monogram mark. The mark is now a
  rounded green square with a drawn lowercase m.
- Removed the wordmark from the demo sidebar. The visible page text is now the
  credit balance and the film labels only.
- Updated the design, review and maintainer notes for the quieter page.
- Refreshed the social image and the demo and host screenshots.

## 0.5.3

- Replaced the YouTube like mark with a ticket mark. The mark is now a green
  ticket with a notched edge and a cream play triangle.
- Added the wordmark beside the mark in the demo sidebar.
- Removed the remaining avatar initials so the demo reads as a simulation, not
  a profile page.
- Refreshed the social image with the new mark and a cleaner host card.

## 0.5.2

- Quieted the host page. The hero and contract copy are gone. The page is a
  host rail, a Before and After comparison and the stage, with a one line
  trademark note.

## 0.5.1

- Removed the site header and footer from the demo. The app shell is the page.
- Made the conversation itself abstract: grey bars for the assistant and user
  turns, with screen reader text kept on each row.
- Made the format switcher icon only, with labelled controls for film, logo,
  image and text.
- Reduced the composer to one input and one send icon.
- Moved the model, credit chip, Developer, How it works, Host previews and
  GitHub controls into the chat header as icon controls.

## 0.5.0

- Removed the hero and almost all page copy. The app shell is now the page.
- Made the sidebar decorative with abstract bars instead of a chat list.
- Added a small format switcher above the film card. The same watch contract can
  be shown as a film, a logo card, an image or a text creative.
- Added `data-format` stage ratios so logo and text creatives render as compact
  inline strips while film and image stay 16:9.
- Switching format resets a paused or playing watch, so a creative change never
  leaves a stale overlay.
- Shortened the scripted replies, the How it works copy and the footer to a few
  words each.

## 0.4.0

- Added a small Node HTTP verifier in `server/` that owns a server secret,
  validates a completion claim against the published ad definition, checks a
  session and credits a ledger transactionally.
- Added an in memory session store with per session used receipts, nonces and a
  cap. A rejected credit leaves the session unchanged.
- Added `POST /matinee/verify`, `POST /matinee/redeem` and `GET /health`, with
  machine readable error codes and status mapping.
- Added Node tests for the happy path, replay, nonce reuse, cap, short watch,
  tampered receipt, demo issuer refusal and malformed requests.
- Added `npm run serve` and [docs/VERIFIER.md](docs/VERIFIER.md).
- Kept the verifier separate from the browser demo and the deployed Pages site.

## 0.3.1

- Guarantee the clean film poster on first paint by using it as the player
  stage background while the video is idle. This avoids a black frame after
  metadata loads on a slower connection.

## 0.3.0

- Renamed the project to **Matinee**, with the line **The short film that pays
  for the answer.** A matinee is a short screening; here it is a sponsored film
  that makes the next answer free.
- Replaced the typographic sun card with a real 8 second Still film, a clean
  poster and a real `<video>` player. The film is cut from licensed Coverr
  footage with a designed end card; provenance is in `assets/film/SOURCES.md`.
- Added `src` and `poster` support to `<matinee-card>`, a custom progress bar, a
  pause control and a sound control. The film starts muted and pauses on hidden,
  offscreen and disabled.
- Rebuilt the demo as a light, familiar LLM app shell with a quiet sidebar, a
  chat header, the model scoped credit chip, the film card and a composer.
- Rebuilt the host previews as Claude, ChatGPT and Gemini style windows with a
  generic display card (Before) and a host-native film card (After). The page is
  explicitly illustrative, uses no official logos and discloses the trademarks.
- Added a **Why this ad?** disclosure and a film transcript.
- Refreshed the demo screenshot, host screenshot, social image, favicon and
  mark.
- Updated the package, CLI, element tag, events, exports, CSS prefix, issuer
  namespace, URLs and documentation for the new name.

## 0.2.0

- Added illustrative host previews and refreshed the demo and social assets.
- Kept the working inline sponsored credit flow and the single use receipt.

## 0.1.0

- Added the portable `<matinee-card>` custom element with a pausable watch,
  hidden and offscreen pause, progress events and a completion claim.
- Added pure claim validation and a single use credit ledger with a session cap.
- Added the demo HMAC issuer and verifier, clearly labelled as a demo boundary.
- Added a working host demo with a chat, model scoped credit chip, transcript,
  event trace, receipt inspection, receipt replay and reset.
- Added a skip link, a dedicated live announcer and a hidden decorative creative
  so the sponsor copy reaches assistive technology through the transcript.
- Added a CLI for `sample`, `verify`, `credit` and `demo`.
- Added Node tests, a static audit and a real Chrome browser check.
- Added a static site build and a GitHub Pages workflow.
- Added the protocol, integration, security, design and roadmap documents.
