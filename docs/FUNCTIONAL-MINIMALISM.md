# Functional Minimalism review

The demo is reviewed against **Functional Minimalism v0.3** from the
`Automatron-workflows/functional-minimalism` harness:

- [DESIGN_RULES.md](https://github.com/Automatron-workflows/functional-minimalism/blob/main/DESIGN_RULES.md)
- [functional minimalism reference](https://github.com/Automatron-workflows/functional-minimalism/blob/main/references/functional-minimalism.md)
- [object first](https://github.com/Automatron-workflows/functional-minimalism/blob/main/references/object-first.md)
- [Hardwire reference](https://github.com/Automatron-workflows/functional-minimalism/blob/main/references/hardwire.md)

This is a recorded review, not a certification or a user study.

## Screen contract

| Field                         | Decision                                                                                                                                                              |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task                          | Ask Sage Mini a question, then watch one sponsored film to earn credits for another reply.                                                                            |
| Primary object                | The app shell: the conversation, the film card inside it and the model scoped credit chip in the chat header.                                                         |
| Main action                   | Play the film when credits run out. Send a reply when credits are available.                                                                                          |
| Essential visible information | Sponsor, film, duration, reward, price per reply, balance, model scope, locked send state, pause and resume, receipt result, session cap.                             |
| Composition                   | App shell only. Decorative sidebar, icon only header controls, conversation, format switcher, film card, composer. No hero, no wordmark bar, no footer, no side rail. |
| Visible text                  | The credit balance, the sponsor and duration labels in the film chrome, and the reward on the film card. The conversation itself is grey bars.                        |
| Required states               | Idle, playing, paused, completed, spent balance, locked composer, verified receipt, rejected replay, session cap.                                                     |
| Optional detail               | How it works, Developer receipt, event trace, inline placement snippet, host verification, transcript and Why this ad.                                                |
| Host previews                 | A separate authored illustration with Claude, ChatGPT and Gemini style shells, a Before display card and an After native film card.                                   |
| Verification                  | 28 Node tests, static audit, Chrome film flow, desktop and 390 pixel screenshots, host preview screenshots.                                                           |

## Gate results

| Gate          | Result                                                                                                                                                                                                                          | Evidence                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Comprehension | Pass for the intended object. The first view is the app shell itself: model, credit chip, one short exchange, the format switcher and the film card. There is no hero and no marketing copy.                                    | `desktop-inline.png`; browser assertion that the film is inside `.mt-ad`, no side rail exists and the app starts in the first view.     |
| Information   | Pass. Sponsor, duration, reward, cost, balance, model scope, locked state, pause, resume and the receipt result stay at the decision point. The credit chip and chat receipt carry the movement; the trace is behind Developer. | Browser flow and screenshots. The receipt id and raw proof are optional.                                                                |
| Behavior      | Pass for the demo path. The real film starts, pauses, resumes, completes, credits once, refuses a replay, resets, pauses offscreen and exposes both dialogs.                                                                    | `npm run test:browser`, 28 Node tests.                                                                                                  |
| Motion        | Pass for the tested path. The film is real video, the custom progress bar follows the watch, pause and resume work, and reduced motion removes page transitions. The hidden document rule remains a code level check.           | Browser film playback, pause, resume and offscreen checks; CSS reduced motion. A screen reader and 200 percent zoom review remain open. |
| Access        | Partial. Native buttons, visible labels, a skip link, polite live regions, a transcript, labelled dialogs, focus return, a 32 pixel control floor and a no overflow 390 pixel layout are present. The film starts muted.        | Browser skip link, focus return, small target and layout checks. VoiceOver and zoom review remain open.                                 |
| Identity      | Pass. The page is a warm paper LLM app with a quiet green monogram mark and a real Still film. It is not a reskin of the Hardwire page or a dark developer tool.                                                                | Design review; screenshots.                                                                                                             |
| Host previews | Pass for the illustration. The host page is explicitly illustrative, uses no official logos, discloses the trademarks and shows a clear Before and After film comparison. The working player stays on the demo.                 | `hosts-desktop.png`, `hosts-before.png`, `hosts-mobile.png`; browser assertions.                                                        |

## Corrections applied

| Earlier version                                                 | Functional Minimalism finding                               | Correction                                                                                  |
| --------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| A typographic sun card with a synthetic timer                   | It looked like a design exercise, not a video ad.           | Replaced with a real 8 second film, a clean poster and a real video player.                 |
| A dark page with a developer aesthetic                          | It did not read as an LLM product.                          | Rebuilt as a light, familiar app shell with a sidebar, header and composer.                 |
| A flat host mockup with a generic media card                    | It did not show how a host would actually carry the format. | Rebuilt as host windows with a sidebar, header, conversation and a native film card.        |
| The film title baked into the poster                            | It collided with the player chrome and the card copy.       | The poster is a clean graded frame; the player chrome and card copy carry the labels.       |
| A completion toast over the end card                            | It covered the brand's CTA and destination.                 | Moved the receipt toast to the top of the player.                                           |
| A dark landing headline above a small chat                      | The object competed with the marketing copy.                | A compact hero, then the full app shell as the primary object.                              |
| A previous working name that described the deal, not the format | The name felt like insurance, not a film.                   | Renamed to **Matinee**, a short screening that makes the answer free.                       |
| A side credit rail                                              | The ad sat outside the conversation.                        | The film card is inside the conversation; the balance is a model scoped chip in the header. |
| An unnamed model scope                                          | Credits looked universal.                                   | The chat header, card footer and How it works name Sage Mini.                               |
| A generic display card as the only ad                           | It looked like a banner.                                    | The native film is the default; the display card is the Before comparison on the host page. |

## Host previews

The host page is a separate, authored comparison. It is reviewed for clarity, not
as part of the working demo's task. It uses illustrative chrome, no official
logos, and a visible trademark disclosure. The Before card is a generic display
card; the After card is a host-native film. The page does not claim an
integration. The working player and reward flow remain on the demo. The host
page is covered by the browser check at desktop and 390 pixels.

## What remains visible

- The app shell, the conversation and the film card inside it.
- The sponsor, film, duration and reward before the watch.
- The model scoped credit chip and price per reply.
- The locked composer and its consequence.
- Pause, resume, progress and sound.
- The receipt result and the credit movement.
- The replay refusal when the person tests it.
- The session cap, the demo issuer and the fictional sponsor boundary.
- The film transcript and the Why this ad disclosure.

## Evidence and limits

- The browser check is Chrome only and uses a synthetic fixture.
- It covers the film flow, the dialogs, the host previews and the 390 pixel
  layout. It does not establish first time visitor comprehension.
- It checks the skip link and dialog focus return. It does not cover VoiceOver,
  a full keyboard journey through the shadow component, or 200 percent zoom.
- It checks visible controls against a 32 pixel review floor. The film's primary
  controls are larger; the sound control is a compact text button.
- The session cap is covered by the protocol tests and the player's disabled
  state. The browser check does not run three full 8 second watches.
- The film is licensed stock footage and a designed end card, not a real
  campaign or measured performance. The sponsor is fictional.
- The host page is an illustration, not an integration. Host names and chrome
  are used descriptively under a trademark disclosure.
- User approval of the direction is not a usability score.
