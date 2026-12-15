# Storyboard: "One word" (target 4:00 to 4:20)

Voices: A = female (girl_voice, story and product walk), B = male (boy_voice, stakes, refusals, proof, machinery).
Narration text and figure keys live in narration.json; figures come from scripts/numbers.mjs at build time.
Provenance labels on screen: "Scenario", "Demo company", "Dev site, real time" / "sped up Nx", "Printed sample card".

| Scene | ~Time | Narration (ids) | Picture | Motion | Sound | Source |
|---|---|---|---|---|---|---|
| S01 Hook | 0:00 | s01a | Licensed b-roll: cookies on a bakery line, a label roll printing. Label "Scenario footage". Title line typed in packet voice, then the logo tag | slow push on footage, type sets letter by letter (30 ms stagger) | piano motif enters, line-printer whirr under | b-roll ledger |
| S02 The case | 0:08 | s02a-c | Type world: an email line "…replacing roasted soy nuts with roasted peanuts…"; the word peanuts lifts out as a sort; 11 envelopes fan out; a small source line "NBC New York, 2023. Fault is disputed." No company names | signature lift on "peanuts"; envelopes fan 11 with stagger | sparse minor piano | PLAN.md story section |
| S03 The line | 0:24 | s03a | Two lines in Instrument Serif: "Eleven people can be told." / "And still nobody is asked." | second line sets after a beat; slow drift | one bar of near silence before "Nobody" | |
| S05 Before | 0:29 | s05a-b | Three objects far apart on paper: an inbox line, a recipe sheet, a label proof; the colour bar ticks to "MON 06:00 PRINT" | camera pulls back to show the distance; dotted line fails to connect | clock tick in the bed | |
| S06 Turn | 0:39 | s06a | Signature transition: the peanuts sort drops into a Jira field. Chip: "Hartwell Bakehouse is a demo company" | 3D lift, click | music warms (major) | |
| S07 Note arrives | 0:44 | s07a-b | REAL JIRA (shot J1): the JSM request; the answer panel with quoted words highlighted; camera pushes to "roasted peanuts" | screen camera follows capture events; zoom to quote | UI clicks (one uisfx style) | dev site |
| S08 Tree + label | 0:54 | s08a-b | Ingredient tree unfolds as stacked 3D plates: roasted peanuts → Harvest Crunch Cookies and Honey Oat Bars; then the composing stick: WHEAT, MILK, SOY; the peanut sort has no slot; below, print jobs queue at a "Send to print" gate, which shuts on LP-1 | plates unfold in spoken order; jam shake | low muted thud, one beat of silence | app tree data |
| S09 The jam (memorable) | 1:09 | s09a | REAL JIRA (J2): the print job issue On hold, one name on it; chip "May Contain holds the job" | hard cut on the thud; push to the owner name | riser resolves on cut | dev site |
| S10 Refusal | 1:15 | s10a-b | REAL JIRA (J3): "Send to print" transition blocked with the reason; the may-contain shortcut refused with the rule text | push to the refusal message | two dry error ticks | dev site |
| S11 Answer | 1:27 | s11a-b | REAL JIRA (J4): answer panel, why this person, Change the label, new Contains line with PEANUT; hold lifts; type world: the line is reset with PEANUT, the gate opens and LP-1 goes through | match cut from UI Contains line to the type line | warm lift | dev site |
| S12 Model vs rules | 1:40 | s12a-b | Split: left "Model copies" (quoted spans highlighted in the note), right "Rules decide" (rule row with its citation); counter 120 notes, 0 invented | count-up | | e4 keys |
| S13 Phone | 1:55 | s13a-b | REAL PHONE (P1): hand holds the printed Hartwell sample card, phone reads barcode, panel, PEANUT marked; then the grey "photo too poor" state. Label "Printed sample card, phone recording" | phone at native size, input and result beside it | camera shutter click | phone recording |
| S14 Breadth | 2:08 | s14a-b | Fast montage (8 s each): sugar swap passes green with its reason (J5 or app screen); Recall watch matching a recall to a supplier and the reconfirm request | quick pushes | | app screens |
| S04 Why it is big | 2:21 | s04a-c | Bespoke data scene: 2,160 small sorts fall into cause trays; 287 light up as "cause stated"; 281 of them tint ink (checked by the app), 6 hatched | count-ups, sorts falling physics-lite, trays labelled | rising pulse | eval7_recall_study.json via numbers keys |
| S15 Proof 1 | 2:46 | s15a-b | Bespoke proof: two composing sticks fill: the 191 hidden names a keyword list misses, and the 176 of them the rules find; footnote "1,322 held-out US labels, USDA FoodData Central, rules frozen at sha1 2dd05ac3" | sticks fill sort by sort; hidden-name sorts glow | riser into a soft hit on 176 | numbers keys |
| S16 Proof 2 | 3:04 | s16a-b | Swap test bars from zero: keyword list, model alone and rules, ranges as bands; then a miss tray: "misses published" with the soy-in-oil count | bars grow; misses shown in the same layout | | numbers keys |
| S17 Under the hood | 3:33 | s17a-d | Hybrid: 2D route on proof paper following the peanuts sort: JSM request → Forge trigger → Forge LLM (quotes) → rules package → Forge SQL tree + Assets suppliers → Teamwork Graph owner → Jira hold → Rovo / MCP; then a 3D stack of label plates naming each layer; a real line of the rules call on screen; badge "Runs on Atlassian: no egress" | sort travels the route, each node lights as named | plate clicks on each named layer | manifest.yml, src/ |
| S18 What makes it different | 3:57 | s18a-e | Four kinetic lines traded A/B, each with its evidence under it (file path or number) | lines set like type, one per beat | music lift | repo + numbers |
| S19 Close | 4:14 | s19a-b | Back to the opening email line, now beside the reset CONTAINS line with PEANUT; end card: logo tag, "May Contain for Jira", may-contain.prashantthakur.dev, github.com/Prashant-thakur77/may-contain; held 5 s | slow pull back; end card breathes | swell and resolve | |

Claim-to-frame audit: every number has its figure on screen in the same frame; "blocked" and "refused" are shown
in real UI (S10); "nothing is sent outside Atlassian" sits beside the manifest line that says so (S17); "publish
every miss" shows the misses file path (S16).
