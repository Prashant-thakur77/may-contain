# Shots that need you

The Jira scenes must be recorded on the real site because the film has to show the app working on Jira Cloud, and
the packet check has to be shown on a real phone. Everything else is built in code. Until these exist the film
uses the app's own screens from the UI harness with a "placeholder: app screens, demo data" label.

Before recording: run the demo data seed on the dev site, close notifications, use a clean browser profile at
1920x1080 with zoom 125%, light theme, no bookmarks bar, no personal names visible except the demo people. Record
with OBS or the GNOME recorder at 60 fps. Move the mouse slowly and pause one second after each click. Save files
into video/captures/ with the names below.

| File | What to record | About |
|---|---|---|
| J1_note.mp4 | Open the JSM portal, submit the seeded supplier note that replaces roasted soy nuts with roasted peanuts in Honey Crunch Clusters, then open the request in Jira and show the May Contain panel with the quoted words | 25 s |
| J2_hold.mp4 | Open the Harvest Crunch label print job issue: status On hold, the hold field, the one named owner | 12 s |
| J3_refused.mp4 | Try the "Send to print" transition (blocked, reason shown), then in the answer panel try the "may contain" fix (refused, rule shown) | 20 s |
| J4_answer.mp4 | As the owner: open the answer panel, read "why you", choose Change the label, show the new Contains line with PEANUT, submit, the hold lifts | 25 s |
| J5_harmless.mp4 | Submit the sugar-swap note; it passes with its reason | 12 s |
| J6_rovo.mp4 | Rovo chat: ask "what's on hold?" and show the answer | 12 s |
| P1_phone.mp4 | A phone screen recording of the packet check (open the scan link from the QR on the printed sample card, point at the card, PEANUT marked). Also film the hand and phone from the side with a second phone if you can (P1_hand.mp4) | 20 s each |

Printing: `npm run sample-card` in static/ui makes the A5 Hartwell sample card (static/ui/build/sample-card.png).
Print it on plain paper.

Optional, your own voice: a 10 s intro and a 10 s outro, lines in the delivery note.
