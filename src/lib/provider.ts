import type { PRModel } from "./config";

export interface LLMResponse {
  output: string;
  tokensIn: number;
  tokensOut: number;
}

export interface LLMProvider {
  complete(model: PRModel, prompt: string, signal?: AbortSignal): Promise<LLMResponse>;
}

/** Deterministic mock — no network. Used by tests/CI and local dev. */
export class MockProvider implements LLMProvider {
  async complete(model: PRModel, prompt: string): Promise<LLMResponse> {
    const output = `MOCK:${model.model}:${prompt.trim().slice(0, 64)}`;
    return {
      output,
      tokensIn: Math.ceil(prompt.length / 4),
      tokensOut: Math.ceil(output.length / 4),
    };
  }
}

interface ChatChoice {
  message?: { content?: string | null };
}
interface ChatResponse {
  choices?: ChatChoice[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export class OpenAICompatibleProvider implements LLMProvider {
  constructor(
    private readonly apiKey: string,
    private readonly defaultBaseUrl: string = "https://api.openai.com/v1",
  ) {}

  async complete(model: PRModel, prompt: string, signal?: AbortSignal): Promise<LLMResponse> {
    const baseUrl = (model.base_url ?? this.defaultBaseUrl).replace(/\/$/, "");
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: model.model,
        temperature: model.temperature ?? 0,
        max_tokens: model.max_tokens ?? 512,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`model ${model.id} (${model.model}) HTTP ${res.status}: ${body.slice(0, 200)}`);
    }
    const data = (await res.json()) as ChatResponse;
    return {
      output: data.choices?.[0]?.message?.content ?? "",
      tokensIn: data.usage?.prompt_tokens ?? 0,
      tokensOut: data.usage?.completion_tokens ?? 0,
    };
  }
}

export function providerFor(model: PRModel, env: NodeJS.ProcessEnv): LLMProvider {
  if (model.provider === "mock" || env.LLM_PROVIDER === "mock") return new MockProvider();
  const openrouter = model.base_url?.includes("openrouter");
  const key = openrouter ? env.OPENROUTER_API_KEY : env.OPENAI_API_KEY;
  if (!key) {
    throw new Error(
      `No API key for model "${model.id}" (provider ${model.provider}). Set OPENAI_API_KEY` +
        (openrouter || model.base_url?.includes("openrouter") ? " or OPENROUTER_API_KEY" : "") +
        `, or set provider: mock / LLM_PROVIDER=mock.`,
    );
  }
  const base = openrouter ? "https://openrouter.ai/api/v1" : undefined;
  return new OpenAICompatibleProvider(key, base ?? env.OPENAI_BASE_URL ?? undefined);
}
