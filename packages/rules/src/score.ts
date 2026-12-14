import { pyRound } from './pyround.js';

/** One system's numbers, shaped exactly like eval/score.py output. */
export interface ScoreMetrics {
  products: number;
  declared: number;
  found: number;
  missed: number;
  recall: number;
  extra_flags: number;
  extra_per_100: number;
  hard_declared: number;
  hard_found: number;
  missed_by_allergen: Record<string, number>;
}

export interface ScoredLabel {
  ingredients: string;
  truth: readonly string[];
}

export type Detector = (ingredients: string) => ReadonlySet<string>;

/**
 * Port of score.py `run()`. `baseline` is the keyword detector used to decide which declared
 * allergens are "hard" (not findable by searching for the allergen's own name).
 */
export function scoreMetrics(labels: readonly ScoredLabel[], detect: Detector, baseline: Detector): ScoreMetrics {
  let tp = 0;
  let fn = 0;
  let fp = 0;
  let hardN = 0;
  let hardTp = 0;
  const perMissed = new Map<string, number>();
  for (const label of labels) {
    const truth = new Set(label.truth);
    const pred = detect(label.ingredients);
    const kw = baseline(label.ingredients);
    for (const a of truth) {
      if (pred.has(a)) tp += 1;
      else {
        fn += 1;
        perMissed.set(a, (perMissed.get(a) ?? 0) + 1);
      }
    }
    for (const a of truth) {
      if (kw.has(a)) continue;
      hardN += 1;
      if (pred.has(a)) hardTp += 1;
    }
    for (const a of pred) if (!truth.has(a)) fp += 1;
  }
  const declared = tp + fn;
  return {
    products: labels.length,
    declared,
    found: tp,
    missed: fn,
    recall: declared === 0 ? 0 : pyRound(tp / declared, 4),
    extra_flags: fp,
    extra_per_100: labels.length === 0 ? 0 : pyRound((100 * fp) / labels.length, 1),
    hard_declared: hardN,
    hard_found: hardTp,
    missed_by_allergen: Object.fromEntries(perMissed),
  };
}
