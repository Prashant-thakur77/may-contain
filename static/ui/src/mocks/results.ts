// The Results page data in mock mode: the committed eval JSON files, exactly as the backend bundles them.
import resultsTest from '../../../../eval/results_test.json';
import resultsDev from '../../../../eval/results_dev.json';
import resultsV2Dev from '../../../../eval/results_v2_dev.json';
import resultsV2Test from '../../../../eval/results_v2_test.json';
import swap7 from '../../../../eval/results_swap_seed7.json';
import swap11 from '../../../../eval/results_swap_seed11.json';
import swap23 from '../../../../eval/results_swap_seed23.json';
import frozenSha from '../../../../eval/rules.frozen.sha1?raw';
import type { ResultsView, SiteScoreView } from '@shared/types';

export async function mockResults(): Promise<ResultsView> {
  const { RULES_VERSION } = await import('@may-contain/rules');
  return {
    rulesVersion: RULES_VERSION,
    legacySha1: frozenSha.trim().split(/\s+/)[0],
    files: {
      results_test: resultsTest,
      results_dev: resultsDev,
      results_v2_dev: resultsV2Dev,
      results_v2_test: resultsV2Test,
      swap_seed7: swap7,
      swap_seed11: swap11,
      swap_seed23: swap23,
    },
  };
}

export async function mockRerun(labels: { ingredients: string; containsLine: string }[], declareRefinedOils: boolean): Promise<SiteScoreView> {
  const { scoreLabels } = await import('@may-contain/rules');
  const score = scoreLabels(labels, { declareRefinedOils });
  return { ...score, labels: labels.length };
}
