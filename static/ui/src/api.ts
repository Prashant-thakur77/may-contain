// Typed wrappers over every resolver in docs/api.md. Each resolver answers
// {ok: true, data} or {ok: false, error}; these functions return `data` or throw an ApiError.
// Outside Forge the same calls go to the in-memory mock backend in ./mocks.

import type {
  AnswerChoice,
  AnswerPanel,
  AnswerResult,
  ChangePanel,
  DemoState,
  FilmState,
  GlanceView,
  GtinLookup,
  HoldList,
  PersonMatch,
  Result,
  ResultsView,
  SelfTest,
  Settings,
  SiteScoreView,
  StartView,
  Synonym,
} from '@shared/types';
import type { BagCheck } from '@shared/goodsIn';
import type { DrillChoice, DrillResult, DrillView } from '@shared/drill';
import type { LinePlanView } from '@shared/linePlan';
import type { PastedRecallView, RecallWatchView } from '@shared/recallWatch';
import type {
  AuditView,
  ProofView,
  GoodsInView,
  ImportKind,
  InventoryKind,
  InventoryView,
  ImportPreview,
  ImportResult,
  LabelCheckView,
  MatrixView,
  PalRegisterView,
  QuestionnaireView,
  StatementView,
  WhatIfView,
} from '@shared/registerTypes';
import { isForge } from './env';

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function call<T>(name: string, payload: Record<string, unknown> = {}): Promise<T> {
  let res: Result<T> | T;
  if (isForge()) {
    const { invoke } = await import('@forge/bridge');
    res = (await invoke(name, payload)) as Result<T> | T;
  } else {
    const { mockInvoke } = await import('./mocks/backend');
    res = (await mockInvoke(name, payload)) as Result<T>;
  }
  if (res && typeof res === 'object' && 'ok' in (res as object)) {
    const r = res as Result<T>;
    if (r.ok) return r.data;
    throw new ApiError(r.error.code, r.error.message);
  }
  return res as T;
}

// Start / demo
export const getStart = () => call<StartView>('getStart');
export const buildDemo = () => call<DemoState>('buildDemo');
export const getDemoState = () => call<DemoState>('getDemoState');
export const removeDemo = () => call<DemoState>('removeDemo');
export const setupOwn = () => call<DemoState>('setupOwn');
export const keepProjects = () => call<DemoState>('keepProjects');
export const findPeople = (query: string) => call<PersonMatch[]>('findPeople', { query });
export const buildFilm = (includeOthers: boolean) => call<FilmState>('buildFilm', { includeOthers });
export const getFilmState = () => call<FilmState>('getFilmState');
export interface SentChange {
  requestKey: string;
  requestUrl: string;
  changeId: string;
}
export const sendSupplierChange = (p: { sampleId?: string; text?: string; supplier?: string }) =>
  call<SentChange>('sendSupplierChange', p);

// Holds
export const listHolds = (p: { line?: string; supplier?: string; allergen?: string; includeAnswered?: boolean } = {}) =>
  call<HoldList>('listHolds', p);
export const getRealtimeToken = () => call<{ channel: string; token: string }>('getRealtimeToken');

// Answer panel
export const getAnswerPanel = (issueKey: string) => call<AnswerPanel>('getAnswerPanel', { issueKey });
export const answerHold = (p: {
  holdId: string;
  choice: AnswerChoice;
  reason?: string;
  containsLine?: string;
  ingredients?: string;
  precautionary?: string;
  laterJobs?: boolean;
}) => call<AnswerResult>('answerHold', p);
export const linkPrintJob = (issueKey: string, productId: string) => call<{ held: number }>('linkPrintJob', { issueKey, productId });
export const completeLabelUpdate = (holdId: string) => call<unknown>('completeLabelUpdate', { holdId });
export const reopenHold = (holdId: string, reason: string) => call<unknown>('reopenHold', { holdId, reason });

// Change panel
export const getChangePanel = (issueKey: string) => call<ChangePanel>('getChangePanel', { issueKey });
export const confirmExtraction = (changeId: string) => call<unknown>('confirmExtraction', { changeId });
export const fixField = (changeId: string, path: string, value: string) =>
  call<ChangePanel>('fixField', { changeId, path, value });
export const retryChange = (changeId: string) => call<unknown>('retryChange', { changeId });
export const addNoteText = (changeId: string, text: string) => call<unknown>('addNoteText', { changeId, text });
export const checkedByHand = (changeId: string, reason: string) => call<unknown>('checkedByHand', { changeId, reason });

// Glance
export const getGlance = (issueKey: string) => call<GlanceView>('getGlance', { issueKey });

// Packet check
export const lookupGtin = (gtin: string) => call<GtinLookup | null>('lookupGtin', { gtin });
export const savePacketCheck = (p: { gtin: string; issueKey?: string; ocrText: string; result: unknown; photoKey?: string }) =>
  call<{ id: string }>('savePacketCheck', p);

// Results
export const getResults = () => call<ResultsView>('getResults');
export const rerunOnSite = () => call<SiteScoreView>('rerunOnSite');

// Settings
export const getSettings = () => call<Settings>('getSettings');
export const saveSettings = (s: Settings) => call<Settings>('saveSettings', s as unknown as Record<string, unknown>);
export const listSynonyms = () => call<Synonym[]>('listSynonyms');
export const addSynonym = (allergen: string, term: string) => call<Synonym>('addSynonym', { allergen, term });
export const removeSynonym = (id: string) => call<unknown>('removeSynonym', { id });
export const runSelfTests = () => call<SelfTest>('runSelfTests');

// Label check and PAL register
export const getLabelCheck = () => call<LabelCheckView>('getLabelCheck');
export const openLabelFix = (productId: string) => call<{ issueKey: string; url: string; existing: boolean }>('openLabelFix', { productId });
export const completeLabelFix = (issueKey: string) => call<unknown>('completeLabelFix', { issueKey });
export const getPalRegister = () => call<PalRegisterView>('getPalRegister');
export const savePalEntry = (p: { productId: string; reason: string; source: string; claims: string }) => call<PalRegisterView>('savePalEntry', p);

// Proof check
export const checkProof = (p: { productId: string; text?: string; pdfBase64?: string }) => call<ProofView>('checkProof', p);

// Allergen matrix and questionnaire
export const getMatrix = (p: { line?: string; supplier?: string } = {}) => call<MatrixView>('getMatrix', p);
export const getQuestionnaire = (productId: string) => call<QuestionnaireView>('getQuestionnaire', { productId });

// Audit evidence
export const getAudit = (from: string, to: string) => call<AuditView>('getAudit', { from, to });

// What-if
export const whatIf = (p: { ingredientId: string; statement: string; printedName?: string }) => call<WhatIfView>('whatIf', p);

// Supplier statements
export const getStatements = () => call<StatementView>('getStatements');
export const saveStatementDates = (p: { ingredientId: string; statementDate: string; reviewBy: string }) => call<StatementView>('saveStatementDates', p);
export const requestReconfirmation = (ingredientId: string) => call<{ requestKey: string; url: string }>('requestReconfirmation', { ingredientId });
export const checkReconfirmationReply = (p: { ingredientId: string; text?: string }) => call<{ requestKey: string; changeId: string; source: string }>('checkReconfirmationReply', p);
export const markReconfirmed = (p: { ingredientId: string; months?: number }) => call<StatementView>('markReconfirmed', p);

// Hold drill
export const getDrills = () => call<DrillView>('getDrills');
export const startDrill = (p: { ingredientId: string; allergen: string }) => call<{ issueKey: string; url: string; owner: string }>('startDrill', p);
export const answerDrill = (p: { id: string; choice: DrillChoice; products: string[] }) => call<DrillResult & { minutes: number }>('answerDrill', p);
export const missDrill = (id: string) => call<unknown>('missDrill', { id });

// Line plan
export const getLinePlan = () => call<LinePlanView>('getLinePlan');
export const saveLinePlan = (p: { line: string; order: string[] }) => call<{ cleans: number }>('saveLinePlan', p);

// Goods in
export const getGoodsIn = () => call<GoodsInView>('getGoodsIn');
export const checkDeliveredBag = (p: { ingredientId?: string; text: string; printedName?: string; lot?: string }) => call<{ id: string; check: BagCheck } | { pick: string[] }>('checkDeliveredBag', p);
export const openFromBag = (checkId: string) => call<{ requestKey: string; url: string; changeId: string; duplicate: boolean }>('openFromBag', { checkId });

// Recall watch
export const getRecallWatch = () => call<RecallWatchView>('getRecallWatch');
export const checkRecallNotice = (text: string) => call<PastedRecallView>('checkRecallNotice', { text });
export const requestFromRecall = (p: { ingredientId: string; recallNumber: string; text?: string }) => call<{ requestKey: string; url: string }>('requestFromRecall', p);

// Import
export const previewImport = (kind: ImportKind, csv: string) => call<ImportPreview>('previewImport', { kind, csv });
export const runImport = (kind: ImportKind, csv: string) => call<ImportResult>('runImport', { kind, csv });
export const getInventory = () => call<InventoryView>('getInventory');
export const removeItem = (kind: InventoryKind, id: string) => call<InventoryView>('removeItem', { kind, id });

export const api = {
  getStart,
  buildDemo,
  getDemoState,
  removeDemo,
  setupOwn,
  keepProjects,
  findPeople,
  buildFilm,
  getFilmState,
  sendSupplierChange,
  listHolds,
  getRealtimeToken,
  getAnswerPanel,
  answerHold,
  completeLabelUpdate,
  reopenHold,
  getChangePanel,
  confirmExtraction,
  fixField,
  retryChange,
  addNoteText,
  checkedByHand,
  getGlance,
  lookupGtin,
  savePacketCheck,
  getResults,
  rerunOnSite,
  getSettings,
  saveSettings,
  listSynonyms,
  addSynonym,
  removeSynonym,
  runSelfTests,
  getLabelCheck,
  openLabelFix,
  completeLabelFix,
  getPalRegister,
  savePalEntry,
  getMatrix,
  getQuestionnaire,
  getAudit,
  whatIf,
  getStatements,
  saveStatementDates,
  requestReconfirmation,
  checkReconfirmationReply,
  markReconfirmed,
  getRecallWatch,
  checkRecallNotice,
  getGoodsIn,
  getDrills,
  startDrill,
  answerDrill,
  missDrill,
  getLinePlan,
  saveLinePlan,
  checkDeliveredBag,
  openFromBag,
  requestFromRecall,
  previewImport,
  runImport,
  getInventory,
  removeItem,
  linkPrintJob,
};
