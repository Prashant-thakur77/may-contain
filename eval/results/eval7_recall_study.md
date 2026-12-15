# Eval 7: why undeclared-allergen recalls happen

Source: openFDA food enforcement reports, search `reason_for_recall:undeclared`, fetched 2026-12-15 (data updated 2026-12-09). Public domain.

6,416 recall records group into 2,474 recall events. 314 events name only colours, sulfites or other non-allergen substances and are set aside. The study covers the other 2,160 events (2008 to 2026).

The record states a cause for 287 of them (13.3%). Causes are found by plain phrase rules in `eval/eval7_recall_study.ts`; the words that matched are saved for every event in the JSON file.

| Cause in the record | Events | Share of events with a cause | The May Contain check built for it |
| --- | --- | --- | --- |
| A supplier or supplied ingredient | 39 | 13.6% | Supplier change hold |
| A recipe or formula change | 10 | 3.5% | Label check (label against today's recipe) |
| The label left it out (ingredient list, sub-ingredient, Contains line) | 104 | 36.2% | Label check and printer's proof check |
| Packed in the wrong package or label | 128 | 44.6% | Packet check on the line |
| Cross-contact in the plant | 6 | 2.1% | None: cross-contact is out of scope |
| No cause given | 1873 |  | Unknown: the record gives no cause |

Of the events with a stated cause, 281 (97.9%) name a cause one of the checks looks for. This does not mean May Contain would have stopped them: it means the failure is of a kind the app checks. Cross-contact (6 events) is not checked at all.

## Allergens named

| Allergen | Events |
| --- | --- |
| Milk | 800 |
| Soy | 481 |
| Wheat | 419 |
| Tree nuts | 403 |
| Egg | 312 |
| Peanut | 298 |
| Fish | 114 |
| Sesame | 78 |
| Crustacean shellfish | 66 |

## How the problem was found, when the record says

| Route | Events |
| --- | --- |
| supplier notice | 22 |
| inspection or sampling | 43 |
| reaction or complaint | 20 |
| unstated | 2075 |

## By year

| Year | Events | A supplier or supplied ingredient | A recipe or formula change | The label left it out | Packed in the wrong package or label | Cross-contact in the plant | No cause given |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2012 | 76 | 1 | 0 | 7 | 12 | 0 | 56 |
| 2013 | 113 | 1 | 0 | 10 | 11 | 0 | 91 |
| 2014 | 148 | 7 | 0 | 6 | 9 | 0 | 126 |
| 2015 | 188 | 2 | 2 | 10 | 5 | 0 | 169 |
| 2016 | 198 | 6 | 0 | 6 | 8 | 0 | 178 |
| 2017 | 202 | 15 | 0 | 5 | 9 | 1 | 172 |
| 2018 | 129 | 1 | 0 | 7 | 9 | 0 | 112 |
| 2019 | 101 | 0 | 0 | 5 | 8 | 0 | 88 |
| 2020 | 133 | 2 | 2 | 1 | 9 | 0 | 119 |
| 2021 | 149 | 1 | 2 | 5 | 5 | 1 | 135 |
| 2022 | 120 | 1 | 1 | 7 | 6 | 0 | 105 |
| 2023 | 172 | 0 | 0 | 4 | 8 | 3 | 157 |
| 2024 | 143 | 1 | 2 | 11 | 13 | 0 | 116 |
| 2025 | 173 | 1 | 1 | 12 | 12 | 0 | 147 |
| 2026 | 110 | 0 | 0 | 6 | 4 | 1 | 99 |

## How far to trust the cause rules

100 events were labelled by a person reading only the reason text, without seeing what the rules said: 60 drawn at random from all studied events and 40 drawn at random from the events the rules gave a cause (seed 7), shuffled together. Label omission means the text says the label, ingredient statement, sub-ingredient listing or Contains line left the allergen out; packaging mix-up means the wrong label or package was used; supplier means a supplier or supplied ingredient carried it; a reason that only says the allergen was undeclared has no stated cause.

On 100 events, the rules and the person gave the same cause for 92 (92%).

| Cause | Rules said | Person said | Both |
| --- | --- | --- | --- |
| A supplier or supplied ingredient | 9 | 9 | 9 |
| A recipe or formula change | 0 | 0 | 0 |
| The label left it out (ingredient list, sub-ingredient, Contains line) | 18 | 21 | 17 |
| Packed in the wrong package or label | 23 | 22 | 19 |
| Cross-contact in the plant | 0 | 0 | 0 |
| No cause given | 50 | 48 | 47 |

Disagreements:

- event 73320: person label_omission, rules unstated
- event 63766: person unstated, rules packaging_mixup
- event 68726: person packaging_mixup, rules unstated
- event 95403: person label_omission, rules packaging_mixup
- event 66718: person label_omission, rules packaging_mixup
- event 67127: person label_omission, rules packaging_mixup
- event 80677: person packaging_mixup, rules label_omission
- event 93815: person packaging_mixup, rules unstated

## Limits

- openFDA covers FDA-regulated food only (not USDA meat and poultry), and only recalls FDA classified. Text is written by different staff over many years.
- Most records give no cause. The shares above are of the records that do, and may not match the ones that do not.
- One event can have more than one cause; the rules record the first one found, in the order supplier, recipe change, packaging, cross-contact, label.
