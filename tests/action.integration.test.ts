import { describe, expect, it, beforeAll, afterAll } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseConfig, loadConfig } from "../action/src/config";
import { runSuite, updateBaselines } from "../action/src/runner";
import { LocalBaselineStore } from "../action/src/baselines";
import { MockProvider } from "../action/src/provider";
import { buildComment, COMMENT_MARKER } from "../action/src/comment";

let fixtureDir: string;
let prevCwd: string;

const CONFIG_YAML = `
version: 1
models:
  - id: mockA
    provider: mock
    model: mock-a
prompts:
  - id: greeting
    text: "Say hello to the user."
    assertions:
      - type: contains
        value: "hello"
  - id: farewell
    text: "Say goodbye to the user."
`;

describe("action integration (mock provider, local baselines)", () => {
  beforeAll(() => {
    fixtureDir = fs.mkdtempSync(path.join(os.tmpdir(), "pr-fixture-"));
    fs.writeFileSync(path.join(fixtureDir, "promptregression.yml"), CONFIG_YAML);
    prevCwd = process.cwd();
    process.chdir(fixtureDir);
  });

  afterAll(() => {
    process.chdir(prevCwd);
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  });

  const opts = () => ({
    repo: "acme/widgets",
    sha: "abc123def4567890abc123def4567890abc12345",
    env: process.env,
    baseline: new LocalBaselineStore(),
    providerOverride: new MockProvider(),
  });

  it("first run baselines every prompt and never fails", async () => {
    const { config, configDir } = loadConfig("promptregression.yml");
    const results = await runSuite(config, configDir, opts());
    expect(results).toHaveLength(2);
    expect(results.every((r) => r.verdict === "baselined")).toBe(true);

    const written = await updateBaselines(results, opts());
    expect(written).toBe(2);
    expect(fs.existsSync(path.join(fixtureDir, ".promptregression", "baseline.json"))).toBe(true);
  });

  it("second run passes against the recorded baselines", async () => {
    const { config, configDir } = loadConfig("promptregression.yml");
    const results = await runSuite(config, configDir, opts());
    expect(results.every((r) => r.verdict === "pass")).toBe(true);
  });

  it("mutated baselines produce regressions", async () => {
    const baselinePath = path.join(fixtureDir, ".promptregression", "baseline.json");
    const file = JSON.parse(fs.readFileSync(baselinePath, "utf8")) as {
      entries: Record<string, { sha: string; content: string }>;
    };
    const entryKey = Object.keys(file.entries)[0];
    file.entries[entryKey].content = "completely different words appear here";
    fs.writeFileSync(baselinePath, JSON.stringify(file, null, 2));

    const { config, configDir } = loadConfig("promptregression.yml");
    const results = await runSuite(config, configDir, opts());
    const regressed = results.find((r) => r.verdict === "regression");
    expect(regressed).toBeDefined();
    expect(regressed?.similarity).toBeLessThan(0.85);
    expect(regressed?.diffUnified.length).toBeGreaterThan(0);
  });

  it("invalid config raises a readable ConfigError", () => {
    expect(() => parseConfig("version: 1\nmodels: []\nprompts: []")).toThrow(/validation/);
    expect(() => parseConfig("not: [valid")).toThrow(/YAML/);
  });

  it("PR comment hides prompt content by default and shows it on opt-in", async () => {
    const { config, configDir } = loadConfig("promptregression.yml");
    const optsR = opts();
    const results = await runSuite(config, configDir, optsR);

    const defaultComment = buildComment(results, {
      repo: "acme/widgets",
      sha: "abc123def4567890abc123def4567890abc12345",
      mode: "compare",
      baselinesWritten: 0,
      includeOutputs: false,
    });
    expect(defaultComment).toContain(COMMENT_MARKER);
    expect(defaultComment).toContain("greeting");
    expect(defaultComment).not.toContain("Say hello to the user.");
    expect(defaultComment).not.toContain("MOCK:mock-a");

    const optInComment = buildComment(results, {
      repo: "acme/widgets",
      sha: "abc123def4567890abc123def4567890abc12345",
      mode: "compare",
      baselinesWritten: 0,
      includeOutputs: true,
    });
    expect(optInComment).toContain("MOCK:mock-a");
  });
});
