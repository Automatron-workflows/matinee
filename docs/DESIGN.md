# Design notes

## The decision

An ad funded app usually asks for trust it has not earned. The exchange is
hidden in a subscription page, a token counter or a vague "free" tier. Matinee
makes one exchange visible: this sponsor, this film, this duration, this reward,
this receipt, this ledger.

The name is the format. A matinee is a short daytime screening. Here it is a
short sponsored film that makes the next answer free. The sponsor covers the
inference. The person chooses whether to watch. The receipt proves what moved.

The design rule is **show the operation and its result before adding
explanation**. The working demo is a real chat surface with a real film card,
not a marketing page with a mock ad. The film is labelled, it has a sponsor and a
duration, and the credit chip stays in the host bar.

## Composition

The page follows the [Functional Minimalism review](FUNCTIONAL-MINIMALISM.md):
lead with the usable object, keep only the task copy, and reveal optional detail
in context.

- A warm paper page with a compact wordmark bar, one headline and one task line.
- One app shell with a quiet sidebar, a chat header, the conversation, the film
  card and a composer. The shell is the usable object; it starts in the first
  view.
- The conversation shows one authored exchange: a question about focus and a
  labelled answer. The film follows the answer, between turns.
- The model scoped credit chip sits in the chat header. There is no side rail.
- One primary action at each stage: watch the film, resume it, or send a reply.
- The receipt, event trace, embed and host verification live behind the
  Developer control in the footer.
- The placement, exchange and boundary live behind How it works. The sponsor
  disclosure lives behind Why this ad?.
- A concise footer states the boundary without repeating the protocol.

## The film

The working film is an 8 second fictional spot for **Still**, a focus app. It
moves from a coffee pour to handwriting to a home office, then lands on a
designed end card. The cut is graded warm and neutral, with a quiet ambient bed.
The source clips are licensed Coverr footage; see
[assets/film/SOURCES.md](../assets/film/SOURCES.md).

The poster is a clean frame, not a screenshot of the film's titles. That keeps
the player chrome, the film copy and the card copy from colliding.

The player is a real `<video>` element with:

- a play button over the poster;
- a top sponsor label and a **Sponsored · 0:08** tag;
- a custom progress bar, pause control and sound control;
- a receipt toast that does not cover the end card;
- a transcript under the card.

The film starts muted. The sound control is explicit. The player pauses when the
document is hidden, when the card leaves the view and when the host disables it.
It does not auto resume.

The demo does not autoplay with credits. A background tab cannot earn.

## Host previews

`hosts.html` is a separate illustration, not the demo. It places the same film
in Claude, ChatGPT and Gemini style shells. Each shell has a window bar, a
sidebar, a host header, a conversation and a native film card.

The **Before** view is a generic display card: a flat image, a **Sponsored**
label and a Learn more button that does not match the host. The **After** view is
a host-native film card: the host's radius, type and surface, a play button, the
sponsor label and the reward.

The page uses illustrative chrome, no official logos, and a visible trademark
disclosure. It does not claim an integration. The working player and reward flow
stay on `index.html`.

## Type and colour

The page uses system fonts only: Iowan Old Style or Georgia for display,
Helvetica Neue or Arial for the app and a system monospace for labels and
values. This keeps the demo offline and avoids licensed fonts.

The palette is warm paper, ink, cinema red and deep green:

- paper `#f3efe6`
- surface `#fffdf8`
- ink `#191816`
- cinema red `#c94f3d`
- deep green `#1f3a2f`
- gold `#c9a55c`

The red is the Matinee action and the play mark. The green is the Sage host and
the Still end card. The gold is used sparingly for the credit chip and the
film's rules. The host shells use their own surface, type, radius and accent.

## Motion

The film is the motion. The page itself does not animate on load, and the app
does not use decorative transitions. The player's progress bar and the pause and
resume states explain what is happening.

Reduced motion removes transitions, but the film still takes real time and the
progress bar still moves. The watch is a time based contract, not an animation.

## Copy

- The headline is **The short film that pays for the answer.**
- The task line is **A sponsored film inside the conversation. Watch it once,
  earn credits for the model you want, and keep the receipt.**
- The component is **matinee** in the wordmark and **Matinee** in prose.
- The host app is **Sage**, model **Sage Mini**, labelled `Sage Mini · Ad
supported`.
- The sponsor is **Still**, a fictional focus app.
- The reward is **40 free credits** for an 8 second film; the reply is **10
  credits**; the credits are scoped to Sage Mini.
- The boundary is stated plainly in the footer and How it works: demo issuer,
  fictional sponsor, no ad network, no money.

Values and units stay next to the action. The first view carries no introductory
paragraph, feature pills or numbered contract section.

## Accessibility

- The site uses a skip link, visible focus outlines and native buttons.
- The player's play, pause, resume, replay, mute and progress controls are
  native buttons with labels.
- The progress bar exposes `role="progressbar"` and `aria-valuenow`.
- The component announces start, pause and completion through a polite live
  region.
- A separate polite live region announces scripted replies and receipt results.
  The chat history is not re-announced when it re-renders.
- The film card is labelled in the component chrome and does not use the
  assistant avatar or bubble shape.
- The credit chip names the balance. The model scope is named in the chat header
  and the card transcript.
- The film starts muted and has a visible sound control. The transcript carries
  the film copy.
- The 390 pixel layout has no horizontal overflow. The sidebar hides, the chat
  stacks and the film card stays readable.

## Rejected alternatives

- **A typographic sun card.** It looked like a design exercise, not a film. It
  was replaced with a real video ad.
- **A dark developer page.** It did not look like an LLM product. The app shell
  is now a light, familiar chat surface.
- **A generic display card as the only format.** It looked like a banner. The
  native film is the default; the display card is the Before comparison on the
  host page.
- **A fake host integration.** The host page is explicitly illustrative and uses
  no official logos.
- **Autoplay with credits.** The person must choose to watch; a background tab
  cannot earn.
- **A universal wallet.** Credits are scoped to the model named in the host.

## Evidence and limits

- The browser check is Chrome only.
- It covers the film playback, pause and resume, completion, receipt replay,
  reset, offscreen pause, the host previews and the 390 pixel layout.
- It does not establish first time visitor comprehension.
- It does not cover VoiceOver or 200 percent zoom.
- The film is licensed stock footage and a designed end card, not a real
  campaign. The sponsor and the destination are fictional.
