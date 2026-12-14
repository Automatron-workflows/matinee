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
| Visible text                  | The model, balance, sponsor, duration, reward and reply price. The conversation itself is grey bars.                        |
| Required states               | Idle, playing, paused, completed, spent balance, locked composer, verified receipt, rejected replay, session cap.                                                     |
| Optional detail               | Credit activity, How it works, Developer, transcript and Why this ad.                                                |
| Host previews                 | A separate authored illustration with Claude, ChatGPT and Gemini style shells, a Before display card and an After native film card.                                   |
| Verification                  | 76 Node tests, static audit, Chrome film flow, desktop and 390 pixel screenshots, host preview screenshots.                                                           |

## Gate results

| Gate          | Result                                                                                                                                                                                                                          | Evidence                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Comprehension | Design review only. The first view is the app shell itself: model, credit chip, one short exchange, the format switcher and the film card. There is no hero and no marketing copy.                                    | `desktop-inline.png`; browser assertion that the film is inside `.mt-ad`, no side rail exists and the app starts in the first view.     |
| Information   | Pass. Sponsor, duration, reward, cost, balance, model scope, locked state, pause, resume and the receipt result stay at the decision point. The credit chip and chat receipt carry the movement; the trace is behind Developer. | Browser flow and screenshots. The receipt id and raw proof are optional.                                                                |
| Behavior      | Pass for the demo path. The real film starts, pauses, resumes, completes, credits once, refuses a replay, resets, pauses offscreen and exposes all five dialogs.                                                                    | `npm run test:browser`, 76 Node tests.                                                                                                  |
| Motion        | Pass for the tested path. The film is real video, the custom progress bar follows the watch, pause and resume work, and reduced motion removes page transitions. A separate Chrome profile verifies actual tab switching.           | Browser film playback, pause, resume and offscreen checks; CSS reduced motion. VoiceOver remains open. |
| Access        | Partial. Native buttons, visible labels, a skip link, polite live regions, a transcript, labelled dialogs, focus return, a 32 pixel control floor and a no overflow 390 pixel layout are present. The film starts muted. | Browser skip link, focus return, small target and layout checks. VoiceOver review remains open.                                 |
| Identity      | Pass. The page is a warm paper LLM app with a red play mark and wordmark and a real Still film. It is not a reskin of the Hardwire page or a dark developer tool.                                                                | Design review; screenshots.                                                                                                             |
| Host previews | Pass for the illustration. The host page is explicitly illustrative, uses no official logos, discloses the trademarks and shows a clear Before and After film comparison. The working player stays on the demo.                 | `hosts-desktop.png`, `hosts-before.png`, `hosts-mobile.png`; browser assertions.                                                        |

## Corrections applied

| Earlier version                                                 | Functional Minimalism finding                               | Correction                                                                                  |
| --------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| A typographic sun card with a synthetic timer                   | It looked like a design exercise, not a video ad.           | Replaced with a real 8 second film, a clean poster and a real video player.                 |
| A dark page with a developer aesthetic                          | It did not read as an LLM product.                          | Rebuilt as a light, familiar app shell with a sidebar, header and composer.                 |
| A flat host mockup with a generic media card                    | It did not show how a host would actually carry the format. | Rebuilt as host windows with a sidebar, header, conversation and a native film card.        |
| The film title baked into the poster                            | It collided with the player chrome and the card copy.       | The poster is a clean graded frame; the player chrome and card copy carry the labels.       |
| A completion toast over the end card                            | It covered the brand's CTA and destination.                 | Moved the receipt result into the chat.                                           |
| A dark landing headline above a small chat                      | The object competed with the marketing copy.                | A compact hero, then the full app shell as the primary object.                              |
| A previous working name that described the deal, not the format | The name felt like insurance, not a film.                   | Renamed to **Matinee**, a short screening that makes the answer free.                       |
| A side credit rail                                              | The ad sat outside the conversation.                        | The film card is inside the conversation; the balance is a model scoped chip in the header. |
| An unnamed model scope                                          | Credits looked universal.                                   | The credit chip and How it works name Sage Mini.                               |
| A generic display card as the only ad                           | It looked like a banner.                                    | The native film is the default; the display card is the Before comparison on the host page. |

## Host previews

The host page is a separate, authored comparison. It is reviewed for clarity, not
as part of the working demo's task. It uses illustrative chrome, no official
logos, and a visible trademark disclosure. The Before card is a generic display
card; the After card is a host-native film. The page does not claim an
integration. The working player and reward flow remain on the demo. The host
page is covered by the browser check at desktop and 390 pixels.

## What the interface exposes

- The app shell, the conversation and the film card inside it.
- The sponsor, film, duration and reward before the watch.
- The model scoped credit chip and price per reply.
- The locked composer and its consequence.
- Pause, resume, progress and sound.
- The receipt result and the credit movement.
- The replay refusal when the person tests it.
- The session cap, the demo issuer and the fictional sponsor boundary.
- The film transcript and the Why this ad disclosure.
- The partner walkthrough starts at zero. One film earns four replies.
  Its grant opens the optional sponsor report. The report keeps payment
  separate from the credit balance and stays available after spending.

## Evidence and limits

- Chrome runs the local film and two static watches to the shared cap. It
  checks a missing source, denied playback, receipt replay, reset, the five
  dialogs, sound, keyboard playback, reduced motion and offscreen pause.
- The browser suite checks a real tab switch in a fresh Chrome profile,
  including paused media, unchanged elapsed time and explicit resume. It also
  simulates buffering and visibility events for deterministic regression tests.
- Layout checks cover widths from 320 through 1440 pixels, including compact
  landscape windows at 640 by 480 and 768 by 720. A separate
  Chrome run at 200 percent zoom measured 640 CSS pixels in a 1280 pixel window
  with no document overflow. VoiceOver and a comprehension study remain open.
- The hosts are illustrations. The film is a fictional campaign with licensed
  footage. These checks measure software behavior only.
