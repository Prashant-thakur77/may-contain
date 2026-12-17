// Goods in: compare the label on a delivered bag with the statement on file. It finds the change the supplier
// never announced, and opens it as a supplier change so the labels are held the usual way.
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { GoodsInView } from '@shared/registerTypes';
import { BAG_VERDICT, codesIn, type BagCheck, type BagVerdict } from '@shared/goodsIn';
import * as api from '../api';
import { Banner, ErrorState, JiraLink, Lozenge, Spinner, errorText, useResource } from '../components/ui';
import { formatWhen } from '../lib/format';

type Nav = (path: string) => void;
type Tone = 'danger' | 'warning' | 'success' | 'neutral';
const TONE: Record<BagVerdict, Tone> = { unread: 'neutral', new_allergen: 'danger', ask: 'warning', different: 'warning', matches: 'success' };

/** A bag for anyone trying the page on the demo data. The same text is printed on sample-bag.png. */
const SAMPLE = `SEASONING 44
ITEM OST-644   LOT 24-1187
INGREDIENTS: SALT, ONION POWDER, SOY SAUCE POWDER (SOYBEANS, WHEAT, SALT), GARLIC POWDER, YEAST EXTRACT.
CONTAINS: SOY, WHEAT.
NET WT 25 KG`;

export const lotIn = (text: string): string => text.match(/\bLOT\s*(?:NO\.?|NUMBER|CODE|#)?\s*:?\s*(?=[A-Z\-/]*\d)([A-Z0-9][A-Z0-9\-/]{1,24})/i)?.[1] ?? '';

/** `text` with each of `words` marked. */
function Marked({ text, words }: { text: string; words: string[] }) {
  const list = [...new Set(words.filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!list.length) return <>{text}</>;
  const re = new RegExp(`(${list.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return (
    <>
      {text.split(re).map((part, i): ReactNode => (i % 2 ? <mark key={i} className="mc-match">{part}</mark> : part))}
    </>
  );
}

function Result({ id, check, nav, onOpened }: { id: string; check: BagCheck; nav?: Nav; onOpened: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState<{ requestKey: string; url: string; duplicate: boolean } | null>(null);
  const words = [...check.added.flatMap((a) => a.words), ...check.vague];
  const held = check.products.filter((p) => p.newAllergens.length || check.vague.length);
  const jobs = held.flatMap((p) => p.printJobs);
  const open = async () => {
    setBusy(true);
    setErr('');
    try {
      setSent(await api.openFromBag(id));
      onOpened();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mc-card mc-stack" aria-labelledby="mc-bag-result" data-testid="bag-result" data-verdict={check.verdict}>
      <div className="mc-row">
        <Lozenge tone={TONE[check.verdict]}>{BAG_VERDICT[check.verdict]}</Lozenge>
        <span className="mc-small mc-subtle">
          {check.ingredient.name} · {check.ingredient.itemCode} · {check.ingredient.supplier}
        </span>
      </div>
      <h2 className="mc-h2" id="mc-bag-result" tabIndex={-1}>
        {check.headline}
      </h2>
      {check.verdict !== 'unread' ? (
        <div className="mc-ev">
          <div className="mc-ev__cols">
            <div className="mc-ev__col">
              <h3 className="mc-ev__colhead">Statement on file</h3>
              <p className="mc-ev__ing">{check.ingredient.onFile}</p>
            </div>
            <div className="mc-ev__col">
              <h3 className="mc-ev__colhead">Printed on this bag</h3>
              <p className="mc-ev__ing">
                <Marked text={check.bag.list} words={words} />
              </p>
              {check.bag.containsLine ? (
                <p className="mc-ev__ing">
                  <strong>
                    <Marked text={check.bag.containsLine} words={words} />
                  </strong>
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      {check.added.some((a) => a.containsOnly) ? (
        <p className="mc-p mc-small">
          {check.added.filter((a) => a.containsOnly).map((a) => a.label).join(', ')}: named in the Contains line of the bag, but not in its ingredient list. Ask the supplier which part carries it.
        </p>
      ) : null}
      {check.mayContain.length ? (
        <p className="mc-p mc-small" data-testid="bag-may-contain">
          The bag also says it may contain {check.mayContain.join(', ').toLowerCase()}. That is a cross-contact warning, not an ingredient, so it holds nothing. Weigh it in your precautionary labelling.
        </p>
      ) : null}
      {check.labelGaps.length ? (
        <p className="mc-p mc-small">
          Not news from this bag, but worth fixing: {check.labelGaps.join(', ')} {check.labelGaps.length === 1 ? 'does' : 'do'} not declare an allergen the statement on file already has. See Label check.
        </p>
      ) : null}
      {check.canOpen && check.products.length ? (
        <div className="mc-table-wrap">
          <table className="mc-table">
            <caption className="mc-sr-only">Products that use this ingredient</caption>
            <thead>
              <tr>
                <th scope="col">Product that uses it</th>
                <th scope="col">Printed Contains line</th>
                <th scope="col">Missing from the label</th>
                <th scope="col">Print jobs waiting</th>
              </tr>
            </thead>
            <tbody>
              {check.products.map((p) => (
                <tr key={p.productId}>
                  <th scope="row">{p.product}</th>
                  <td className="mc-mono mc-small">{p.containsLine || '(none)'}</td>
                  <td>{p.newAllergens.length ? p.newAllergens.join(', ') : check.vague.length ? 'Unknown until the supplier answers' : 'Nothing'}</td>
                  <td>{p.printJobs.map((j) => j.issueKey).join(', ') || 'None'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {check.canOpen && !sent ? (
        <div className="mc-row">
          <button type="button" className="mc-btn mc-btn--primary" onClick={() => void open()} disabled={busy} data-testid="bag-open">
            Open a supplier change{jobs.length ? ` and hold ${jobs.length} print job${jobs.length === 1 ? '' : 's'}` : ''}
          </button>
          <span className="mc-small mc-subtle">Set this delivery aside. The label&apos;s owner is asked, with the words from the bag as evidence.</span>
        </div>
      ) : null}
      <div aria-live="polite">
        {err ? (
          <p className="mc-small mc-warning-text" role="alert">
            {err}
          </p>
        ) : null}
        {sent ? (
          <Banner tone="success" title={sent.duplicate ? 'Already open' : 'Supplier change opened'}>
            <p className="mc-p" data-testid="bag-sent">
              <JiraLink href={sent.url}>{sent.requestKey}</JiraLink> {sent.duplicate ? 'already asks about this label, so nothing is held twice.' : 'is being checked. Each label that misses the allergen is held and its owner is asked.'}{' '}
              {nav ? (
                <button type="button" className="mc-link" onClick={() => nav('/holds')}>
                  See labels on hold
                </button>
              ) : null}
            </p>
          </Banner>
        ) : null}
      </div>
      <p className="mc-small mc-muted">{check.note}</p>
    </section>
  );
}

export function GoodsInPage({ nav }: { nav?: Nav }) {
  const r = useResource<GoodsInView>(() => api.getGoodsIn(), []);
  const [ingredientId, setIngredientId] = useState('');
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [lot, setLot] = useState('');
  const [photo, setPhoto] = useState('');
  const [status, setStatus] = useState('');
  const [err, setErr] = useState('');
  const [pick, setPick] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ id: string; check: BagCheck } | null>(null);
  const file = useRef<HTMLInputElement | null>(null);
  const items = r.data?.ingredients ?? [];
  const asSite = items.map((i) => ({ id: i.id, name: i.name, itemCode: i.itemCode, supplierId: '', supplierName: i.supplier, labelText: i.onFile, statement: '' }));

  const fill = (t: string, all = t) => {
    setText(t);
    setLot(lotIn(all));
    const hit = codesIn(all, asSite);
    setIngredientId(hit.length === 1 ? hit[0]!.id : '');
    setRes(null);
    setPick(null);
    setErr('');
  };

  const onPhoto = async (f: File | undefined) => {
    if (!f) return;
    if (photo) URL.revokeObjectURL(photo);
    setPhoto(URL.createObjectURL(f));
    setErr('');
    setRes(null);
    setText('');
    setStatus('Opening the photo');
    try {
      const { canvasFromFile, readPanelImage } = await import('../scan/pipeline');
      const { ocr, reading } = await readPanelImage(await canvasFromFile(f), null, 'photo', (s, p) => setStatus(`${s} ${Math.round(p * 100)}%`));
      if (!reading.gate.ok) {
        setErr(`${reading.gate.reason ?? 'The label could not be read.'} Take the photo again, closer and in better light, or type the list below.`);
        return;
      }
      const end = (s: string) => `${s.replace(/[.\s]+$/, '')}.`;
      const code = codesIn(ocr.text, asSite);
      fill(
        [...(code.length === 1 ? [`ITEM ${code[0]!.itemCode}`] : []), end(`INGREDIENTS: ${reading.ingredients}`), ...(reading.containsLine ? [end(reading.containsLine)] : []), ...(reading.precautionary ? [end(reading.precautionary)] : [])].join('\n'),
        ocr.text,
      );
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setStatus('');
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setPick(null);
    try {
      const out = await api.checkDeliveredBag({ ingredientId: ingredientId || undefined, text, printedName: name.trim() || undefined, lot: lot.trim() || undefined });
      if ('pick' in out) {
        setPick(out.pick);
        setRes(null);
      } else {
        setRes(out);
        r.reload();
        window.setTimeout(() => document.getElementById('mc-bag-result')?.focus(), 0);
      }
    } catch (x) {
      setRes(null);
      setErr(errorText(x));
    } finally {
      setBusy(false);
    }
  };

  if (r.error) return <ErrorState error={r.error} onRetry={r.reload} />;
  if (!r.data) return <Spinner />;
  if (!items.length)
    return (
      <div className="mc-empty" data-testid="goods-in-empty">
        <h1 className="mc-h2">Goods in</h1>
        <p className="mc-p mc-subtle">There are no ingredients on file to compare a delivery with. Build the demo or import your ingredients first.</p>
        {nav ? (
          <button type="button" className="mc-btn" onClick={() => nav('/import')}>
            Import ingredients
          </button>
        ) : null}
      </div>
    );
  const choices = pick?.length ? items.filter((i) => pick.includes(i.id)) : items;
  const seen = items.filter((i) => i.last).length;
  return (
    <div className="mc-stack mc-stack--xl" data-testid="goods-in">
      <div className="mc-stack">
        <h1 className="mc-h1">Goods in</h1>
        <p className="mc-lead">Suppliers do not always send a notice. Photograph the label on a delivered bag and compare it with the statement on file before it goes into production.</p>
      </div>
      <form className="mc-card mc-stack" onSubmit={submit} aria-label="Check a delivered bag">
        <div className="mc-row">
          <button type="button" className="mc-btn mc-btn--primary" onClick={() => file.current?.click()} disabled={!!status}>
            Photograph the bag
          </button>
          <input
            ref={file}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            data-testid="bag-photo"
            aria-label="Photo of the label on the bag"
            onChange={(e) => {
              void onPhoto(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {items.some((i) => i.id === 'ing-seasoning44') ? (
            <button type="button" className="mc-btn mc-btn--subtle" onClick={() => fill(SAMPLE)}>
              Use a sample bag
            </button>
          ) : null}
          <span className="mc-small mc-subtle">The photo is read on this device and is not uploaded.</span>
        </div>
        <p className="mc-small" role="status" aria-live="polite">
          {status}
        </p>
        <div className={photo ? 'mc-bag mc-bag--photo' : 'mc-bag'}>
          {photo ? <img className="mc-bag__img" src={photo} alt="The label you photographed, to compare with the text read from it" /> : null}
          <div className="mc-field">
            <label className="mc-label" htmlFor="mc-bag-text">
              {photo && text ? 'What was read. Compare it with the bag and correct it' : 'Or type what the bag says'}
            </label>
            <textarea id="mc-bag-text" className="mc-textarea" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="INGREDIENTS: … CONTAINS: …" required />
          </div>
        </div>
        <div className="mc-row">
          <div className="mc-field">
            <label className="mc-label" htmlFor="mc-bag-ing">
              Ingredient
            </label>
            <select id="mc-bag-ing" className="mc-select" value={ingredientId} onChange={(e) => setIngredientId(e.target.value)} aria-describedby={pick ? 'mc-bag-pick' : undefined}>
              <option value="">Find it by the item code on the bag</option>
              {choices.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.itemCode} {i.name} ({i.supplier})
                </option>
              ))}
            </select>
          </div>
          <div className="mc-field">
            <label className="mc-label" htmlFor="mc-bag-lot">
              Lot (optional)
            </label>
            <input id="mc-bag-lot" className="mc-input" value={lot} maxLength={60} onChange={(e) => setLot(e.target.value)} />
          </div>
          <div className="mc-field">
            <label className="mc-label" htmlFor="mc-bag-name">
              Name on the bag, if it changed (optional)
            </label>
            <input id="mc-bag-name" className="mc-input" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
          </div>
        </div>
        {pick ? (
          <p className="mc-small mc-warning-text" role="alert" id="mc-bag-pick">
            {pick.length ? 'More than one ingredient on file has the code on this bag.' : 'No item code on file was found in this text.'} Choose the ingredient above.
          </p>
        ) : null}
        {err ? (
          <p className="mc-small mc-warning-text" role="alert">
            {err}
          </p>
        ) : null}
        <div className="mc-row">
          <button type="submit" className="mc-btn mc-btn--primary" disabled={busy || !!status || !text.trim()} data-testid="bag-check">
            Compare with the statement on file
          </button>
        </div>
      </form>
      {res ? <Result key={res.id} id={res.id} check={res.check} nav={nav} onOpened={r.reload} /> : null}
      {r.data.recent.length ? (
        <section className="mc-stack" aria-labelledby="mc-bag-recent">
          <h2 className="mc-h2" id="mc-bag-recent">
            Last deliveries checked
          </h2>
          <div className="mc-table-wrap">
            <table className="mc-table" aria-labelledby="mc-bag-recent">
              <thead>
                <tr>
                  <th scope="col">Ingredient</th>
                  <th scope="col">Lot</th>
                  <th scope="col">Result</th>
                  <th scope="col">Checked</th>
                  <th scope="col">Supplier change</th>
                </tr>
              </thead>
              <tbody>
                {r.data.recent.map((g) => (
                  <tr key={g.id} data-testid="bag-recent">
                    <th scope="row">
                      {g.itemCode} {g.ingredient}
                    </th>
                    <td>{g.lot || '-'}</td>
                    <td>
                      <Lozenge tone={TONE[g.verdict as BagVerdict] ?? 'neutral'}>{BAG_VERDICT[g.verdict as BagVerdict] ?? g.verdict}</Lozenge>
                    </td>
                    <td>
                      {formatWhen(g.at)}
                      {g.by ? `, ${g.by}` : ''}
                    </td>
                    <td>{g.request ? <JiraLink href={g.request.url}>{g.request.key}</JiraLink> : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      <p className="mc-p mc-subtle" data-testid="bag-coverage">
        {seen} of {items.length} ingredients have had a bag checked here. The statement register says what a supplier told you; this says what arrived.
      </p>
    </div>
  );
}
