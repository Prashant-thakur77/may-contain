// may-contain: the allergen rules on the command line. Run with no arguments for help.
import { readFileSync } from 'node:fs';
import { allergenMatrix, matrixCsv, allergensFor, checkChange, checkIngredients, checkLabelAgainstRecipe, planLine, proposeContainsLine, readProducts, type Finding, type Options } from './core.js';

const HELP = `may-contain: check food allergen declarations with a cited rule table.

Usage
  may-contain check "<ingredient list or whole panel>"     what allergens the words contain
  may-contain change --before "<old>" --after "<new>" [--contains "<Contains line>"]
                                                           does a supplier change need a label change
  may-contain label --recipe "<recipe>" [--contains "..."] [--may "..."] [--claims "..."]
                                                           a printed label against today's recipe
  may-contain propose "<recipe>"                           the Contains line the rules would print
  may-contain plan <products.csv|products.json>            run order with the fewest allergen cleans
  may-contain matrix <products.csv|products.json> [--csv]  product × allergen table for a range
  may-contain allergens                                    the allergens of a market
  may-contain mcp                                          start the MCP server on stdio

Options
  --market US|EU|UK|CA|ANZ   default US
  --refined-oils             count highly refined soybean and peanut oil
  --json                     print JSON
  -                          read the text from stdin, for example: cat label.txt | may-contain check -

Exit codes: 0 fine, 2 something to act on (an allergen missing from a Contains line, a change to hold,
a red label), 1 a usage error. Use it in a script or CI to stop an undeclared allergen.

It reports what the rules find in the words given. It does not say a product is safe for a person.`;

interface Args {
  _: string[];
  [k: string]: string | boolean | string[];
}

function parse(argv: string[]): Args {
  const out: Args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]!;
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split(/=(.*)/s);
      const flag = ['json', 'csv', 'refined-oils', 'help'].includes(k!);
      out[k!] = v !== undefined ? v : flag ? true : (argv[++i] ?? '');
    } else if (a === '-h') out.help = true;
    else out._.push(a);
  }
  return out;
}

const stdin = (): string => readFileSync(0, 'utf8');
const val = (x: string | boolean | string[] | undefined): string => (typeof x === 'string' ? (x === '-' ? stdin() : x) : '');
const bold = (s: string) => (process.stdout.isTTY ? `\x1b[1m${s}\x1b[0m` : s);
const red = (s: string) => (process.stdout.isTTY ? `\x1b[31m${s}\x1b[0m` : s);
const yellow = (s: string) => (process.stdout.isTTY ? `\x1b[33m${s}\x1b[0m` : s);

function showFindings(fs: Finding[]): string[] {
  const w = Math.max(0, ...fs.map((f) => f.allergen.length)) + 2;
  return fs.map((f) => `  ${f.allergen.padEnd(w)}"${f.matched}"  rule ${f.rule} (${f.source})${f.note ? `\n  ${' '.repeat(w)}${f.note}` : ''}`);
}

export function run(argv: string[], print: (s: string) => void = (s) => process.stdout.write(`${s}\n`)): number {
  const a = parse(argv);
  const cmd = a._[0];
  if (!cmd || a.help || cmd === 'help') {
    print(HELP);
    return cmd || a.help ? 0 : 1;
  }
  const o: Options = { market: (val(a.market) || 'US').toUpperCase() as Options['market'], declareRefinedOils: !!a['refined-oils'] };
  const json = !!a.json;
  const rest = a._.slice(1).join(' ');
  const text = rest === '-' ? stdin() : rest;
  switch (cmd) {
    case 'check': {
      const r = checkIngredients(text || val(a.text), o);
      if (json) print(JSON.stringify(r, null, 2));
      else {
        print(`${bold('Allergens')} (${r.market}): ${r.allergens.join(', ') || 'none found'}`);
        if (r.findings.length) print(showFindings(r.findings).join('\n'));
        if (r.containsLine) print(`${bold('Contains line')}: ${r.containsLine.printed}\n  ${r.containsLine.missing.length ? red(`Not declared: ${r.containsLine.missing.join(', ')}`) : 'Declares every allergen in the list.'}`);
        if (r.mayContain) print(`${bold('May contain')}: ${r.mayContain.names.join(', ') || '-'} (a precaution, not a declaration)`);
        for (const v of r.vague) print(`${bold('Ask the supplier')}: "${v.words}" could hide an allergen`);
        for (const n of r.notCounted) print(`Not counted: ${n.matched} (${n.allergen}). ${n.why}`);
      }
      return r.containsLine?.missing.length ? 2 : 0;
    }
    case 'change': {
      const r = checkChange(val(a.before), val(a.after), val(a.contains), o);
      if (json) print(JSON.stringify(r, null, 2));
      else {
        print(`${r.verdict === 'hold' ? red(bold('HOLD')) : r.verdict === 'ask_supplier' ? bold('ASK THE SUPPLIER') : bold('PASS')}: ${r.summary}`);
        for (const x of r.added) print(showFindings(x.findings).join('\n'));
        if (r.removed.length) print(`No longer in it: ${r.removed.join(', ')}`);
        if (r.proposedContainsLine) print(`${bold('Contains line after the change')}: ${r.proposedContainsLine}`);
      }
      return r.verdict === 'pass' ? 0 : 2;
    }
    case 'label': {
      const r = checkLabelAgainstRecipe({ recipe: val(a.recipe) || text, containsLine: val(a.contains), mayContain: val(a.may), claims: val(a.claims) }, o);
      if (json) print(JSON.stringify(r, null, 2));
      else {
        print(`${bold(r.status.toUpperCase())}: recipe has ${r.recipeAllergens.join(', ') || 'no allergen'}; the label declares ${r.declared.join(', ') || 'nothing'}`);
        for (const f of r.findings) print(`  [${f.severity}] ${f.message}${f.matched.length ? ` ("${f.matched.join('", "')}")` : ''}\n         rule ${f.rule} (${f.source})`);
        if (r.status !== 'green' && r.proposedContainsLine) print(`${bold('Proposed Contains line')}: ${r.proposedContainsLine}`);
      }
      return r.status === 'red' ? 2 : 0;
    }
    case 'propose': {
      const recipe = text || val(a.recipe);
      const r = proposeContainsLine(recipe, o);
      print(json ? JSON.stringify(r, null, 2) : r.line);
      if (!json && r.allergens.length && !/^contains/i.test(r.line)) {
        const words = checkIngredients(recipe, o).findings.map((f) => `${f.matched} (${f.allergen})`);
        print(`Emphasise: ${[...new Set(words)].join(', ')}`);
      }
      return 0;
    }
    case 'matrix': {
      const file = a._[1];
      if (!file) throw new Error('Give a CSV or JSON file with a name and an ingredients column.');
      const r = allergenMatrix(readProducts(file === '-' ? stdin() : readFileSync(file, 'utf8')), o);
      if (json) print(JSON.stringify(r, null, 2));
      else if (a.csv) print(matrixCsv(r));
      else {
        const w = Math.min(36, Math.max(...r.rows.map((x) => x.product.length)));
        for (const x of r.rows) print(`${x.product.padEnd(w)}  ${x.contains.join(', ') || '-'}${x.askTheSupplier.length ? `  ${yellow('ask the supplier')}: ${x.askTheSupplier.join(', ')}` : ''}`);
        const used = r.allergens.filter((n) => r.counts[n]);
        print(`${bold(`${r.rows.length} product${r.rows.length === 1 ? '' : 's'}`)}: ${used.map((n) => `${n} ${r.counts[n]}`).join(', ') || 'no allergen found'}.`);
        print('A dash means no allergen was found in the words. It is not a free-from claim.');
      }
      return 0;
    }
    case 'plan': {
      const file = a._[1];
      if (!file) throw new Error('Give a CSV or JSON file with a name and an ingredients column.');
      const r = planLine(readProducts(file === '-' ? stdin() : readFileSync(file, 'utf8')), o);
      if (json) print(JSON.stringify(r, null, 2));
      else {
        print(`${bold(`${r.fewestCleans} full clean${r.fewestCleans === 1 ? '' : 's'}`)} in this order (${r.cleansInGivenOrder} in the order given):`);
        r.runOrder.forEach((s, i) => print(`${String(i + 1).padStart(3)}. ${s.cleanFirst ? `${red('CLEAN')} (still on the line: ${s.stillOnTheLine.join(', ')}), then ` : ''}${s.product}`));
        print(r.note);
      }
      return 0;
    }
    case 'allergens': {
      const r = allergensFor(o);
      print(json ? JSON.stringify(r, null, 2) : r.allergens.map((x) => `${x.id.padEnd(12)} ${x.name}`).join('\n'));
      return 0;
    }
    default:
      throw new Error(`Unknown command "${cmd}". Run may-contain --help.`);
  }
}

const isMain = process.argv[1] && /(?:^|[\\/])(cli\.(?:js|ts)|may-contain)$/.test(process.argv[1]);
if (isMain) {
  if (process.argv[2] === 'mcp') {
    await import('./mcp.js');
  } else {
    try {
      process.exitCode = run(process.argv.slice(2));
    } catch (e) {
      process.stderr.write(`may-contain: ${(e as Error).message}\n`);
      process.exitCode = 1;
    }
  }
}
