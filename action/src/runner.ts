import type { PRConfig, PRModel, PRPrompt } from "./config";
import { modelsForPrompt, resolvePromptText } from "./config";
import { providerFor, type LLMProvider } from "./provider";
import { runAssertions, assertionsPass } from "./assertions";
import { diffOutput, verdictFor, type RunVerdict } from "./diff";
import type { BaselineStore } from "./baselines";

export interface PromptRunResult {
  promptId: string;
  model: string;
  output: string;
  verdict: RunVerdict;
  similarity: number;
  threshold: number;
  failures: { type: string; value: string; severity: string; observed: string }[];
  diffUnified: string[];
  costMicros: number;
  error?: string;
}

const PRICE_TABLE: Record<string, [number, number]> = {
  "gpt-4o": [2.5, 10],
  "gpt-4o-mini": [0.15, 0.6],
  "gpt-4.1": [2, 8],
  "gpt-4.1-mini": [0.4, 1.6],
  "gpt-4.1-nano": [0.1, 0.4],
  "o4-mini": [1.1, 4.4],
};

function costMicros(model: PRModel, tokensIn: number, tokensOut: number): number {
  const price = PRICE_TABLE[model.model];
  if (!price) return 0;
  return Math.round(price[0] * (tokensIn / 1000) * 1e6 + price[1] * (tokensOut / 1000) * 1e6);
}

const CALL_TIMEOUT_MS = 30_000;
const MAX_PARALLEL = 8;

export interface RunOptions {
  repo: string;
  sha: string;
  env: NodeJS.ProcessEnv;
  baseline: BaselineStore;
  providerOverride?: LLMProvider;
}

/** Run every prompt × model against its baseline; parallel, bounded, timeout-guarded. */
export async function runSuite(
  config: PRConfig,
  configDir: string,
  options: RunOptions,
): Promise<PromptRunResult[]> {
  const jobs: { prompt: PRPrompt; model: PRModel; text: string }[] = [];
  for (const prompt of config.prompts) {
    const text = resolvePromptText(prompt, configDir);
    for (const model of modelsForPrompt(prompt, config)) {
      jobs.push({ prompt, model, text });
    }
  }

  const results: PromptRunResult[] = new Array(jobs.length);
  let cursor = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const idx = cursor++;
      if (idx >= jobs.length) return;
      const { prompt, model, text } = jobs[idx];
      results[idx] = await runOne(prompt, model, text, config, options);
    }
  }

  await Promise.all(Array.from({ length: Math.min(MAX_PARALLEL, jobs.length) }, worker));
  return results;
}

async function runOne(
  prompt: PRPrompt,
  model: PRModel,
  text: string,
  _config: PRConfig,
  options: RunOptions,
): Promise<PromptRunResult> {
  const threshold = prompt.threshold ?? 0.85;
  const base: PromptRunResult = {
    promptId: prompt.id,
    model: model.model,
    output: "",
    verdict: "regression",
    similarity: 0,
    threshold,
    failures: [],
    diffUnified: [],
    costMicros: 0,
  };

  let output: string;
  let tokensIn = 0;
  let tokensOut = 0;
  try {
    const provider = options.providerOverride ?? providerFor(model, options.env);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CALL_TIMEOUT_MS);
    try {
      const res = await provider.complete(model, text, controller.signal);
      output = res.output;
      tokensIn = res.tokensIn;
      tokensOut = res.tokensOut;
    } finally {
      clearTimeout(timer);
    }
  } catch (e) {
    return { ...base, error: (e as Error).message.slice(0, 300) };
  }

  const assertionResults = runAssertions(prompt.assertions, output);
  const assertionsOk = assertionsPass(assertionResults);
  const failures = assertionResults
    .filter((r) => !r.passed)
    .map((r) => ({
      type: r.assertion.type,
      value: r.assertion.value,
      severity: r.severity,
      observed: r.observed.slice(0, 160),
    }));

  const baseline = await options.baseline.get(options.repo, prompt.id, model.model);
  const diff = baseline !== null ? diffOutput(baseline, output) : { similarity: 1, unified: [] };
  const warnOnly = failures.length > 0 && failures.every((f) => f.severity === "warn");

  const verdict = verdictFor(baseline !== null, assertionsOk, diff.similarity, threshold, warnOnly);

  return {
    ...base,
    output: output.slice(0, 8000),
    verdict,
    similarity: diff.similarity,
    failures,
    diffUnified: diff.unified,
    costMicros: costMicros(model, tokensIn, tokensOut),
  };
}

/** Record new baselines for baselined/pass results (update mode). */
export async function updateBaselines(
  results: PromptRunResult[],
  options: RunOptions,
): Promise<number> {
  let written = 0;
  for (const r of results) {
    if (r.error || !r.output) continue;
    await options.baseline.put(options.repo, r.promptId, r.model, options.sha, r.output);
    written++;
  }
  return written;
}
