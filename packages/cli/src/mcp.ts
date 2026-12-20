// may-contain-mcp: the allergen rules as a local MCP server on stdio. Every tool is read-only and runs on this
// machine: no network, no files, no account. Add it to an MCP client with the command `npx -y may-contain mcp`.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { CAUTION, MARKETS, allergenMatrix, allergensFor, checkChange, checkIngredients, checkLabelAgainstRecipe, planLine, proposeContainsLine, type MarketCode } from './core.js';

const VERSION = '1.0.0';
const market = z.enum(MARKETS as [MarketCode, ...MarketCode[]]).optional().describe('Market the label is sold in: US (default), EU, UK, CA (Canada) or ANZ (Australia and New Zealand)');
const refined = z.boolean().optional().describe('Count highly refined soybean and peanut oil, which US, EU and UK law exempt. Default false');
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const reply = (fn: () => unknown) => {
  try {
    const out = fn() as Record<string, unknown>;
    return { content: [{ type: 'text' as const, text: JSON.stringify(out, null, 2) }], structuredContent: out };
  } catch (e) {
    return { content: [{ type: 'text' as const, text: (e as Error).message }], isError: true };
  }
};

export function createServer(): McpServer {
  const server = new McpServer(
    { name: 'may-contain', version: VERSION },
    {
      instructions: `Allergen rules for food labels. Each finding names the words that matched, the rule and its published source. Use check_ingredients for any ingredient list or label panel, check_supplier_change when a supplier changes an ingredient, check_label to compare a printed label with today's recipe, propose_contains_line to write the declaration, plan_line_run_order for the order of products on a shared line, and allergen_matrix for a product × allergen table of a whole range. ${CAUTION} Never suggest "may contain" wording as a fix for an allergen that is in the recipe.`,
    },
  );

  server.registerTool(
    'check_ingredients',
    {
      title: 'Check an ingredient list',
      description: 'Find the allergens in an ingredient list, or in a whole printed panel. Hidden names count (whey is milk, tahini is sesame, semolina is wheat). With a Contains line in the text, says which allergens it leaves out. "May contain" wording is reported apart: it is not a declaration. Vague parts such as "spices" are listed as questions for the supplier.',
      inputSchema: { text: z.string().min(2).max(40000).describe('The ingredient list, or everything printed on the panel'), market, declareRefinedOils: refined },
      annotations: { title: 'Check an ingredient list', ...READ },
    },
    async ({ text, market: m, declareRefinedOils }) => reply(() => checkIngredients(text, { market: m, declareRefinedOils })),
  );

  server.registerTool(
    'check_supplier_change',
    {
      title: 'Check a supplier change',
      description: 'A supplier changes an ingredient. Give the ingredient as it was and as it is now, and the printed Contains line of a label that uses it. Returns hold (an allergen is new and the label does not declare it), ask_supplier (a new vague part could hide one) or pass, with the evidence and the Contains line the label would need.',
      inputSchema: {
        before: z.string().min(2).max(40000).describe('The ingredient as it was, with any sub-ingredients'),
        after: z.string().min(2).max(40000).describe('The ingredient as the supplier now describes it'),
        containsLine: z.string().max(2000).optional().describe('The printed Contains line of a label that uses the ingredient'),
        market,
        declareRefinedOils: refined,
      },
      annotations: { title: 'Check a supplier change', ...READ },
    },
    async ({ before, after, containsLine, market: m, declareRefinedOils }) => reply(() => checkChange(before, after, containsLine ?? '', { market: m, declareRefinedOils })),
  );

  server.registerTool(
    'check_label',
    {
      title: "Check a label against today's recipe",
      description: 'Compare a printed label with the recipe it is for: an allergen missing from the Contains line, an allergen only in "may contain" while the recipe has it, a free-from or gluten-free claim the recipe contradicts, and vague ingredients. Status red, amber or green, each finding with its rule and source, and the Contains line the rules propose.',
      inputSchema: {
        recipe: z.string().min(2).max(40000).describe("Today's recipe as an ingredient list"),
        containsLine: z.string().max(2000).optional().describe('The printed Contains line'),
        mayContain: z.string().max(2000).optional().describe('The printed "may contain" sentence'),
        claims: z.string().max(500).optional().describe('Printed claims, such as "Gluten-free, peanut free"'),
        market,
        declareRefinedOils: refined,
      },
      annotations: { title: 'Check a label', ...READ },
    },
    async ({ recipe, containsLine, mayContain, claims, market: m, declareRefinedOils }) => reply(() => checkLabelAgainstRecipe({ recipe, containsLine, mayContain, claims }, { market: m, declareRefinedOils })),
  );

  server.registerTool(
    'propose_contains_line',
    {
      title: 'Write the Contains line',
      description: 'The Contains line the rules would print for a recipe, with tree nuts, fish and shellfish named by kind where the market requires it. For the EU and UK it says how to declare instead, since there the allergens are emphasised in the ingredient list.',
      inputSchema: { recipe: z.string().min(2).max(40000).describe('The recipe as an ingredient list'), market, declareRefinedOils: refined },
      annotations: { title: 'Write the Contains line', ...READ },
    },
    async ({ recipe, market: m, declareRefinedOils }) => reply(() => proposeContainsLine(recipe, { market: m, declareRefinedOils })),
  );

  server.registerTool(
    'plan_line_run_order',
    {
      title: 'Plan a run order with the fewest cleans',
      description: 'For products made one after another on a shared line: the order that needs the fewest full allergen cleans, and what is still on the line at each clean. The minimum is exact (a chain cover found by matching), not a guess.',
      inputSchema: {
        products: z.array(z.object({ name: z.string().min(1).max(200), ingredients: z.string().min(2).max(20000) })).min(2).max(60).describe('The products on the line, each with its ingredient list'),
        market,
      },
      annotations: { title: 'Plan a run order', ...READ },
    },
    async ({ products, market: m }) => reply(() => planLine(products, { market: m })),
  );

  server.registerTool(
    'allergen_matrix',
    {
      title: 'Build an allergen matrix',
      description: 'Product × allergen for a whole range, from each product\'s ingredient list: which allergens each product contains, what to ask the supplier about vague parts, and how many products contain each allergen. A product with no allergen found is not a free-from claim.',
      inputSchema: {
        products: z.array(z.object({ name: z.string().min(1).max(200), ingredients: z.string().min(2).max(20000) })).min(1).max(500).describe('The products, each with its ingredient list'),
        market,
        declareRefinedOils: refined,
      },
      annotations: { title: 'Build an allergen matrix', ...READ },
    },
    async ({ products, market: m, declareRefinedOils }) => reply(() => allergenMatrix(products, { market: m, declareRefinedOils })),
  );

  server.registerTool(
    'list_allergens',
    {
      title: 'List the allergens of a market',
      description: 'The allergens that must be declared in a market, with the name printed on labels there.',
      inputSchema: { market },
      annotations: { title: 'List allergens', ...READ },
    },
    async ({ market: m }) => reply(() => allergensFor({ market: m })),
  );

  server.registerPrompt(
    'review_supplier_change',
    {
      title: 'Review a supplier change notice',
      description: 'Walk through a supplier email or specification change: what changed, which allergens it adds, and what to do with each label.',
      argsSchema: { notice: z.string().describe("The supplier's email or notice"), containsLine: z.string().optional().describe('The Contains line of the label that uses the ingredient') },
    },
    ({ notice, containsLine }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `A supplier sent this notice:\n\n${notice}\n\n1. Quote the supplier's exact words for the ingredient as it was and as it is now. If the notice does not say, ask; do not guess.\n2. Call check_supplier_change with those words${containsLine ? ` and the Contains line "${containsLine}"` : ''}.\n3. Report the verdict, the matched words with each rule and source, and the Contains line the label would need. List any vague part as a question for the supplier.\n4. Never offer "may contain" wording as the fix for an allergen that is now in the ingredient, and never say a product is safe for a person with an allergy.`,
          },
        },
      ],
    }),
  );

  return server;
}

const isMain = process.argv[1] && /(?:^|[\\/])(mcp\.(?:js|ts)|may-contain-mcp|cli\.js|may-contain)$/.test(process.argv[1]);
if (isMain) {
  await createServer().connect(new StdioServerTransport());
}
