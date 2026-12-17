// Data access for Forge SQL. All statements use bound parameters.
// `answer`, `change_event` and `audit` only ever receive INSERTs (see test/audit.test.ts).
import { query, exec, newId, toSqlDate, fromSqlDate } from './sql';
import { importedPrintJobs } from '../shared/importCsv';
import { UNPRINTED_SQL } from '../shared/jobStatus';

// ---------- master data ----------

export interface IngredientRow {
  id: string;
  supplier_id: string;
  name: string;
  item_code: string;
  label_text: string;
  statement: string;
  supplier_name?: string;
  supplier_code?: string;
}

export interface ProductRow {
  id: string;
  name: string;
  gtin: string;
  line: string;
  recipe_id: string;
  markets: string;
}

export interface LabelRow {
  id: string;
  product_id: string;
  version: number;
  ingredients_text: string;
  contains_line: string;
  pal_line: string;
  owner_account: string | null;
  status: string;
  issue_key: string | null;
}

export interface PrintJobRow {
  issue_key: string;
  issue_id: string;
  label_version_id: string;
  product_id: string;
  status: string;
}

export async function upsertSupplier(s: { id: string; name: string; code: string; qa_email: string; assets_id?: string | null }) {
  await exec('INSERT INTO supplier (id, name, code, qa_email, assets_id) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), code = VALUES(code), qa_email = VALUES(qa_email), assets_id = VALUES(assets_id)', [s.id, s.name, s.code, s.qa_email, s.assets_id ?? null]);
}

export async function upsertIngredient(i: { id: string; supplier_id: string; name: string; item_code: string; label_text: string; statement: string; allergens_json: string; unknowns_json: string; assets_id?: string | null }) {
  await exec(
    'INSERT INTO ingredient (id, supplier_id, name, item_code, label_text, statement, allergens_json, unknowns_json, assets_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE supplier_id = VALUES(supplier_id), name = VALUES(name), item_code = VALUES(item_code), label_text = VALUES(label_text), statement = VALUES(statement), allergens_json = VALUES(allergens_json), unknowns_json = VALUES(unknowns_json), assets_id = VALUES(assets_id)',
    [i.id, i.supplier_id, i.name, i.item_code, i.label_text, i.statement, i.allergens_json, i.unknowns_json, i.assets_id ?? null],
  );
}

export async function upsertRecipe(r: { id: string; name: string; version: number; assets_id?: string | null }) {
  await exec('INSERT INTO recipe (id, name, version, assets_id) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), version = VALUES(version), assets_id = VALUES(assets_id)', [r.id, r.name, r.version, r.assets_id ?? null]);
}

export async function replaceRecipeLines(recipeId: string, lines: { ingredient_id: string; pct: number; ord: number }[]) {
  await exec('DELETE FROM recipe_line WHERE recipe_id = ?', [recipeId]);
  for (const l of lines) await exec('INSERT INTO recipe_line (recipe_id, ingredient_id, pct, ord) VALUES (?, ?, ?, ?)', [recipeId, l.ingredient_id, l.pct, l.ord]);
}

export async function upsertProduct(p: ProductRow & { assets_id?: string | null }) {
  await exec('INSERT INTO product (id, name, gtin, line, recipe_id, markets, assets_id) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), gtin = VALUES(gtin), line = VALUES(line), recipe_id = VALUES(recipe_id), markets = VALUES(markets), assets_id = VALUES(assets_id)', [p.id, p.name, p.gtin, p.line, p.recipe_id, p.markets, p.assets_id ?? null]);
}

export async function upsertLabel(l: LabelRow & { assets_id?: string | null }) {
  await exec(
    'INSERT INTO label_version (id, product_id, version, ingredients_text, contains_line, pal_line, owner_account, status, issue_key, assets_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE ingredients_text = VALUES(ingredients_text), contains_line = VALUES(contains_line), pal_line = VALUES(pal_line), owner_account = VALUES(owner_account), status = VALUES(status), issue_key = VALUES(issue_key), assets_id = VALUES(assets_id)',
    [l.id, l.product_id, l.version, l.ingredients_text, l.contains_line, l.pal_line, l.owner_account, l.status, l.issue_key, l.assets_id ?? null, toSqlDate()],
  );
}

export async function setLabelStatus(id: string, status: string) {
  await exec('UPDATE label_version SET status = ? WHERE id = ?', [status, id]);
}

export async function upsertPrintJob(j: PrintJobRow) {
  await exec('INSERT INTO print_job (issue_key, issue_id, label_version_id, product_id, status) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE issue_id = VALUES(issue_id), label_version_id = VALUES(label_version_id), product_id = VALUES(product_id), status = VALUES(status)', [j.issue_key, j.issue_id, j.label_version_id, j.product_id, j.status]);
}

export async function setPrintJob(issueKey: string, fields: { status?: string; label_version_id?: string }) {
  if (fields.status) await exec('UPDATE print_job SET status = ? WHERE issue_key = ?', [fields.status, issueKey]);
  if (fields.label_version_id) await exec('UPDATE print_job SET label_version_id = ? WHERE issue_key = ?', [fields.label_version_id, issueKey]);
}

const ING_SELECT = 'SELECT i.id, i.supplier_id, i.name, i.item_code, i.label_text, i.statement, s.name AS supplier_name, s.code AS supplier_code FROM ingredient i LEFT JOIN supplier s ON s.id = i.supplier_id';

export async function allIngredients(): Promise<IngredientRow[]> {
  return query<IngredientRow>(ING_SELECT);
}

export async function ingredientByCode(code: string): Promise<IngredientRow | null> {
  const rows = await query<IngredientRow>(`${ING_SELECT} WHERE UPPER(i.item_code) = UPPER(?)`, [code]);
  return rows[0] ?? null;
}

export async function ingredient(id: string): Promise<IngredientRow | null> {
  return (await query<IngredientRow>(`${ING_SELECT} WHERE i.id = ?`, [id]))[0] ?? null;
}

export async function allSuppliers() {
  return query<{ id: string; name: string; code: string; qa_email: string }>('SELECT id, name, code, qa_email FROM supplier');
}

/** Products whose current recipe uses the ingredient. */
export async function productsUsing(ingredientId: string): Promise<ProductRow[]> {
  return query<ProductRow>('SELECT p.id, p.name, p.gtin, p.line, p.recipe_id, p.markets FROM recipe_line rl JOIN product p ON p.recipe_id = rl.recipe_id WHERE rl.ingredient_id = ? ORDER BY p.name', [ingredientId]);
}

export async function recipeIngredients(recipeId: string): Promise<IngredientRow[]> {
  return query<IngredientRow>(`${ING_SELECT} JOIN recipe_line rl ON rl.ingredient_id = i.id WHERE rl.recipe_id = ? ORDER BY rl.ord`, [recipeId]);
}

export async function product(id: string): Promise<ProductRow | null> {
  return (await query<ProductRow>('SELECT id, name, gtin, line, recipe_id, markets FROM product WHERE id = ?', [id]))[0] ?? null;
}

export async function productByGtin(gtin: string): Promise<ProductRow | null> {
  return (await query<ProductRow>('SELECT id, name, gtin, line, recipe_id, markets FROM product WHERE gtin = ?', [gtin]))[0] ?? null;
}

export async function allProducts(): Promise<ProductRow[]> {
  return query<ProductRow>('SELECT id, name, gtin, line, recipe_id, markets FROM product ORDER BY name');
}

export async function currentLabel(productId: string): Promise<LabelRow | null> {
  return (await query<LabelRow>("SELECT * FROM label_version WHERE product_id = ? AND status = 'current' ORDER BY version DESC LIMIT 1", [productId]))[0] ?? null;
}

export async function labelById(id: string): Promise<LabelRow | null> {
  return (await query<LabelRow>('SELECT * FROM label_version WHERE id = ?', [id]))[0] ?? null;
}

export async function allCurrentLabels(): Promise<LabelRow[]> {
  return query<LabelRow>("SELECT * FROM label_version WHERE status = 'current'");
}

export async function openPrintJobs(productId: string): Promise<PrintJobRow[]> {
  return query<PrintJobRow>(`SELECT * FROM print_job WHERE product_id = ? AND ${UNPRINTED_SQL}`, [productId]);
}

/** Jobs already handed to the printer: too late to hold in Jira, so a person has to stop them. */
export async function jobsAtPrinter(productId: string): Promise<PrintJobRow[]> {
  return query<PrintJobRow>("SELECT * FROM print_job WHERE product_id = ? AND status = 'Sent to print'", [productId]);
}

export async function printJob(issueKey: string): Promise<PrintJobRow | null> {
  return (await query<PrintJobRow>('SELECT * FROM print_job WHERE issue_key = ?', [issueKey]))[0] ?? null;
}

export async function allPrintJobs(): Promise<PrintJobRow[]> {
  return query<PrintJobRow>('SELECT * FROM print_job');
}

// ---------- changes and events ----------

export interface ChangeRow {
  id: string;
  request_key: string;
  idem_key: string;
  note_text: string;
  status: string;
  stage: string;
  claim_json: string | null;
  result_json: string | null;
  unread_json?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export async function insertChange(c: { id: string; request_key: string; idem_key: string; note_text: string; created_by: string | null; unread?: string[]; claim_json?: string; result_json?: string }): Promise<boolean> {
  try {
    await exec("INSERT INTO supplier_change (id, request_key, idem_key, note_text, unread_json, claim_json, result_json, status, stage, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', 'intake', ?, ?, ?)", [c.id, c.request_key, c.idem_key, c.note_text, c.unread?.length ? JSON.stringify(c.unread) : null, c.claim_json ?? null, c.result_json ?? null, c.created_by, toSqlDate(), toSqlDate()]);
    return true;
  } catch (e: any) {
    if (/duplicate/i.test(String(e?.message ?? e)) || /DUP/i.test(String(e?.code ?? ''))) return false;
    if (await changeByIdem(c.idem_key).catch(() => null)) return false;
    throw e;
  }
}

export async function changeByIdem(idem: string): Promise<ChangeRow | null> {
  return (await query<ChangeRow>('SELECT * FROM supplier_change WHERE idem_key = ?', [idem]))[0] ?? null;
}

export async function change(id: string): Promise<ChangeRow | null> {
  return (await query<ChangeRow>('SELECT * FROM supplier_change WHERE id = ?', [id]))[0] ?? null;
}

export async function changeByRequest(requestKey: string): Promise<ChangeRow | null> {
  return (await query<ChangeRow>('SELECT * FROM supplier_change WHERE request_key = ? ORDER BY created_at DESC LIMIT 1', [requestKey]))[0] ?? null;
}

/** The change whose note this request repeated, when the request was not checked a second time. */
export async function changeRepeatedBy(requestKey: string): Promise<ChangeRow | null> {
  return (await query<ChangeRow>("SELECT c.* FROM change_event e JOIN supplier_change c ON c.id = e.change_id WHERE e.request_key = ? AND e.stage = 'duplicate' ORDER BY e.created_at DESC LIMIT 1", [requestKey]))[0] ?? null;
}

/** Changes a worker started and never finished (a crash or a timeout leaves no other trace). */
export async function stuckChanges(minutes: number, now = Date.now()): Promise<ChangeRow[]> {
  return query<ChangeRow>("SELECT * FROM supplier_change WHERE status IN ('queued', 'running') AND updated_at < ? ORDER BY updated_at LIMIT 20", [toSqlDate(new Date(now - minutes * 60000))]);
}

/** Changes waiting for a person: not fully read or checked, or stopped by an error. */
export async function waitingChanges(): Promise<ChangeRow[]> {
  return query<ChangeRow>("SELECT * FROM supplier_change WHERE status IN ('needs_input', 'error') ORDER BY created_at DESC LIMIT 50");
}

export async function recentChanges(limit = 20): Promise<ChangeRow[]> {
  return query<ChangeRow>(`SELECT * FROM supplier_change ORDER BY created_at DESC LIMIT ${Math.max(1, Math.min(100, Math.floor(limit)))}`);
}

export async function updateChange(id: string, fields: { status?: string; stage?: string; claim_json?: string; result_json?: string; request_key?: string; note_text?: string; unread_json?: string | null }) {
  const sets: string[] = [];
  const params: any[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    sets.push(`${k} = ?`);
    params.push(v);
  }
  sets.push('updated_at = ?');
  params.push(toSqlDate(), id);
  await exec(`UPDATE supplier_change SET ${sets.join(', ')} WHERE id = ?`, params);
}

export async function addEvent(changeId: string, requestKey: string, stage: string, payload: unknown) {
  await exec('INSERT INTO change_event (id, change_id, request_key, stage, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?)', [newId('ev'), changeId, requestKey, stage, JSON.stringify(payload).slice(0, 500000), toSqlDate()]);
}

export async function events(changeId: string) {
  const rows = await query<{ stage: string; payload_json: string; created_at: string }>('SELECT stage, payload_json, created_at FROM change_event WHERE change_id = ? ORDER BY created_at, id', [changeId]);
  return rows.map((r) => ({ stage: r.stage, at: fromSqlDate(r.created_at), payload: safeJson(r.payload_json) }));
}

// ---------- holds and answers ----------

export interface HoldRowDb {
  id: string;
  change_id: string;
  issue_key: string;
  product_id: string;
  allergen: string;
  kind: string;
  market: string;
  evidence_json: string;
  owner_account: string;
  owner_reason: string;
  backup_account: string | null;
  state: string;
  label_update_key: string | null;
  opened_at: string;
  escalated_at: string | null;
  answered_at: string | null;
}

// Forge SQL may report a duplicate key only as "Unknown SQL execution error", so idempotent inserts check
// for the row before inserting and again after a failed insert, instead of relying on the error text.
async function holdExists(changeId: string, issueKey: string, allergen: string): Promise<boolean> {
  return (await query('SELECT id FROM hold WHERE change_id = ? AND issue_key = ? AND allergen = ?', [changeId, issueKey, allergen])).length > 0;
}

export async function insertHold(h: Omit<HoldRowDb, 'opened_at' | 'escalated_at' | 'answered_at' | 'backup_account' | 'label_update_key'>): Promise<boolean> {
  if (await holdExists(h.change_id, h.issue_key, h.allergen)) return false; // a retry of the same change
  try {
    await exec('INSERT INTO hold (id, change_id, issue_key, product_id, allergen, kind, market, evidence_json, owner_account, owner_reason, state, opened_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [h.id, h.change_id, h.issue_key, h.product_id, h.allergen, h.kind, h.market, h.evidence_json, h.owner_account, h.owner_reason, h.state, toSqlDate()]);
    return true;
  } catch (e: any) {
    if (/duplicate/i.test(String(e?.message ?? e)) || (await holdExists(h.change_id, h.issue_key, h.allergen).catch(() => false))) return false; // idempotent: same change + job + allergen
    throw e;
  }
}

/** The hold a change already opened on a job for one allergen, whatever its state. */
export async function holdFor(changeId: string, issueKey: string, allergen: string): Promise<HoldRowDb | null> {
  return (await query<HoldRowDb>('SELECT * FROM hold WHERE change_id = ? AND issue_key = ? AND allergen = ?', [changeId, issueKey, allergen]))[0] ?? null;
}

export async function setHoldEvidence(id: string, evidenceJson: string) {
  await exec('UPDATE hold SET evidence_json = ? WHERE id = ?', [evidenceJson, id]);
}

// ---------- questions a product still carries ----------

export interface PendingRow {
  id: string;
  change_id: string;
  request_key: string;
  product_id: string;
  allergen: string;
  kind: string;
  market: string;
  evidence_json: string;
  created_at: string;
  settled_at: string | null;
}

/** Record (or refresh) a question on a product. A settled one stays settled. */
export async function savePending(q: Omit<PendingRow, 'id' | 'created_at' | 'settled_at'>) {
  const n = await exec('UPDATE pending_question SET evidence_json = ?, kind = ?, market = ? WHERE change_id = ? AND product_id = ? AND allergen = ?', [q.evidence_json, q.kind, q.market, q.change_id, q.product_id, q.allergen]);
  if (n) return;
  const exists = () => query('SELECT id FROM pending_question WHERE change_id = ? AND product_id = ? AND allergen = ?', [q.change_id, q.product_id, q.allergen]);
  if ((await exists()).length) return;
  try {
    await exec('INSERT INTO pending_question (id, change_id, request_key, product_id, allergen, kind, market, evidence_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [newId('pq'), q.change_id, q.request_key, q.product_id, q.allergen, q.kind, q.market, q.evidence_json, toSqlDate()]);
  } catch (e) {
    if (!(await exists()).length) throw e;
  }
}

/** A corrected or repeated read no longer raises these: drop the change's unsettled questions that are not in `keep`. */
export async function dropStalePending(changeId: string, keep: { product_id: string; allergen: string }[]) {
  const have = await query<PendingRow>('SELECT * FROM pending_question WHERE change_id = ? AND settled_at IS NULL', [changeId]);
  for (const r of have) if (!keep.some((k) => k.product_id === r.product_id && k.allergen === r.allergen)) await exec('DELETE FROM pending_question WHERE id = ?', [r.id]);
}

export async function unsettledPending(productId?: string): Promise<PendingRow[]> {
  return productId
    ? query<PendingRow>('SELECT * FROM pending_question WHERE settled_at IS NULL AND product_id = ? ORDER BY created_at, id', [productId])
    : query<PendingRow>('SELECT * FROM pending_question WHERE settled_at IS NULL ORDER BY created_at, id');
}

/** A person decided for the product, not only for one job (one allergen, or the whole change). */
export async function settlePending(changeId: string, productId: string, allergen?: string) {
  await exec(`UPDATE pending_question SET settled_at = ? WHERE change_id = ? AND product_id = ? AND settled_at IS NULL${allergen ? ' AND allergen = ?' : ''}`, [toSqlDate(), changeId, productId, ...(allergen ? [allergen] : [])]);
}

export async function unsettlePending(changeId: string, productId: string, allergen: string) {
  await exec('UPDATE pending_question SET settled_at = NULL WHERE change_id = ? AND product_id = ? AND allergen = ?', [changeId, productId, allergen]);
}

// ---------- taking one item out ----------

export async function deletePrintJob(issueKey: string) {
  await exec('DELETE FROM print_job WHERE issue_key = ?', [issueKey]);
}

export async function deleteLabelFix(issueKey: string) {
  await exec("DELETE FROM label_fix WHERE issue_key = ? AND state <> 'done'", [issueKey]);
}

/** Deletes an ingredient no recipe uses. Returns false when one does (checked again in the statement itself). */
export async function deleteIngredient(id: string): Promise<boolean> {
  if ((await query('SELECT recipe_id FROM recipe_line WHERE ingredient_id = ? LIMIT 1', [id])).length) return false;
  await exec('DELETE FROM ingredient WHERE id = ? AND NOT EXISTS (SELECT 1 FROM recipe_line WHERE ingredient_id = ?)', [id, id]);
  await exec('DELETE FROM statement_review WHERE ingredient_id = ?', [id]);
  return true;
}

/** Deletes a product with its recipe, labels and register entry. Holds, answers and the audit trail stay. */
export async function deleteProduct(id: string) {
  const p = await product(id);
  if (!p) return;
  for (const t of ['print_job', 'label_register', 'label_version', 'label_fix', 'pending_question']) await exec(`DELETE FROM ${t} WHERE product_id = ?`, [id]);
  await exec('DELETE FROM product WHERE id = ?', [id]);
  if (p.recipe_id && !(await query('SELECT id FROM product WHERE recipe_id = ? LIMIT 1', [p.recipe_id])).length) {
    await exec('DELETE FROM recipe_line WHERE recipe_id = ?', [p.recipe_id]);
    await exec('DELETE FROM recipe WHERE id = ?', [p.recipe_id]);
  }
}

export async function hold(id: string): Promise<HoldRowDb | null> {
  return (await query<HoldRowDb>('SELECT * FROM hold WHERE id = ?', [id]))[0] ?? null;
}

export async function holdsForIssue(issueKey: string): Promise<HoldRowDb[]> {
  return query<HoldRowDb>('SELECT * FROM hold WHERE issue_key = ? ORDER BY opened_at DESC', [issueKey]);
}

export async function holdsForChange(changeId: string): Promise<HoldRowDb[]> {
  return query<HoldRowDb>('SELECT * FROM hold WHERE change_id = ?', [changeId]);
}

export async function openHolds(): Promise<HoldRowDb[]> {
  return query<HoldRowDb>("SELECT * FROM hold WHERE state IN ('open', 'awaiting_label', 'escalated') ORDER BY opened_at DESC");
}

export async function holdsByLabelUpdate(issueKey: string): Promise<HoldRowDb[]> {
  return query<HoldRowDb>('SELECT * FROM hold WHERE label_update_key = ?', [issueKey]);
}

export async function updateHold(id: string, fields: { state?: string; label_update_key?: string; backup_account?: string; escalated?: boolean; answered?: boolean; reopened?: boolean }) {
  if (fields.state) await exec('UPDATE hold SET state = ? WHERE id = ?', [fields.state, id]);
  if (fields.label_update_key) await exec('UPDATE hold SET label_update_key = ? WHERE id = ?', [fields.label_update_key, id]);
  if (fields.backup_account) await exec('UPDATE hold SET backup_account = ? WHERE id = ?', [fields.backup_account, id]);
  if (fields.escalated) await exec('UPDATE hold SET escalated_at = ? WHERE id = ?', [toSqlDate(), id]);
  if (fields.answered) await exec('UPDATE hold SET answered_at = ? WHERE id = ?', [toSqlDate(), id]);
  if (fields.reopened) await exec('UPDATE hold SET answered_at = NULL WHERE id = ?', [id]);
}

/** Move a hold from one of these states, once: false when someone else got there first. */
export async function claimHold(id: string, from: string[], to: string): Promise<boolean> {
  return (await exec(`UPDATE hold SET state = ? WHERE id = ? AND state IN (${from.map(() => '?').join(', ')})`, [to, id, ...from])) > 0;
}

export async function insertAnswer(a: { hold_id: string; account: string; choice: string; reason: string; new_contains_line?: string | null; new_ingredients?: string | null }) {
  const id = newId('ans');
  if (a.new_ingredients) {
    await exec('INSERT INTO answer (id, hold_id, account, choice, reason, new_contains_line, new_ingredients, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [id, a.hold_id, a.account, a.choice, a.reason, a.new_contains_line ?? null, a.new_ingredients, toSqlDate()]);
  } else {
    await exec('INSERT INTO answer (id, hold_id, account, choice, reason, new_contains_line, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [id, a.hold_id, a.account, a.choice, a.reason, a.new_contains_line ?? null, toSqlDate()]);
  }
  return id;
}

export async function answersForHolds(holdIds: string[]) {
  if (!holdIds.length) return [];
  const marks = holdIds.map(() => '?').join(', ');
  return query<{ id: string; hold_id: string; account: string; choice: string; reason: string; new_contains_line: string | null; new_ingredients?: string | null; created_at: string }>(`SELECT * FROM answer WHERE hold_id IN (${marks}) ORDER BY created_at DESC`, holdIds);
}

export async function insertAudit(kind: string, account: string, payload: unknown) {
  await exec('INSERT INTO audit (id, kind, account, payload_json, created_at) VALUES (?, ?, ?, ?, ?)', [newId('aud'), kind, account, JSON.stringify(payload), toSqlDate()]);
}

export async function insertPacketCheck(p: { gtin: string; issue_key?: string | null; label_version_id?: string | null; ocr_text: string; result_json: string; photo_key?: string | null; account: string }) {
  const id = newId('pc');
  await exec('INSERT INTO packet_check (id, gtin, issue_key, label_version_id, ocr_text, result_json, photo_key, account, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, p.gtin, p.issue_key ?? null, p.label_version_id ?? null, p.ocr_text.slice(0, 60000), p.result_json, p.photo_key ?? null, p.account, toSqlDate()]);
  return id;
}

// ---------- goods-in checks ----------

export interface GoodsInRow {
  id: string;
  ingredient_id: string;
  item_code: string;
  lot: string | null;
  verdict: string;
  label_text: string;
  printed_name: string | null;
  result_json: string;
  request_key: string | null;
  account: string;
  created_at: string;
}

export async function insertGoodsIn(g: Omit<GoodsInRow, 'id' | 'created_at' | 'request_key'>): Promise<string> {
  const id = newId('gi');
  await exec('INSERT INTO goods_in (id, ingredient_id, item_code, lot, verdict, label_text, printed_name, result_json, account, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [id, g.ingredient_id, g.item_code, g.lot, g.verdict, g.label_text, g.printed_name, g.result_json, g.account, toSqlDate()]);
  return id;
}

export async function goodsInById(id: string): Promise<GoodsInRow | null> {
  return (await query<GoodsInRow>('SELECT * FROM goods_in WHERE id = ?', [id]))[0] ?? null;
}

export async function setGoodsInRequest(id: string, requestKey: string) {
  await exec('UPDATE goods_in SET request_key = ? WHERE id = ?', [requestKey, id]);
}

/** Newest first, without the stored label text. */
export async function recentGoodsIn(limit = 300) {
  return query<Omit<GoodsInRow, 'label_text' | 'result_json'>>(`SELECT id, ingredient_id, item_code, lot, verdict, printed_name, request_key, account, created_at FROM goods_in ORDER BY created_at DESC, id DESC LIMIT ${Math.max(1, Math.min(1000, Math.round(limit)))}`);
}

// ---------- hold drills ----------

export interface DrillDbRow {
  id: string;
  issue_key: string;
  ingredient_id: string;
  ingredient: string;
  supplier: string;
  allergen: string;
  allergen_label: string;
  product_id: string;
  product: string;
  owner_account: string;
  owner_reason: string;
  expected_json: string;
  result_json: string | null;
  state: string;
  started_by: string;
  started_at: string;
  answered_at: string | null;
}

export async function insertDrill(d: Omit<DrillDbRow, 'id' | 'state' | 'result_json' | 'started_at' | 'answered_at'>): Promise<string> {
  const id = newId('drl');
  await exec("INSERT INTO drill (id, issue_key, ingredient_id, ingredient, supplier, allergen, allergen_label, product_id, product, owner_account, owner_reason, expected_json, state, started_by, started_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)", [id, d.issue_key, d.ingredient_id, d.ingredient, d.supplier, d.allergen, d.allergen_label, d.product_id, d.product, d.owner_account, d.owner_reason.slice(0, 500), d.expected_json, d.started_by, toSqlDate()]);
  return id;
}

export async function drills(limit = 200): Promise<DrillDbRow[]> {
  return query<DrillDbRow>(`SELECT * FROM drill ORDER BY started_at DESC, id DESC LIMIT ${Math.max(1, Math.min(500, Math.round(limit)))}`);
}

export async function drillById(id: string): Promise<DrillDbRow | null> {
  return (await query<DrillDbRow>('SELECT * FROM drill WHERE id = ?', [id]))[0] ?? null;
}

/** Close an open drill once. False when someone else closed it first. */
export async function closeDrill(id: string, state: 'answered' | 'missed', resultJson: string | null): Promise<boolean> {
  return (await exec("UPDATE drill SET state = ?, result_json = ?, answered_at = ? WHERE id = ? AND state = 'open'", [state, resultJson, toSqlDate(), id])) > 0;
}

// ---------- synonyms ----------

export async function synonyms() {
  return query<{ id: string; allergen: string; term: string; added_by: string; added_at: string }>('SELECT id, allergen, term, added_by, added_at FROM synonym WHERE removed = 0 ORDER BY added_at');
}

export async function addSynonym(allergen: string, term: string, account: string) {
  const id = newId('syn');
  await exec('INSERT INTO synonym (id, allergen, term, added_by, added_at, removed) VALUES (?, ?, ?, ?, ?, 0)', [id, allergen, term, account, toSqlDate()]);
  return id;
}

export async function removeSynonym(id: string) {
  await exec('UPDATE synonym SET removed = 1 WHERE id = ?', [id]);
}

// ---------- registers: label register, statement review, label fixes ----------

export async function allRecipeLines() {
  return query<{ recipe_id: string; ingredient_id: string; ord: number }>('SELECT recipe_id, ingredient_id, ord FROM recipe_line ORDER BY recipe_id, ord');
}

export interface LabelRegisterRow {
  product_id: string;
  pal_reason: string | null;
  pal_source: string | null;
  claims: string | null;
  updated_by: string | null;
  updated_at: string | null;
}

export async function labelRegister(): Promise<LabelRegisterRow[]> {
  return query<LabelRegisterRow>('SELECT * FROM label_register');
}

export async function upsertLabelRegister(r: { product_id: string; pal_reason: string; pal_source: string; claims: string; updated_by: string }) {
  await exec('INSERT INTO label_register (product_id, pal_reason, pal_source, claims, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE pal_reason = VALUES(pal_reason), pal_source = VALUES(pal_source), claims = VALUES(claims), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)', [r.product_id, r.pal_reason, r.pal_source, r.claims, r.updated_by, toSqlDate()]);
}

export interface StatementReviewRow {
  ingredient_id: string;
  statement_date: string | null;
  review_by: string | null;
  request_key: string | null;
  requested_at: string | null;
  reconfirmed_at: string | null;
  updated_by: string | null;
}

export async function statementReviews(): Promise<StatementReviewRow[]> {
  return query<StatementReviewRow>('SELECT * FROM statement_review');
}

export async function statementReview(ingredientId: string): Promise<StatementReviewRow | null> {
  return (await query<StatementReviewRow>('SELECT * FROM statement_review WHERE ingredient_id = ?', [ingredientId]))[0] ?? null;
}

export async function statementByRequest(requestKey: string): Promise<StatementReviewRow | null> {
  return (await query<StatementReviewRow>('SELECT * FROM statement_review WHERE request_key = ?', [requestKey]))[0] ?? null;
}

export async function upsertStatementDates(r: { ingredient_id: string; statement_date: string | null; review_by: string | null; updated_by: string; reconfirmed?: boolean }) {
  await exec(
    'INSERT INTO statement_review (ingredient_id, statement_date, review_by, updated_by, reconfirmed_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE statement_date = VALUES(statement_date), review_by = VALUES(review_by), updated_by = VALUES(updated_by), reconfirmed_at = COALESCE(VALUES(reconfirmed_at), reconfirmed_at)',
    [r.ingredient_id, r.statement_date, r.review_by, r.updated_by, r.reconfirmed ? toSqlDate() : null],
  );
}

export async function setStatementRequest(ingredientId: string, requestKey: string, account: string) {
  await exec('INSERT INTO statement_review (ingredient_id, request_key, requested_at, updated_by) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE request_key = VALUES(request_key), requested_at = VALUES(requested_at), updated_by = VALUES(updated_by)', [ingredientId, requestKey, toSqlDate(), account]);
}

export interface LabelFixRow {
  id: string;
  product_id: string;
  label_version_id: string;
  issue_key: string;
  contains_line: string;
  findings_json: string;
  state: string;
  created_by: string;
  created_at: string;
  done_at: string | null;
}

export async function labelFixes(): Promise<LabelFixRow[]> {
  return query<LabelFixRow>('SELECT * FROM label_fix ORDER BY created_at DESC');
}

export async function labelFixByIssue(issueKey: string): Promise<LabelFixRow | null> {
  return (await query<LabelFixRow>('SELECT * FROM label_fix WHERE issue_key = ?', [issueKey]))[0] ?? null;
}

export async function insertLabelFix(f: { product_id: string; label_version_id: string; issue_key: string; contains_line: string; findings_json: string; created_by: string }) {
  const id = newId('lf');
  await exec("INSERT INTO label_fix (id, product_id, label_version_id, issue_key, contains_line, findings_json, state, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)", [id, f.product_id, f.label_version_id, f.issue_key, f.contains_line, f.findings_json, f.created_by, toSqlDate()]);
  return id;
}

export async function setLabelFixDone(id: string) {
  await exec("UPDATE label_fix SET state = 'done', done_at = ? WHERE id = ?", [toSqlDate(), id]);
}

// ---------- audit evidence ----------

export async function changesBetween(from: string, to: string, limit = 500): Promise<ChangeRow[]> {
  return query<ChangeRow>(`SELECT * FROM supplier_change WHERE created_at >= ? AND created_at < ? ORDER BY created_at LIMIT ${limit}`, [from, to]);
}

export async function auditBetween(from: string, to: string, limit = 1000) {
  return query<{ id: string; kind: string; account: string; payload_json: string; created_at: string }>(`SELECT * FROM audit WHERE created_at >= ? AND created_at < ? ORDER BY created_at LIMIT ${limit}`, [from, to]);
}

// ---------- demo removal ----------

export const DEMO_TABLES = ['supplier', 'ingredient', 'recipe', 'recipe_line', 'product', 'label_version', 'print_job', 'supplier_change', 'hold', 'packet_check', 'label_register', 'statement_review', 'label_fix', 'pending_question', 'goods_in', 'drill'];

// Rows a user imported carry "-imp-" in their ids (src/shared/importCsv.ts); demo and film rows never do.
const DEMO = (col: string) => `(${col} IS NULL OR ${col} NOT LIKE '%-imp-%')`;

/** The statements that remove demo rows and leave imported data alone. Exported for tests. */
export function demoRowStatements(scope: 'all' | 'keepProjects', requests: string[] = []): { sql: string; params: string[] }[] {
  const out: { sql: string; params: string[] }[] = [
    { sql: `DELETE FROM recipe_line WHERE ${DEMO('recipe_id')}`, params: [] },
    { sql: `DELETE FROM label_register WHERE ${DEMO('product_id')}`, params: [] },
    { sql: `DELETE FROM statement_review WHERE ${DEMO('ingredient_id')}`, params: [] },
    { sql: `DELETE FROM goods_in WHERE ${DEMO('ingredient_id')}`, params: [] },
  ];
  if (scope === 'all') {
    // The projects are deleted, so every print job, request, hold, packet check and label fix in them goes too.
    for (const t of ['print_job', 'supplier_change', 'hold', 'packet_check', 'label_fix', 'pending_question', 'drill']) out.push({ sql: `DELETE FROM ${t}`, params: [] });
  } else {
    out.push({ sql: `DELETE FROM print_job WHERE ${DEMO('product_id')}`, params: [] });
    out.push({ sql: `DELETE FROM hold WHERE ${DEMO('product_id')}`, params: [] });
    out.push({ sql: `DELETE FROM label_fix WHERE ${DEMO('product_id')}`, params: [] });
    out.push({ sql: `DELETE FROM drill WHERE ${DEMO('product_id')}`, params: [] });
    out.push({ sql: `DELETE FROM pending_question WHERE ${DEMO('product_id')}`, params: [] });
    out.push({ sql: `DELETE FROM packet_check WHERE ${DEMO('label_version_id')}`, params: [] });
    for (let i = 0; i < requests.length; i += 100) {
      const part = requests.slice(i, i + 100);
      out.push({ sql: `DELETE FROM supplier_change WHERE request_key IN (${part.map(() => '?').join(', ')})`, params: part });
    }
  }
  for (const t of ['label_version', 'product', 'recipe', 'ingredient', 'supplier']) out.push({ sql: `DELETE FROM ${t} WHERE ${DEMO('id')}`, params: [] });
  return out;
}

/**
 * Remove demo master data and its derived rows; data the user imported stays. The audit trail (answer,
 * change_event, audit) is kept. "all" is the full Remove demo (the projects go); "keepProjects" keeps the
 * Jira projects, so only the demo's own print jobs and requests are removed.
 */
export async function clearDemoRows(scope: 'all' | 'keepProjects', requests: string[] = []) {
  for (const st of demoRowStatements(scope, requests)) await exec(st.sql, st.params);
}

/** Imported master rows and print jobs the demo did not create (Remove demo is refused while any exist). */
export async function importedData(demoIssues: readonly string[]): Promise<{ rows: number; printJobs: string[] }> {
  let rows = 0;
  for (const t of ['supplier', 'ingredient', 'recipe', 'product', 'label_version']) {
    rows += Number((await query<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t} WHERE id LIKE '%-imp-%'`))[0]?.n ?? 0);
  }
  const jobs = await query<{ issue_key: string; product_id: string | null; label_version_id: string | null }>('SELECT issue_key, product_id, label_version_id FROM print_job');
  return { rows, printJobs: importedPrintJobs(jobs, demoIssues) };
}

/** How far a site is with its own data: shown as the getting-started checklist. */
export async function setupCounts() {
  const n = async (sqlText: string) => Number((await query<{ n: number }>(sqlText))[0]?.n ?? 0);
  return {
    ingredients: await n('SELECT COUNT(*) AS n FROM ingredient'),
    products: await n('SELECT COUNT(*) AS n FROM product'),
    recipes: await n('SELECT COUNT(DISTINCT p.id) AS n FROM product p JOIN recipe_line r ON r.recipe_id = p.recipe_id'),
    labels: await n("SELECT COUNT(*) AS n FROM label_version WHERE status = 'current'"),
    printJobs: await n(`SELECT COUNT(*) AS n FROM print_job WHERE ${UNPRINTED_SQL}`),
  };
}

export function safeJson<T = any>(s: string | null | undefined, fallback: T = null as T): T {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}
