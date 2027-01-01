# Matinee cofounder walkthrough

## Opening pitch

> A writer has one sentence left to fix and no free edits. Would they watch
> eight seconds of film to finish the job?
>
> Matinee gives writing apps that option. The writer sees who sponsors the
> film and exactly what it buys. One watch earns four short rewrites. The
> sponsor never needs the draft.
>
> Here’s the part worth testing together. If the sponsor disputes delivery,
> the writer keeps the credits while the app checks the invoice. We can
> demonstrate that locally today. I want to find out whether the price of
> that watch can cover the edits without costing the app subscribers.

## Before the meeting

In the Founder Kit, use the local launcher and open **Writing demo**.
From source, run `npm run dev` after installing the dependencies. Open the
printed writing link in Chrome. Check for **Client email**, zero credits,
**Sponsored · Still** and a disabled **Rewrite** button. Reload to reset.
Use the silent recording as a backup. The signing key is
public, the text is scripted and the sponsor, report and payments are fictional.

## Live demo in 90 seconds

| Time | Show | Say |
| --- | --- | --- |
| 0 to 15 seconds | Read the draft. Point to the balance and **Dismiss**. | “I need one last edit. Watching is optional. Still is fictional. This example uses a script.” |
| 15 to 30 seconds | Play, pause briefly, then resume. | “Only visible playback counts. Finishing the film gives me 40 credits for Sage Mini.” |
| 30 to 42 seconds | Choose **Rewrite**. Read the shorter sentence aloud. | “Could you send the final draft by Friday? Twenty words became eight. That cost 10 credits. I have three edits left.” |
| 42 to 57 seconds | Open **View sponsor report**. Point to the two timings and the balance. | “The app recorded eight seconds of playback. The simulated report shows 6.2 seconds of visibility. Payment waits. I keep my 30 credits.” |
| 57 to 74 seconds | Load the correction, confirm link expiry, simulate payment and payout, then choose **Done**. | “Once the previous link expires we can charge once. This fictional dollar makes the split visible. No money moves.” |
| 74 to 84 seconds | Open **Developer** and replay the last receipt. Close it and open the credit chip. | “A second attempt earns nothing. I still have 30 credits.” |
| 84 to 90 seconds | Return to the shorter email. | “Would you spend a month with me testing whether this can pay for itself?” |

## The economic test

Assume a sponsor pays $20 per 1,000 verified completions, with a 20% platform
share. These are [example terms](../examples/campaign.mjs). No buyer has
validated this price in the PoC.

| For one completed watch | USD |
| --- | ---: |
| Sponsor price | $0.020 |
| Matinee share before costs | $0.004 |
| Publisher proceeds | $0.016 |
| Assumed other variable costs | $0.002 |
| Available for four rewrites | $0.014 |

At full use, $0.014 divided by four leaves **$0.0035 per rewrite** before
subscription effects. At $0.005 per rewrite, the publisher would lose $0.006
per watch. Test the longest allowed rewrite. Shorten it, reduce the reward
or raise the price if necessary. A million completions
would yield only $4,000 for Matinee before costs. Reaching $1 million would
take 250 million completions. Validate reachable volume early. If the fee
cannot support the business, test a fixed software fee with publishers.

## Questions to expect

**Why would an app need Matinee?** [Google Ad Manager](https://support.google.com/admanager/answer/9116812?hl=en)
already supports optional rewarded web ads. [PixAI](https://docs.pixai.art/docs/pricing/credits-earn)
offers credits for watching ads. Our hypothesis is that writing apps will
value a reusable connection between a model balance, a single use receipt
and a disputed invoice. Ask what publishers would otherwise build themselves.

**Why writing first?** [Wordtune](https://www.wordtune.com/faq) describes a
daily free rewrite limit. A publisher can bound the length of a rewrite and
measure its cost. These companies are examples only. None is a Matinee partner.

**Why would a sponsor buy this?** A sponsor could reach writers at a known
cost for a completed film without receiving their prompts. Test willingness
to pay and agree on an outcome such as aided brand recall. Playback alone
cannot establish recall or attention.

**Could the browser fake it?** Yes. Anyone can sign a demo receipt. The
[server example](VERIFIER.md#run-it) checks a signed fixture and rejects
reuse. Independent measurement still needs a provider. In independent mode
the server requires evidence before a grant. The walkthrough simulates a
later invoice discrepancy.

**Will this hurt subscriptions?** We do not know. Compare contribution per
eligible user against the normal free limit, including people who dismiss.
Include subscription contribution, inference costs and other variable costs
once. Agree on retention and conversion limits before testing.

**Who has integrated it?** The host previews are illustrations. This PoC
demonstrates local behavior and supplies no evidence of a customer launch,
revenue, sponsor renewal or user preference.

## Close with the role that fits

**Technical cofounder.** “I’ll lead the product work and put this in front
of five writers. Will you own a test integration with one publisher and
prove that a retry still produces one grant and one billable event?”

**Commercial cofounder.** “I’ll own the prototype and the writer tests.
Will you get cost and volume data from two publishers and a written price
and success measure from one sponsor?”

Ask for a working session this week. Choose a first publisher together
and set a day 30 decision. The [pilot worksheet](PILOT.md) records the
evidence required before proposing a trial.
