# Changelog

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
