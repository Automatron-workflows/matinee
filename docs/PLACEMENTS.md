# Inline placements

Matinee is a placement, not a chat message. It can be a brand suggestion, a
logo card, an editorial image or a short film inside the conversation. It is
always labelled and always supplied by the host. The model never writes or
endorses it.

## Formats

| Format | Use                                                | What the host supplies                                      |
| ------ | -------------------------------------------------- | ----------------------------------------------------------- |
| Logo   | A compact brand suggestion or sponsorship credit.  | A wordmark or logo, a short line and a destination.         |
| Image  | A product, editorial photograph or campaign frame. | An image, alt text, a short line and a destination.         |
| Film   | A short brand film or product moment.              | A local video, a clean poster, a transcript and a duration. |
| Text   | A plain sponsored line in a dense conversation.    | Sponsor, line, label and destination.                       |

The component is format agnostic. The host supplies a film through `src` and
`poster`, or a custom creative in the default slot. The component owns the
watch window, the progress and the completion claim. The card shows the sponsor, duration and
reward. The chip names the model and balance. The demo
uses a real 8 second Still film.

## Placement rules

1. Place the card between turns, normally after an assistant answer and before
   the next user message.
2. Never place it inside an assistant answer or make it look like one.
3. Show **Sponsored** and the sponsor name in the visible chrome.
4. Show duration and reward before playback. Name the model in the credit chip.
5. Do not imply that the model chose, recommends or endorses the brand.
6. Do not use conversation content to target an ad in the demo. A production
   policy must state what context, if any, may inform a placement.
7. Keep the placement frequency bounded. One card at a time, with a session cap.
8. Keep the card readable at 390 pixels. The film is 16:9 at every width; the
   card copy and the composer stack without horizontal overflow.
9. Do not autoplay with credits. The demo requires an explicit watch, so passive
   scrolling cannot earn.

## Unit anatomy

- Sponsor and **Sponsored** label.
- A clean poster with a play button.
- A local film with a visible duration.
- One line of brand copy.
- The action: watch and earn, resume, or watched and earned.
- The reward and the model scope.
- A custom progress bar and a pause control while playing.
- A sound control. The film starts muted.
- A transcript for the film.
- A result that remains visible after completion.
- A **Why this ad?** disclosure.

The inline card should feel native to the conversation without disguising what
it is. It should not copy the bubble shape, avatar or voice of the assistant.

## Film rules

- The film is local to the host. Do not inject remote HTML or an untrusted
  iframe.
- The poster is a clean frame. Do not bake the film title into the poster; the
  player chrome and the card copy already carry it.
- The film starts muted. Sound is an explicit choice.
- The player pauses when the tab is hidden, when less than 35 percent remains visible and
  when the host disables it. It does not auto resume.
- A background tab cannot earn credits.
- The end card should include the brand and a destination. The receipt toast
  must not cover it.

## Reward rules

- The demo reward is 40 free credits for an 8 second film.
- The credits are free to the person and funded by the sponsor.
- Credits are scoped to the model named in the host. The demo uses **Sage Mini**.
- An explicit play starts the watch. A scroll out of view pauses it; the person
  must resume.
- The watch pauses when the document is hidden.
- One completion produces one claim, one receipt and one credit movement.
- A receipt is single use. Replays are refused.
- The session cap is 3 watches in the demo.
- The reward is not money and cannot be transferred between models in the demo.

## Measurement

The host records the viewable watch, the claim, the receipt, the credit movement
and the session cap. The demo exposes these in the event trace and receipt. It
does not call an ad network, an analytics service or a viewability vendor.

A production placement needs an independent viewability proof, a server side
verifier and a frequency store. The component's local timer is not a substitute
for those.

## Privacy

- The demo sends no conversation content anywhere.
- The page CSP keeps `connect-src 'none'` and allows only local media with
  `media-src 'self'`.
- The film and poster are local files. No remote media is loaded.
- No cookies, local storage, targeting or telemetry are used.
- The creative is fictional and the sponsor is labelled.
- A production host must publish what is shared with the advertiser before a
  placement appears.

## Failure and recovery

| State            | What the person sees                                       |
| ---------------- | ---------------------------------------------------------- |
| Dismissed        | The host clears partial time and keeps earned credits. Show sponsored placement restores the card without starting it. |
| Scrolled away    | The film pauses. The card offers resume.                   |
| Tab hidden       | The film pauses. It does not auto resume.                  |
| Film missing     | The watch stops with a retry message and no claim. |
| Claim rejected   | The chat states the rejection. The balance does not move.  |
| Receipt replayed | Developer shows `receipt_used`; the balance does not move. |
| Session cap      | Watches stop. After the last reply, Start over resets the demo.         |

## Demo specifics

- Host: **Sage**, model **Sage Mini**, named in the credit chip.
- Placement: after the sample assistant answer and before the user's next turn.
  Abstract lines represent a scripted exchange.
- Sponsor: **Still**, a fictional focus app.
- Film: an 8 second cut from licensed Coverr footage and a designed end card.
- Player: a real local `<video>` with a clean poster, pause, sound and progress.
- Reward: 40 credits, scoped to Sage Mini.
- Reply cost: 10 credits.
- Session cap: 3 watches.
- Accounting: the credit chip, the chat receipt and the Developer trace.

## Host previews

[hosts.html](../hosts.html) is an authored illustration of the same film in
Claude, ChatGPT and Gemini style shells. It is not an integration and uses no
official logos. It pairs a generic display card (Before) with a host-native film
card (After) so the adaptation is visible. The working player and reward flow
stay on the [demo](../index.html).

## Open questions

- Should the host show one film per answer, per session or only when the balance
  is low?
- Should the film length adapt to the host's surface?
- Should dismissal carry over to a new session? The demo resets on reload.
- How does a model-scoped wallet behave across a model switch?
- What viewability threshold and duration would an advertiser accept?
- What consent and disclosure are sufficient for a production ad network?
