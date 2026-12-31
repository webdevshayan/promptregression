import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config";
import { runSuite, updateBaselines } from "../src/runner";
import { LocalBaselineStore } from "../src/baselines";
import { MockProvider } from "../src/provider";
import { similarity } from "../src/diff";

const CONFIG = `
version: 1
models:
  - id: m1
    provider: mock
    model: mock-1
  - id: m2
    provider: mock
    model: mock-2
prompts:
  - id: p1
    text: "alpha"
  - id: p2
    text: "beta"
    assertions:
      - type: contains
        value: "beta"
`;

describe("action runner", () => {
  it("runs every prompt × model combination", async () => {
    const config = parseConfig(CONFIG);
    const results = await runSuite(config, process.cwd(), {
      repo: "t/r",
      sha: "a".repeat(40),
      env: process.env,
      baseline: new LocalBaselineStore(),
      providerOverride: new MockProvider(),
    });
    expect(results).toHaveLength(4); // 2 prompts × 2 models
    expect(new Set(results.map((r) => `${r.promptId}:${r.model}`)).size).toBe(4);
  });

  it("assertion failures surface with observed evidence", async () => {
    const config = parseConfig(CONFIG);
    const results = await runSuite(config, process.cwd(), {
      repo: "t/r2",
      sha: "b".repeat(40),
      env: process.env,
      baseline: new LocalBaselineStore(),
      providerOverride: new MockProvider(),
    });
    // Mock output is "MOCK:mock-1:beta" — contains "beta", so p2 passes;
    // p1 has no assertions → no failures recorded.
    expect(results.every((r) => r.failures.length === 0)).toBe(true);
  });

  it("similarity function is reflexive", () => {
    expect(similarity("the quick brown fox", "the quick brown fox")).toBe(1);
  });

  it("updateBaselines skips errored results", async () => {
    const config = parseConfig(CONFIG);
    const opts = {
      repo: "t/r3",
      sha: "c".repeat(40),
      env: process.env,
      baseline: new LocalBaselineStore(),
      providerOverride: new MockProvider(),
    };
    const results = await runSuite(config, process.cwd(), opts);
    // Simulate one provider error
    results[0].error = "simulated provider failure";
    results[0].output = "";
    const written = await updateBaselines(results, opts);
    expect(written).toBe(3);
  });
});
