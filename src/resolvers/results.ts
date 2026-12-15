// The committed evaluation outputs, bundled with the function. The Results page shows only these numbers.
import results_test from '../../eval/results_test.json';
import results_dev from '../../eval/results_dev.json';
import swap_seed7 from '../../eval/results_swap_seed7.json';
import swap_seed11 from '../../eval/results_swap_seed11.json';
import swap_seed23 from '../../eval/results_swap_seed23.json';
import results_v2_dev from '../../eval/results_v2_dev.json';
import results_v2_test from '../../eval/results_v2_test.json';
import optional from './optional-results.json';

export const RESULTS = {
  files: { results_test, results_dev, swap_seed7, swap_seed11, swap_seed23, results_v2_dev, results_v2_test, ...(optional as Record<string, unknown>) },
};
