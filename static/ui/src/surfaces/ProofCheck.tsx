// Proof check: the printer's proof (PDF with text, or pasted text) against the approved label and today's recipe.
import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { ProofView } from '@shared/registerTypes';
import * as api from '../api';
import { errorText } from '../components/ui';
import { StatusPill } from '../components/ExportBar';
import { Info } from '../components/icons';
import { Finding } from './LabelCheckPage';

async function toBase64(f: File): Promise<string> {
  const bytes = new Uint8Array(await f.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function ProofCheck({ products }: { products: { id: string; name: string }[] }) {
  const [productId, setProductId] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [res, setRes] = useState<ProofView | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const onFile = (e: ChangeEvent<HTMLInputElement>) => setFile(e.target.files?.[0] ?? null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      if (file && file.size > 3 * 1024 * 1024 && !text.trim()) throw new Error('That PDF is over 3 MB. Paste the proof text instead.');
      setRes(await api.checkProof({ productId, text: text.trim() || undefined, pdfBase64: !text.trim() && file ? await toBase64(file) : undefined }));
    } catch (x) {
      setRes(null);
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mc-card mc-stack" aria-labelledby="mc-proof-title" data-testid="proof-check">
      <h2 className="mc-h2" id="mc-proof-title">
        Check a printer&apos;s proof
      </h2>
      <p className="mc-p mc-subtle">Before you sign off artwork: the proof&apos;s ingredient list, Contains line and precautionary line against the approved label, and the proof against today&apos;s recipe.</p>
      <form className="mc-stack" onSubmit={submit} aria-label="Proof check">
        <div className="mc-row">
          <div className="mc-field">
            <label className="mc-label" htmlFor="mc-proof-product">
              Product
            </label>
            <select id="mc-proof-product" className="mc-select" value={productId} onChange={(e) => setProductId(e.target.value)} required>
              <option value="">Choose a product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="mc-field">
            <label className="mc-label" htmlFor="mc-proof-file">
              Proof PDF (with text)
            </label>
            <input id="mc-proof-file" type="file" accept="application/pdf,.pdf" className="mc-input" onChange={onFile} />
          </div>
        </div>
        <div className="mc-field">
          <label className="mc-label" htmlFor="mc-proof-text">
            Or paste the proof text
          </label>
          <textarea id="mc-proof-text" className="mc-textarea" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="mc-row">
          <button type="submit" className="mc-btn mc-btn--primary" disabled={busy || !productId || (!text.trim() && !file)} data-testid="proof-run">
            Check the proof
          </button>
        </div>
      </form>
      {err ? (
        <p className="mc-small mc-warning-text" role="alert">
          {err}
        </p>
      ) : null}
      <div aria-live="polite" data-testid="proof-result">
        {res ? (
          <div className="mc-stack">
            <p className="mc-p">
              <StatusPill status={res.status} /> <strong>{res.product}</strong>, proof against approved label v{res.labelVersion}
            </p>
            <div className="mc-table-wrap">
              <table className="mc-table" data-testid="proof-checks">
                <caption className="mc-sr-only">The proof against the approved label</caption>
                <thead>
                  <tr>
                    <th scope="col">Part</th>
                    <th scope="col">Approved label</th>
                    <th scope="col">On the proof</th>
                    <th scope="col">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {res.checks.map((c) => (
                    <tr key={c.id} data-status={c.status}>
                      <th scope="row">{c.title}</th>
                      <td className="mc-small">{c.approved || <span className="mc-subtle">(none)</span>}</td>
                      <td className="mc-small">{c.found ?? <span className="mc-subtle">(not found)</span>}</td>
                      <td>
                        <StatusPill status={c.status} />
                        <div className="mc-small">{c.detail}</div>
                        {c.missing?.length ? <div className="mc-small">Not on the proof: {c.missing.map((m) => <mark key={m} className="mc-match">{m}</mark>)}</div> : null}
                        {c.extra?.length ? <div className="mc-small">Only on the proof: {c.extra.map((m) => <mark key={m} className="mc-match">{m}</mark>)}</div> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {res.findings.length ? (
              <ul className="mc-findings" aria-label="What the rules found on the proof">
                {res.findings.map((f, i) => (
                  <Finding key={i} f={f} />
                ))}
              </ul>
            ) : (
              <p className="mc-small">The rules found nothing on the proof that differs from today&apos;s recipe.</p>
            )}
            <p className="mc-small mc-subtle" role="note">
              <Info size={16} /> {res.note}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
