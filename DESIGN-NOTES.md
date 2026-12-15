# Design notes: PG Manager

## Who it's for
PG and hostel owners in Indian cities, mostly on a phone, often older and not "app people". The product has to feel trustworthy like a bank, warm like a home, and readable at a glance in a 30-second reel.

## Research (Dec 2026)
- **Refero Styles**, searched "fintech dashboard": opened Monarch, Mercury; shortlisted Era, Ramp, Jeton.
- Mobbin and Behance were checked but not usable (Mobbin needs a paid plan; Behance search results did not load).

## Reference lock

**Primary direction: Monarch** ("warm linen notebook under morning light").
Why: warm cream canvas + white cards + one decisive accent reads as calm, honest money software, the opposite of generic purple SaaS. It suits family-run Indian PGs.

**Preserve (from Monarch)**
1. Warm linen canvas (`#f4f2ee`) with pure white paper cards, never inverted.
2. One chromatic accent, used ONLY on primary actions and the active nav marker.
3. Light-weight serif display (Fraunces, opsz 72, weight 380) with tight negative tracking for big numbers and page titles.
4. Pill-shaped buttons; hairline warm borders; whisper-light shadows (one floating element per screen at most).
5. Tracked uppercase eyebrow labels for section titles only.

**Borrow**
- **Mercury**: the accent hue (cobalt `#4b5be6` instead of Monarch's orange, because orange would clash with "due" amber) and the dark theme approach (onyx canvas, one-step-lighter cards, no shadows).
- **Mercury**: pill radius on inputs/buttons, restraint in heading weight (never bold display type).

**Reject**
- Monarch's orange accent (conflicts with status colours).
- Lifestyle photography heroes (we show the product instead).
- Gradients on UI surfaces, glassmorphism, emoji icons.

## Decision ledger
| Decision | From |
|---|---|
| Canvas `#f4f2ee`, cards `#fff`, borders `#e3dfd9` | Monarch Linen / Paper / Stone |
| Text ink `#22201d` (warm near-black), muted `#6f6b66` | Monarch Ink / Graphite |
| Accent cobalt, CTA + active nav only | Mercury Cobalt, Monarch's "single accent" rule |
| Fraunces 380 + negative tracking for hero numbers | Monarch Copernicus substitute |
| Inter for UI, tabular figures for money | Monarch ABC Oracle substitute + house system |
| Status colours: paid green, due amber, overdue red, leaving slate, vacant hatched | House system (meaning only) |
| Dark mode: `#15151c` canvas, `#1d1d26` cards, no shadows | Mercury Onyx / Graphite card |
| Bottom nav on mobile, sidebar on desktop | House system |
| Hero = one big number (rent collected) with count-up | House system: one hero number per dashboard |
| Bed map tiles with hatch for vacant | Original (needed a non-colour cue for vacancy) |

## Motion
150–400 ms ease-out: card rise on load, count-up on the hero number, pop on success states, sheet slide-in. All disabled with `prefers-reduced-motion`.
