# YouTube kit

Visibility: Public. Language: English. Category: Science & Technology. Not made for kids.
Thumbnail: `film/out/thumbnail.png` (1280x720).

## Title

May Contain for Jira: when a supplier change adds an allergen, the print job waits for an answer

## Description

When a supplier changes an ingredient, the allergen it adds has to reach the label before the next print run. May Contain is a Jira app that holds the print job until one named person updates the label.

In the film: a supplier's note arrives in Jira Service Management. May Contain copies the quoted fields, the rules package works out the new allergen (peanut), finds the two recipes that use the ingredient, compares each label's Contains line, holds both print jobs and asks the label owner one question. A "may contain" line is refused when the allergen is in the recipe. The owner updates the label and the hold lifts. On the line, a phone checks the printed packet.

Tested on 1,322 held-out US food labels: a keyword list misses 191 allergens hidden behind other names, and the rules found 176 of them. Misses are published with the results.

Hartwell Bakehouse, its products, suppliers and people are fictional demo data. The Jira and phone shots were recorded on a Jira Cloud test site on 21 Dec 2026 with the demo data; each says on screen whether it was cut, sped up or slowed. A few app screens are captured from the app's own interface with the same demo data, and the website shots are scripted scrolls of the live site. The 2023 case is described from public reporting; fault is disputed.

Site: https://may-contain.prashantthakur.dev
Code: https://github.com/Prashant-thakur77/may-contain

## Chapters

0:00 May Contain in one line
0:08 2023: one ingredient changed
0:29 Where the change gets lost
0:39 Hartwell Bakehouse, in Jira
0:54 The ingredient tree, and no slot for peanut
1:09 The hold and the one question
1:27 The owner answers
1:40 The model copies, the rules decide
1:55 Checking a packet on a phone
2:08 Harmless changes and recall watch
2:21 What 2,160 FDA recalls say
2:46 Against a keyword search
3:04 Against asking a model
3:33 Everything on the website
3:45 Under the hood
4:09 What makes it different
4:33 Links

## Tags

jira, atlassian forge, food allergens, label printing, supplier change, jira service management, rovo
