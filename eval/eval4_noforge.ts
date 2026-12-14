// Lets src/llm/extract.ts load outside Forge (for patternExtract): @forge/llm looks up the Forge runtime when
// it is imported. This empty stand-in is never used to call a model; the eval makes no network calls.
(globalThis as any).__forge_runtime__ ??= { tracing: {} };
export {};
