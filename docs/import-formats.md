# Import formats

May Contain reads your own master data from five CSV files. Import them in this order, because each file refers to rows the one before it added:

1. [Ingredients and supplier statements](#1-ingredients-and-supplier-statements)
2. [Products](#2-products)
3. [Recipes](#3-recipes)
4. [Current labels](#4-current-labels)
5. [Print jobs](#5-print-jobs)

The Import page in the app (**Apps → May Contain → Import**) shows the same columns, and has a **Download the template** (header row only) and a **Download the sample** button for each file. The same files are in this repository: [`docs/import-templates/`](import-templates/).

## Rules for every file

- **CSV, UTF-8, with a header row.** Save from Excel or Google Sheets as "CSV UTF-8". Commas inside a value need the value in double quotes; a double quote inside a quoted value is written twice (`""`).
- **Column names, not order.** Columns are matched by the name in the header (lower case, as below), in any order. A column the template does not list is ignored, and the check says so.
- **Every row is checked before anything is written.** Click **Check the file** first. Problems are listed by row and column. While any row has a problem, nothing is written and **Import** stays off.
- **Who can do what.** Anyone who can see the Label print project, or a Jira admin, can check a file. Only a Jira admin can import it.
- **Size.** At most 2,000 rows and 2 MB per file; print jobs at most 25 rows per file, because each row is a Jira work item. Split bigger files.
- **Dates** are `YYYY-MM-DD`.
- **Importing again updates, it does not duplicate.** Ingredients are matched by `item_code`, products by `gtin`, recipes and labels by product. To correct a mistake, fix the file and import it again. Print jobs are the exception: a row without `issue_key` always creates a new print job.
- **An import never holds a print job.** It records what is true today. A supplier's change goes through the Supplier changes project, where it is checked against your labels and can hold print jobs.
- **Removing the demo leaves your data alone.** Rows you import are kept apart from the Hartwell Bakehouse demo; **Remove demo** and **Keep the projects, remove the demo data** delete only demo rows. (An import that updates a demo row, by using a demo item code or GTIN, makes that row part of the demo again.)

There is no delete in the import. A product that has no print job is listed by the label check and the allergen matrix but is never held.

## 1. Ingredients and supplier statements

One row per supplier item. The rules read "ingredient_statement" exactly as it is printed in your ingredient list, sub-ingredients in brackets.

| Column | Required | What to put in it |
| --- | --- | --- |
| `item_code` | Yes | The supplier's item code, e.g. CAL-441. A code already in May Contain is updated. |
| `name` | Yes | Your name for the item, e.g. Roasted soy nuts. |
| `supplier` | Yes | Supplier name. A new name adds a supplier. |
| `ingredient_statement` | Yes | As printed: ROASTED SOY NUTS (SOYBEANS, SALT). |
| `supplier_statement` | No | The supplier's own breakdown from the spec sheet. |
| `statement_date` | No | Date of the supplier statement, YYYY-MM-DD. |
| `review_by` | No | When to ask the supplier again, YYYY-MM-DD. |

```csv
item_code,name,supplier,ingredient_statement,supplier_statement,statement_date,review_by
NOR-100,Oat flour,Northfield Grain,OAT FLOUR,OAT FLOUR,2026-06-01,2027-06-01
NOR-210,Seed mix,Northfield Grain,"SEED MIX (SUNFLOWER SEEDS, PUMPKIN SEEDS, SESAME SEEDS)","SUNFLOWER SEEDS, PUMPKIN SEEDS, SESAME SEEDS",2026-03-10,2027-03-10
DRY-300,Skim milk powder,Dale Dairy,SKIM MILK POWDER,SKIMMED MILK POWDER,2025-11-20,2026-11-20
```

Notes:

- Suppliers are matched by name, ignoring case. "Dale Dairy" and "dale dairy" are the same supplier.
- Item codes and the ingredient statement are stored in capitals; the rules do not depend on case.
- A vague statement ("spice blend", "natural flavouring") is allowed. The label check marks it amber, and a supplier change that adds one holds the print job and asks for a breakdown.
- `statement_date` and `review_by` fill the Supplier statements page: overdue and due-soon reviews are listed first.

## 2. Products

One row per finished product. A GTIN already in May Contain is updated.

| Column | Required | What to put in it |
| --- | --- | --- |
| `gtin` | Yes | Barcode number, 8 to 14 digits. |
| `name` | Yes | Product name. |
| `line` | Yes | Product line, e.g. Bars. Filters and backup owners use it. |

```csv
gtin,name,line
2004011009991,Seeded Oat Bars,Bars
```

Notes:

- Keep leading zeros. A spreadsheet may turn `0012345678905` into a number; format the column as text before you save.
- Each product line gets its own backup owner in **Settings** once its products are imported.

## 3. Recipes

One row per recipe line, in label order. A product's lines replace its current recipe. Products and items must already be in May Contain (import them first).

| Column | Required | What to put in it |
| --- | --- | --- |
| `gtin` | Yes | The product. |
| `position` | Yes | 1, 2, 3… in the order the label lists them. |
| `item_code` | Yes | The supplier item at this position. |

```csv
gtin,position,item_code
2004011009991,1,NOR-100
2004011009991,2,NOR-210
2004011009991,3,DRY-300
```

Notes:

- All lines for one product replace that product's whole recipe, so list every line each time.
- Quantities are not needed: the allergen check depends on which items are in the recipe, not how much.

## 4. Current labels

One row per product: the label version on the shelf now. It becomes the current version; an older current version is retired.

| Column | Required | What to put in it |
| --- | --- | --- |
| `gtin` | Yes | The product. |
| `version` | Yes | Label version number. |
| `printed_ingredients` | Yes | The printed ingredient list. |
| `contains_line` | No | The printed Contains statement, e.g. CONTAINS: MILK, SESAME. |
| `precautionary_line` | No | The printed "may contain" statement, if any. |
| `pal_reason` | No | Why the precautionary line is there (shared line, cross-contact source). |
| `pal_source` | No | Where the cross-contact comes from, e.g. Line 2 (Maple Pecan Bars). |
| `claims` | No | Printed claims, e.g. Gluten-free. |

```csv
gtin,version,printed_ingredients,contains_line,precautionary_line,pal_reason,pal_source,claims
2004011009991,1,"INGREDIENTS: OAT FLOUR, SEED MIX (SUNFLOWER SEEDS, PUMPKIN SEEDS, SESAME SEEDS), SKIM MILK POWDER.","CONTAINS: MILK.",,,,
```

Notes:

- Copy the label text as printed, including a Contains line that is wrong. The label check compares it with the recipe; in this sample it finds that sesame is missing from the Contains line.
- If your export keeps the whole panel in one column, put it in `printed_ingredients` and leave the other two blank. The Contains line and the "may contain" sentence at the end are read from it. If both are filled in and name different allergens, the row is refused.
- A version lower than the current one is refused. A higher one becomes current, and print jobs that printed the old version now print the new one.

## 5. Print jobs

One row per upcoming print run. Only print jobs can be held, so a product with none is checked but never held. Each row creates a Print job in the Label print project for the product's current label, or links one that is already there. At most 25 rows per file, because each row is a Jira work item.

| Column | Required | What to put in it |
| --- | --- | --- |
| `gtin` | Yes | The product. Its current label must be imported first. |
| `issue_key` | No | A Print job already in the Label print project to link instead of creating one, e.g. LP-12. |
| `summary` | No | Title for a new print job. Default: Print run: <product> (label v<version>). |

```csv
gtin,issue_key,summary
2004011009991,,Seeded Oat Bars: March run
```

Notes:

- This file needs the Label print project, so set it up first (**Start → Set up with my own data**, or the demo).
- A new print job is created and moved to **Ready**. A linked one keeps its status.
- `issue_key` must be a **Print job** in the Label print project; the check asks Jira and refuses anything else.
- When a print job moves in Jira (sent to print, printed, back to draft), May Contain follows it. Only jobs in Draft, Ready or On hold can be held.
- If Jira fails part way through, the message says how many rows were created. Take those rows out of the file before you import it again, or they will be created twice.

## Problems the check reports, and how to fix them

| Message | Fix |
| --- | --- |
| Missing column "…". | Add the column to the header row, spelled as in the table above. |
| "…" is required. | Fill in that cell, or remove the row. |
| … appears twice in this file. | Keep one row per item code, GTIN or print job. |
| "…" is not a date in the form YYYY-MM-DD. | Format the column as text, or write the date as 2026-03-10. |
| The review date is before the statement date. | Swap the two dates. |
| "…" is not 8 to 14 digits. | Use the barcode digits only, with leading zeros kept. |
| No product with GTIN …. Import products first. | Import the products file, then this one. |
| No ingredient with item code …. Import ingredients first. | Import the ingredients file, or fix the code. |
| Position … is used twice for …. | Number the lines 1, 2, 3 with no repeats. |
| Version … is older than the current label (v…). | Use the version on the shelf now, or a newer one. |
| … has no current label. Import its label first: a print job prints a label. | Import the labels file, then this one. |
| … is not in the Label print project (…). | Link only print jobs in that project, or leave `issue_key` empty to create one. |
| There is no Label print project yet. | On the Start page, click **Set up with my own data** (or build the demo) first. |
| At most … rows per file. | Split the file. |
