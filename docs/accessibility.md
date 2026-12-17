# Accessibility

Target: WCAG 2.2 AA. This page says what is checked automatically, which design rules the UI follows (with
the code that does it), a manual checklist that still needs a person, and the gaps we know about.

## Checked automatically

`static/ui/e2e/surfaces.spec.ts` (run with `npm run test:e2e -w @may-contain/ui`) loads each screen below in
Chromium, in **light and dark** colour modes, with `prefers-reduced-motion: reduce` emulated. It runs axe
with the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, and fails on any **serious or
critical** violation (moderate and minor ones are not failures) or any page error. 56 screens × 2 modes =
112 tests; the last run on 17 Dec 2026 passed all of them.

| Screen | Surface (module) | State |
| --- | --- | --- |
| start-welcome | Global page, Start (`mc-app`) | Before the demo |
| start-no-admin | Start | Non-admin ("Ask a Jira admin to click this") |
| start-ready | Start | Demo built, supplier notes shown |
| admin-get-started | Admin "Get started" (`mc-start`) | Before the demo |
| holds-busy | Labels on hold (`mc-app`, `/holds`) | Several holds |
| holds-advisory | Labels on hold | Validator not attached (warning banner) |
| holds-empty | Labels on hold | No holds, passes expanded with "see why" |
| holds-no-owner | Labels on hold | A hold with no owner found |
| answer-open | Answer panel (`mc-answer`) | Open peanut question |
| answer-change-form | Answer panel | "Change the label" form open |
| answer-eu-change-form | Answer panel | EU site: the new ingredient list with allergens emphasised, and its preview |
| answer-no-owner | Answer panel | No owner found, with the link to Settings |
| answer-unknown | Answer panel | Unknown sub-ingredient question |
| answer-changed-label | Answer panel | Waiting for the label update |
| answer-not-affected | Answer panel | Answered "Not affected" |
| answer-clear | Answer panel | No questions |
| change-held | Change panel (`mc-change`) | Held |
| change-passed | Change panel | Passed |
| change-unknown | Change panel | Unknown part |
| change-no-label | Change panel | A product with no current label on file, not checked |
| change-error | Change panel | Reading failed |
| glance-held | Glance (`mc-glance`) | Held |
| glance-clear | Glance | Clear |
| results | Results (`mc-app`, `/results`) | After "Re-run on this site" |
| goods-in | Goods in (`mc-app`, `/goods-in`) | Ready for a photo or typed label |
| goods-in-new-allergen | Goods in | Sample bag checked, a new allergen found and the change opened |
| goods-in-empty | Goods in | No ingredients yet |
| line-plan | Line plan (`mc-app`, `/line-plan`) | The order with the fewest cleans for one line |
| line-plan-new-allergen | Line plan | An allergen on hold is new to a line, with its neighbours |
| line-plan-empty | Line plan | No products yet |
| drill | Hold drill (`mc-app`, `/drill`) | Ready to start, with who each label reaches |
| drill-open | Hold drill | The question, on the screen of the person asked |
| drill-done | Hold drill | Answered, with the result and the history |
| drill-empty | Hold drill | No products yet |
| label-check | Label check (`mc-app`, `/labels`) | After "Check all labels": red, amber and green rows with findings |
| label-check-pal-edit | Label check | Recording a precautionary-line reason in the register |
| label-check-proof | Label check | Proof check result for a proof missing milk |
| label-check-empty | Label check | No labels yet |
| matrix-products | Allergen matrix (`mc-app`, `/matrix`) | Product × allergen, one cell's evidence open |
| matrix-raw-materials | Allergen matrix | Raw material × allergen, a "needs a breakdown" cell open |
| matrix-questionnaire | Allergen matrix | Customer questionnaire for one product |
| matrix-empty | Allergen matrix | No master data yet |
| statements | Supplier statements (`mc-app`, `/statements`) | Overdue, due soon, no date and current rows |
| statements-what-if | Supplier statements | What-if preview of a peanut supplier for the soy nuts |
| statements-empty | Supplier statements | No ingredients yet |
| import | Import (`mc-app`, `/import`) | Template for ingredients |
| import-errors | Import | Per-row problems after "Check the file" |
| import-done | Import | Sample imported, next steps |
| audit | Audit record (`mc-app`, `/audit`) | One supplier change with fields, rule hits, holds and an answer |
| audit-empty | Audit record | Nothing in the date range |
| settings | Settings (`mc-setup`) | After "Run self-test" |

Limits of this check: it runs the UI in mock mode in a plain browser tab, not inside the Jira iframe; the
packet check (`/scan`) is **not** in the list, and `tests/scan.spec.ts` does not run axe; the high-contrast
theme is not tested; and axe cannot judge reading order, announcement quality or keyboard flow.

## Design rules and where the code follows them

### Atlassian design tokens, light and dark

- `static/ui/src/styles.ts` builds the one stylesheet from `token()` (`@atlaskit/tokens`) for every colour,
  space, radius, shadow and font, with light-theme fallbacks. Inside Jira, `view.theme.enable()`
  (`static/ui/src/main.tsx`) makes the tokens follow the user's theme.
- The packet check's `static/ui/src/scan/scan.css` uses the same tokens as CSS variables (`var(--ds-…)`).
  Fixed colours are used on purpose in two places only: the camera stage (black background, white guide box,
  dark translucent status pill over the video) and the QR code (black on white, in both themes, so scanners
  can read it; `components/QrCode.tsx`).

### Colour is never the only signal

| Where | Colour plus |
| --- | --- |
| Allergen chips (`components/ui.tsx` `AllergenChip`) | An icon per allergen and the allergen's name; unknown parts also get a dashed border and the words "Unknown: ask the supplier" |
| Status lozenges | Words: Held, Passed, Needs input, Escalated, Label update open |
| "On hold" stamp on the evidence card (`components/EvidenceCard.tsx`) | The stamp is decorative (`aria-hidden`); the same word is repeated in visually hidden text |
| Evidence card before/after lists | Removed ingredient: strikethrough. New ingredient: a `<mark>` highlight in the "After the change" column. Words a rule matched: thick underline and bold. A new item in the proposed Contains line: visually hidden "(added)" |
| Self-test results (`surfaces/SettingsPage.tsx`) | Icon plus hidden text ": OK", ": warning", ": failed" |
| Packet verdict (`scan/ScanPage.tsx`) | The sheet's heading says the verdict in words: "Match", "Not declared: PEANUT", "Can't read clearly. Try flatter or brighter" |
| Camera guide box turning green | Status text "Hold steady (n/3)" |

### Reduced motion

`styles.ts` has a `prefers-reduced-motion: reduce` block that turns off the new-hold slide-in and the stamp
landing animation, slows the spinner to 2.4 s per turn and removes transitions. `scan.css` removes the guide
box and overlay transitions under the same query. The axe run emulates reduced motion.

### Announcements (live regions)

| Surface | What is announced | Code |
| --- | --- | --- |
| Labels on hold | Each hold that arrives after the page loaded: "{Product} on hold: {allergen}" or "… on hold: unknown ingredient" (polite, atomic) | `surfaces/HoldsPage.tsx`, `data-testid="holds-live"` |
| Start, demo build | "Building: n of 12 steps done", then "Ready"; each step has hidden text "done", "in progress", "to do", "skipped" or "failed" | `surfaces/StartView.tsx` |
| Start, sent note | The result box (request key, stage, Held / Passed) is a polite live region | `StartView.tsx` `SendResult` |
| Settings and Results | Self-test results and the re-run score appear in polite live regions | `SettingsPage.tsx`, `ResultsPage.tsx` |
| Errors | `Banner` with `role="alert"`; the answer refusal box is `role="alert"` | `components/ui.tsx`, `surfaces/AnswerPanel.tsx` |
| Packet check | Camera status in a hidden polite region; the verdict sheet is `aria-live="assertive"` | `scan/ScanPage.tsx` |

### Focus

- A "Skip to content" link is the first focusable element on the global page and targets `#mc-main`
  (`surfaces/AppShell.tsx`). Switching tabs moves focus to `#mc-main`.
- When "Change the label" is refused, focus moves to the refusal box; **Use the proposed line** puts focus
  back in the "New Contains line" input (`AnswerPanel.tsx`).
- The change panel's field editor focuses its input when opened (`ChangePanel.tsx`).
- Every focusable element shows a 2 px `color.border.focused` outline on `:focus-visible` (`styles.ts`,
  `scan.css`).

### Keyboard paths

There are no custom key handlers: every action is a native `button`, `a`, `input`, `select`, `textarea`
or `details/summary`, so Tab, Shift+Tab, Enter and Space work as the browser defines them.

- Tabs are links with `aria-current="page"`; the holds count has its own label ("2 on hold").
- Sample notes and the three answers are toggle buttons with `aria-pressed`, inside labelled groups.
- The note previews (`pre`) have `tabIndex=0` so long notes can be scrolled from the keyboard.
- Filters are labelled `select`s inside `role="search"`.
- "see why", "Paste text" and the answered-questions list use `aria-expanded` or `details`.
- Required reasons carry `aria-required`, `aria-invalid` and `aria-describedby` pointing at the help text.
- Packet-check buttons are at least 44 px high (`scan.css`); app buttons are at least 24 px.

## Manual checklist (screen reader and keyboard)

None of these has been run by a person yet. Suggested pairings: NVDA with Firefox or Chrome on Windows,
VoiceOver with Safari on macOS, VoiceOver on iOS Safari for the packet check.

| # | Surface | Steps | Expected | Status |
| --- | --- | --- | --- | --- |
| 1 | Start | Tab from the top: skip link, tabs, Build button. Press Build with Enter | The skip link appears on focus; the build progress is read as "Building: n of 12 steps done", then "Ready" | Not yet run by a person |
| 2 | Start | Arrow through sample notes with the virtual cursor; Tab to the note preview; press Space on **Send this note** | Each sample is read as a toggle button with pressed state; the preview can be scrolled; the result box announces Held or Passed | Not yet run by a person |
| 3 | Labels on hold | Open the page, then send a note from another tab | "{Product} on hold: peanut" is announced once per new hold, without moving focus | Not yet run by a person |
| 4 | Labels on hold | Use the Line, Supplier and Allergen filters by keyboard; list headings with the rotor (VoiceOver) or H (NVDA) | Filters are named; each hold is a heading with the product; "Answer on LP-n" links are reachable | Not yet run by a person |
| 5 | Answer panel | Tab to the three answers, choose **Change the label**, submit a "may contain" line | The refusal is announced and focus lands on it; **Use the proposed line** returns focus to the input | Not yet run by a person |
| 6 | Answer panel | Choose **Not affected**, submit with an empty reason | The error is announced; the reason field is marked invalid and its help text is read | Not yet run by a person |
| 7 | Answer panel | Reach the QR code and the link under it | The image is read as "QR code: open the packet check for {product}"; "No phone? Open the packet check" is a normal link | Not yet run by a person |
| 8 | Change panel | Move through the highlighted note, the field list and a **Fix** button; save a value not in the note | Highlights do not break up reading; "Fix {field}" buttons are named; the "is not written in the note" error appears next to the field (expected to fail on announcement today: see Known gaps) | Not yet run by a person |
| 9 | Glance | Read the glance on a held job, in the browser and in the Jira mobile app | "Allergen hold: Peanut · ask {name}" and a "Check packet" link | Not yet run by a person |
| 10 | Packet check | Without the camera: **Upload a photo** and **Paste text** by keyboard; submit the pasted text | Status updates are heard; the verdict heading is read when it appears; **Report to owner** is reachable | Not yet run by a person |
| 11 | Packet check | VoiceOver on iOS: start the camera, point at the sample card | Status ("Point at the barcode", "Hold steady (n/3)", "Reading the panel") is announced; the verdict sheet is read when it appears | Not yet run by a person |
| 12 | Settings | Edit backup owners, add and remove a synonym, run the self-test | Every input has a label; "Remove {term}" buttons are named; each check's state is read in words | Not yet run by a person |
| 13 | Results | Read the bar charts | Each bar is read as "{label}: {value}" | Not yet run by a person |
| 14 | All | 200% and 400% zoom; Windows high contrast; Jira dark theme inside Jira | No clipped text or lost controls; focus ring visible | Not yet run by a person |

## Known gaps

| Gap | What the code does now |
| --- | --- |
| The packet check is not in the axe run | Its markup uses tokens, labels, live regions and 44 px targets, but no automated check covers it yet |
| Live camera view | The `video` element has no text alternative and the drawn overlay is `aria-hidden`. The result is given in text: the verdict sheet (heading plus a line per missing allergen) and the status messages. Upload a photo and Paste text are full alternatives to the camera |
| OCR progress is chatty | The status region receives "{stage} {percent}%" updates while OCR runs, so a screen reader may read many of them |
| QR codes | A QR code cannot be used without sight. Each one has alt text and a text link to the same page next to it (answer panel); the glance has a "Check packet" link instead of a QR |
| New-ingredient highlight | Uses `<mark>` and a background colour; some screen readers do not announce `mark`. The text sits under the "After the change" heading, and the rule hits are listed in words in the footnotes |
| Some inline errors are not announced | The change panel's field-fix error (`ChangePanel.tsx`), the re-open error and the label-update error (`AnswerPanel.tsx`) are plain text without `role="alert"`; the settings and answer-form errors are announced |
| Focus after Cancel | Cancelling the change panel's field editor does not return focus to its **Fix** button |
| `aria-controls` on "see why" | Points at the passes list, which exists only while expanded (`HoldsPage.tsx`) |
| Holds that leave the page | New holds are announced; answered or released holds disappear without an announcement |
| Sample card PDF | Not checked for accessibility |
| Inside Jira | Not checked with axe inside the Jira iframe or the Jira mobile app; Jira's own validator dialog is Jira's |
| No screen-reader pass yet | The checklist above is the plan for it |
