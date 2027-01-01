# Developer onboarding

Start with the writing demo and the [architecture map](docs/ARCHITECTURE.md).
Trace one watch from playback to an edited email without a model, account,
service credential or external API.
The [pitch script](docs/PITCH.md) explains why the grant and sponsor payment
have separate outcomes.

## First run

From the project root, check `node -v`. Use Node 22.12 or newer. If you have
nvm, run `nvm install` and `nvm use` to select the pinned Node 24.16.0.
Google Chrome is required for browser checks. The demo loads source modules
directly. Only the publisher SDK uses esbuild. All npm dependencies are for
development.

```sh
nvm use  # omit when Node 24.16.0 is already on PATH
npm ci --ignore-scripts
npm run dev
```

1. Follow the printed **Writing demo** link. Start with **Client email**
   and 0 Sage Mini credits. Play Still, switch tabs, return and resume.
   The balance should reach 40 only when the film finishes.
2. Choose **Rewrite**. The scripted email goes from 20 words to 8. The
   balance falls to 30. Select **Cover letter**, then **Client email**
   again. You should see the same edit with 30 credits left.
3. Open **View sponsor report**. The simulated report shows 6.2 seconds
   against 8 seconds of playback. Payment waits. The writer keeps 30 credits.
4. Close the report. Open **Developer** and choose **Replay the last receipt**.
   Expect `receipt_used` and 30 credits. Refresh to reset the demo.

The **Partner walkthrough** link shows the same exchange in an abstract chat.
Keep the server running for edits. Use a second terminal in the same folder
for the checks below.

## Follow one watch through the code

| Question | Entry point | What to follow |
| --- | --- | --- |
| Who counts time? | [Player](src/element.mjs) | The element bounds elapsed time by visible playback, then emits `matinee:completed`. |
| Who grants and spends? | [Host](app.mjs) | `onClaim` checks the claim, signs and verifies a demo receipt, then calls `creditWallet`. Follow `rewrite.onclick` to `spendWallet` and the `finished` set that prevents a second spend. The host chooses the model. |
| How does a publisher integrate? | [SDK](src/publisher.mjs) | `mountPublisher` passes the claim to a host callback. Refresh the wallet after the server commits. See the [integration guide](docs/INTEGRATION.md). |
| Where does a server refuse replay? | [HTTP example](examples/verifier.mjs) | Follow `issue` and `redeem` in [the verifier](server/verifier.mjs). Only a successful transaction changes the session. |
| How does a billable watch differ? | [Campaign rehearsal](server/rehearse.mjs) | The [campaign store](server/campaigns.mjs) records a grant and a provider event in SQLite. The [account API](docs/VERIFIER.md#account-api) adds reservations and billing. |

The static chat never calls the server. Its key is public. The Node examples
below each create fresh keys and isolated state. A browser receipt cannot be
redeemed there. Keep the server module graph and secrets out of the client.

## Rehearse the handoff

```sh
npm run demo:verifier
npm run demo:campaign
```

In the first run, missing proof gives HTTP 422. A signed fixture gives 200
for verification and 200 for redemption. Repeating redemption gives 409
with `receipt_used`. The session still contains one grant of 40 credits.
The [standalone server](docs/VERIFIER.md#run-it) requires proof only when
configured with a provider. The example enables that check.

In the second run, look for `completed: 1`, `matched: 1` and empty missing
event lists. The statement uses millionths of a dollar. The sample splits
20,000 into 16,000 for the publisher and 4,000 for Matinee. Both rehearsals
use synthetic evidence. To follow a real browser watch through a local test
bridge, use `npm run test:publisher`.

## Checks and recovery

Run **`npm run check:poc`** before a handoff. It stops at the first failing
command. Open `output/poc/verification.json` for the latest run. A failed
or interrupted run replaces any previous pass. These are the individual checks
for development.

| Command | Scope |
| --- | --- |
| `npm test` | Portable logic, CLI, verifier, campaigns, market and local serving. |
| `npm run check` | Node tests, static checks and SDK build in `output/sdk/`. |
| `npm run review:placements` | Chrome runs the two placement timings and writing demo from source. Open the local review in `output/placements/index.html`. |
| `npm run test:browser` | Builds `_site/`, runs Chrome and the publisher test, writes screenshots and a demo summary in `output/browser/`. |

If SQLite or a Node flag fails, check `node -v` in **both** terminals.
If port 4173 is busy, set `PORT=0` before `npm run dev` and use the printed
links. If Chrome is missing, set `CHROME_PATH` to its executable. On macOS
the default is `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`.
Use the loopback URL printed by the server. Opening the HTML file directly
can block module loading. Stop the server with Ctrl+C.

## Review a placement

The [repository skill](.agents/skills/matinee-placement/SKILL.md) guides the
design pass. In Codex, try `Use $matinee-placement to audit keyboard recovery at the free limit.`
The same review runs from the terminal with `npm run review:placements`.
It starts its own loopback server and uses a fresh Chrome page for each
route and width. The full browser run repeats it against the built site.

Open `output/placements/index.html` directly. Select **First reply** and
switch between **On arrival** and **At the limit**. Both balances reach
zero. The first card stays dismissed and the second appears for the first
time. Choose **Paused**, switch to **320 px** and check the dismissal label.
Use Tab to move between control groups and arrow keys to change a selection.
Open a capture at its original size to inspect focus. The writing example
starts at zero and skips **First reply**. Compare **History** with **Replay**.
The same Sage Mini balance of 30 should remain visible after rejection.
The 78 captures cover three widths across both chat routes and writing.

The next run replaces the local review. A failed journey identifies the
route, width and last capture. Inspect the corresponding PNG, reproduce
in `npm run dev` and rerun. Keep the captures under ignored `output/`.
Use the [study sheet](docs/PLACEMENTS.md#observation-sheet) separately
for visitor observations.

## What to change

- **Protocol.** Update `src/protocol.mjs`, its tests, [docs/PROTOCOL.md](docs/PROTOCOL.md)
  and the demo together.
- **Component.** Update `src/element.mjs`. Keep the real video player, the clean
  poster, the muted start, the sound control and the pause rules. Run the
  browser check. A source test is not browser verification.
- **Demo.** Update `index.html`, `app.mjs` or `styles.css`. Check the app shell,
  the film poster and playback, the model scoped credit chip, the absence of a
  side rail, desktop and 390 pixel layouts, keyboard focus, sound, pause and
  resume, offscreen pause, completion, receipt replay and reset. The card must
  stay between turns and must not use the assistant bubble or voice.
- **Film assets.** `assets/still-matinee.mp4` is the working 8 second film and
  `assets/still-matinee.jpg` is its clean poster. Keep them local. Record any new
  stock footage and its license in `assets/film/SOURCES.md`. Do not replace the
  clean poster with a frame that has the film titles baked in.
- **Host previews.** Update `hosts.html`, `hosts.css` or `hosts.mjs`. Keep the
  page labelled illustrative, disclose the host trademarks, use no official
  logos and run the browser check at desktop and 390 pixels. The working
  component and reward flow stay on the demo.
- **Server.** Update `server/verifier.mjs` or `server/index.mjs`. The verifier
  is Node only and owns a server secret. Never commit a secret, never import the
  server from the browser demo and never serve the demo from the verifier. Run
  `npm test` for the server tests.
- **Site.** Keep `scripts/build-site.mjs` as an explicit allowlist. The built
  site must contain only local modules and assets.

See [MAINTAINING.md](MAINTAINING.md) for the browser check, publication and
rollback loop.

## Rules

- Do not add runtime dependencies.
- Do not add `fetch`, `XMLHttpRequest`, cookies or local storage to the demo.
  The CSP keeps `connect-src 'none'` and `media-src 'self'`. The film and poster
  stay local; no remote media.
- Do not move verification into the client in a way that suggests it is secure.
  The demo issuer is public on purpose and must stay labelled.
- Do not weaken the visibility, viewport or duplicate receipt rules.
- Keep the sponsor fictional and the ledger visible.
- Add a regression test for a real defect.
- Report a reproducible bug with the Node version, command, expected and actual
  output, and the smallest sanitized sample. Never paste credentials or private
  customer data.

## First contribution

Try a local exercise before changing the product. In [Campaign studio](http://127.0.0.1:4173/studio.html),
create a campaign with a goal of two and a reward of 20. Export its definition
and run `npm run demo:campaign -- ./my-campaign.json` with that file's path.
Expect one completion, one remaining and 20 credits. The ordinary chat should
still award 40. Only campaigns with pilot terms include a statement.

### Three starter changes

Pick one and aim to finish in the first hour. Run `npm run check:poc` at
the end. Keep the public demo free of new dependencies.

1. **Writing copy.** Replace the invitation in [the fixed examples](examples/rewrites.mjs)
   with a shorter version of a different invitation. Check both texts in the
   writing demo at 390 pixels. One edit must reduce 40 to 30. Reselecting the
   invitation must keep the original result and 30 credits.
2. **Keyboard recovery.** Extend [the Chrome test](scripts/browser-check.mjs)
   to check the paused image placement at 320 pixels. Open **Why this ad?**
   from the keyboard, return with Escape and resume. Confirm the same watch
   continues and the balance stays unchanged until completion.
3. **Campaign reporting.** Add a test in [the campaign suite](test/campaign.test.mjs)
   for a publisher with a 10% share of a $0.02 watch. Set the platform fee
   to 9000 basis points. For five completions expect 100,000 gross, 90,000
   in fees and 10,000 for the publisher in USD millionths. Run
   `node --experimental-sqlite --test test/campaign.test.mjs`.

Matinee uses the MIT licence. The same licence covers contributions unless
a file says otherwise.

Use [Discussions](https://github.com/Automatron-workflows/matinee/discussions)
for questions and [Issues](https://github.com/Automatron-workflows/matinee/issues)
for a reproducible defect. Follow the [community guidelines](CODE_OF_CONDUCT.md)
and [security policy](SECURITY.md).
