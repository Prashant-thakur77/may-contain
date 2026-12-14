# Eval 6: packet check (SYNTHETIC set)

> **SYNTHETIC renders of fictional packets, not real photos; the real-photo run (40 photos of real packets) is pending.**

Set: `eval/eval6_packets/synthetic`. Run 2026-12-14T19:02:21.795Z. tesseract.js, worker mode, PSM 6, whitelist as in the app; barcode: BarcodeDetector if present, else zxing-wasm (as in the app); headless Chromium (Playwright).

## By condition

| Condition | Photos | Barcode read correctly | Panel CER (median / mean) | Gate passed | Text-only verdict: same / grey / different / unsafe | App-flow verdict: same / grey / different / unsafe |
| --- | --- | --- | --- | --- | --- | --- |
| curved | 12 | 12/12 | 0.5437 / 0.514 | 3/12 | 2 / 10 / 0 / 0 | 2 / 10 / 0 / 0 |
| flat | 12 | 12/12 | 0.0778 / 0.076 | 12/12 | 12 / 0 / 0 / 0 | 12 / 0 / 0 / 0 |
| flat + tiny_font | 4 | 4/4 | 0.0519 / 0.052 | 4/4 | 4 / 0 / 0 / 0 | 4 / 0 / 0 / 0 |
| low_light | 12 | 12/12 | 0.0518 / 0.096 | 12/12 | 9 / 3 / 0 / 0 | 9 / 3 / 0 / 0 |
| curved + glossy_band | 4 | 0/4 | 0.4945 / 0.508 | 2/4 | 1 / 3 / 0 / 0 | 0 / 4 / 0 / 0 |
| **All** | 44 | 40/44 | 0.1183 / 0.238 | 33/44 | 28 / 16 / 0 / 0 | 27 / 17 / 0 / 0 |

## What broke

- **curved**: gate_refused 9 (caesar_curved, cocoa_curved, ginger_curved, harvest_curved, honeyoat_curved, lemon_curved, maple_curved, oatraisin_curved, seasalt_curved); gate_passed_with_cer_over_0.3 3 (cheddar_curved, choco_curved, sesame_curved); contains_line_not_found 1 (choco_curved)
- **flat**: nothing
- **flat + tiny_font**: nothing
- **low_light**: contains_line_not_found 3 (caesar_low_light, ginger_low_light, harvest_low_light); gate_passed_with_cer_over_0.3 1 (ginger_low_light)
- **curved + glossy_band**: barcode_not_read 4 (cocoa_curved_glossy_band, ginger_curved_glossy_band, harvest_curved_glossy_band, seasalt_curved_glossy_band); gate_refused 2 (cocoa_curved_glossy_band, ginger_curved_glossy_band); gate_passed_with_cer_over_0.3 2 (harvest_curved_glossy_band, seasalt_curved_glossy_band)

## Every photo

| Photo | Condition | Barcode | Panel CER | Gate (conf / known) | Text-only verdict | App-flow verdict | Failures |
| --- | --- | --- | --- | --- | --- | --- | --- |
| caesar_curved | curved | read | 0.6063 | refused (54.5 / 0.43) | grey | grey | gate_refused |
| caesar_flat | flat | read | 0.0592 | pass (88.4 / 0.9) | same | same |  |
| caesar_flat_tiny_font | flat + tiny_font | read | 0.0906 | pass (85 / 0.86) | same | same |  |
| caesar_low_light | low_light | read | 0.1603 | pass (88.5 / 0.86) | grey | grey | contains_line_not_found |
| cheddar_curved | curved | read | 0.4312 | pass (75.9 / 0.63) | same | same | gate_passed_with_cer_over_0.3 |
| cheddar_flat | flat | read | 0.026 | pass (91.4 / 0.95) | same | same |  |
| cheddar_flat_tiny_font | flat + tiny_font | read | 0.0149 | pass (93.8 / 0.97) | same | same |  |
| cheddar_low_light | low_light | read | 0.052 | pass (90.4 / 0.95) | same | same |  |
| choco_curved | curved | read | 0.3596 | pass (84.3 / 0.81) | grey | grey | contains_line_not_found, gate_passed_with_cer_over_0.3 |
| choco_flat | flat | read | 0.1053 | pass (81.4 / 0.82) | same | same |  |
| choco_flat_tiny_font | flat + tiny_font | read | 0.0468 | pass (88.9 / 0.9) | same | same |  |
| choco_low_light | low_light | read | 0.0322 | pass (91.7 / 0.98) | same | same |  |
| cocoa_curved | curved | read | 0.5249 | refused (62.5 / 0.48) | grey | grey | gate_refused |
| cocoa_curved_glossy_band | curved + glossy_band | not read | 0.4525 | refused (61.5 / 0.54) | grey | grey | barcode_not_read, gate_refused |
| cocoa_flat | flat | read | 0 | pass (94.9 / 1) | same | same |  |
| cocoa_low_light | low_light | read | 0.0317 | pass (88.1 / 0.97) | same | same |  |
| ginger_curved | curved | read | 0.5849 | refused (62.4 / 0.39) | grey | grey | gate_refused |
| ginger_curved_glossy_band | curved + glossy_band | not read | 0.5896 | refused (65.5 / 0.35) | grey | grey | barcode_not_read, gate_refused |
| ginger_flat | flat | read | 0.1179 | pass (81.5 / 0.82) | same | same |  |
| ginger_low_light | low_light | read | 0.5142 | pass (78.4 / 0.66) | grey | grey | contains_line_not_found, gate_passed_with_cer_over_0.3 |
| harvest_curved | curved | read | 0.5872 | refused (63.9 / 0.54) | grey | grey | gate_refused |
| harvest_curved_glossy_band | curved + glossy_band | not read | 0.4933 | pass (80.2 / 0.65) | grey | grey | barcode_not_read, gate_passed_with_cer_over_0.3 |
| harvest_flat | flat | read | 0.0503 | pass (89.7 / 0.93) | same | same |  |
| harvest_flat_tiny_font | flat + tiny_font | read | 0.057 | pass (87.8 / 0.93) | same | same |  |
| harvest_low_light | low_light | read | 0.1342 | pass (79.2 / 0.82) | grey | grey | contains_line_not_found |
| honeyoat_curved | curved | read | 0.502 | refused (67.7 / 0.54) | grey | grey | gate_refused |
| honeyoat_flat | flat | read | 0.0964 | pass (82.1 / 0.83) | same | same |  |
| honeyoat_low_light | low_light | read | 0.0522 | pass (89.9 / 0.94) | same | same |  |
| lemon_curved | curved | read | 0.6082 | refused (59.7 / 0.52) | grey | grey | gate_refused |
| lemon_flat | flat | read | 0.1186 | pass (81.2 / 0.81) | same | same |  |
| lemon_low_light | low_light | read | 0.0515 | pass (92 / 0.96) | same | same |  |
| maple_curved | curved | read | 0.5625 | refused (86.1 / 0.5) | grey | grey | gate_refused |
| maple_flat | flat | read | 0.1953 | pass (78 / 0.74) | same | same |  |
| maple_low_light | low_light | read | 0.0313 | pass (92.9 / 0.94) | same | same |  |
| oatraisin_curved | curved | read | 0.5823 | refused (56.4 / 0.47) | grey | grey | gate_refused |
| oatraisin_flat | flat | read | 0 | pass (95.5 / 1) | same | same |  |
| oatraisin_low_light | low_light | read | 0.0201 | pass (92.5 / 1) | same | same |  |
| seasalt_curved | curved | read | 0.487 | refused (61.9 / 0.58) | grey | grey | gate_refused |
| seasalt_curved_glossy_band | curved + glossy_band | not read | 0.4957 | pass (73.8 / 0.63) | same | grey | barcode_not_read, gate_passed_with_cer_over_0.3 |
| seasalt_flat | flat | read | 0 | pass (95.5 / 1) | same | same |  |
| seasalt_low_light | low_light | read | 0.0522 | pass (87.5 / 0.97) | same | same |  |
| sesame_curved | curved | read | 0.3315 | pass (84.2 / 0.83) | same | same | gate_passed_with_cer_over_0.3 |
| sesame_flat | flat | read | 0.1467 | pass (77.9 / 0.77) | same | same |  |
| sesame_low_light | low_light | read | 0.0163 | pass (88.6 / 1) | same | same |  |

Method:

- path: The app's upload path: canvasFromFile -> barcodeFromCanvas -> ocrRegion(whole photo) -> readingFromOcr -> computeVerdict (static/ui/src/scan).
- cer: Levenshtein distance / length of the transcription, on the panel as the rules see it (after the app's cleaning and the cut from INGREDIENTS to the end of the Contains sentence). cer_list is the ingredient list alone.
- verdict_text_only: Printed list vs printed Contains line, as for a non-Hartwell packet. "same" = identical verdict to the transcription; "grey_no_verdict" = the photo got "Can't read clearly" or no Contains line (safe, no verdict shown); "different" = a coloured verdict that differs; "unsafe_different" = it misses an allergen the transcription flags.
- verdict_app_flow: The barcode read from the photo picks the product (Hartwell catalog, recipe after the soy-nut to peanut change); without a barcode the app falls back to the text-only check. Compared with the same on the transcription and its GTIN.
