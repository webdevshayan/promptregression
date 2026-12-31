export interface DiffResult {
  similarity: number;
  changedLines: string[];
  unified: string[];
}

function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
}

/** Token-level Jaccard similarity — deterministic, dependency-free. */
export function similarity(a: string, b: string): number {
  const ta = new Set(tokenize(a));
  const tb = new Set(tokenize(b));
  if (ta.size === 0 && tb.size === 0) return 1;
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}

/** LCS-based line diff, kept small on purpose. */
export function diffLines(a: string, b: string): string[] {
  const la = a.split("\n");
  const lb = b.split("\n");
  const m = la.length;
  const n = lb.length;
  const lcs: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      lcs[i][j] = la[i] === lb[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (la[i] === lb[j]) {
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push(`- ${la[i++]}`);
    } else {
      out.push(`+ ${lb[j++]}`);
    }
  }
  while (i < m) out.push(`- ${la[i++]}`);
  while (j < n) out.push(`+ ${lb[j++]}`);
  return out;
}

export function diffOutput(baseline: string, output: string): DiffResult {
  return {
    similarity: similarity(baseline, output),
    changedLines: diffLines(baseline, output).slice(0, 200),
    unified: diffLines(baseline, output).slice(0, 40),
  };
}

export type RunVerdict = "pass" | "regression" | "baselined" | "warn";

export function verdictFor(
  hasBaseline: boolean,
  assertionsOk: boolean,
  similarity: number,
  threshold: number,
  hasWarnOnlyFailures: boolean,
): RunVerdict {
  if (!hasBaseline) return "baselined";
  if (!assertionsOk) return hasWarnOnlyFailures ? "warn" : "regression";
  if (similarity < threshold) return "regression";
  return "pass";
}
