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

- There is no hero, no site header and no site footer. The app shell is the page.
- The sidebar is a decorative rail with abstract bars, not a list of chats.
- The chat header keeps the model and balance in one chip. Two icons open
  How it works and Developer. Project links live in Examples and source.
- The conversation shows one short exchange, then the sponsored placement.
- One native picker below the card switches between film, logo, image and
  text. The current icon stays visible. During a watch, each alternative
  warns that switching clears unfinished progress.
- One primary action at each stage: watch the film, resume it, or send a reply.
- The receipt, event trace, embed and host verification live behind the
  Developer icon in the chat header.
- The placement, exchange and boundary live behind the How it works icon.

## Scripted writing example

The partner link with `task=rewrite` replaces abstract messages with four
local drafts. The user can choose a draft before playback. The cost and
model stay visible. A verified watch unlocks the edit. The comparison
replaces the completed film after the first spend, leaving the associated
sponsor report accessible. Selecting an edited draft reveals its result
without another spend. Word counts let a writer compare both versions.
Copy takes only the revised sentence. If the clipboard is unavailable,
the app selects that sentence for manual copying.

The grant shows what the film earned. After spending, a quiet sponsor report
link takes its place. The chip shows the current balance. The action bar
shows the price and the remaining number of rewrites. The completed set
resets with the wallet.
The abstract chat stays available through the ordinary and partner links.

## Placement and recovery

The ordinary chat shows the offer immediately. The comparison link
`?placement=limit` waits until Sage Mini spends the starting 10 credits.
The price stays beside Send while typing. At zero, a lock replaces Send and
the film has the only play control. The partner walkthrough starts at zero
regardless of placement timing.

Tapping the picture pauses the watch. The remaining time stays visible with
**Resume** until the person continues. **Dismiss & clear** clears an
unfinished watch. At 320 pixels the label wraps inside the toolbar so
the consequence stays visible and the frame stays in place. One
**Show offer** action stays above the composer even after a reply. Restoring
the offer waits for explicit play. Earlier receipts stay in the conversation.

## Credit activity

Opening the chip pauses playback. The ticket pairs the Sage Mini balance
with the number of rewrites or replies it buys. Below it, the statement
shows the starting balance, watch count, unit prices and totals.

**Balance history** appears after the first credit change. Each row shows
the action, signed change and resulting balance in posting order. Revisiting
a draft, replaying a receipt or inspecting a sponsor report adds no row.
The host reads only amounts and movement types for Sage Mini. Drafts, chat
text and receipt identifiers stay out of the statement. **Start over** clears
the history.

In the next comprehension study, ask a visitor to explain why the first
rewrite leaves 30 credits and how many rewrites remain. Check whether they
can identify the original grant after revisiting the same draft.

## Partner walkthrough

The partner chat starts at zero so the first credited film buys exactly four
replies. The grant opens a sponsor report for that same watch. A short
filmstrip marks the 1.8 seconds missing from a simulated report. Its paused
preview opens on the frame at 6.2 seconds. It uses a separate video element
so inspecting a frame cannot change the completed watch. The range input
accepts touch, mouse, arrow keys, Home and End. The text below the strip
describes the selected position even when motion is reduced.

The report keeps the current model balance in view during a payment hold.
A corrected report fills the gap. A replacement payment waits until the
first link expires. If the original link is paid in time, an operator confirms
the evidence and the walkthrough keeps that single payment.
The fictional $1 price shows the split for one payment. The separate pilot
scenario uses $0.02 per completion. Returning to chat preserves the balance.
The studio opens the same report from cinema view after its own watch.

## The film

The camera follows three moments in a morning. Coffee pours, a hand
writes and a woman settles at her desk. Each shot holds for 64 frames at
24 frames per second. A quiet ambient bed connects the cuts. See the
[footage and edit notes](../assets/film/SOURCES.md).

The poster matches the first frame. The upper corners carry the sponsorship
and time. The reward gives way to sound at the lower left. Play, Pause,
Resume and Replay share the lower right corner. A thin progress line runs
along the bottom. The last shot stays in chat while the host confirms
the credit below it. The composer still shows the reply price.

The film starts muted. The sound control is explicit. The player pauses when the
document is hidden, when visibility drops below 35 percent and when the host disables it.
It does not auto resume.

The demo does not autoplay with credits. A background tab cannot earn.

## Host previews

`hosts.html` is a separate illustration, not the demo. It places the same film
in Claude, ChatGPT and Gemini style shells. Each shell has a window bar, a
sidebar, a host header, a conversation and a native film card.

The **Before** view is a generic display card: a flat image, a **Sponsored**
label and a generic frame. The **After** view is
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

Red identifies the Matinee play mark. Green belongs to Sage and the Still
wordmark background. Gold picks out the dot on the mark and one word in
the text ad. The host shells use their own surface, type, radius and accent.

## Motion

The page stays still on load. Changing formats dissolves the picture in
place over 320 milliseconds where supported. The outgoing lettering clears
before the next line or wordmark appears. Reduced motion switches directly.

The controls recede after 1.4 seconds of playback without interaction.
The sponsor and a two pixel progress line remain. Pointer movement brings
the controls back. Keyboard focus, pause and buffering keep them visible.
The player uses elapsed watch time so a delayed first frame costs no time
with the controls. The picture never starts or resumes from a background tap.

The paper brightens over 420 milliseconds as the last frame holds. The
confirmation fades into the conversation and the composer takes focus
with a single border. The film and composer share a column sized
to the available height. Short landscape windows omit the opening greeting
while preserving the question, answer and placement.

Reduced motion removes transitions, but the film still takes real time and the
progress bar still moves. The watch is a time based contract, not an animation.

## Copy

The visible page copy is almost none. The thread is a simulation of grey bars.
The interface names the model, balance, sponsor, duration, reward and reply
price. Consequences appear in context.

- The component is **matinee** in the wordmark and **Matinee** in prose.
- The host app is **Sage**, model **Sage Mini**, exposed as `Sage Mini`.
- The sponsor is **Still**, a fictional focus app.
- The reward is **40 free credits** for an 8 second film; the reply is **10
  credits**; the credits are scoped to Sage Mini.
- The boundary is stated in How it works: demo issuer, fictional sponsor, no ad
  network, no money.

Values and units stay next to the action. The first view carries no introductory
paragraph, feature pills or numbered contract section.

## Accessibility

- The site uses a skip link, visible focus outlines and native controls.
  At large text sizes, the chip can stack and the price moves below the
  message field. The model and price remain visible together.
- The player's play, pause, resume, replay and mute controls are
  native buttons with labels.
- The progress bar exposes `role="progressbar"` and `aria-valuenow`.
- The component announces start, pause and completion through a polite live
  region.
- A separate polite live region announces scripted replies and receipt results.
  The chat history is not re-announced when it re-renders.
- The film card is labelled in the component chrome and does not use the
  assistant avatar or bubble shape.
- The credit chip names the balance and model.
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
- Chrome was also checked at 200 percent zoom. VoiceOver remains untested.
- The film uses licensed stock footage. The campaign, sponsor and
  destination are fictional.
