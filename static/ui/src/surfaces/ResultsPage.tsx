// Results: renders only numbers that come from getResults() / rerunOnSite(). Nothing numeric is typed here.
import { useState } from 'react';
import type { ResultsView, ScoreMetrics, SiteScoreView, SwapMetrics } from '@shared/types';
import * as api from '../api';
import { allergenName, pct, titleCase } from '../lib/format';
import { Bars } from '../components/Bars';
import { Banner, ErrorState, Spinner, errorText, useResource } from '../components/ui';

const SYSTEM_NAMES: Record<string, string> = {
  keyword_baseline: 'Keyword list',
  may_contain_rules: 'Frozen rules',
  may_contain_rules_declare_refined_oils: 'Frozen + refined oils',
  may_contain_rules_v2: 'Tables in this app',
  may_contain_rules_v2_declare_refined_oils: 'In this app + refined oils',
};
const systemName = (k: string) => SYSTEM_NAMES[k] ?? titleCase(k);
const isOurs = (k: string) => k.startsWith('may_contain');

function isScore(x: unknown): x is ScoreMetrics {
  return Boolean(x && typeof x === 'object' && 'recall' in (x as object) && 'declared' in (x as object));
}

export function MetricTable({ systems, caption }: { systems: [string, ScoreMetrics][]; caption: string }) {
  const rows: { label: string; get: (m: ScoreMetrics) => string }[] = [
    { label: 'Labels', get: (m) => String(m.products) },
    { label: 'Declared allergens', get: (m) => String(m.declared) },
    { label: 'Found', get: (m) => `${m.found} (${pct(m.recall)})` },
    { label: 'Missed', get: (m) => String(m.missed) },
    { label: 'Hidden-name allergens found', get: (m) => `${m.hard_found} of ${m.hard_declared}` },
    { label: 'Flags not on the printed Contains line', get: (m) => String(m.extra_flags) },
    { label: '…per 100 labels', get: (m) => String(m.extra_per_100) },
  ];
  return (
    <div className="mc-table-wrap">
      <table className="mc-table" data-testid="metric-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Measure</th>
            {systems.map(([k]) => (
              <th key={k} scope="col" className="mc-num">
                {systemName(k)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">
                {r.label}
              </th>
              {systems.map(([k, m]) => (
                <td key={k} className="mc-num">
                  {r.get(m)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function scoreSystems(file: Record<string, unknown> | undefined): [string, ScoreMetrics][] {
  if (!file) return [];
  return Object.entries(file).filter((e): e is [string, ScoreMetrics] => isScore(e[1]));
}

function Tiles({ systems }: { systems: [string, ScoreMetrics][] }) {
  const kw = systems.find(([k]) => k === 'keyword_baseline')?.[1];
  const mc = systems.find(([k]) => k === 'may_contain_rules')?.[1];
  if (!mc) return null;
  return (
    <div className="mc-metrics" data-testid="tiles">
      <div className="mc-metric">
        <span className="mc-metric__value">{mc.products}</span>
        <span className="mc-metric__label">real labels in the test half, with {mc.declared} declared allergens</span>
      </div>
      <div className="mc-metric">
        <span className="mc-metric__value">{pct(mc.recall)}</span>
        <span className="mc-metric__label">of declared allergens found{kw ? ` (keyword list: ${pct(kw.recall)})` : ''}</span>
      </div>
      <div className="mc-metric">
        <span className="mc-metric__value">
          {mc.hard_found} of {mc.hard_declared}
        </span>
        <span className="mc-metric__label">
          allergens the keyword list missed, found by the rules{kw ? ` (keyword list: ${kw.hard_found}, by definition)` : ''}
        </span>
      </div>
      <div className="mc-metric">
        <span className="mc-metric__value">{mc.extra_per_100}</span>
        <span className="mc-metric__label">extra flags per 100 labels{kw ? ` (keyword list: ${kw.extra_per_100})` : ''}</span>
      </div>
    </div>
  );
}

function NegativeResult({ systems }: { systems: [string, ScoreMetrics][] }) {
  const mc = systems.find(([k]) => k === 'may_contain_rules')?.[1];
  const ro = systems.find(([k]) => k === 'may_contain_rules_declare_refined_oils')?.[1];
  if (!mc || !ro) return null;
  const soy = mc.missed_by_allergen.soy;
  const topExtra = ro.extra_per_100;
  return (
    <section className="mc-box mc-stack" aria-labelledby="mc-neg-h" data-testid="negative-result">
      <h2 id="mc-neg-h" className="mc-h3">
        The trade-off we publish
      </h2>
      <p className="mc-p">
        {soy !== undefined ? (
          <>
            {soy} of the {mc.missed} misses are soy. Makers often print “Contains soy” for highly refined soybean oil, even though US law exempts refined oils,
            so the rules do not flag it by default.{' '}
          </>
        ) : null}
        With the company setting “Declare refined oils” on, recall rises from {pct(mc.recall)} to {pct(ro.recall)} and misses fall from {mc.missed} to {ro.missed}, but
        flags not on the printed Contains line rise from {mc.extra_per_100} to {topExtra} per 100 labels. Each company picks; both numbers stay on this page.
      </p>
      <Bars
        title="Extra flags per 100 labels"
        max={Math.max(...systems.map(([, m]) => m.extra_per_100))}
        bars={systems.map(([k, m]) => ({ label: systemName(k), value: m.extra_per_100, display: String(m.extra_per_100), ours: isOurs(k) }))}
      />
    </section>
  );
}

function SwapSection({ files }: { files: ResultsView['files'] }) {
  const seeds: [string, Record<string, SwapMetrics>][] = (
    [
      ['7', files.swap_seed7],
      ['11', files.swap_seed11],
      ['23', files.swap_seed23],
    ] as [string, Record<string, SwapMetrics> | undefined][]
  ).filter((x): x is [string, Record<string, SwapMetrics>] => Boolean(x[1]));
  if (!seeds.length) return null;
  const systems = Object.keys(seeds[0][1]);
  return (
    <section className="mc-stack mc-stack--lg" aria-labelledby="mc-swap-h">
      <div className="mc-stack">
        <h2 id="mc-swap-h" className="mc-h2">
          Supplier-change swap test
        </h2>
        <p className="mc-p mc-subtle">
          One ingredient of a real label is replaced by a seasoning blend made from another real label that declares an allergen the first one lacks. A system
          catches the change only if it reports the new allergen as new.
        </p>
      </div>
      <div className="mc-table-wrap">
        <table className="mc-table" data-testid="swap-table">
          <caption>Swap test across {seeds.length} seeds</caption>
          <thead>
            <tr>
              <th scope="col">Seed</th>
              <th scope="col">System</th>
              <th scope="col" className="mc-num">
                Changes
              </th>
              <th scope="col" className="mc-num">
                New allergen caught
              </th>
              <th scope="col" className="mc-num">
                Hidden-name changes caught
              </th>
              <th scope="col" className="mc-num">
                Other allergens wrongly reported
              </th>
            </tr>
          </thead>
          <tbody>
            {seeds.flatMap(([seed, file]) =>
              systems.map((k, i) => {
                const m = file[k];
                if (!m) return null;
                return (
                  <tr key={`${seed}-${k}`}>
                    {i === 0 ? (
                      <th scope="rowgroup" rowSpan={systems.length}>
                        {seed}
                      </th>
                    ) : null}
                    <td>{systemName(k)}</td>
                    <td className="mc-num">{m.trials}</td>
                    <td className="mc-num">
                      {m.caught} ({pct(m.catch_rate)})
                    </td>
                    <td className="mc-num">
                      {m.hard_caught} of {m.hard_trials}
                    </td>
                    <td className="mc-num">{m.other_allergens_reported}</td>
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
      </div>
      <div className="mc-grid-2">
        {seeds.map(([seed, file]) => (
          <div key={seed} className="mc-stack">
            <h3 className="mc-h4">Seed {seed}: new allergen caught</h3>
            <Bars
              title={`Seed ${seed}: new allergen caught`}
              max={1}
              bars={systems.filter((k) => file[k]).map((k) => ({ label: systemName(k), value: file[k].catch_rate, display: pct(file[k].catch_rate), ours: isOurs(k) }))}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

function MissesByAllergen({ m, title }: { m: ScoreMetrics; title: string }) {
  const entries = Object.entries(m.missed_by_allergen).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return null;
  return (
    <div className="mc-stack">
      <h3 className="mc-h4">{title}</h3>
      <Bars
        title={title}
        max={Math.max(...entries.map(([, v]) => v))}
        bars={entries.map(([k, v]) => ({ label: allergenName(k), value: v, display: String(v), ours: true }))}
      />
    </div>
  );
}

/** Any other results file: numbers in a table, whatever its shape. */
interface EvalCardData {
  title: string;
  lede?: string;
  tables: { caption: string; columns: string[]; rows: string[][] }[];
  notes?: string[];
  source?: string;
}

function isCard(v: unknown): v is EvalCardData {
  return !!v && typeof v === 'object' && Array.isArray((v as EvalCardData).tables) && typeof (v as EvalCardData).title === 'string';
}

function EvalCard({ name, data }: { name: string; data: EvalCardData }) {
  return (
    <section className="mc-stack mc-stack--lg" aria-labelledby={`mc-eval-${name}`} data-testid={`file-${name}`}>
      <div className="mc-stack">
        <h2 id={`mc-eval-${name}`} className="mc-h2">
          {data.title}
        </h2>
        {data.lede ? <p className="mc-p mc-muted">{data.lede}</p> : null}
      </div>
      {data.tables.map((t) => (
        <div className="mc-table-wrap" key={t.caption}>
          <table className="mc-table">
            <caption>{t.caption}</caption>
            <thead>
              <tr>
                {t.columns.map((c, i) => (
                  <th key={c} scope="col" className={i ? 'mc-num' : undefined}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.rows.map((r) => (
                <tr key={r.join('|')}>
                  {r.map((cell, i) =>
                    i === 0 ? (
                      <th key={i} scope="row">
                        {cell}
                      </th>
                    ) : (
                      <td key={i} className="mc-num">
                        {cell}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {data.notes?.length ? (
        <ul className="mc-stack mc-small" style={{ margin: 0, paddingLeft: 18 }}>
          {data.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
      {data.source ? <p className="mc-p mc-small mc-muted mc-mono">{data.source}</p> : null}
    </section>
  );
}

function GenericFile({ name, data }: { name: string; data: unknown }) {
  const rows: [string, string][] = [];
  const walk = (prefix: string, v: unknown, depth: number) => {
    if (v === null || v === undefined) return;
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') rows.push([prefix, String(v)]);
    else if (Array.isArray(v)) rows.push([prefix, `${v.length} items`]);
    else if (typeof v === 'object' && depth < 3) for (const [k, x] of Object.entries(v as object)) walk(prefix ? `${prefix} · ${titleCase(k)}` : titleCase(k), x, depth + 1);
  };
  walk('', data, 0);
  if (!rows.length) return null;
  return (
    <section className="mc-stack" aria-labelledby={`mc-gen-${name}`} data-testid={`file-${name}`}>
      <h2 id={`mc-gen-${name}`} className="mc-h3">
        {titleCase(name)}
      </h2>
      <div className="mc-table-wrap">
        <table className="mc-table">
          <tbody>
            {rows.slice(0, 60).map(([k, v]) => (
              <tr key={k}>
                <th scope="row">
                  {k}
                </th>
                <td className="mc-num">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Rerun() {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<SiteScoreView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="mc-box mc-stack mc-stack--lg" aria-labelledby="mc-rerun-h">
      <div className="mc-row mc-row--between">
        <div className="mc-stack">
          <h2 id="mc-rerun-h" className="mc-h3">
            Re-run on this site
          </h2>
          <p className="mc-p mc-subtle">Scores the rules against this site&apos;s own label versions, using each label&apos;s printed Contains line as the answer key.</p>
        </div>
        <button
          type="button"
          className="mc-btn mc-btn--primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              setRes(await api.rerunOnSite());
            } catch (e) {
              setErr(errorText(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Scoring…' : res ? 'Run again' : 'Re-run on this site'}
        </button>
      </div>
      {err ? <Banner tone="danger" role="alert" title="Could not score">{err}</Banner> : null}
      <div aria-live="polite">
        {res ? (
          <div className="mc-stack" data-testid="rerun-result">
            <MetricTable
              caption={`This site${res.labels !== undefined ? `: ${res.labels} label versions` : ''}${res.skipped ? `, ${res.skipped} skipped (no Contains line)` : ''}`}
              systems={[
                ['keyword_baseline', res.keyword_baseline],
                ['may_contain_rules', res.may_contain_rules],
              ]}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function ResultsPage() {
  const r = useResource(() => api.getResults());
  if (r.error && !r.data) return <ErrorState error={r.error} onRetry={r.reload} />;
  if (!r.data) return <Spinner />;
  const { files, rulesVersion, legacySha1, generatedAt } = r.data;
  const test = scoreSystems(files.results_test);
  const dev = scoreSystems(files.results_dev);
  const v2 = scoreSystems(files.results_v2_dev);
  const v2test = scoreSystems(files.results_v2_test);
  const mc = test.find(([k]) => k === 'may_contain_rules')?.[1];
  const ro = test.find(([k]) => k === 'may_contain_rules_declare_refined_oils')?.[1];
  const optional: [string, unknown][] = (['llm_baseline', 'extraction', 'replay', 'packet', 'soak', 'ablation'] as const)
    .map((k) => [k, files[k]] as [string, unknown])
    .filter(([, v]) => v !== undefined && v !== null);

  return (
    <div className="mc-stack mc-stack--xl" data-testid="results-page">
      <div className="mc-page-head" style={{ marginBottom: 0 }}>
        <div className="mc-stack">
          <h1 className="mc-h1">Results</h1>
          <p className="mc-lead">
            Real US branded food labels from USDA FoodData Central (public domain). Each label prints its own Contains line, which is the answer key. The rules
            were tuned on one half, frozen, and run once on the other.
          </p>
        </div>
        <p className="mc-p mc-small mc-muted">
          Frozen rules <span className="mc-mono">{legacySha1.slice(0, 8)}</span> · current rules <span className="mc-mono">{rulesVersion}</span>
          {generatedAt ? ` · ${generatedAt}` : ''}
        </p>
      </div>

      <Tiles systems={test} />

      <section className="mc-stack mc-stack--lg" aria-labelledby="mc-test-h">
        <h2 id="mc-test-h" className="mc-h2">
          Real labels: the test half
        </h2>
        <MetricTable systems={test} caption="Test half, frozen rules, run once" />
        <div className="mc-grid-2">
          <div className="mc-stack">
            <h3 className="mc-h4">Declared allergens found</h3>
            <Bars title="Declared allergens found" max={1} bars={test.map(([k, m]) => ({ label: systemName(k), value: m.recall, display: pct(m.recall), ours: isOurs(k) }))} />
          </div>
          <div className="mc-stack">
            <h3 className="mc-h4">Hidden-name allergens found</h3>
            <Bars
              title="Hidden-name allergens found"
              max={Math.max(1, ...test.map(([, m]) => m.hard_declared))}
              bars={test.map(([k, m]) => ({ label: systemName(k), value: m.hard_found, display: `${m.hard_found} / ${m.hard_declared}`, ours: isOurs(k) }))}
            />
          </div>
        </div>
        <div className="mc-grid-2">
          {mc ? <MissesByAllergen m={mc} title="Misses by allergen: frozen rules" /> : null}
          {ro ? <MissesByAllergen m={ro} title="Misses by allergen: with refined oils declared" /> : null}
        </div>
      </section>

      {v2test.length ? (
        <section className="mc-stack" aria-labelledby="mc-v2t-h" data-testid="v2-test">
          <h2 id="mc-v2t-h" className="mc-h2">
            The tables this app runs, on the same test half
          </h2>
          <p className="mc-p mc-subtle">
            The app uses a later version of the rule tables, improved on the dev half. They were then run on the test half once. The frozen rules above stay the
            headline.
          </p>
          <MetricTable systems={[...test.filter(([k]) => k === 'may_contain_rules'), ...v2test]} caption="Test half: frozen rules and the tables in this app" />
        </section>
      ) : null}

      <NegativeResult systems={test} />

      <SwapSection files={files} />

      {dev.length ? (
        <section className="mc-stack" aria-labelledby="mc-dev-h">
          <h2 id="mc-dev-h" className="mc-h3">
            The dev half (used for tuning)
          </h2>
          <MetricTable systems={dev} caption="Dev half" />
        </section>
      ) : null}
      {v2.length ? (
        <section className="mc-stack" aria-labelledby="mc-v2-h">
          <h2 id="mc-v2-h" className="mc-h3">
            The tables in this app, on the dev half
          </h2>
          <MetricTable systems={v2} caption="Tables in this app, dev half" />
        </section>
      ) : null}

      {optional.map(([k, v]) => (isCard(v) ? <EvalCard key={k} name={k} data={v} /> : <GenericFile key={k} name={k} data={v} />))}

      <Rerun />

      <p className="mc-p mc-small mc-muted">
        Scripts: <span className="mc-mono">eval/score.py</span>, <span className="mc-mono">eval/swap.py</span>, <span className="mc-mono">eval/build_set.py</span>. The
        results files are committed next to them, and this page reads them as they are.
      </p>
    </div>
  );
}
