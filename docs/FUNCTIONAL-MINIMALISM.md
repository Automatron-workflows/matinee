# Functional Minimalism review

The [Matinee placement skill](../.agents/skills/matinee-placement/SKILL.md)
applies Functional Minimalism to the working demo. The current review used
the product and action checks in the Functional Minimalism skill, rule set
2.0. The original review drew on these references from version 0.3.

- [DESIGN_RULES.md](https://github.com/Automatron-workflows/functional-minimalism/blob/main/DESIGN_RULES.md)
- [functional minimalism reference](https://github.com/Automatron-workflows/functional-minimalism/blob/main/references/functional-minimalism.md)
- [object first](https://github.com/Automatron-workflows/functional-minimalism/blob/main/references/object-first.md)
- [Hardwire reference](https://github.com/Automatron-workflows/functional-minimalism/blob/main/references/hardwire.md)

This review records design decisions and local checks. Visitor comprehension remains unmeasured.

## Screen contract

| Field                         | Decision                                                                                                                                                              |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task                          | Send a reply in chat or finish a scripted edit at the free limit.                                                                            |
| Primary object                | The app shell: the conversation, the film card inside it and the model scoped credit chip in the chat header.                                                         |
| Main action                   | Play or resume the film. With credits available, send a reply or revise a draft.                                                                                          |
| Essential visible information | Sponsor, film, duration, reward, price per reply, balance, model scope, locked send state, pause and resume, receipt result, session cap.                             |
| Composition                   | App shell only. Decorative sidebar, icon only header controls, conversation, format switcher, film card, composer. No hero, no wordmark bar, no footer, no side rail. |
| Visible text                  | The model, balance, sponsor, duration, reward and reply price. The conversation itself is grey bars.                        |
| Required states               | Idle, playing, paused, completed, spent balance, locked composer, verified receipt, rejected replay, session cap.                                                     |
| Optional detail               | Credit activity, How it works, Developer, transcript and Why this ad.                                                |
| Host previews                 | A separate authored illustration with Claude, ChatGPT and Gemini style shells, a Before display card and an After native film card.                                   |
| Verification                  | Node tests, static audit, Chrome film flow, keyboard, touch emulation and captures at 1360, 390 and 320 pixels.                                                           |

## Gate results

| Gate          | Result                                                                                                                                                                                                                          | Evidence                                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Comprehension | Design review only. The first view is the app shell itself: model, credit chip, one short exchange, the format switcher and the film card. There is no hero and no marketing copy.                                    | `desktop-inline.png`; browser assertion that the film is inside `.mt-ad`, no side rail exists and the app starts in the first view.     |
| Information   | Pass. Sponsor, duration, reward, cost, balance, model scope, locked state, pause, resume and the receipt result stay at the decision point. The credit chip and chat receipt carry the movement; the trace is behind Developer. | Browser flow and screenshots. The receipt id and raw proof are optional.                                                                |
| Behavior      | Pass for the demo path. The real film starts, pauses, resumes, completes, credits once, refuses a replay, resets, pauses offscreen and exposes all five dialogs.                                                                    | `npm run check:poc`.                                                                                                  |
| Motion        | Pass for the tested path. The film is real video, the custom progress bar follows the watch, pause and resume work, and reduced motion removes page transitions. A separate Chrome profile verifies actual tab switching.           | Browser film playback, pause, resume and offscreen checks; CSS reduced motion. VoiceOver remains open. |
| Access        | Partial. Native buttons, visible labels, a skip link, polite live regions, a transcript, labelled dialogs, focus return, a 32 pixel control floor and a no overflow 390 pixel layout are present. The film starts muted. | Browser skip link, focus return, small target and layout checks. VoiceOver review remains open.                                 |
| Identity      | Pass. The page is a warm paper LLM app with a red play mark and wordmark and a real Still film. It is not a reskin of the Hardwire page or a dark developer tool.                                                                | Design review; screenshots.                                                                                                             |
| Host previews | Pass for the illustration. The host page is explicitly illustrative, uses no official logos, discloses the trademarks and shows a clear Before and After film comparison. The working player stays on the demo.                 | `hosts-desktop.png`, `hosts-before.png`, `hosts-mobile.png`; browser assertions.                                                        |

## Latest design pass

* **One subject per format.** The film uses three shots without titles,
  a stripe or a closing slate. The logo catches a little light. The image
  moves slowly toward the woman at her desk. The text holds a single
  sentence throughout. Each is readable at rest.
* **A steady frame.** All twelve format changes keep the same bounds,
  picker and Play target. The image dissolves in place. The wordmark
  clears before the headline appears, and vice versa.
* **Film first.** Play follows the draft or last reply. The format picker,
  transcript, ad disclosure and dismissal sit below the frame. The sidebar
  keeps the Matinee mark and three quiet lines of history. Empty statements
  wait until the first credit movement.
* **Playback.** The sponsor and progress line stay visible while the
  countdown, controls and lower shade recede. Pointer movement reveals
  the controls. A single tap pauses even at the former sound position.
  Keyboard focus keeps the controls visible. Reduced motion skips fades
  and holds the silent formats still.
* **Return to the task.** After a verified grant the writing view replaces
  the one available film with its receipt. The draft, report and Rewrite
  stay together. Chat holds the last shot and confirms the amount and model
  in one line beneath it. Keyboard focus
  moves from the player to the available action. A person using another
  control keeps focus there.
* **One picker for four formats.** An icon shows the current format. The
  native menu names all four options. Switching during a watch warns about
  lost progress. The two remaining header icons open How it works and
  Developer. Host previews and GitHub are under Examples and source.
* **One count beside Rewrite.** The chip carries the model balance. The
  cost and remaining edits sit beside the action. Word counts appear with
  the comparison. After spending, the sponsor report stays available as
  a link and the original grant remains in Balance history.
* **Feedback beside Replay.** The refusal and unchanged balance are visible
  together even at 320 pixels. The receipt panel appears once a receipt
  exists. Code samples and project links expand on request.
* **Larger text.** On phone widths the price moves below the input and the
  balance stacks under the model name. The browser check doubles the root
  text size and compares the actual price and balance sizes with the originals.
  The poster, disclosure, reward and price stay visible.
* **Two different starting points.** With touch emulation the ordinary chat
  went from 10 credits to 50 after a watch. Replaying the receipt and sending
  one reply left 40. In the placement review, each route reaches zero before
  watching, earns 40, spends 10 and refuses the duplicate at 30.

## Corrections applied

| Earlier version                                                 | Functional Minimalism finding                               | Correction                                                                                  |
| --------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| The narrow toolbar hid the second half of Dismiss & clear. | A person could lose progress without seeing the consequence. | The compact picker leaves room for the complete label at 320 pixels. Check it after pausing from the keyboard. |
| Two ways to restore a dismissed offer | A play icon suggested that restoring the offer would start playback. | Show offer above the composer restores the card. Only the player starts a watch. |
| Blurred pause overlay | The sponsor and the time left were hard to read. | The paused frame keeps both visible and names the Resume action. |
| Reply price in the placeholder | Typing hid the cost before sending. | The price stays beside Send until the balance runs out. |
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
  The receipt keeps the original 40 credit grant and opens the sponsor
  report. The Sage Mini chip shows what can still be spent. After one
  reply it reads **30 credits · 3 replies**.
- In the writing demo the first edit takes a client email from 20 words
  to eight. **Copy** takes only the revised sentence.

## Evidence and limits

- Run `npm run review:placements` for the [local review](../CONTRIBUTING.md#review-a-placement).
  It pairs a desktop capture with the same state at 390 or 320 pixels.
  The keyboard check pauses playback, dismisses, restores the stopped
  poster, completes a fresh watch and spends once. The statement must
  reconcile to 30 credits. The last frame shows the same 30 after a
  rejected receipt replay. These captures use reduced motion.
- Chrome runs the local film and two static watches to the shared cap. It
  checks a missing source, denied playback, receipt replay, reset, the five
  dialogs, sound, keyboard playback, reduced motion and offscreen pause.
- Chrome checks both initial placement timings, dismissal through a reply,
  explicit recovery and continued access to the first sponsor report. At 320
  and 390 pixels it checks that the compact logo and text cards contain the
  timer and both playback buttons. The [visitor study](PLACEMENTS.md#placement-study)
  remains open.
- The browser suite checks a real tab switch in a fresh Chrome profile,
  including paused media, unchanged elapsed time and explicit resume. It also
  simulates buffering and visibility events for deterministic regression tests.
- Chrome checks the earned balance and receipt at 320, 390 and 1360 pixels.
  The writing checks simulate clipboard access and denial. If access fails,
  the revised text stays selected for manual copying.
- The credit checks compare the running balances with the actual grant
  and spend amounts. After a draft revisit and a refused replay,
  `writing-credits.png` shows two changes and no draft text. At 320 pixels
  the full chat history has three grants and thirteen spends.
- Layout checks cover widths from 320 through 1440 pixels, including compact
  landscape windows at 640 by 480 and 768 by 720. A separate
  Chrome run at 200 percent zoom measured 640 CSS pixels in a 1280 pixel window
  with no document overflow. VoiceOver and a comprehension study remain open.
- The hosts are illustrations. The film is a fictional campaign with licensed
  footage. These checks measure software behavior only.
