# Eval 6: packet check

This eval measures how well the packet check reads a photo of a real packet. It runs the app's own
browser code (`static/ui/src/scan`: barcode, tesseract OCR, cleaning, panel cut, confidence gate,
rules, verdict) on every photo in headless Chromium and compares the result with a hand
transcription of the same packet.

**Status.** The set of 40 photos of packets we own, with hand transcriptions, has **not been shot yet**.
Real photos are measured instead by Eval 8 (`eval/eval8_real_photos.mjs`): public photos of real
ingredient panels from Open Food Facts, compared with the ingredient text typed for each product, through
the same browser code (`runner/runner.ts`, `__evalAllergens`). The numbers below come from a **synthetic** set: computer renders of the 12 fictional Hartwell
packets, distorted to look like photos. They show how the tooling works and where the pipeline breaks.
They are not a measurement on real packets. See "Synthetic run" below.

## What is measured

| Metric | Definition |
| --- | --- |
| Barcode read rate | Photos where the EAN-13/UPC-A read from the whole photo equals the transcribed GTIN, out of photos whose barcode is in frame. Misreads (a different valid code) are counted separately. |
| OCR character error rate (CER) | Levenshtein distance between the OCR panel and the transcribed panel, divided by the transcription's length. Both sides go through the app's cleaning and panel cut first (`INGREDIENTS` to the end of the Contains sentence), so this is the text the rules actually see. `cer_list` is the same for the ingredient list alone. |
| Verdict agreement | The verdict on the photo vs the verdict on the transcription (pasted text through the same code). **same**; **grey**: the photo got "Can't read clearly" or no Contains line, so the app shows no verdict (safe); **different**: a coloured verdict that differs; **unsafe**: the photo's verdict misses an allergen the transcription's verdict flags. |

Two verdicts are compared. **Text-only** (printed list vs printed Contains line) applies to any packet
and is the main one for real photos. **App flow** lets the barcode read from the photo pick the
product, as the app does; it only differs from text-only for Hartwell GTINs (synthetic set), where the
recipe used is the one after the soy-nut to peanut change.

## Folder layout and manifest

```
<set>/
  photos/<id>.jpg      (or .jpeg, .png, .webp)
  truth/<id>.json      one per photo, same id
```

`truth/<id>.json`:

```json
{
  "id": "p07_curved",
  "gtin": "0012345678905",
  "barcode_in_frame": true,
  "ingredients": "INGREDIENTS: WHOLE GRAIN OATS, SUGAR, CORN SYRUP, ALMONDS, SALT, SOY LECITHIN.",
  "contains": "CONTAINS: ALMONDS, SOY.",
  "may_contain": "MAY CONTAIN PEANUTS.",
  "condition": "curved",
  "variant": "glossy",
  "notes": "foil pouch, glare on the left third"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Same as the file names. Suggested: `p<packet number>_<condition>`, e.g. `p07_curved`. |
| `gtin` | yes, or `null` | The digits printed under the barcode (12 for UPC-A, 13 for EAN-13). `null` if the packet has none. |
| `barcode_in_frame` | no (default `true`) | `false` when the barcode is on another face and not in this photo. Those photos are left out of the barcode rate. |
| `ingredients` | yes | The ingredient list exactly as printed, starting with the word `INGREDIENTS` (see transcription rules). |
| `contains` | yes, or `null` | The Contains statement exactly as printed, e.g. `CONTAINS: MILK, SOY.` `null` if the packet has none. |
| `may_contain` | no | A precautionary sentence printed after it, e.g. `MAY CONTAIN PEANUTS.` |
| `condition` | yes | `flat`, `curved` or `low_light`. |
| `variant` | no | Free tag for harder cases, e.g. `glossy`, `tiny_font`, `two_column`. The report groups by condition + variant. |
| `notes` | no | Anything useful (packet material, what went wrong). |

`truth.example.json` in this folder is a template.

## Shooting the 40 photos

**Packets.** Only packets we bought and own, photographed at home or at the desk. Not on a shop shelf.
About 20 different products, chosen to include at least 5 glossy plastic or foil packs, at least 5
with small type (capital letters under about 1.5 mm), at least 3 with a two-column or wrapped panel,
and several bags, bottles or cans that can be shot curved. Any brand is fine: only the back panel is
photographed, and the eval uses only its text.

**Frame.** The ingredient panel and the Contains line fill most of the picture. Include the barcode
when it is on the same face; when it isn't, set `barcode_in_frame: false`. Plain background (table
top). **No faces, hands are fine but no rings or tattoos in close-up, no store branding, shelf labels,
price stickers or receipts, no other documents in frame.** Check glossy packs for reflections of people
or rooms before keeping a photo.

**Camera.** The phone's normal camera app, no flash, no digital zoom beyond 2x, default resolution,
JPEG (convert HEIC to JPEG). Hold the phone parallel to the panel, about 15 to 25 cm away, and let it
focus. One photo per packet per condition: do not retake until it looks good, because the eval is
about what a person on the line gets on the first try. If a shot is completely blurred by a slip,
retaking it is fine; note that in `notes`.

**Conditions** (aim for 13 or 14 photos each, 40 or more in all):

- `flat`: the panel flat (boxes as they are, bags pressed flat on the table), even room or window light.
- `curved`: the pack as it naturally sits: a bag or pouch standing up, a bottle or can on its side,
  a wrapper over a hand. Do not flatten it. Glossy packs go here with `variant: "glossy"`.
- `low_light`: room lights off or dimmed so only a lamp across the room or a hallway light reaches the
  pack; no flash, no torch.

**Location data.** Turn off location tagging in the camera, or strip it before adding photos:
`exiftool -gps:all= -overwrite_original photos/*.jpg`.

## Transcribing

Transcribe from the **packet in hand**, never from the photo (the photo is what is being tested).

- Type the list exactly as printed, from the word `INGREDIENTS` to the end of the list, including
  brackets, commas and full stops. Case doesn't matter (the code uppercases both sides).
- Join words that are broken across lines (`LECI-THIN` → `LECITHIN`). Do not correct the maker's
  spelling. Leave out bold/italic; keep the words.
- The Contains statement goes in `contains`, exactly as printed. A "may contain" or "made in a facility"
  sentence after it goes in `may_contain`.
- Leave out everything else on the panel (nutrition, storage, address, net weight).
- A second person checks each transcription against the packet, word by word. Fix disagreements by
  reading the packet again; write any remaining doubt in `notes`.

## Running

Once per machine (from the repo root):

```
npm install
npx playwright install chromium
node static/ui/scripts/copy-ocr-assets.mjs
```

Then, with the photos in `eval/eval6_packets/real/photos` and the transcriptions in
`eval/eval6_packets/real/truth`:

```
node eval/eval6_packets/run.mjs --set eval/eval6_packets/real --kind real
```

This writes `eval/results/eval6_packets.json` and `eval/results/eval6_packets.md`: the counts per
condition, the failure tags per photo (`barcode_not_read`, `barcode_misread`, `gate_refused`,
`contains_line_not_found`, `gate_passed_with_cer_over_0.3`, `text_verdict_different`,
`app_verdict_different`, `UNSAFE`), and every photo's OCR text next to its transcription. Use
`--only id1,id2` to rerun a few photos and `--out <file>` to write elsewhere. The run prints any
manifest problems (missing photo, missing field) before it starts.

For the write-up, report the numbers per condition, then show the photos tagged `UNSAFE`,
`gate_passed_with_cer_over_0.3` and `contains_line_not_found` with their OCR text. These are the
failures to publish.

## Synthetic run (not real photos)

```
node eval/eval6_packets/make_synthetic.mjs     # renders eval/eval6_packets/synthetic/{photos,truth}
node eval/eval6_packets/run.mjs                # writes eval/results/eval6_packets_synthetic.{json,md}
```

The generator renders each Hartwell back panel (A5, 11 pt ingredient type, the printed list and old
Contains line, its EAN-13) in Chromium and composites it onto a table top at 1500 x 2000 px:
**flat** (rotated up to 1.5°, light sensor noise), **curved** (wrapped round a vertical cylinder,
±62°, with text lines bowing and the sides in shade), **low light** (brightness 0.33, 1.1 px blur,
strong noise). Harder extras: **tiny font** (6 pt, flat, 4 products) and **glossy band** (curved plus a
bright specular stripe, 4 products). 44 images; the noise is seeded, so reruns give the same images
and the same numbers.

Results (from `eval/results/eval6_packets_synthetic.md`):

| Condition | Photos | Barcode | Panel CER median | Gate passed | Text-only verdict same / grey / different / unsafe |
| --- | --- | --- | --- | --- | --- |
| flat | 12 | 12/12 | 0.078 | 12/12 | 12 / 0 / 0 / 0 |
| curved | 12 | 12/12 | 0.318 | 12/12 | 8 / 4 / 0 / 0 |
| low light | 12 | 12/12 | 0.052 | 12/12 | 10 / 2 / 0 / 0 |
| flat + tiny font | 4 | 4/4 | 0.052 | 4/4 | 4 / 0 / 0 / 0 |
| curved + glossy band | 4 | 0/4 | 0.450 | 4/4 | 2 / 2 / 0 / 0 (app flow: 0 / 4 / 0 / 0) |

These are with the panel search (the panel is found in the picture, straightened and read on its own, used only when
the first two reads fail the gate and only if it passes the same gate) and the second OCR read (a contrast-stretched copy at 1.5 times the size, used only when the
first read fails the gate and only if it passes the same gate), added after the real-photo dev set. Before
it, the gate refused 9 of the 12 curved renders; the second read recovers most of them, with no unsafe
verdict.

What broke, and why:

- **Curved panels** wreck the first OCR read (CER about 0.5): the bowed lines are read as one block
  (PSM 6) and words from neighbouring lines get mixed. The later reads get all 12 through the gate (CER median
  0.32); 8 give the right text-only verdict and the other 4 are grey (they lost their Contains line or read
  nothing missing).
- **Glossy band**: the specular stripe crosses the barcode, so **no barcode was read on any of the 4**,
  and the app falls back to the text-only check, which cannot see a recipe change (on the Harvest Crunch
  packet, whose recipe now has peanut, it could at best say the printed list and CONTAINS line agree).
  In this run all 4 end grey in the app flow: no Contains line, or a text-only result with nothing
  missing.
- **Low light**: the words came through well (CER median 0.05), but on some a speck of noise was
  read as punctuation right after the Contains line's full stop (`SOY.,: STORE IN A COOL…`). The panel
  cut then runs on into the storage line and `splitLabel` finds no Contains line, so the app shows
  "The CONTAINS line wasn't found" (grey, safe). On one of those (Ginger Snaps) the heading
  `INGREDIENTS` itself was misread (`(INEAENENYS:`), so the panel cut started at the top of the packet
  and took in the product name (CER 0.51), and the gate still passed it.
- **Flat**: every verdict right. Most of the remaining CER is one artifact: the printed rule between the
  list and the Contains line is read as a row of junk letters (`EEE TEE TE …`) that lands in the list.
  It adds no allergens but lowers the known-word ratio.
- **Tiny font** (6 pt) did not break anything here, because the renders have no lens blur and plenty of
  pixels. Do not read this as evidence that small type works on a phone.

What the simulation leaves out (also listed in the JSON): no defocus or hand shake, no perspective,
creases or metallic inks, one clean layout, every word is in the gate's vocabulary, and every label is
internally consistent. The real-photo run is what will measure the packet check.
