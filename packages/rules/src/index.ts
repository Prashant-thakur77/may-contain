export type {
  AllergenIcon,
  AllergenId,
  Analysis,
  AnalyzeOptions,
  Citation,
  CustomSynonym,
  Hit,
  Market,
  Node,
  Note,
  Span,
  Unknown,
} from './types.js';
export { ALLERGEN_IDS, MARKET_IDS } from './types.js';
export { ALLERGENS, MARKETS, type AllergenInfo, type MarketInfo } from './catalog.js';
export { analyze, diff, unknownKey, marketAllergens, type Diff, type DiffEntry } from './engine.js';
export { speciesIn, speciesOf, namesSpecies, speciesLabel, withSpecies } from './species.js';
export { cleanText } from './text.js';
export { parseTree } from './tree.js';
export {
  splitLabel,
  checkPanel,
  parseContainsLine,
  allergensNamed,
  declarationText,
  formatContainsLine,
  emphasize,
  emphasizeAllergens,
  parseEmphasis,
  readEmphasis,
  declaresByEmphasis,
  checkProposedLabelFix,
  isPrecautionaryOnly,
  type SplitLabel,
  type PanelCheck,
  type ContainsLineFormat,
  type Emphasis,
  type ProposedLabelFix,
  type LabelFixCheck,
  type EmphasisGap,
  type EmphasisReading,
} from './label.js';
export {
  checkLabel,
  parseClaims,
  type Claims,
  type LabelCheckInput,
  type LabelCheckResult,
  type LabelFinding,
  type LabelFindingKind,
  type Severity,
} from './claims.js';
export { scoreLabels, toLegacyIds, fromLegacyIds, type SiteLabel, type SiteScore } from './evaluate.js';
export { scoreMetrics, type ScoreMetrics, type ScoredLabel, type Detector } from './score.js';
export { pyRound } from './pyround.js';
export {
  keyword,
  legacyDerived,
  LEGACY_RULES_SHA1,
  LEGACY_ALLERGENS,
  type LegacyAllergenId,
  type LegacyOptions,
} from './legacy.js';
export { RULES_VERSION } from './generated/table.js';
export { bestOrder, runPlan, type PlanStep, type RunPlan, type RunItem, type Trace } from './runOrder.js';
