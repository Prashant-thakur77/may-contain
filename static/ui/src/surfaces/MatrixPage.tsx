// Allergen matrix: raw materials and products against the market's allergen list, each filled cell with
// its reason, plus a per-product customer questionnaire.
import { useState } from 'react';
import type { MatrixCell, MatrixRow, MatrixView, QuestionnaireView } from '@shared/registerTypes';
import { matrixCsv, questionnaireCsv } from '@shared/registers';
import * as api from '../api';
import { ErrorState, JiraLink, Spinner, useResource } from '../components/ui';
import { ExportBar } from '../components/ExportBar';
import { LawFor, MarketContext } from '../components/LawFor';
import { Info } from '../components/icons';
import { printableHtml, stamp } from '../lib/download';

type Nav = (path: string) => void;
const SHORT: Record<MatrixCell['state'], string> = { contains: 'C', may_contain: 'M', unknown: '?', none: '' };
const LONG: Record<MatrixCell['state'], string> = { contains: 'Contains', may_contain: 'May contain', unknown: 'Needs a breakdown', none: 'Not in recipe' };

function Why({ row, allergen, cell }: { row: MatrixRow; allergen: string; cell: MatrixCell }) {
  return (
    <div className="mc-why mc-stack" data-testid="matrix-why">
      <p className="mc-strong">
        {row.name} · {allergen}: {LONG[cell.state]}
      </p>
      <ul className="mc-findings">
        {cell.why.map((w, i) => (
          <li key={i} className="mc-small">
            <mark className="mc-match">{w.words}</mark>
            {w.ingredient ? <span className="mc-subtle"> in {w.ingredient}</span> : null} · rule <code className="mc-mono">{w.ruleId}</code>
            {w.citation?.url ? (
              <>
                {' '}
                · <JiraLink href={w.citation.url} newTab>{w.citation.label}</JiraLink>
                <LawFor url={w.citation.url} />
              </>
            ) : null}
          </li>
        ))}
      </ul>
      {cell.note ? <p className="mc-small mc-subtle">{cell.note}</p> : null}
    </div>
  );
}

function Grid({ v, rows, kind, onPick, picked, onQuestionnaire }: { v: MatrixView; rows: MatrixRow[]; kind: 'products' | 'ingredients'; picked: string; onPick: (key: string) => void; onQuestionnaire?: (id: string) => void }) {
  return (
    <div className="mc-table-wrap" style={{ maxHeight: 560 }}>
      <table className="mc-matrix" data-testid="matrix">
        <caption className="mc-sr-only">{kind === 'products' ? 'Products' : 'Raw materials'} by allergen. C contains, M may contain, ? needs a breakdown, blank not in recipe.</caption>
        <thead>
          <tr>
            <th scope="col" style={{ textAlign: 'left' }}>
              {kind === 'products' ? 'Product' : 'Raw material'}
            </th>
            {v.allergens.map((a) => (
              <th key={a.id} scope="col">
                {a.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">
                <div>{r.name}</div>
                <div className="mc-muted">{r.sub}</div>
                {onQuestionnaire ? (
                  <button type="button" className="mc-link mc-small mc-noprint" onClick={() => onQuestionnaire(r.id)}>
                    Questionnaire<span className="mc-sr-only"> for {r.name}</span>
                  </button>
                ) : null}
              </th>
              {v.allergens.map((a) => {
                const c = r.cells[a.id] ?? { state: 'none', why: [] };
                const key = `${r.id}|${a.id}`;
                if (c.state === 'none')
                  return (
                    <td key={a.id}>
                      <span className="mc-sr-only">Not in recipe</span>
                    </td>
                  );
                return (
                  <td key={a.id}>
                    <button type="button" className={`mc-cell mc-cell--${c.state}`} aria-pressed={picked === key} aria-controls="mc-why-panel" onClick={() => onPick(picked === key ? '' : key)}>
                      {SHORT[c.state]}
                      <span className="mc-sr-only">
                        {' '}
                        {LONG[c.state]}: {a.label}, {r.name}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function questionnairePrintable(q: QuestionnaireView) {
  return printableHtml(
    `Allergen questionnaire: ${q.product}`,
    [`GTIN ${q.gtin} · ${q.line} · label v${q.labelVersion} · ${q.market} allergen list · ${q.generatedAt.slice(0, 10)}`, `Printed Contains line: ${q.containsLine || '(none)'}${q.palLine ? `. Precautionary line: ${q.palLine}` : ''}`, `Recipe: ${q.recipe}`],
    [{ header: ['Allergen', 'Answer', 'Evidence', 'Rule', 'Source'], rows: q.rows.map((r) => [r.allergenLabel, r.answer, r.evidence, r.ruleId ?? '', r.source?.label ?? '']) }],
    [q.note, 'It covers allergen declarations only.'],
  );
}

export function Questionnaire({ productId, onClose }: { productId: string; onClose: () => void }) {
  const r = useResource(() => api.getQuestionnaire(productId), [productId]);
  const q = r.data;
  return (
    <section className="mc-card mc-stack" aria-labelledby="mc-q-title" data-testid="questionnaire">
      <div className="mc-section-title">
        <h2 id="mc-q-title" className="mc-h2" tabIndex={-1}>
          Customer questionnaire{q ? `: ${q.product}` : ''}
        </h2>
        <button type="button" className="mc-btn mc-btn--subtle mc-btn--small mc-noprint" onClick={onClose}>
          Close
        </button>
      </div>
      {r.error ? <ErrorState error={r.error} onRetry={r.reload} /> : null}
      {!q && !r.error ? <Spinner /> : null}
      {q ? (
        <>
          <p className="mc-small mc-subtle">
            GTIN {q.gtin} · {q.line} · label v{q.labelVersion} · {q.market} allergen list
          </p>
          <div className="mc-table-wrap">
            <table className="mc-table mc-qa">
              <caption className="mc-sr-only">Answer per allergen with evidence</caption>
              <thead>
                <tr>
                  <th scope="col">Allergen</th>
                  <th scope="col">Answer</th>
                  <th scope="col">Evidence</th>
                  <th scope="col">Rule and source</th>
                </tr>
              </thead>
              <tbody>
                {q.rows.map((x) => (
                  <tr key={x.allergen}>
                    <th scope="row">{x.allergenLabel}</th>
                    <td>{x.answer}</td>
                    <td>{x.evidence}</td>
                    <td className="mc-small">
                      {x.ruleId ? <code className="mc-mono">{x.ruleId}</code> : null}
                      {x.source ? (
                        <>
                          {' '}
                          <JiraLink href={x.source.url} newTab>{x.source.label}</JiraLink>
                          <LawFor url={x.source.url} market={q.market} />
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mc-p mc-small" role="note">
            <Info size={16} /> {q.note}
          </p>
          <ExportBar label="Export the questionnaire" filename={`questionnaire-${q.gtin}-${stamp()}`} csv={() => questionnaireCsv(q)} printable={() => questionnairePrintable(q)} />
        </>
      ) : null}
    </section>
  );
}

export function MatrixPage({ nav }: { nav?: Nav }) {
  const [kind, setKind] = useState<'products' | 'ingredients'>('products');
  const [line, setLine] = useState('');
  const [supplier, setSupplier] = useState('');
  const [picked, setPicked] = useState('');
  const [qProduct, setQProduct] = useState('');
  const r = useResource(() => api.getMatrix({ line, supplier }), [line, supplier]);
  const v = r.data;
  const rows = v ? (kind === 'products' ? v.products : v.ingredients) : [];
  const [rowId, allergenId] = picked.split('|');
  const pickedRow = rows.find((x) => x.id === rowId);
  const pickedCell = pickedRow && allergenId ? pickedRow.cells[allergenId] : undefined;
  const allergenLabel = v?.allergens.find((a) => a.id === allergenId)?.label ?? '';

  const printable = () =>
    printableHtml(
      `Allergen matrix (${kind === 'products' ? 'products' : 'raw materials'}), ${stamp()}`,
      [`${v!.market} allergen list. C contains, M may contain, ? needs a breakdown from the supplier, blank not in recipe.`, 'Not in recipe is not a free-from claim.'],
      [{ header: [kind === 'products' ? 'Product' : 'Raw material', '', ...v!.allergens.map((a) => a.label)], rows: rows.map((x) => [x.name, x.sub, ...v!.allergens.map((a) => SHORT[x.cells[a.id]?.state ?? 'none'])]) }],
    );

  return (
    <MarketContext.Provider value={v?.market}>
    <div className="mc-stack mc-stack--xl" data-testid="matrix-page">
      <div className="mc-stack">
        <h1 className="mc-h1">Allergen matrix</h1>
        <p className="mc-lead">What each raw material and each product contains{v ? `, for the ${v.market} allergen list` : ''}. Select a filled cell to see why: the words, the ingredient and the rule.</p>
      </div>
      {r.error && !v ? <ErrorState error={r.error} onRetry={r.reload} /> : null}
      {!v && !r.error ? <Spinner /> : null}
      {v && !v.products.length && !v.ingredients.length && !line && !supplier ? (
        <div className="mc-empty" data-testid="matrix-empty">
          <span className="mc-empty__icon">
            <Info size={40} />
          </span>
          <h2 className="mc-h2">No master data yet</h2>
          <p className="mc-p mc-subtle">The matrix fills in from your ingredients, recipes and labels. Build the demo or import a CSV.</p>
          {nav ? (
            <div className="mc-row">
              <button type="button" className="mc-btn" onClick={() => nav('/')}>
                Go to Start
              </button>
              <button type="button" className="mc-btn" onClick={() => nav('/import')}>
                Import a CSV
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {v && (v.products.length || v.ingredients.length || line || supplier) ? (
        <>
          <div className="mc-row mc-row--between mc-noprint">
            <div className="mc-row" role="group" aria-label="Rows">
              <button type="button" className={`mc-btn mc-btn--small${kind === 'products' ? ' mc-btn--primary' : ''}`} aria-pressed={kind === 'products'} onClick={() => { setKind('products'); setPicked(''); }}>
                Products
              </button>
              <button type="button" className={`mc-btn mc-btn--small${kind === 'ingredients' ? ' mc-btn--primary' : ''}`} aria-pressed={kind === 'ingredients'} onClick={() => { setKind('ingredients'); setPicked(''); }}>
                Raw materials
              </button>
            </div>
            <ExportBar label="Export the matrix" filename={`allergen-matrix-${kind}-${stamp()}`} csv={() => matrixCsv(v, kind)} printable={printable} />
          </div>
          <div className="mc-filters" role="search" aria-label="Filter the matrix">
            <div className="mc-field">
              <label className="mc-label" htmlFor="mc-mx-line">
                Line
              </label>
              <select id="mc-mx-line" className="mc-select" value={line} onChange={(e) => setLine(e.target.value)}>
                <option value="">All</option>
                {v.filters.lines.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
            <div className="mc-field">
              <label className="mc-label" htmlFor="mc-mx-supplier">
                Supplier
              </label>
              <select id="mc-mx-supplier" className="mc-select" value={supplier} onChange={(e) => setSupplier(e.target.value)}>
                <option value="">All</option>
                {v.filters.suppliers.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>
          <p className="mc-small mc-subtle" id="mc-legend">
            <span className="mc-cell mc-cell--contains" aria-hidden="true">C</span> Contains · <span className="mc-cell mc-cell--may_contain" aria-hidden="true">M</span> May contain (precautionary line) · <span className="mc-cell mc-cell--unknown" aria-hidden="true">?</span> Needs a breakdown from the supplier · blank: not in recipe, which is not a &quot;free-from&quot; claim.
          </p>
          {qProduct ? <Questionnaire productId={qProduct} onClose={() => setQProduct('')} /> : null}
          <Grid v={v} rows={rows} kind={kind} picked={picked} onPick={setPicked} onQuestionnaire={kind === 'products' ? setQProduct : undefined} />
          <div id="mc-why-panel" aria-live="polite">
            {pickedRow && pickedCell ? <Why row={pickedRow} allergen={allergenLabel} cell={pickedCell} /> : <p className="mc-small mc-muted">Select a cell to see the evidence.</p>}
          </div>
          {kind === 'products' && !qProduct ? <p className="mc-small mc-subtle">For a customer or retailer form, open the questionnaire on any product: one answer per allergen with its evidence.</p> : null}
        </>
      ) : null}
    </div>
    </MarketContext.Provider>
  );
}
