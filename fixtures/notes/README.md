# Eval 4 supplier notes

120 supplier change notes about the fictional Hartwell Bakehouse catalog (`src/shared/catalog.ts`), one per
`nNNN.txt`, with hand labels in `labels.json`. Every company is invented and every email uses a `.example`
domain.

| Kind | Count | What it is |
| --- | --- | --- |
| clear | 60 | One change, plainly written (n001-n060) |
| messy | 30 | Forwarded threads with quoted replies, plain-text tables, PDF-extracted text, several items in one note, typos, non-native English (n061-n090) |
| harmless | 30 | No allergen-relevant change: same item from a new supplier or site, packaging, price, lead time, certificates, scary-sounding notes (n091-n120) |

Adversarial notes: prompt-injection lines (n058, n073, n090, n106), conflicting dates (n059, n067, n090),
a cancelled change (n120), a wrong item code (n084) and no item code (n060, n075, n087, n088).
Four notes are over 2,000 characters (n070, n085, n090, n095); the app reads those with Sonnet.

## Labels

`labels.json` has `labellers: 1`. One person labelled every note, so inter-annotator agreement was not
measured. Each entry:

- `supplier`, `item_code`, `old_ingredient`, `new_ingredient`: the words as written in the note (an item
  code is labelled as written even when it is wrong, as in n084). `null` when the note does not say.
- `effective_date`: ISO date. When a note gives conflicting dates, the label is the final, corrected one.
- `expected_hold`: the products whose printed label would need a hold, with the allergens (rule ids; `?` for
  an unknown part such as "natural flavour"). Worked out from the catalog recipes and printed Contains lines
  for every product that uses the item, whether or not a print job is scheduled. `[]` means nothing is held.
- `change_kind`, `item_name`, `new_sub_ingredients`, `new_supplier`, `new_item_code`, `extra_changes`: the
  rest of the gold claim, used to cross-check `expected_hold` against the pipeline
  (`eval/eval4_extraction.ts`, section `label_crosscheck`).

Conventions: `old_ingredient` is set only when the note names something being replaced; `new_ingredient` is
the incoming ingredient for a substitution or addition, and `null` when the note only gives a full new
breakdown. For notes with several items, the top-level fields describe the allergen-relevant change and the
others are in `extra_changes`.

## Split

Stratified by kind. Within each kind the ids are sorted by `sha1(id)` (hex string), and the first third
(rounded down) go to `dev`, the rest to `test`: 20/40 clear, 10/20 messy, 10/20 harmless, so 40 dev and 80
test. The split is recorded in `labels.json` and is not changed after the first scored run.
