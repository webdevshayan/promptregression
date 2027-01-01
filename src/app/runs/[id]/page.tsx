import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";

export const dynamic = "force-dynamic";

// Run pages are shared per-link; they are not landing content and should
// never be indexed (nor inherit the layout's homepage canonical).
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const verdictStyles: Record<string, string> = {
  pass: "bg-emerald-100 text-emerald-800",
  regression: "bg-rose-100 text-rose-800",
  baselined: "bg-amber-100 text-amber-800",
  warn: "bg-amber-100 text-amber-800",
};

export default async function RunDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const runId = Number(id);
  if (!Number.isInteger(runId)) notFound();

  const run = await db.select().from(schema.runs).where(eq(schema.runs.id, runId)).get();
  if (!run) notFound();
  const results = await db.select().from(schema.results).where(eq(schema.results.runId, runId));

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-stone-400">
        Run #{run.id} · {run.repo} · {run.commitSha.slice(0, 7)}
      </p>
      <h1 className="mt-2 font-serif text-4xl leading-tight">
        {run.status === "regression" ? "Regressions found." : run.status === "baselined" ? "Baselines recorded." : "All checks passed."}
      </h1>
      <p className="mt-2 text-sm text-stone-500">
        Run cost ${(run.totalCostMicros / 1_000_000).toFixed(4)} ·{" "}
        {run.startedAt?.toISOString().slice(0, 16).replace("T", " ")} UTC
      </p>

      <ul className="mt-8 space-y-4">
        {results.map((r) => {
          const diff = JSON.parse(r.diffJson) as { unified?: string[] };
          const similarityPct = (r.similarity / 100).toFixed(1);
          return (
            <li key={r.id} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-stone-900">{r.promptId}</p>
                  <p className="font-mono text-xs text-stone-400">{r.model}</p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-stone-400">{similarityPct}% similar</span>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${verdictStyles[r.passed ? "pass" : "regression"]}`}>
                    {r.passed ? "pass" : "regression"}
                  </span>
                </div>
              </div>
              {diff.unified && diff.unified.length > 0 ? (
                <pre className="mt-4 max-h-64 overflow-auto rounded-xl bg-stone-950 p-4 font-mono text-xs leading-relaxed text-stone-300">
                  {diff.unified.join("\n")}
                </pre>
              ) : (
                <p className="mt-4 font-mono text-xs text-stone-400">No line changes vs baseline.</p>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
