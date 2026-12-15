# May Contain website — design system

Direction: **Proof paper.** The site is a label proof on its way to press: proof stock, crop marks, a CMYK colour
bar, a slug line along the bottom, and one red stamp. Built on a newspaper-edition structure (pages as numbered
sheets of one proof, a contents drawer in the slug bar, a press between chapters, a type-pile finale).

## Taste (from taste.md)
- IS: **exact** (things line up like a proof; every number has a source), **warm** (bakery, paper, plain kind
  sentences), **decisive** (one red stamp, one question, one owner).
- NEVER: alarmist, clinical SaaS, cute.
- Motion: heavy and precise like print machinery; firm ease-out, small settle; one sharp hit for the hold.
- Material: uncoated proof stock, halftone, hairline and heavy rules, dot-matrix codes, a stamp impression.
- Lines not to cross: no real brands on packets; red only means held; no fake product UI (screens are the app's own
  components); no number that did not come from a results file; never "compliant", "safe", "guarantees".

## Colour (sampled from photographs of print and packaging)
| Token | Value | Source / role |
|---|---|---|
| `--paper` | `#f4efe3` | proof paper #ddd4be, lifted for reading — ground |
| `--paper-raised` | `#fbf8f1` | label stock — panels, cards |
| `--paper-inset` | `#e9e1cf` | proof paper as sampled — wells, code blocks |
| `--ink` | `#1d1b16` | process black, warmed — text |
| `--ink-quiet` | `#5c5443` | text-quiet (7.0:1 on paper) |
| `--rule` | `#1d1b1633` | hairlines |
| `--hold` | `#b3141b` | between factory red #d02430 and stamp ink #8e0b07 — **held / needs an answer only** |
| `--hold-ink` | `#8e0b07` | stamp impression texture |
| `--release` | `#064638` | PMS 349 C — released / passed |
| `--ask` | `#8a5a00` text, `#bf9501` fill | process yellow ink in the tin — unknown, ask the supplier |
| `--plate-c` `--plate-m` `--plate-y` `--plate-k` | `#059df3` `#af1f66` `#bf9501` `#1d1b16` | proof furniture, page plates, halftone art |
| `--mark` | `#e7d7a6` | blanched almond/wheat band — matched-word highlight |
Proportion: ~75 paper, 15 ink, 8 plates, ≤2 red. Each page owns one plate colour (C, M, Y, K, green); red never
owns a page.

## Type
- Display: **Instrument Serif** 400 + italic (self-hosted WOFF2). Hero `clamp(52px, 9.2vw, 148px)`, line-height
  0.88, tracking -0.02em. h2 `clamp(36px, 5vw, 76px)` lh .95. h3 `clamp(24px, 2.4vw, 34px)` lh 1.05.
- Text and UI: **Archivo** variable (wght 100–900, wdth 62–125). Body 17px/1.6 (18px ≥1200px), max 66ch. Lead
  `clamp(19px, 1.6vw, 23px)`/1.45. Label 12px 650 caps +0.08em. Nav 14px 550. Button 15px 650.
- Packet voice: **Archivo 900, wdth 62%, caps** — CONTAINS lines, stamp words, section opener words on bands.
- Codes and figures: **Doto** 800, caps, +0.06em — lot codes, rule hashes, page numbers in the slug. Never for
  sentences.
- Numbers in prose: Instrument Serif lining; tables: Archivo tabular.

## Space, grid, radius
4px base; spacing 4 8 12 16 24 32 48 72 112 160. 12-column grid, 24px gutter, max 1320px; crop marks "+" at the
grid's outer corners of every section. Radius 0 everywhere (paper is cut square); 999px only on the round
registration mark.

## Motion
- Durations: `--t-feedback` 140ms, `--t-ui` 320ms, `--t-reveal` 820ms, `--t-show` 1400ms.
- Easings: `press` cubic-bezier(.2,.8,.1,1) (heavy ease-out), `lift` cubic-bezier(.6,0,.8,.2) (exits),
  `stamp` CustomEase: 0→1.08 at 45%, 0.97 at 70%, 1 (down, squash, settle).
- Stagger 50ms (lines), 30ms (letters). Reveals play once.
- Scroll: Lenis (off on touch and reduced motion), synced to ScrollTrigger. One pinned story per page at most.
- Page transitions: View Transitions; the outgoing sheet lifts up 24px and fades while the next slides in from the
  press (y 40px → 0) — `press` 600ms. Reduced motion: cross-fade 150ms.
- Reduced motion: no travel, parallax, scrub, press camera or falling type; states and text still change.

## Signature moment: the press stops
Home page, after the supplier note: the label proof feeds through a label press (CSS 3D sheet over a roller,
scrubbed by scroll). When the changed ingredient line passes the roller, the press halts, the ON HOLD stamp
slams down (stamp ease, 180ms down, 1 frame squash, settle, slight shake of the sheet) and the slug bar's status
flips to HELD · ASK: J. REYES. Mobile: no 3D, the sheet slides and the stamp lands. Reduced motion: stamp appears.
As built: the print-job sheet is sticky beside four steps. Steps 1-2 run a strip of real Harvest Crunch labels
between two rollers (0.62s a label, linear) with a printed counter. At step 3 the press finishes the label in the
window (power3.out) and stops; the counter freezes; the stamp lands 0.35s later and the status line turns HELD
0.4s after that. Proof marks appear on the stopped label: "roasted soy nuts" struck through with "roasted
peanuts" written in above it, a caret after SOY with "peanut?", and the run time struck out. Leaving the
section upwards restores whatever the status line said before; a reader who held the job in the hero is never
told it is printing again. Phones show the final state.

## Finale: re-set the line
Footer: the old CONTAINS line's letters drop into a type case (physics-lite falling sorts), then the corrected line
is set back from the pile — CONTAINS: WHEAT, MILK, SOY, **PEANUT** — and the wordmark's proof correction plays
(May struck, caret, s). Ends on paper, not a dark scene. Reduced motion: final state only.

## Logo
Mark: a hold tag (chamfered tag, eyelet, perforation, red stub). Wordmark: "May Contain" in Instrument Serif.
Motion set: loader = the tag swings in and the wordmark is typeset; header = small tag + wordmark, the stub
reddens when the reader is on the hold story; hover = the stub tears 2px and snaps back; footer = the proof
correction. Still for reduced motion.

## Art system
Halftone objects drawn in code on one plate each (dot grid 45°, dots sized by a shape mask): packet, stamp, tag,
phone, supplier letter, label reel, magnifier. Proof furniture: crop marks, registration targets, CMYK bar, slug.
Art never sits behind reading text. Colours come from the plate tokens, so a palette change recolours all art.
A set of objects shown together (the tool grid) is printed in the page's one plate, with dots coarse enough to
see at 1x, so it reads as one print run and never as an icon pack. Accents are cyan ink; red is never used in
drawings except on a HELD stamp, and a stamp for a passed or released state is green.

## Play
1. **Swap an ingredient** (home hero): pick a supplier swap (soy nuts → peanuts, oats → oats with egg wash, sugar →
   sugar) — the packet's ingredient line re-sets and the real rules decide: held (stamp) or passed (green).
2. **Tear the stub** (home, the answer): drag along the perforation to answer; the stub falls away and the status line turns ANSWERED.
3. **Check a label** (Tools): paste any label; matched words light up with the rule and its source.
4. **Hold a phone over the packet** (Packet check page): a scanner line sweeps a drawn packet, PEANUT is drawn on it.
5. **Find the hidden name** (Proof): guess which of 6 ingredients hides an allergen, then reveal with the rule.
Each has a keyboard path (buttons), touch, an undo/reset, and never blocks reading.

## Components
Slug bar (persistent bottom: tag mark, CONTENTS drawer button with page number, reading progress, job status,
Install button) · top bar (colour bar + small wordmark + pill CTA "Install on Jira") · contents drawer (page cards
with plate swatch, page number, one line) · section opener band (one packet word reversed on ink) · evidence card
(ingredients with matched words, Contains line, footnote rule + source) · stat row (numbers from results JSON with
captions) · FIG frames for diagrams · dated list rows (Proof) · tool panel (input, result card) ·
footer (link columns, the finale, slug).

## Sitemap
| Page | Plate | Job | Sections |
|---|---|---|---|
| Home `/` | K | Whole story | masthead + hero · the swap (play) · the press stops (signature) · one question, one owner · phone · proof numbers · platform · install CTA · finale |
| How it works `/how-it-works` | C | The pipeline | 8 stages pinned list · quotes or nothing · the rule table decides · one owner · fails safe |
| In Jira `/in-jira` | M | Every surface | panels, holds page, guard, label check, matrix, audit export, what-if, PAL register, import, supplier register, Rovo/MCP/Teamwork Graph |
| Packet check `/packet-check` | Y | The phone on the line | scan play · how it reads · upload path · privacy |
| Tools `/tools` + 7 tool pages | green | Free checks in the browser | label checker, ingredient checker, statement compare, matrix builder, declaration builder, PAL calculator, rule browser |
| Proof `/proof` | K | Every evaluation | stat rows, tables, negative results, method, scripts |
| Research `/research` | Y | Why recalls happen, and what each rule adds | sheet opener with the loupe motif, causes bar chart (covered in ink, not checked hatched and labelled in hold ink), allergens bars, per-year columns (cause stated in ink, rest in inset), audit stat row, ablation table, method and links; every figure has a table view |
| Why `/why` | C | The handoff gap | the case (cited), recall numbers, the rules that already require it |
| Try it `/try-it` | M | Install and judge path | install steps, the 2-minute path, FAQ, what it is not |
| Privacy `/privacy` | K | Data handling | what is stored where, what leaves the site |
| 404 | — | "This page may contain nothing." | |
