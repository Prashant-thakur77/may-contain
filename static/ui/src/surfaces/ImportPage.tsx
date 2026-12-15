// Import a food maker's own master data from CSV: ingredients (with statement dates), products, recipes and
// current labels. Every row is checked first; nothing is written while any row has a problem.
import { useState, type ChangeEvent } from 'react';
import type { ImportKind, ImportPreview, ImportResult } from '@shared/registerTypes';
import { IMPORT_ORDER, TEMPLATES } from '@shared/importCsv';
import * as api from '../api';
import { Banner, errorText } from '../components/ui';
import { Download } from '../components/icons';
import { downloadText } from '../lib/download';
import { LoadedItems } from './LoadedItems';

type Nav = (path: string) => void;

export function ImportPage({ nav, initialKind }: { nav?: Nav; initialKind?: string }) {
  const [kind, setKind] = useState<ImportKind>(IMPORT_ORDER.includes(initialKind as ImportKind) ? (initialKind as ImportKind) : 'ingredients');
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [checked, setChecked] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [announce, setAnnounce] = useState('');
  const t = TEMPLATES[kind];
  const next = IMPORT_ORDER[IMPORT_ORDER.indexOf(kind) + 1];

  const choose = (k: ImportKind) => {
    setKind(k);
    setCsv('');
    setFileName('');
    setPreview(null);
    setResult(null);
    setErr('');
  };
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setFileName(f.name);
    setCsv(await f.text());
    setPreview(null);
    setResult(null);
  };
  const check = async () => {
    setBusy(true);
    setErr('');
    setResult(null);
    try {
      const p = await api.previewImport(kind, csv);
      setPreview(p);
      setChecked(csv);
      setAnnounce(p.errors.length ? `${p.errors.length} problem${p.errors.length === 1 ? '' : 's'} found. Nothing can be written until they are fixed.` : `${p.valid} row${p.valid === 1 ? '' : 's'} ready: ${p.creates} new, ${p.updates} updated.`);
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };
  const run = async () => {
    setBusy(true);
    setErr('');
    try {
      const r = await api.runImport(kind, csv);
      setResult(r);
      setPreview(null);
      setLoads((n) => n + 1);
      setAnnounce(`Imported ${r.written} row${r.written === 1 ? '' : 's'}.`);
    } catch (x) {
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };
  const [loads, setLoads] = useState(0); // bumps after each import, so the list below is read again
  const ready = preview && !preview.errors.length && checked === csv && preview.valid > 0;

  return (
    <div className="mc-stack mc-stack--xl" data-testid="import-page">
      <div className="mc-stack">
        <h1 className="mc-h1">Import your data</h1>
        <p className="mc-lead">Bring your own ingredients, products, recipes, current labels and print jobs from CSV files. Every row is checked first; nothing is written while any row has a problem.</p>
        <p className="mc-p mc-subtle">
          Import in the order of the buttons below: recipes name items and products that must already be here, labels belong to products, and print jobs print
          a label. To correct something, fix the file and import it again: rows are matched by item code or GTIN and updated, not added twice. Save files as
          CSV (UTF-8) from your spreadsheet.
        </p>
      </div>
      <div className="mc-sr-only" role="status" aria-live="polite" data-testid="import-live">
        {announce}
      </div>
      <div className="mc-row" role="group" aria-label="What the file holds">
        {IMPORT_ORDER.map((k, i) => (
          <button key={k} type="button" className={`mc-btn mc-btn--small${k === kind ? ' mc-btn--primary' : ''}`} aria-pressed={k === kind} onClick={() => choose(k)}>
            {i + 1}. {TEMPLATES[k].title}
          </button>
        ))}
      </div>
      <section className="mc-card mc-stack" aria-labelledby="mc-imp-template">
        <h2 className="mc-h2" id="mc-imp-template">
          {t.title}: the columns
        </h2>
        <p className="mc-p">{t.purpose}</p>
        <div className="mc-table-wrap">
          <table className="mc-table" data-testid="import-template">
            <caption className="mc-sr-only">Columns of the {t.title.toLowerCase()} file</caption>
            <thead>
              <tr>
                <th scope="col">Column</th>
                <th scope="col">Required</th>
                <th scope="col">What to put in it</th>
              </tr>
            </thead>
            <tbody>
              {t.columns.map((c) => (
                <tr key={c.name}>
                  <th scope="row">
                    <code className="mc-mono">{c.name}</code>
                  </th>
                  <td>{c.required ? 'Yes' : 'No'}</td>
                  <td>{c.help}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mc-row">
          <button type="button" className="mc-btn mc-btn--small" onClick={() => setAnnounce(downloadText(`may-contain-${kind}-template.csv`, `${t.columns.map((c) => c.name).join(',')}\r\n`) ? 'Template downloaded.' : 'The download was blocked; copy the column names from the table instead.')}>
            <Download /> Download the template
          </button>
          <button type="button" className="mc-btn mc-btn--small" onClick={() => setAnnounce(downloadText(`may-contain-${kind}-sample.csv`, t.sample) ? 'Sample downloaded.' : 'The download was blocked; use "Use the sample" instead.')}>
            <Download /> Download the sample
          </button>
          <button
            type="button"
            className="mc-btn mc-btn--small mc-btn--subtle"
            onClick={() => {
              setCsv(t.sample);
              setFileName('');
              setPreview(null);
              setResult(null);
            }}
          >
            Use the sample
          </button>
        </div>
      </section>
      <section className="mc-stack" aria-labelledby="mc-imp-file">
        <h2 className="mc-h2" id="mc-imp-file">
          Your file
        </h2>
        <div className="mc-field">
          <label className="mc-label" htmlFor="mc-imp-upload">
            Choose a CSV file
          </label>
          <input id="mc-imp-upload" type="file" accept=".csv,text/csv,text/plain" className="mc-input" onChange={onFile} />
        </div>
        <div className="mc-field">
          <label className="mc-label" htmlFor="mc-imp-text">
            Or paste the CSV{fileName ? ` (loaded from ${fileName})` : ''}
          </label>
          <textarea
            id="mc-imp-text"
            className="mc-textarea mc-mono"
            rows={6}
            value={csv}
            onChange={(e) => {
              setCsv(e.target.value);
              setResult(null);
            }}
          />
        </div>
        <div className="mc-row">
          <button type="button" className="mc-btn mc-btn--primary" disabled={busy || !csv.trim()} onClick={check} data-testid="import-check">
            Check the file
          </button>
          <button type="button" className="mc-btn" disabled={busy || !ready} onClick={run} data-testid="import-run">
            {preview && !preview.errors.length ? `Import ${preview.valid} row${preview.valid === 1 ? '' : 's'}` : 'Import'}
          </button>
          {preview && checked !== csv ? <span className="mc-small mc-subtle">The text changed: check it again.</span> : null}
        </div>
        {err ? (
          <p className="mc-small mc-warning-text" role="alert">
            {err}
          </p>
        ) : null}
      </section>
      {preview ? (
        <section className="mc-stack" aria-labelledby="mc-imp-check" data-testid="import-preview">
          <h2 className="mc-h2" id="mc-imp-check">
            Check result
          </h2>
          <p className="mc-p">
            {preview.rows} row{preview.rows === 1 ? '' : 's'}: <strong>{preview.valid}</strong> ready ({preview.creates} new, {preview.updates} updated), <strong>{preview.errors.length}</strong> problem{preview.errors.length === 1 ? '' : 's'}.
          </p>
          {csv.trim() === t.sample.trim() ? (
            <Banner tone="warning" title="This is the sample file">
              Importing it adds the sample&apos;s made-up rows to this site as real data. To try the page, check the sample and stop here; then load your own file.
            </Banner>
          ) : null}
          {preview.warnings.map((w) => (
            <Banner key={w} tone="warning">
              {w}
            </Banner>
          ))}
          {preview.errors.length ? (
            <div className="mc-table-wrap">
              <table className="mc-table mc-errors" data-testid="import-errors">
                <caption>Fix these, then check the file again. Nothing has been written.</caption>
                <thead>
                  <tr>
                    <th scope="col">Row</th>
                    <th scope="col">Column</th>
                    <th scope="col">Problem</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.errors.map((e, i) => (
                    <tr key={i}>
                      <td>{e.row === 0 ? 'Header' : e.row}</td>
                      <td>{e.column ? <code className="mc-mono">{e.column}</code> : ''}</td>
                      <td>{e.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      ) : null}
      {result ? (
        <div data-testid="import-done">
          <Banner tone="success" title={`Imported ${result.written} row${result.written === 1 ? '' : 's'} (${result.creates} new, ${result.updates} updated).`}>
            <p className="mc-p">
              {next ? `Next: import ${TEMPLATES[next].title.toLowerCase()}, or ` : 'Next: '}run the label check to compare every current label with its recipe.
            </p>
            <div className="mc-row">
              {next ? (
                <button type="button" className="mc-btn mc-btn--small" onClick={() => choose(next)}>
                  Import {TEMPLATES[next].title.toLowerCase()}
                </button>
              ) : null}
              {nav ? (
                <button type="button" className="mc-btn mc-btn--small mc-btn--primary" onClick={() => nav('/labels')}>
                  Run the label check
                </button>
              ) : null}
            </div>
          </Banner>
        </div>
      ) : null}
      <LoadedItems key={loads} />
    </div>
  );
}
