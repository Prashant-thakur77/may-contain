# Security

## Reporting a problem

Please do not open a public issue for a security problem. Use GitHub's private vulnerability reporting on this
repository (Security tab → Report a vulnerability). Include what you found, how to reproduce it, and what an
attacker could do with it. We aim to reply within 7 days.

## What counts

- A way to answer, release or hide a hold without being its owner, its backup or a Jira admin.
- A way to see holds, supplier notes, audit rows or packet photos you should not see.
- A way to change or delete answers, change events or audit rows, which are insert-only by design.
- Anything that makes the app send site data outside Atlassian. The app has no external permissions; data leaving
  the site would be a bug.
- A supplier note that makes the model's output reach a person without its quote check, or that changes an allergen
  decision.

## How the app is built to limit harm

- It runs on Atlassian's Forge platform with no outside calls; the release build is eligible for Runs on Atlassian.
- Resolvers check the calling user: admin-only actions use the Jira admin check; answers check the owner, backup or
  admin; pages and Rovo actions show only what the user can see in Jira, and recipes, labels and statements need access to the
  Label print project.
- The model only copies quoted fields; code checks every quote against the note, and allergen decisions come from a
  fixed rule package.
- Packet photos leave the phone only when the user ticks Save photo, and are kept 30 days.

Every table, scope and retention period is listed in [docs/data-handling.md](docs/data-handling.md).

## Supported versions

Only the version deployed to production receives fixes.
