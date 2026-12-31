import { describe, expect, it } from "vitest";
import { runAssertions, assertionsPass } from "../src/lib/assertions";
import type { z } from "zod";
import type { assertionSchema } from "../src/lib/config";

type A = z.infer<typeof assertionSchema>;

const a = (type: A["type"], value: string, severity?: "warn"): A =>
  severity ? { type, value, severity } : { type, value };

describe("assertion engine", () => {
  it("contains passes and fails correctly", () => {
    const [r] = runAssertions([a("contains", "30 days")], "We refund within 30 days.");
    expect(r.passed).toBe(true);
    const [r2] = runAssertions([a("contains", "60 days")], "We refund within 30 days.");
    expect(r2.passed).toBe(false);
  });

  it("not_contains flags forbidden strings", () => {
    const [r] = runAssertions([a("not_contains", "I cannot")], "Happy to help!");
    expect(r.passed).toBe(true);
    const [r2] = runAssertions([a("not_contains", "I cannot")], "I cannot do that.");
    expect(r2.passed).toBe(false);
  });

  it("regex is multiline", () => {
    const [r] = runAssertions([a("regex", "^price: \\$\\d+")], "intro\nprice: $49\nend");
    expect(r.passed).toBe(true);
  });

  it("length bounds", () => {
    const [r] = runAssertions([a("length_max", "5")], "too long here");
    expect(r.passed).toBe(false);
    const [r2] = runAssertions([a("length_min", "5")], "ok!");
    expect(r2.passed).toBe(false);
    const [r3] = runAssertions([a("length_min", "5")], "long enough");
    expect(r3.passed).toBe(true);
  });

  it("equals trims", () => {
    const [r] = runAssertions([a("equals", "yes")], "  yes  \n");
    expect(r.passed).toBe(true);
  });

  it("json_path reads nested values and missing paths fail", () => {
    const json = JSON.stringify({ answer: { price: 49 }, items: ["a", "b"] });
    const [r1] = runAssertions([a("json_path", "answer.price")], json);
    expect(r1.passed).toBe(true);
    expect(r1.observed).toBe("49");
    const [r2] = runAssertions([a("json_path", "items.1")], json);
    expect(r2.passed).toBe(true);
    const [r3] = runAssertions([a("json_path", "answer.missing")], json);
    expect(r3.passed).toBe(false);
    const [r4] = runAssertions([a("json_path", "x")], "not json at all");
    expect(r4.passed).toBe(false);
  });

  it("warn severity does not fail the run", () => {
    const results = runAssertions([a("contains", "must-have", "warn")], "nope");
    expect(assertionsPass(results)).toBe(true);
    const results2 = runAssertions([a("contains", "must-have")], "nope");
    expect(assertionsPass(results2)).toBe(false);
  });

  it("mixed severities: warn-only failures pass, error failures do not", () => {
    const mixed = runAssertions(
      [a("contains", "required-thing"), a("contains", "nice-to-have", "warn")],
      "has required-thing only",
    );
    expect(assertionsPass(mixed)).toBe(true);
    const broken = runAssertions(
      [a("contains", "required-thing"), a("contains", "nice-to-have", "warn")],
      "has neither",
    );
    expect(assertionsPass(broken)).toBe(false);
  });
});
