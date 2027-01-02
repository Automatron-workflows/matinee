---
name: matinee-placement
description: Apply Functional Minimalism to Matinee sponsored placements in this checkout. Use to simplify the inline film, creative picker, credit display or writing demo and to verify keyboard recovery and receipt replay in Chrome. Excludes campaign billing and general advertising work.
---

# Matinee placement review

Start at the repository root. Read [the working rules](../../../AGENTS.md),
[the product](../../../README.md) and [the placement study](../../../docs/PLACEMENTS.md#placement-study).
Check the branch, status and recent commits. For composition changes read
[the design review](../../../docs/FUNCTIONAL-MINIMALISM.md). Keep an audit
read only apart from local verification output.

## Reproduce the decision

Run `npm run review:placements` with the Node version in `.nvmrc` and Chrome.
Install missing development packages with `npm ci --ignore-scripts`.
Open `output/placements/index.html` and switch between the two chat routes
at **First reply**. Only the free limit link should show a fresh offer.
If [the check](../../../scripts/placement-check.mjs) stops early, inspect
the PNG named for the reported route, state and width. A failed journey
leaves the index unavailable. Save any needed baseline in a separate
directory under ignored `output/` before rerunning.

Choose the closest route from `npm run dev` and reproduce the transition live.

| Decision | Route | Check |
| --- | --- | --- |
| Skip a watch | `/` | Dismiss, spend the starting 10 on a reply and recover the offer at zero. |
| Meet the limit | `/?placement=limit` | Send once before a card appears. Pause, dismiss and restore with the keyboard. |
| Spend a grant | `/?partner&task=rewrite` | Earn 40 once, spend 10, revisit the edited draft and reconcile 30 in Balance history. |
| Inspect the original grant | `/?partner` | A sponsor report can hold simulated payment while the current balance stays spendable. |

Name the observed problem, viewport and intended result before editing.
Compare the same state on desktop, at 390 pixels and at 320 pixels. Inspect
both sides of a transition. Does the person know what they can do, what
will change and how to get back? Check actual clipping, focus and control
labels. A visible box can still contain unreadable or hidden text.

## Apply Functional Minimalism

Review the first frame with the dialogs closed. Name the action, its price
or reward, and the way out. Give one action visual priority. Move project
navigation and raw evidence into Developer. Remove competing indicators
before shrinking type or targets. Keep the action that undoes a dismissal
visible. When the draft changes, show the comparison and keep the original
grant in the history.

Use the [screen contract](../../../docs/FUNCTIONAL-MINIMALISM.md#screen-contract)
with the Functional Minimalism skill when available. Choose product and action
mode. For the ordinary chat, verify 10 at entry, 50 after one uninterrupted
watch and 40 after sending. The review journey spends the starting 10 first,
so its **History** and **Replay** frames should both show 30. Check the real
receipt and balance in addition to the message.

* Preserve the warm shell, abstract chat, labelled sponsor and separate
  model chip. Keep the time, reward and price close to the decision. Let
  the draft and revision carry the writing example. Keep explanations in
  the existing dialogs.
* Change placement, balance presentation and recovery in the host. Change
  player chrome in `src/element.mjs`. Keep the element mounted between turns.
  Pause holds time. Dismiss clears unfinished time. Show offer restores a
  stopped poster. Only deliberate play can earn a grant.
* Test keyboard travel through the transition with Tab, Shift+Tab, Enter
  and Space. Clicking a locator or focusing it directly skips the question
  of where focus went. Double the root text size and recheck
  the balance, reply price and full poster. Inspect reduced motion separately.
* Compare the poster with the opening shot. Inspect every cut and the last
  live frame. Keep titles, stripes and closing slates out of the picture.
  Check the sponsor label, countdown and controls against the lightest shot.
  During the return to chat inspect the balance and composer for contrast.
  Keep the result below the frame. With reduced motion skip the fades.
  Follow Play through the controls below the film. After the writing grant
  check that the receipt replaces the film and Rewrite has keyboard focus.
* Start with touch and let the controls fade. Only the sponsor and progress
  line should remain over the artwork. Tap the old sound position. The
  watch must pause and stay muted. Check that pointer movement restores
  the controls, keyboard focus keeps them visible and the first frame
  still gets the full control interval after a slow load. Compare the
  player and composer positions before Play and after the first grant.
* Open `/?format=logo`, `/?format=image` and `/?format=text`. Check one
  subject per frame. Keep the mark, photograph and line of type clear of
  Play and Resume. Keep the text to a single thought. Check that
  light, type and framing stop, then continue on explicit resume. Repeat
  with reduced motion. The poster should carry the message by itself.
* Check all twelve directed switches on desktop and phones. Compare the
  frame, picker and Play positions before and after each change. Inspect
  the middle of the dissolve for overlapping type. A quick second choice
  must win. Switching clears unfinished time and leaves the balance alone.
* Keep the public demo key, fictional sponsor and scripted evidence clearly
  identified. Leave the issuer and model wallet outside the player. Consult
  [the protocol](../../../docs/PROTOCOL.md) before any claim or ledger work.

## Hand off evidence

For changes, add a regression check at the failed transition, run `npm test`
while iterating and finish with `npm run check:poc`. This includes the built
site browser checks. Inspect the new frames and report the route, action,
observed result, evidence path and any checks that could not run. Update
the relevant docs. Keep captures local. Report visitor comprehension only
from actual visitor observations, separately from Chrome results.
