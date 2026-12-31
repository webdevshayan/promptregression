import type { z } from "zod";
import { assertionSchema } from "./config";

export interface AssertionResult {
  assertion: z.infer<typeof assertionSchema>;
  passed: boolean;
  observed: string;
  severity: "error" | "warn";
}

function jsonPath(obj: unknown, path: string): unknown {
  const parts = path.replace(/^\$\.?/, "").split(".");
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined) return undefined;
    if (Array.isArray(cur)) {
      const idx = Number(part);
      cur = Number.isNaN(idx) ? undefined : cur[idx];
    } else if (typeof cur === "object") {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

export function runAssertions(
  assertions: z.infer<typeof assertionSchema>[],
  output: string,
): AssertionResult[] {
  const results: AssertionResult[] = [];
  let parsedJson: unknown;
  let parsedAttempted = false;

  for (const assertion of assertions) {
    let passed = false;
    let observed = "";

    if (assertion.type === "json_path") {
      if (!parsedAttempted) {
        try {
          parsedJson = JSON.parse(output);
        } catch {
          parsedJson = undefined;
        }
        parsedAttempted = true;
      }
      const value = parsedJson === undefined ? undefined : jsonPath(parsedJson, assertion.value);
      observed = value === undefined ? "<missing>" : String(value);
      passed = value !== undefined && observed.length > 0;
    } else if (assertion.type === "equals") {
      observed = output;
      passed = output.trim() === assertion.value;
    } else if (assertion.type === "contains") {
      observed = output.includes(assertion.value) ? `contains "${assertion.value}"` : "missing";
      passed = output.includes(assertion.value);
    } else if (assertion.type === "not_contains") {
      observed = output.includes(assertion.value) ? `contains "${assertion.value}"` : "clean";
      passed = !output.includes(assertion.value);
    } else if (assertion.type === "regex") {
      const match = output.match(new RegExp(assertion.value, "m"));
      observed = match ? match[0].slice(0, 120) : "no match";
      passed = match !== null;
    } else if (assertion.type === "length_max") {
      const max = Number(assertion.value);
      observed = String(output.length);
      passed = output.length <= max;
    } else if (assertion.type === "length_min") {
      const min = Number(assertion.value);
      observed = String(output.length);
      passed = output.length >= min;
    }

    results.push({ assertion, passed, observed, severity: assertion.severity ?? "error" });
  }

  return results;
}

/** A result passes when every error-severity assertion passed; warn failures don't fail the run. */
export function assertionsPass(results: AssertionResult[]): boolean {
  return results.every((r) => r.passed || r.severity === "warn");
}
