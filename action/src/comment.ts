import type { PromptRunResult } from "./runner";
import type { ConfigError } from "./config";

export const COMMENT_MARKER = "<!-- promptregression -->";

const VERDICT_BADGE: Record<string, string> = {
  pass: "✅ pass",
  regression: "❌ regression",
  baselined: "🆕 baselined",
  warn: "⚠️ warn",
};

export interface CommentContext {
  repo: string;
  sha: string;
  mode: "compare" | "update";
  baselinesWritten: number;
  reportUrl?: string;
  includeOutputs: boolean;
}

export function buildComment(results: PromptRunResult[], ctx: CommentContext): string {
  const lines: string[] = [];
  lines.push(COMMENT_MARKER);
  lines.push("## PromptRegression report");
  lines.push("");
  lines.push(
    `**${ctx.mode === "update" ? `Recorded ${ctx.baselinesWritten} baseline(s).` : verdictHeadline(results)}`,
  );
  lines.push("");
  lines.push("| Prompt | Model | Verdict | Similarity | Cost |");
  lines.push("|---|---|---|---|---|");
  for (const r of results) {
    const sim = r.output ? `${(r.similarity * 100).toFixed(1)}%` : "—";
    const cost = `$${(r.costMicros / 1e6).toFixed(4)}`;
    const label = r.error ? `⚠️ error — ${r.error.slice(0, 80)}` : VERDICT_BADGE[r.verdict] ?? r.verdict;
    lines.push(`| ${r.promptId} | ${r.model} | ${label} | ${sim} | ${cost} |`);
  }
  lines.push("");

  const failures = results.filter((r) => r.failures.length > 0);
  if (failures.length > 0) {
    lines.push("### Assertion failures");
    lines.push("");
    for (const r of failures) {
      lines.push(`- **${r.promptId}** (${r.model}):`);
      for (const f of r.failures) {
        lines.push(`  - \`${f.type}\` ${f.severity === "warn" ? "⚠️" : "❌"} — observed: ${f.observed}`);
      }
    }
    lines.push("");
  }

  if (ctx.includeOutputs) {
    lines.push("<details><summary>Outputs (opt-in)</summary>");
    lines.push("");
    for (const r of results) {
      if (!r.output) continue;
      lines.push(`**${r.promptId}** · ${r.model}`);
      lines.push("");
      lines.push("```text");
      lines.push(r.output.slice(0, 1200));
      lines.push("```");
      lines.push("");
    }
    lines.push("</details>");
    lines.push("");
  } else {
    lines.push("_Prompt outputs are not posted by default — pass `include_outputs: true` to include them._");
    lines.push("");
  }

  if (ctx.reportUrl) {
    lines.push(`📊 [Full run on the dashboard](${ctx.reportUrl})`);
    lines.push("");
  }
  lines.push(`<sub>sha ${ctx.sha.slice(0, 7)} · baseline_mode=${ctx.mode}</sub>`);
  return lines.join("\n");
}

function verdictHeadline(results: PromptRunResult[]): string {
  const regressions = results.filter((r) => r.verdict === "regression").length;
  const baselined = results.filter((r) => r.verdict === "baselined").length;
  const errors = results.filter((r) => r.error).length;
  if (regressions > 0) return `**${regressions} regression(s) found.**`;
  if (errors > 0) return `**${errors} model error(s) — see table.**`;
  if (baselined > 0) return `**${baselined} new prompt(s) baselined.** All clear.`;
  return "**All checks passed.**";
}

export function formatConfigError(error: ConfigError): string {
  return [COMMENT_MARKER, "## PromptRegression — config error", "", "```", error.message, "```"].join("\n");
}
