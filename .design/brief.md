# Brief: the May Contain website

## Subject
May Contain is an Atlassian Forge app (Jira, Jira Service Management, Assets). When a supplier's note changes an
ingredient and that adds an allergen, it puts the label print job on hold in Jira, names the one person who must
answer, and only lets the job print once they have. A phone held over a printed packet draws the missing allergen
on it. Allergen decisions come from a versioned rule table; the model only copies quoted fields out of the note.

## Audience
1. **Codegeist judges** (Atlassian staff and partners): open the site at a desk, often only the home page, often
   on a laptop, sometimes muted. They need the idea in 5 seconds, proof it works, and the install path.
2. **Label coordinators / QA and regulatory leads** at small and mid-size food makers: practical, sceptical of
   AI claims, used to spec sheets, ingredient statements, audits and printer proofs.
3. **Developers** curious how it is built (rules, quote check, Forge modules).

## The one job
Make a visitor understand, in one look, that **a supplier email can quietly change what is in the food, and May
Contain stops the label from printing until one named person answers** — then show the proof and how to try it.

Primary CTA: **Watch the 2-minute path** (the judge's path, as a page section and the film when it exists).
Secondary CTA: **Install on Jira** (the distribution link once production is approved; until then "Install
steps" linking to the install page). Tertiary: **Read the proof**.

## The subject's world
- **Materials:** the back panel of a packet (white or kraft board, glossy film, foil), ingredient statements in
  dense small type, the bold CONTAINS line, nutrition panel rules (heavy and hairline rules), barcodes and GTINs,
  inkjet date and lot codes in dot-matrix, printer's proofs with crop marks, registration targets and CMYK colour
  bars, die-cut lines, supplier spec sheets and change notices on letterhead, QA hold tags (red cardboard tags with
  a string), rubber stamps, clipboards, the Jira board.
- **Vernacular:** "Contains", "May contain", "Ingredients:", "Allergen advice: for allergens see ingredients in
  bold", "Lot", "Best before", "Spec change", "Hold", "Release", "Sign-off", "Proof approved".
- **Textures:** halftone dots, ink spread, slight mis-registration, paper fibre, the dent of a stamp, thermal paper.
- **Motion:** a stamp coming down (press, small bounce, settle), a printer head passing, a conveyor moving packets
  along, a label peeling, a packet flipping over, a barcode scanner's line, a needle moving on a weigh scale.
- **Sounds:** the thunk of a stamp, a thermal printer chattering, a scanner beep, the hum of a line.

## Dials
CRAZINESS 8 · MOTION 8 · DENSITY 4 · ART 7 · PLAY 8 · CALM 7. The app screenshots shown inside the site follow
the app's own calm look; the story pages run at the dial values above.

## Hard constraints
- Static site in `site/` inside this repo; builds to plain files; nothing is deployed or made public without
  the owner's say-so.
- Every number on the site comes from the committed results files (`eval/results/*.json`,
  `src/resolvers/optional-results.json`) at build time, never typed by hand. Same rule as the README.
- The real July 2023 case may appear only as a cited, careful story ("fault is disputed", no company names in our
  text, never "this would have saved her"). The product, screenshots and demo use the fictional Hartwell Bakehouse.
- No third-party brands on packets; every packet shown is a Hartwell packet we draw.
- No credits or attribution on the site, in code or commits.
- Performance: Lighthouse mobile 85+ (aim 90+), CLS under 0.1, accessibility 95+, works at 360 px, keyboard and
  reduced motion respected.

## Sitemap (draft; final after the main reference is chosen)
| Page | Its one job |
| --- | --- |
| Home | The whole story on one page: packet, note, hold, one question, phone, proof, install |
| How it works | The pipeline from email to hold: quotes or nothing, the rule table decides, one owner, fails safe |
| In Jira | Every surface: change panel, answer panel, Send to print guard, Labels on hold, Rovo, MCP, Teamwork Graph, Assets |
| Packet check | The phone on the line: barcode, panel read, PEANUT drawn on the packet, upload path |
| Proof | Every evaluation with its numbers, method and the results we publish against ourselves |
| Why | The handoff gap: the case (cited), the recall numbers, the rules that already require this |
| Try it | Install steps, the one-click demo, the judge's 2-minute path, FAQ, what it is not |
| 404 | A designed "this page may contain nothing" |
