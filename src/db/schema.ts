// Forge SQL schema. Each statement is one migration step (Forge SQL runs one statement per call).
// `answer`, `change_event` and `audit` are insert-only: no code path updates or deletes them
// (checked by test/audit.test.ts).

export const MIGRATIONS: [string, string][] = [
  ['v001_supplier', `CREATE TABLE IF NOT EXISTS supplier (id VARCHAR(64) PRIMARY KEY, name VARCHAR(255), code VARCHAR(64), qa_email VARCHAR(255), assets_id VARCHAR(64))`],
  ['v002_ingredient', `CREATE TABLE IF NOT EXISTS ingredient (id VARCHAR(64) PRIMARY KEY, supplier_id VARCHAR(64), name VARCHAR(255), item_code VARCHAR(64), label_text TEXT, statement TEXT, allergens_json TEXT, unknowns_json TEXT, assets_id VARCHAR(64), INDEX idx_ing_supplier (supplier_id), INDEX idx_ing_code (item_code))`],
  ['v003_recipe', `CREATE TABLE IF NOT EXISTS recipe (id VARCHAR(64) PRIMARY KEY, name VARCHAR(255), version INT, assets_id VARCHAR(64))`],
  ['v004_recipe_line', `CREATE TABLE IF NOT EXISTS recipe_line (recipe_id VARCHAR(64), ingredient_id VARCHAR(64), pct DECIMAL(6,3), ord INT, PRIMARY KEY (recipe_id, ingredient_id), INDEX idx_rl_ing (ingredient_id))`],
  ['v005_product', `CREATE TABLE IF NOT EXISTS product (id VARCHAR(64) PRIMARY KEY, name VARCHAR(255), gtin VARCHAR(32), line VARCHAR(64), recipe_id VARCHAR(64), markets VARCHAR(64), assets_id VARCHAR(64), INDEX idx_prod_gtin (gtin), INDEX idx_prod_recipe (recipe_id))`],
  ['v006_label_version', `CREATE TABLE IF NOT EXISTS label_version (id VARCHAR(64) PRIMARY KEY, product_id VARCHAR(64), version INT, ingredients_text TEXT, contains_line VARCHAR(512), pal_line VARCHAR(512), owner_account VARCHAR(128), status VARCHAR(16), issue_key VARCHAR(32), assets_id VARCHAR(64), created_at DATETIME, INDEX idx_lv_product (product_id))`],
  ['v007_print_job', `CREATE TABLE IF NOT EXISTS print_job (issue_key VARCHAR(32) PRIMARY KEY, issue_id VARCHAR(32), label_version_id VARCHAR(64), product_id VARCHAR(64), status VARCHAR(32), INDEX idx_pj_lv (label_version_id), INDEX idx_pj_product (product_id))`],
  ['v008_change', `CREATE TABLE IF NOT EXISTS supplier_change (id VARCHAR(64) PRIMARY KEY, request_key VARCHAR(32), idem_key VARCHAR(128), note_text TEXT, status VARCHAR(16), stage VARCHAR(16), claim_json MEDIUMTEXT, result_json MEDIUMTEXT, created_by VARCHAR(128), created_at DATETIME, updated_at DATETIME, UNIQUE KEY uq_change_idem (idem_key), INDEX idx_change_req (request_key))`],
  ['v009_change_event', `CREATE TABLE IF NOT EXISTS change_event (id VARCHAR(64) PRIMARY KEY, change_id VARCHAR(64), request_key VARCHAR(32), stage VARCHAR(16), payload_json MEDIUMTEXT, created_at DATETIME, INDEX idx_ce_change (change_id), INDEX idx_ce_req (request_key))`],
  ['v010_hold', `CREATE TABLE IF NOT EXISTS hold (id VARCHAR(64) PRIMARY KEY, change_id VARCHAR(64), issue_key VARCHAR(32), product_id VARCHAR(64), allergen VARCHAR(32), kind VARCHAR(16), market VARCHAR(8), evidence_json MEDIUMTEXT, owner_account VARCHAR(128), owner_reason VARCHAR(512), backup_account VARCHAR(128), state VARCHAR(16), label_update_key VARCHAR(32), opened_at DATETIME, escalated_at DATETIME NULL, answered_at DATETIME NULL, UNIQUE KEY uq_hold (change_id, issue_key, allergen), INDEX idx_hold_issue (issue_key), INDEX idx_hold_state (state))`],
  ['v011_answer', `CREATE TABLE IF NOT EXISTS answer (id VARCHAR(64) PRIMARY KEY, hold_id VARCHAR(64), account VARCHAR(128), choice VARCHAR(16), reason TEXT, new_contains_line VARCHAR(512), created_at DATETIME, INDEX idx_answer_hold (hold_id))`],
  ['v012_packet_check', `CREATE TABLE IF NOT EXISTS packet_check (id VARCHAR(64) PRIMARY KEY, gtin VARCHAR(32), issue_key VARCHAR(32), label_version_id VARCHAR(64), ocr_text TEXT, result_json TEXT, photo_key VARCHAR(128), account VARCHAR(128), created_at DATETIME, INDEX idx_pc_gtin (gtin))`],
  ['v013_audit', `CREATE TABLE IF NOT EXISTS audit (id VARCHAR(64) PRIMARY KEY, kind VARCHAR(32), account VARCHAR(128), payload_json TEXT, created_at DATETIME, INDEX idx_audit_kind (kind))`],
  ['v014_synonym', `CREATE TABLE IF NOT EXISTS synonym (id VARCHAR(64) PRIMARY KEY, allergen VARCHAR(32), term VARCHAR(128), added_by VARCHAR(128), added_at DATETIME, removed TINYINT DEFAULT 0)`],
  ['v015_label_register', `CREATE TABLE IF NOT EXISTS label_register (product_id VARCHAR(64) PRIMARY KEY, pal_reason TEXT, pal_source VARCHAR(255), claims VARCHAR(512), updated_by VARCHAR(128), updated_at DATETIME)`],
  ['v016_statement_review', `CREATE TABLE IF NOT EXISTS statement_review (ingredient_id VARCHAR(64) PRIMARY KEY, statement_date VARCHAR(10), review_by VARCHAR(10), request_key VARCHAR(32), requested_at DATETIME NULL, reconfirmed_at DATETIME NULL, updated_by VARCHAR(128))`],
  ['v017_label_fix', `CREATE TABLE IF NOT EXISTS label_fix (id VARCHAR(64) PRIMARY KEY, product_id VARCHAR(64), label_version_id VARCHAR(64), issue_key VARCHAR(32), contains_line VARCHAR(512), findings_json MEDIUMTEXT, state VARCHAR(16), created_by VARCHAR(128), created_at DATETIME, done_at DATETIME NULL, INDEX idx_lf_product (product_id), INDEX idx_lf_issue (issue_key))`],
  // EU and UK label fixes: the new ingredient list with each allergen emphasised (longer than a Contains line)
  ['v018_answer_ingredients', `ALTER TABLE answer ADD COLUMN new_ingredients MEDIUMTEXT NULL`],
  // What a supplier change puts on a product that its printed label does not declare. It outlives the print jobs
  // that were open that day, so a job added or re-opened later is asked the same question (src/pipeline/hold.ts).
  ['v019_pending_question', `CREATE TABLE IF NOT EXISTS pending_question (id VARCHAR(64) PRIMARY KEY, change_id VARCHAR(64), request_key VARCHAR(32), product_id VARCHAR(64), allergen VARCHAR(32), kind VARCHAR(16), market VARCHAR(8), evidence_json MEDIUMTEXT, created_at DATETIME, settled_at DATETIME NULL, UNIQUE KEY uq_pending (change_id, product_id, allergen), INDEX idx_pending_product (product_id))`],
  // A supplier specification can be longer than TEXT holds (64 KB)
  ['v020_note_mediumtext', `ALTER TABLE supplier_change MODIFY note_text MEDIUMTEXT`],
  // Attachments and pages that could not be read: the change cannot pass while any are left
  ['v021_change_unread', `ALTER TABLE supplier_change ADD COLUMN unread_json TEXT NULL`],
  // Delivered bags checked against the statement on file (src/registers/goodsIn.ts)
  ['v022_goods_in', `CREATE TABLE IF NOT EXISTS goods_in (id VARCHAR(64) PRIMARY KEY, ingredient_id VARCHAR(64), item_code VARCHAR(64), lot VARCHAR(64), verdict VARCHAR(16), label_text MEDIUMTEXT, printed_name VARCHAR(255), result_json MEDIUMTEXT, request_key VARCHAR(32) NULL, account VARCHAR(128), created_at DATETIME, INDEX idx_gi_ing (ingredient_id), INDEX idx_gi_at (created_at))`],
  // Hold drills: practice questions with the time they took (src/registers/drill.ts)
  ['v023_drill', `CREATE TABLE IF NOT EXISTS drill (id VARCHAR(64) PRIMARY KEY, issue_key VARCHAR(32), ingredient_id VARCHAR(64), ingredient VARCHAR(255), supplier VARCHAR(255), allergen VARCHAR(32), allergen_label VARCHAR(64), product_id VARCHAR(64), product VARCHAR(255), owner_account VARCHAR(128), owner_reason VARCHAR(512), expected_json MEDIUMTEXT, result_json MEDIUMTEXT NULL, state VARCHAR(16), started_by VARCHAR(128), started_at DATETIME, answered_at DATETIME NULL, INDEX idx_drill_state (state))`],
];

// Tables the insert-only rule covers.
export const APPEND_ONLY_TABLES = ['answer', 'change_event', 'audit'];
