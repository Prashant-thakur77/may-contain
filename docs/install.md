# Install and first use

This guide takes a Jira admin from installing May Contain to the first held print job, with your own suppliers, products and labels. It takes about an hour, most of it preparing the CSV files. To look around first, build the demo bakery instead (step 3b) and switch to your own data later.

## What you need

| | | |
| --- | --- | --- |
| Jira Cloud | Required | May Contain is a Forge app. Jira Data Center and Server are not supported. |
| Jira Service Management | Required | Supplier changes arrive as requests in a service project. The Free plan is enough; suppliers write in as customers and need no Jira licence. |
| Jira admin | For setup | Setup creates two projects, a workflow and two work types. Importing and Settings also need an admin. Answering a hold does not. |
| Assets | Optional | Only the demo writes an Assets schema. Your own data is kept in the app's storage on your site. |
| Rovo | Optional | The agent and its tools answer questions about holds. Holds work the same without them. |

May Contain runs on Atlassian's cloud and makes no calls to outside servers. The supplier's note is the only thing read by a model, through Atlassian's own model service; recipes, labels and allergen decisions never are. Details: [data handling](data-handling.md).

## 1. Install

Open the [install link](https://developer.atlassian.com/console/install/499bee4f-5bd8-4660-b637-a9b307814232?signature=AYABeBYxA77OCIQ3mVmsmR4C5dcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBCiuu2cuIG2HMpoReO6JPhAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDMcpW8WvHJcvLxwtCAIBEIA7%2FUsFZ272hgwAkk%2BUQNyyFsupBtyorPB9MYmd0hyg7cEJfwCyZ36khYhq3n5jTGavb8XDtuG44H4JjZ0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHaUcQs%2FaBN790WxkSSnqsGAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMW3mh5ggA51dA0dyCAgEQgDv2u%2F7R4te0C%2FmtoH4THp7vwLk372Hk5csYO%2BG%2BysKZBJiK4H7ZJBJM3KhD%2BFsqnbgHu0OlsdgPaeotyQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEASzT9OE4sETC5EYzz%2FEcw38AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyxBYUSoQLy6BvLHewCARCAO%2BSXtpRx%2BkcCgzwNYHcVC2UFsmlrBmtp%2Brd8uDCcmG%2Bupcf31vMtpJwpj3NunuxNmiJ83l%2BH3q5Qq4G2AgAAAAAMAAAQAAAAAAAAAAAAAAAAAAN8aZm%2BB5Zn6XSheh%2Fhou3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIe8DKTUnv23o9V2xKp26ENqJSjNM%2Fv0y89ffxvqISJmTA%2Bi1uzBtmiR9KHaXvARB%2B9x%2FHeDGAv%2B4TrsqTyks%2FBuuA%3D&product=jira) as a Jira admin and choose your site. Jira lists the permissions the app asks for; the website's [Get started page](https://may-contain.prashantthakur.dev/get-started) explains each one. Approve, and **May Contain** appears in the **Apps** menu.

If the link stops working, ask for a new one with a [GitHub issue](https://github.com/Prashant-thakur77/may-contain/issues).

## 2. Open Apps → May Contain

The Start page offers two ways in:

- **Set up with my own data**: the two Jira projects and nothing else.
- **Build the Hartwell Bakehouse demo**: the same projects, filled with a fictional bakery.

If you are not a Jira admin, the page says so and the buttons are off.

## 3a. Set up with my own data

Click **Set up with my own data**. In about 20 seconds May Contain creates:

- **Supplier changes**, a service project with a **Supplier change** request type. Every supplier note becomes a request here.
- **Label print**, a company-managed project with two work types, **Print job** and **Label update**, and a workflow (Draft → Ready → Sent to print → Printed, with On hold) whose **Send to print** step is blocked while a question is open on the job.
- You as the **default backup owner**, unless one was already set.

The projects use the keys `SUP` and `LP`. If your site already has projects with those keys, it uses the next free pair (`HBSUP`/`HBLP`, `MCSUP`/`MCLP`, `MCSUP2`/`MCLP2`). It never takes over a project it did not create. If all four pairs are taken, setup stops and says so.

Then the Start page shows a **Getting started** checklist. Each item says what is on file and has a button to the right import.

If a step shows as skipped:

- **Request type skipped**: creating it needs a service desk admin. Notes sent from May Contain are filed under the project's existing request type (usually "Emailed request"), and notes emailed to the project still reach May Contain. Ask a service desk admin to add a request type that suppliers can use on the portal.
- **Send to print guard skipped**: holds still happen and are shown on the job, but Jira does not block printing. **Settings → Self-test** checks the guard, and **Add the Send to print validator by hand** explains how to add it to the workflow.

If you removed the demo data and have not imported anything yet, the Start page offers **Build the Hartwell Bakehouse demo** again, in the same two projects.

If setup stops with "May Contain needs Jira Service Management", add Jira Service Management to the site (Atlassian Administration → Apps) and click **Try the setup again**.

## 3b. Or start with the demo

**Build the Hartwell Bakehouse demo** creates the same two projects with 8 suppliers, 30 ingredients, 12 products and 7 print jobs, and sample supplier notes to send. The two-minute path is on the website's [Try it page](https://may-contain.prashantthakur.dev/try-it).

When you are ready for your own data, you have two choices:

- **Keep the projects, remove the demo data** deletes the demo's print jobs, requests, products, recipes, labels and Assets schema, and keeps both projects, the request type and the guard. The Start page then shows the Getting started checklist. The request type's description still names the demo bakery; change it in **Project settings → Request types**.
- **Remove demo** deletes everything the demo created, projects included. Then choose **Set up with my own data**.

Neither deletes data you imported. The audit record of answers is kept either way.

## 4. Import your data

Open **Import** and bring in five CSV files in this order. Each one refers to rows the one before it added.

1. **Ingredients and supplier statements**: one row per supplier item, with the ingredient statement as printed on the spec sheet.
2. **Products**: barcode (GTIN), name and product line.
3. **Recipes**: which items go into each product, in label order.
4. **Current labels**: the printed ingredient list, Contains line and any "may contain" line on the shelf today.
5. **Print jobs**: upcoming print runs, created in Label print or linked to Print jobs you already have there.

For each file: download the template, fill it in, then **Choose a CSV file** (or paste it) and click **Check the file**. Every row is checked, and problems are listed by row and column. Nothing is written while any row has a problem. When the check is clean, click **Import**.

Every column, an example and every error message with its fix: [import formats](import-formats.md). Template and sample files: [docs/import-templates/](import-templates/).

## 5. Settings

Open **Settings** from the Getting started checklist (or **Jira settings → Apps → May Contain setup**):

- **Market**: US, EU, UK, Canada, or Australia and New Zealand. It decides which allergens count and how a fix is proposed.
- **Declare refined oils**: off by default, as US law exempts highly refined soybean and peanut oil.
- **Backup owners**: search by name and choose a person for each product line, and a default backup for everything else. Then **Save settings**.
- **Escalate an unanswered question after**: 240 minutes unless you change it. After this, the backup is asked as well.
- **Trusted supplier domains**: notes from other senders are still read, but are marked "sender not verified".

Who is asked about a hold: the label version's owner, then its last approver, then a recent contributor found through Teamwork Graph, then the line's backup, then the default backup. Imported labels have no owner, so the backups matter.

Run **Self-test** at the bottom of Settings. Every line should be green, or say why not.

## 6. Run the label check

Open **Label check** and click **Check all labels**. Each label is compared with today's recipe: red when an allergen is missing from the Contains line, only in "may contain", or a free-from claim is contradicted; amber for something to ask or tidy. Fix what it finds first, so the first hold is about a supplier change and nothing else. A red row can open a Label update.

## 7. Try the three checks around the hold

- **Goods in**: photograph the next bag that arrives, or use the sample bag. The app compares it with the statement on file.
- **Line plan**: pick a line to see the run order with the fewest full allergen cleans.
- **Hold drill** (open Labels on hold, then **Practise with a hold drill**): send a made-up change and see who it reaches and how long they take. The page also lists labels that would reach nobody but the admin.

## 8. Bring supplier notes in

- **Portal**: in the Supplier changes project, open **Project settings → Request types** and add **Supplier change** to a portal group. Share the portal link with your suppliers.
- **Email**: connect an email address to the Supplier changes project in its project settings. Emailed notes can take a few minutes to reach the app.
- **Paste**: on the Start page, paste a note into **Send a supplier change** to test it yourself.

## 9. The first hold

When a note changes an ingredient you buy, May Contain reads it (each field must quote the note), works out the allergen difference with its rule table, and finds every product, label and print job that uses the ingredient. Then:

- If the change adds an allergen the printed label does not declare, each open print job for those products goes **On hold**, is assigned to one named person, and gets a comment saying why. That person is notified.
- If the new ingredient is vague ("spice blend"), the job is held and the question is for the supplier: send a breakdown.
- If nothing changes for the label, nothing is held, and the request says why.
- If no print job is open for an affected product, nothing is held, and the request lists the labels to update before their next print run.

The owner answers in the **May Contain** panel on the print job: **Change the label** (with the proposed Contains line; a label that only adds "may contain" for an allergen in the recipe is refused), **Reject the ingredient** (the reply goes to the supplier), or **Not affected** (a reason is required and kept). **Labels on hold** lists every open question. **Audit record** exports what happened, when and why.

## Remove May Contain

Uninstall the app from **Manage apps** in Jira's app settings. The Supplier changes and Label print projects stay in Jira with their requests and print jobs until you delete them. On a site set up with your own data, May Contain does not offer to delete them for you.

## Help

Bugs, questions and install requests: [GitHub issues](https://github.com/Prashant-thakur77/may-contain/issues). Please do not post recipes, supplier details or anything else private there.
