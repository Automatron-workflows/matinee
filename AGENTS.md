# Working on Matinee

Read [README.md](README.md) for the product and [docs/PROTOCOL.md](docs/PROTOCOL.md)
before changing the claim or ledger rules. The repository is self contained. No
account, ad network, paid model, API key or hosted backend is needed.

## Scope and evidence

Matinee is a working reference for inline sponsored films and model credits in
LLM chat. A labelled film card sits between turns. The component owns the film,
the visible, pausable watch and the completion claim. The host owns the
conversation, the model scope, verification, receipts and the credit ledger.
The demo is one host.

The card is a placement, not a model answer. It must never copy the assistant
bubble, avatar or voice, and the model must never be presented as endorsing the
sponsor. Read [the placement rules](docs/PLACEMENTS.md).

Do not add a real ad network, targeting, telemetry, payments, authentication or
a hosted service as incidental cleanup. Use [the roadmap](docs/ROADMAP.md) to
choose the next bounded improvement. Keep measured evidence separate from claims:
the demo issuer is public, the sponsor is fictional and credits are not money.
The server verifier in `server/` owns a real secret; never commit one or ship it
to a client.

## Work loop

1. Inspect `git status`, the current branch and recent commits. Preserve
   unrelated work.
2. Reproduce the problem and state the intended result before editing. Prefer
   one issue and one reviewable change.
3. Use Node 22.12 or newer. Install with `npm ci --ignore-scripts`. Do not add
   runtime dependencies.
4. Run `npm test` while editing. Run `npm run check` before merge. It adds the
   static audit for network primitives, CSP, required files and runtime
   dependencies.
5. Run `npm run test:browser` for changes to the element, the demo or the
   layout. It builds `_site/`, serves it locally, and checks the real flow in
   Chrome. A source test is not browser verification.
6. Update the docs when behavior changes. Leave the next concrete task.

## Architecture rules

- `src/protocol.mjs` is portable and side effect free. It may not import the
  element, the demo, Node built ins or the DOM.
- `src/issuer.mjs` is the demo issuer. It uses Web Crypto only. It must stay
  clearly labelled as a demo, never as a production security boundary.
- `src/element.mjs` is the only browser component. It owns the watch clock, not
  the balance, the model scope or the placement decision. It must never read a
  credit balance or call the issuer.
- `server/` is Node only. It is never imported by the browser component, the
  demo, the CLI or the tests that run in the browser. The server secret is read
  from `MATINEE_SERVER_SECRET` and is never committed, bundled or shipped to a
  client.
- The in memory session store in `server/verifier.mjs` is an example, not a
  production ledger. A rejected credit must leave the session unchanged; keep
  that guarantee in any replacement.
- The host inserts the element between turns. Do not move or recreate it while
  it is playing; that resets the watch and the observer. Keep the card stable
  while the conversation appends.
- The card must stay visibly labelled and must not use the assistant bubble,
  avatar or voice. Do not imply a model endorsement.
- Keep the credit chip in the host bar and name the model scope. A production
  wallet must not silently mix credits across models.
- A custom element constructor must not add host attributes or children. Attach
  the shadow root, then set attributes in `connectedCallback`. This bug was
  found in the first browser run and must not return.
- The player must pause on `visibilitychange`, when it leaves the viewport, and
  when disabled. It must not auto resume.
- Use a timer driven by `performance.now()` with a bounded delta. Do not tie the
  watch to `requestAnimationFrame`, which stops in an occluded tab.
- Claims are single use through the host ledger. The ledger functions are pure
  and return a new state. Duplicate receipts, short watches, stale claims,
  tampered signatures and session caps are never credited.
- Keep the demo free of `fetch`, `XMLHttpRequest`, cookies and local storage.
  The CSP must keep `connect-src 'none'` and `media-src 'self'`.
- The film and poster are local files. The component never calls the network and
  never accepts remote HTML. A film starts muted; sound is explicit.

## Design rules

The demo follows the Functional Minimalism harness. Lead with the usable object,
keep one headline and one task line, and reveal optional detail in context. Do
not reintroduce introductory prose, feature pills, numbered contract sections or
duplicated verification status above the demo. Read
[the review](docs/FUNCTIONAL-MINIMALISM.md) before changing the composition.

Preserve the Matinee composition: warm paper, a light app shell with a
decorative sidebar, the red play mark and Matinee wordmark, the film card
inside the conversation and a model scoped credit chip in the chat header. Do not
reintroduce a hero, marketing copy, a site header, a site footer, a side rail or
a dark developer page.

The app shell is the usable object. Keep the conversation abstract. Show the
model and balance, sponsor, duration, reward, reply price and relevant state
changes. Keep one primary action at each stage. Play the film, resume it or
send a reply.
A small icon only format switcher swaps the same contract between film, logo,
image and text creatives.
Put the exchange, placement rules and boundary behind **How it works**. Put the
receipt, event trace, inline placement snippet and host verification behind
**Developer**. Opening either control pauses a playing film.

The sponsor film is a real 8 second cut, not a typographic placeholder. The
poster is a clean frame, not a frame with the film's titles baked in. Keep the
player chrome, the card copy and the end card from colliding. The Still sponsor
is fictional. The film starts muted; do not add autoplay with credits.

The component should remain themeable through CSS custom properties, including
`--mt-accent`, `--mt-stage-ratio`, `--mt-radius` and `--mt-line`. Do not bake the
demo page's layout into the shadow DOM beyond the component frame.

Use no dash punctuation in prose. Preserve syntax in commands, identifiers and
URLs. Keep labels, values, consequences, errors and recovery visible. Motion
must survive reduced motion and a static frame.

For UI changes, run `npm run dev` and inspect desktop and 390 pixel layouts,
the app shell, the film poster and playback, the model scoped credit chip,
keyboard focus, pause, resume, sound, hidden or offscreen pause, completion,
receipt replay, reset, the transcript, How it works, the Developer dialog, the
Why this ad dialog and the host previews. State explicitly when a browser check
was unavailable.

## Host previews

`hosts.html`, `hosts.css` and `hosts.mjs` are an authored illustration, not the
working component. The working component and reward flow stay on `index.html`.

- Keep the page labelled **Illustrative** and keep the trademark disclosure.
- Do not add official host logos or imply an integration, partnership or
  endorsement.
- Keep the host rail, the Before and After comparison and the card states
  keyboard reachable.
- The Before card is a generic display card. The After card is a host-native
  film card. Do not let the comparison turn into a product claim the working
  demo cannot support.
- The browser check covers the host rail, the comparison and the 390 pixel
  layout. Keep those assertions.

## Publication

Use a branch and passing CI. The source and GitHub Pages site are public by
owner decision. The package remains `private: true`; do not publish an npm
package or a GitHub release asset without a new owner decision. Never publish
real ad claims, user data, keys or private captures.

Build the deployable site with `npm run build:site`. It copies only the explicit
static module graph in `scripts/build-site.mjs`. Keep that allowlist current.
