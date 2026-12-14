// Stand-in for @forge/llm outside the Forge runtime. The evals never call the model.
export async function chat(): Promise<never> {
  throw new Error('no model in evals');
}
