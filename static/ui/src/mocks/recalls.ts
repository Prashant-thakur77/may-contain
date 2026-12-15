// Ten real openFDA undeclared-allergen recall records (US government data, public domain), used by the
// local preview and the tests in place of the daily fetch. The firm field is left empty here.
import type { FdaRecall } from '@shared/recallWatch';

export const SAMPLE_RECALLS: FdaRecall[] = [
  {
    "recallNumber": "H-0230-2027",
    "eventId": "100351",
    "date": "2026-11-13",
    "firm": "",
    "product": "OsteoDenx dietary supplement capsules; \"Bio-replenishment for healthy bone formation & improved joint mobility. Sold in 30 capsule and 60 capsule blister packs.  30 count UPC: 8 57294 00722 8 60 count",
    "reason": "Dietary supplement contains undeclared Milk",
    "classification": "Class I",
    "status": "Ongoing"
  },
  {
    "recallNumber": "H-0237-2027",
    "eventId": "100385",
    "date": "2026-11-13",
    "firm": "",
    "product": "Ethel's Baking Company Pecan Dandy Dessert Bars, 6oz., UPC 850054166005, 6 retail units per case, case labeled as Turtle Dandy",
    "reason": "Undeclared soy lecithin",
    "classification": "Class II",
    "status": "Ongoing"
  },
  {
    "recallNumber": "H-0219-2027",
    "eventId": "100334",
    "date": "2026-11-09",
    "firm": "",
    "product": "Duritos Ruedas (Wheels); NET WT 8 oz (226.8g);  UPC: 032327008902",
    "reason": "Undeclared FD&C Yellow 6",
    "classification": "Class II",
    "status": "Ongoing"
  },
  {
    "recallNumber": "H-0240-2027",
    "eventId": "100345",
    "date": "2026-11-07",
    "firm": "",
    "product": "Sanniu Evergreen Biscuits; Net Wt. 400g/bag (20 bags/carton) UPC: 3010792044 (carton) UPC: N/A (5kg bulk container)",
    "reason": "Undeclared allergen ingredients (milk, shellfish)",
    "classification": "Class I",
    "status": "Ongoing"
  },
  {
    "recallNumber": "H-0248-2027",
    "eventId": "100317",
    "date": "2026-11-06",
    "firm": "",
    "product": "Roasted Garlic Pesto ---Plastic Lid (primary packaging)--- ARMANINO Brand INGREDIENTS: Roasted Garlic, Canola Oil, Parmesan Cheese (pasteurized part skim cows' milk, cheese culture, salt, enzymes), Ga",
    "reason": "Undeclared tree nuts (pine nuts).",
    "classification": "Class I",
    "status": "Ongoing"
  },
  {
    "recallNumber": "H-0222-2027",
    "eventId": "100313",
    "date": "2026-11-03",
    "firm": "",
    "product": "Candy Power for Man, organic honey, 60 pieces.  Packaged in factory-sealed cardboard retail box containing 60 pieces. The 60-piece box contains 10 smaller boxes of 6 candies each. Net weight: 300 g. U",
    "reason": "Undeclared tadalafil",
    "classification": "Class I",
    "status": "Ongoing"
  },
  {
    "recallNumber": "H-0213-2027",
    "eventId": "100282",
    "date": "2026-11-02",
    "firm": "",
    "product": "Healthy Land; Salmon Milt; Prostar; Human Energy; Controls Prostate Enlargement, Help Easy Urinate, Improve Bladder & Urine Health, Improve Stamina, No Fatigue; 120 capsules/ 750mg UPC: 210591508049",
    "reason": "Undeclared allergen ingredient (Milk)",
    "classification": "Class I",
    "status": "Ongoing"
  },
  {
    "recallNumber": "H-0221-2027",
    "eventId": "100266",
    "date": "2026-10-30",
    "firm": "",
    "product": "Pineapple Caffeine / 2606161",
    "reason": "Undeclared milk allergen",
    "classification": "Class I",
    "status": "Ongoing"
  },
  {
    "recallNumber": "H-0201-2027",
    "eventId": "100225",
    "date": "2026-10-22",
    "firm": "",
    "product": "NAGAI SOYEAT GREEN branded soy paper wrap; 10- 2.5OZ containers in vacuumed sealed containers.  UPC: 0 11152 64246 8",
    "reason": "Undeclared Yellow#5",
    "classification": "Class II",
    "status": "Ongoing"
  },
  {
    "recallNumber": "H-0196-2027",
    "eventId": "100193",
    "date": "2026-10-21",
    "firm": "",
    "product": "WinCo Foods Hoagie Rolls, 6 rolls/bag. Product is packaged in clear plastic bag with red banner.  Net Wt. 16oz (1LB) 454g. UPC 0 70552 00649 2. Distributed By: WinCo Foods, LLC, Boise, ID 83704.",
    "reason": "Undeclared Sesame",
    "classification": "Class I",
    "status": "Terminated"
  }
];
