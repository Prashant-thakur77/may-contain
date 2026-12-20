import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { run } from '../src/cli.js';
import { createServer } from '../src/mcp.js';

const cli = (...args: string[]) => {
  const out: string[] = [];
  const code = run(args, (s) => out.push(s));
  return { code, out: out.join('\n') };
};

describe('command line', () => {
  it('exits 2 when a Contains line leaves an allergen out, 0 when it does not', () => {
    expect(cli('check', 'flour, peanuts. Contains: wheat.').code).toBe(2);
    expect(cli('check', 'flour, peanuts. Contains: wheat, peanuts.').code).toBe(0);
  });

  it('holds a change and prints JSON', () => {
    const r = cli('change', '--before', 'soy nuts', '--after', 'peanuts', '--contains', 'Contains: soy', '--json');
    expect(r.code).toBe(2);
    expect(JSON.parse(r.out).verdict).toBe('hold');
  });

  it('names the words to emphasise in the EU, and prints a Contains line in the US', () => {
    const eu = cli('propose', '--market', 'EU', 'wheat flour, butter, hazelnuts');
    expect(eu.out).toMatch(/Emphasise: .*butter \(Milk\)/);
    expect(cli('propose', 'wheat flour, butter').out).not.toMatch(/Emphasise/);
  });

  it('prints help and refuses an unknown command', () => {
    expect(cli('--help').out).toMatch(/Usage/);
    expect(() => cli('bake')).toThrow(/Unknown command/);
  });
});

describe('MCP server', () => {
  it('lists read-only tools and answers a call with structured content', async () => {
    const server = createServer();
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test', version: '1' });
    await Promise.all([server.connect(a), client.connect(b)]);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['allergen_matrix', 'check_ingredients', 'check_label', 'check_supplier_change', 'list_allergens', 'plan_line_run_order', 'propose_contains_line']);
    expect(tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true);
    const r: any = await client.callTool({ name: 'check_supplier_change', arguments: { before: 'roasted soy nuts', after: 'roasted peanuts', containsLine: 'Contains: soy' } });
    expect(r.structuredContent.verdict).toBe('hold');
    const bad: any = await client.callTool({ name: 'check_ingredients', arguments: { text: 'milk', market: 'US' } });
    expect(bad.isError).toBeFalsy();
    const prompts = await client.listPrompts();
    expect(prompts.prompts.map((p) => p.name)).toEqual(['review_supplier_change']);
    await client.close();
  });
});
