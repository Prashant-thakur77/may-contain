# Changelog

Versions are the app's Forge production versions. Dates are UTC.

## Unreleased

- Rovo and MCP action **Check a recall notice**: match a pasted recall notice, or the FDA allergen recalls shipped
  with the release, to your suppliers and ingredients. Read-only.

## 2.0.0 (production), 15 Dec 2026

First production release.

**In Jira**
- Supplier change request type in Jira Service Management; notes as text, pasted email or PDF.
- Change panel with every field read from the note and its exact quote, the allergen difference and every affected
  product, label and print job.
- Holds on label print jobs: On hold status, the Allergen hold field, a JQL-searchable hold property, one comment and
  one notification to one named owner.
- Send to print validator that blocks a held job and names who must answer.
- Answer panel: Change the label (with the new Contains line and a linked Label update), Reject the ingredient,
  Not affected (reason required). "May contain" refused as a fix for an allergen in the recipe.
- Owner choice: label owner, last approver, recent contributor through Teamwork Graph, line backup; escalation after
  a set time.

**Pages**
- Labels on hold (live), Label check with the precautionary label register and the printer's proof check, Allergen
  matrix with a customer questionnaire, Supplier statements with reconfirmation requests, a what-if preview and
  Recall watch, Audit record export, CSV Import, Settings and Results.
- Hartwell Bakehouse demo build and removal, and film data for screenshots.

**Phone**
- Packet check: barcode and ingredient panel read on the device, missing allergens marked on the packet, a
  confidence gate, upload and paste fallbacks, optional photo saved for 30 days.

**Rovo**
- Agent, five read-only actions, a skill and an MCP server.

**Rules and evidence**
- Rules package for US, EU, UK, Canada and Australia/New Zealand with a source on every row, frozen and checked by a
  golden test.
- Evaluations: real labels, supplier-swap test, model-alone baseline, note reading, recall replay, packet check,
  soak, ablation and the recall study. Every number in the docs and on the site is generated from their results.

**Platform**
- No external permissions; eligible for Runs on Atlassian. Recall data ships as a snapshot with each release.
