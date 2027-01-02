# Integration

`<matinee-card>` is a framework independent custom element. It owns the film
and the watch. The host owns verification and credits.

## Publisher SDK

Run `npm run dev` and open the printed [Publisher example](http://127.0.0.1:4173/publisher.html).
The [page](../publisher.html) loads one [host module](../examples/publisher.mjs).
Play the film and expect a single grant of 40 credits. Opening the transcript
pauses the watch. Closing it leaves the choice to resume with the viewer.
When the focused player becomes unavailable, focus moves to the model
balance. Dismissing releases
the card and keeps the earned balance. Dismiss during playback to try a
cancellation. Reload to reset the local wallet. This is a public issuer.
Keep real signing and wallet updates on your backend.

For a host that manages several campaigns, open [Campaign studio](http://127.0.0.1:4173/studio.html).
Follow the `mountPublisher` call in [studio.mjs](../studio.mjs). Its callback
uses the local demo issuer. Run `npm run test:publisher` for a Chrome watch
with a local Node backend and synthetic provider.

The package is private. The examples below use source paths relative to a
module at the checkout root. To embed the SDK elsewhere, run `npm run build:sdk`,
copy the versioned ES module in `output/sdk/` and approved media to the host,
then import from the copied module and supply your own approved terms.
Place an empty container between turns, retain its position during playback
and show the model in the host.

```js
import { mountPublisher } from "./src/publisher.mjs";
import { film, sampleCampaign } from "./examples/campaign.mjs";

const player = mountPublisher(document.querySelector("#placement"), {
  campaign: sampleCampaign,
  creative: film,
  publisherId: "sage",
  model: "Sage Mini",
  rewardDetail: "4 replies",
  submit: (claim, { signal }) => host.completeWatch(claim, { signal }),
  onResult: (grant) => host.refreshCredits(grant.model),
  onError: (error) => host.showError(error.message),
});
```

`host` represents the publisher application. Its callback sends the claim to
the trusted host backend and resolves with the [campaign store result](VERIFIER.md#campaign-store).
A successful result includes `ok: true` and the signed receipt matching the
watch. The SDK checks the response against the placement. Credit authority
lives on the server. Refresh the host wallet after success to avoid granting
twice. If a response is lost, reconcile the nonce before repeating a grant.

Use `player.card.pause("user")` before opening host dialogs. Call
`player.setEnabled(false)` at a frequency limit. Enabling requires a new play
action. Read `player.pending` during verification. Call `player.destroy()` on
unmount to abort pending callbacks, stop playback and release the container.
Aborting a browser callback cannot reverse a committed grant.

The approved creative supplies a matching ID, sponsor, title, local source and
poster paths, and duration in whole seconds. The campaign supplies its ID,
publisher, model, reward and completion goal. Campaign ID becomes the claim
ad ID. Keep a stable mapping to the approved creative for its lifetime.

## Reserved inventory

Use `mountReserved` with the [account API](VERIFIER.md#account-api).
The publisher backend owns the service credential and an opaque host session.
It generates a stable request ID for each opportunity and maps the returned
creative ID to approved media. Mount only after a successful reservation.
On `no_inventory` or `session_cap`, continue the normal conversation.

```js
import { mountReserved } from "./src/publisher.mjs";

const reservation = await host.reserve({ model: "Sage Mini" });
if (reservation.ok) {
  const player = mountReserved(slot, {
    reservation,
    publisherId: "sage",
    model: "Sage Mini",
    creative: host.creative(reservation.campaign.creativeId),
    submit: (claim, { reservationId, signal }) =>
      host.completeWatch({ reservationId, claim, signal }),
    release: (reservationId) => host.release(reservationId),
    onResult: (grant) => host.refreshCredits(grant.model),
    onError: (error) => host.showError(error.message),
  });
  host.onDismiss(() => player.destroy());
}
```

The publisher supplies the host callbacks. The browser receives an expiring
placement, while the backend attaches the provider proof and host session.
Each reserved player supports one completion. Destroying it before submission
releases the hold. Expiry disables playback. A lost response after submission
requires recovery by reservation ID. Refresh the wallet from the server.
If the provider explicitly refuses evidence, release the unused reservation
or let the hold expire.

In [independent measurement mode](VERIFIER.md#require-provider-measurement),
the measurement service submits its signed observations directly. The host
callback waits for the grant and calls `recover` with the original session and
reservation. A pending response must never trigger credit or a second watch.

## Install the source

The component is one module. Import it from this repository, or copy
`src/element.mjs` and `src/protocol.mjs` into the host.

```js
import { registerMatinee } from "./src/element.mjs";
registerMatinee();
```

## Inline placement

The component is designed to sit inside a conversation. Insert it between turns,
not inside a model answer:

```html
<div class="conversation">
  <assistant-message>...</assistant-message>
  <matinee-card
    ad-id="still-matinee"
    sponsor="Still"
    title="A quieter way to start."
    src="assets/still-matinee.mp4"
    poster="assets/still-matinee.jpg"
    duration="8"
    reward="40"
  ></matinee-card>
  <assistant-message>...</assistant-message>
</div>
```

Keep the card visibly labelled. It must not copy the assistant bubble, avatar or
voice. The host should name the model scope where the credits can be used, for
example `Sage Mini`, in the host bar and the surrounding copy.

The demo uses a 16:9 film inside the conversation:

```css
.conversation matinee-card {
  --mt-stage-ratio: 16 / 9;
  --mt-radius: 0px;
  --mt-line: transparent;
}
```

The demo places the card after a sample assistant answer and keeps the thread
below it. The sample exchange is authored; the assistant answer is labelled.
The card is not recreated on each message; that would reset the watch. Keep the
sponsored node stable while the conversation appends.

## Use a film

```html
<matinee-card
  ad-id="still-matinee"
  sponsor="Still"
  title="A quieter way to start."
  src="assets/still-matinee.mp4"
  poster="assets/still-matinee.jpg"
  duration="8"
  reward="40"
></matinee-card>
```

`src` and `poster` are local paths. The component creates a real `<video>`
element, starts muted, and exposes a sound control. Match the poster to
the opening shot.

The player keeps its sponsorship and progress visible. Pointer movement
reveals the controls. A tap on the playing picture pauses the watch.
Use native interactive elements for actions inside a custom creative so
the player leaves those clicks to the host. Resume always requires
an explicit action.

The slot is still available for a host supplied logo, image or text:

```html
<matinee-card ad-id="still-matinee" sponsor="Still" duration="8" reward="40">
  <span>Still · A quieter way to start.</span>
</matinee-card>
```

Supply a local film through `src` or an intentional static creative in the
slot. An empty card cannot earn. A failed film requires a retry. Slotted
creatives use a visible timer, so use the built in film player for video.
Keep untrusted HTML out of the slot.

## Listen for completion

When using the element directly, let one host handler submit the claim.
The SDK already attaches this handler for its own placements. The following
example assumes that the host provides `completeWatch`, `refreshCredits`
and `showError` and binds the placement to an authenticated session.

```js
const player = document.querySelector("matinee-card");

player.addEventListener("matinee:completed", async (event) => {
  const claim = event.detail?.claim;
  if (!claim || claim !== player.claim || player.disabled) return;
  player.disabled = true;
  try {
    const grant = await host.completeWatch(claim);
    if (!grant.ok) return host.showError(grant.message);
    await host.refreshCredits(grant.model);
  } catch {
    host.showError("Check credit activity before trying another watch.");
  }
});
```

This placement closes after submission. The host can allow a new placement
after reconciling the previous result and checking the cap. A lost response
can follow a successful grant. Recover the result before retrying.

For the separate [HTTP verifier](VERIFIER.md#endpoints), send `{ claim, proof }`
to `POST /matinee/verify`, then send `{ receipt }` from a successful response
to `POST /matinee/redeem`. Redemption already credits the server session.
Use the returned balance. The standalone verifier has a single balance and
does not supply the campaign SDK's model binding. See the runnable
[Node example](../examples/verifier.mjs). The static chat uses no transport.

## Host checklist

- Render the sponsor, film, duration, reward and model scope before the watch
  starts.
- Place the card between turns, not inside a model answer.
- Keep the credit balance visible in the host bar. Keep the receipt and trace
  available without making them a prerequisite.
- Start the player only from an explicit user action.
- Verify the claim on the server.
- Bind the receipt to one account, one ad, one model scope and one session.
- Enforce the session and frequency caps on the server.
- Keep the transcript available.
- Use a local film and a clean poster. The film starts muted; sound is explicit.
- Refuse to start a watch at the cap.
- Replace the demo issuer before accepting real value.
- Do not use the component to hide price, permissions or consequences.
- Do not autoplay with credits or reward a background tab.
- Do not use conversation content to target an ad without a published policy
  and consent.

## Attributes

| Attribute  | Default                   | Notes                               |
| ---------- | ------------------------- | ----------------------------------- |
| `ad-id`    | `sponsored-message`       | Required for a real claim.          |
| `sponsor`  | `Sponsor`                 | Shown in the chrome.                |
| `title`    | `A short sponsored film.` | Shown in the idle state.            |
| `src`      | absent                    | Local video source.                 |
| `poster`   | absent                    | Clean poster frame.                 |
| `duration` | `15`                      | Seconds, 5 through 120.             |
| `reward`   | `40`                      | Credits, 1 through 1000.            |
| `reward-detail` | absent | Short host supplied equivalent, such as `4 replies`. Display only. |
| `disabled` | absent                    | Closes the player for this session. |

## Events

All events bubble and cross the shadow boundary. `detail` is a plain object.

| Event               | Detail                                      |
| ------------------- | ------------------------------------------- |
| `matinee:ready`     | `{ adId, durationMs, reward }`              |
| `matinee:started`   | `{ adId, durationMs, reward, attempt }`     |
| `matinee:progress`  | `{ adId, elapsedMs, durationMs, progress }` |
| `matinee:paused`    | `{ adId, elapsedMs, reason }`               |
| `matinee:resumed`   | `{ adId, elapsedMs }`                       |
| `matinee:completed` | `{ claim }`                                 |
| `matinee:reset`     | `{ adId }`                                  |

`reason` is `user`, `hidden`, `offscreen` or `disabled`.

## Methods and properties

```js
player.start();
player.pause("user");
player.resume();
player.reset();
player.toggleMute();

player.status; // idle | playing | paused | completed
player.elapsedMs; // active watch time
player.claim; // the last completion claim or null
player.durationMs;
player.reward;
player.muted; // true at start
```

The host can call `start()` from its own "Earn credits" action. The element does
not auto play.

## Theming

The shadow DOM consumes inherited custom properties:

```css
matinee-card {
  --mt-accent: #c94f3d;
  --mt-ink: #f7f1e3;
  --mt-surface: #0d0d0c;
  --mt-line: transparent;
  --mt-radius: 0px;
  --mt-stage-ratio: 16 / 9;
  --mt-font: "Helvetica Neue", Arial, sans-serif;
}
```

`--mt-stage-ratio` changes the film frame. `--mt-radius` and `--mt-line` let the
host card supply the outer radius and border. Keep contrast and focus visible.

## React and other frameworks

Create the element and attach listeners in an effect. Do not re-create the
element on every render; that resets the watch.

```tsx
const ref = useRef<HTMLElement>(null);
useEffect(() => {
  const player = ref.current;
  if (!player) return;
  const completed = (event: Event) => {
    const claim = (event as CustomEvent).detail.claim;
    void redeem(claim);
  };
  player.addEventListener("matinee:completed", completed);
  return () => player.removeEventListener("matinee:completed", completed);
}, []);
return (
  <matinee-card
    ref={ref}
    ad-id="still-matinee"
    src="assets/still-matinee.mp4"
    poster="assets/still-matinee.jpg"
    duration="8"
    reward="40"
  />
);
```

## Production verifier

The server verifier must:

1. Authenticate the account and session.
2. Load the ad definition from the server, not from the request.
3. Check the claim against that definition and its own clock.
4. Check a server side session ledger for the cap and duplicate nonces.
5. Verify the ad network's proof, not just the demo signature.
6. Issue a receipt bound to the account, ad, session and expiry.
7. Redeem the receipt once in a transaction.

Never accept `reward`, `duration` or `balance` from the client as authoritative.
