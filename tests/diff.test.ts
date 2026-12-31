import { describe, expect, it } from "vitest";
import { similarity, diffOutput, verdictFor } from "../src/lib/diff";

describe("diff + verdict engine", () => {
  it("identical text is 100% similar", () => {
    expect(similarity("refund in 30 days", "refund in 30 days")).toBe(1);
  });

  it("disjoint text is 0%", () => {
    expect(similarity("alpha beta", "gamma delta")).toBe(0);
  });

  it("small edits stay above a 0.85 threshold", () => {
    const sim = similarity(
      "Refunds are processed within 30 days of purchase with a receipt.",
      "Refunds are processed within 30 days of the purchase with a receipt.",
    );
    expect(sim).toBeGreaterThan(0.85);
  });

  it("rewrites drop below threshold", () => {
    const sim = similarity(
      "Refunds are processed within 30 days with a receipt.",
      "Sorry, we do not accept returns at this location.",
    );
    expect(sim).toBeLessThan(0.5);
  });

  it("diffOutput produces changed lines", () => {
    const d = diffOutput("line one\nline two", "line one\nline three");
    expect(d.changedLines.length).toBe(2);
    expect(d.changedLines.some((l) => l.startsWith("- "))).toBe(true);
    expect(d.changedLines.some((l) => l.startsWith("+ "))).toBe(true);
  });

  it("verdict: no baseline → baselined, never regression", () => {
    expect(verdictFor(false, false, 0, 0.85, false)).toBe("baselined");
  });

  it("verdict: assertions fail → regression, warn-only → warn", () => {
    expect(verdictFor(true, false, 1, 0.85, false)).toBe("regression");
    expect(verdictFor(true, false, 1, 0.85, true)).toBe("warn");
  });

  it("verdict: similarity below threshold → regression", () => {
    expect(verdictFor(true, true, 0.5, 0.85, false)).toBe("regression");
    expect(verdictFor(true, true, 0.9, 0.85, false)).toBe("pass");
  });
});
