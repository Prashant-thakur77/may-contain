# may-contain

Allergen rules for food labels, on your own machine: a command line tool and a local MCP server.

```sh
npx may-contain change --before "Roasted soy nuts (soybeans, salt)" --after "Roasted peanuts (peanuts, salt)" \
  --contains "CONTAINS: WHEAT, MILK, SOY."
```

```text
HOLD: The change adds peanut, and the Contains line does not declare it. Hold the label until someone who owns it decides.
  Peanut         "peanuts"  rule peanut.name.peanut (FDA: Food Allergies (FALCPA 2004, FASTER Act 2021))
No longer in it: Soy
Contains line after the change: Contains: Wheat, Milk, Soy, Peanut
```

Every finding names the words that matched, the rule and the published source of that rule. Hidden names count
(whey is milk, tahini is sesame, semolina is wheat, anchovy is fish), the exemptions are applied (highly refined
soybean oil in the US, EU and UK), and anything vague ("spices", "natural flavour") is reported as a question for
the supplier, never as allergen-free.

It is the rule table of [May Contain](https://may-contain.prashantthakur.dev), a Jira app that holds a label's
print job when a supplier change adds an allergen. The same table was tuned on half of a public set of real US
labels and run once on the other half; the method and results are on the
[proof page](https://may-contain.prashantthakur.dev/proof).

## Commands

| Command | What it answers | Exit code 2 when |
| --- | --- | --- |
| `may-contain check "<list or whole panel>"` | Which allergens the words contain; with a Contains line in the text, which ones it leaves out; "may contain" wording apart | The Contains line leaves an allergen out |
| `may-contain change --before "..." --after "..." [--contains "..."]` | Does a supplier change need a label change: `HOLD`, `ASK THE SUPPLIER` or `PASS`, and the Contains line after it | Hold or ask |
| `may-contain label --recipe "..." [--contains "..."] [--may "..."] [--claims "..."]` | A printed label against today's recipe: red, amber or green | Red |
| `may-contain propose "<recipe>"` | The Contains line to print (tree nuts, fish and shellfish named by kind). EU and UK: how to declare instead | |
| `may-contain plan products.csv` | The run order on a shared line with the fewest full allergen cleans. CSV with `name` and `ingredients` columns, or JSON | |
| `may-contain matrix products.csv [--csv]` | Product × allergen for a whole range, and what to ask the supplier about vague parts. `--csv` for a spreadsheet. A blank is not a free-from claim | |
| `may-contain allergens` | The allergens of a market | |
| `may-contain mcp` | Starts the MCP server on stdio | |

Options: `--market US|EU|UK|CA|ANZ` (default US), `--refined-oils` to count highly refined soybean and peanut
oil, `--json` for JSON, and `-` to read the text from stdin:

```sh
cat label.txt | may-contain check - --market UK
```

Exit code 1 means a usage error. Because "something to act on" is exit code 2, you can put it in a script or a CI
job that checks label text before it goes to the printer.

## MCP server

Add it to any MCP client as a stdio server. Most clients take this in their MCP settings file:

```json
{
  "mcpServers": {
    "may-contain": { "command": "npx", "args": ["-y", "may-contain", "mcp"] }
  }
}
```

| Tool | Input | Returns |
| --- | --- | --- |
| `check_ingredients` | `text`, `market?`, `declareRefinedOils?` | `allergens`, `findings[{allergen, matched, rule, source, sourceUrl}]`, `vague`, `notCounted`, `containsLine?{printed, declares, missing}`, `mayContain?` |
| `check_supplier_change` | `before`, `after`, `containsLine?`, `market?` | `verdict` (`hold`, `ask_supplier`, `pass`), `summary`, `added`, `removed`, `vagueAdded`, `proposedContainsLine?` |
| `check_label` | `recipe`, `containsLine?`, `mayContain?`, `claims?`, `market?` | `status`, `findings[{severity, kind, message, rule, source}]`, `proposedContainsLine` |
| `propose_contains_line` | `recipe`, `market?` | `line`, `allergens` |
| `plan_line_run_order` | `products[{name, ingredients}]`, `market?` | `fewestCleans`, `cleansInGivenOrder`, `runOrder[{product, cleanFirst, stillOnTheLine}]` |
| `allergen_matrix` | `products[{name, ingredients}]`, `market?`, `declareRefinedOils?` | `allergens[]`, `rows[{product, contains[], askTheSupplier[]}]`, `counts` |
| `list_allergens` | `market?` | `allergens[{id, name}]` |

Every tool is read-only and marked so. The server also offers one prompt, `review_supplier_change`, which walks an
agent through a supplier's email: quote what changed, check it, report the evidence.

Nothing leaves your machine. The server makes no network calls, reads no files and needs no account.

## As a library

```js
import { checkChange, checkIngredients, planLine } from 'may-contain';

checkIngredients('Sugar, whey powder, tahini', { market: 'EU' }).allergens; // ['Milk', 'Sesame seeds']
```

The functions are the ones the CLI and the MCP tools call, with the same JSON results. Types are included.

## Markets

| Code | Allergens | Declared by |
| --- | --- | --- |
| `US` | The 9 major food allergens (FALCPA 2004, FASTER Act 2021), the 2025 tree nut list | A Contains line |
| `EU`, `UK` | The 14 allergens of Annex II | Emphasis inside the ingredient list |
| `CA` | Priority allergens, including mustard and sesame | A Contains statement |
| `ANZ` | PEAL (Australia and New Zealand) | A summary statement |

## What it does not do

It reports what the rules find in the words given. It does not say a product is safe for a person with an
allergy, it knows nothing about cross-contact in a factory, and it does not check a whole label against a market's
labelling law. Read the findings, then decide.

## Licence

MIT
