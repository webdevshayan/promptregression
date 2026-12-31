import { describe, expect, it, afterAll } from "vitest";
import * as http from "node:http";
import { MockProvider, OpenAICompatibleProvider, providerFor } from "../src/lib/provider";

describe("providers", () => {
  it("mock provider is deterministic and usage-counts", async () => {
    const p = new MockProvider();
    const model = { id: "m1", provider: "mock" as const, model: "mock-1" };
    const r1 = await p.complete(model, "Summarize the refund policy.");
    const r2 = await p.complete(model, "Summarize the refund policy.");
    expect(r1.output).toBe(r2.output);
    expect(r1.output).toContain("MOCK:mock-1");
    expect(r1.tokensIn).toBeGreaterThan(0);
  });

  it("openai-compatible provider posts the expected request shape", async () => {
    interface Captured {
      path: string;
      auth: string;
      body: string;
    }
    let captured: Captured | null = null;
    const server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        captured = { path: req.url ?? "", auth: req.headers.authorization ?? "", body };
        res.setHeader("content-type", "application/json");
        res.end(
          JSON.stringify({
            choices: [{ message: { content: "hello from the wire mock" } }],
            usage: { prompt_tokens: 11, completion_tokens: 7 },
          }),
        );
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as { port: number }).port;
    const shot = (): Captured | null => captured;

    try {
      const provider = new OpenAICompatibleProvider("test-key-123");
      const model = {
        id: "wire",
        provider: "openai-compatible" as const,
        model: "gpt-test",
        base_url: `http://127.0.0.1:${port}/v1`,
        temperature: 0,
        max_tokens: 64,
      };
      const res = await provider.complete(model, "ping");
      expect(res.output).toBe("hello from the wire mock");
      expect(res.tokensIn).toBe(11);
      expect(res.tokensOut).toBe(7);
      expect(shot()?.path).toBe("/v1/chat/completions");
      expect(shot()?.auth).toBe("Bearer test-key-123");
      const sent = JSON.parse(shot()?.body ?? "{}") as { model: string; messages: unknown[] };
      expect(sent.model).toBe("gpt-test");
      expect(sent.messages).toHaveLength(1);
    } finally {
      server.close();
    }
  });

  it("providerFor throws an honest error when no key is configured", async () => {
    const model = { id: "live", provider: "openai-compatible" as const, model: "gpt-4o" };
    expect(() => providerFor(model, { NODE_ENV: "test" })).toThrow(/OPENAI_API_KEY/);
  });

  it("providerFor selects the mock when configured", async () => {
    const model = { id: "m", provider: "mock" as const, model: "mock-1" };
    expect(providerFor(model, { NODE_ENV: "test" })).toBeInstanceOf(MockProvider);
    const live = { id: "m", provider: "openai-compatible" as const, model: "gpt-4o" };
    expect(providerFor(live, { NODE_ENV: "test", LLM_PROVIDER: "mock" })).toBeInstanceOf(MockProvider);
  });

  afterAll(() => {
    /* nothing to clean */
  });
});
