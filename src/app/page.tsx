import { desc } from "drizzle-orm";
import { db, schema } from "@/db";

export const dynamic = "force-dynamic";

const statusStyles: Record<string, string> = {
  pass: "bg-emerald-100 text-emerald-800",
  regression: "bg-rose-100 text-rose-800",
  baselined: "bg-amber-100 text-amber-800",
  error: "bg-stone-200 text-stone-600",
};

export default async function RunsPage() {
  const runs = await db.select().from(schema.runs).orderBy(desc(schema.runs.id)).limit(50);
  const last7d = Date.now() - 7 * 86400_000;
  const recent = runs.filter((r) => (r.startedAt?.getTime() ?? 0) > last7d);
  const regressions = recent.filter((r) => r.status === "regression").length;
  const spend = recent.reduce((s, r) => s + r.totalCostMicros, 0);

  const stats = [
    { label: "Runs · 7d", value: String(recent.length) },
    { label: "Regression rate", value: recent.length ? `${Math.round((regressions / recent.length) * 100)}%` : "—" },
    { label: "Spend · 7d", value: `$${(spend / 1_000_000).toFixed(4)}` },
    { label: "Total runs", value: String(runs.length) },
  ];

  return (
    <>
      <section>
        <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-stone-400">Run history</p>
        <h1 className="mt-2 font-serif text-4xl leading-tight md:text-5xl">
          Every PR, diffed against its baseline.
        </h1>
        <p className="mt-3 max-w-2xl text-stone-500">
          The Action posts completed runs here. Open a run to see per-prompt, per-model diffs,
          assertion failures, and cost.
        </p>
      </section>

      <section className="mt-8 grid gap-4 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-stone-400">{s.label}</p>
            <p className="mt-2 font-serif text-3xl text-stone-900">{s.value}</p>
          </div>
        ))}
      </section>

      <section className="mt-10">
        {runs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white/60 p-12 text-center">
            <p className="font-serif text-2xl">No runs yet.</p>
            <p className="mt-2 text-sm text-stone-500">
              Add the Action to a workflow (see <a className="text-amber-700 underline" href="/docs">docs</a>) and open a PR.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200 bg-white">
            {runs.map((run) => (
              <li key={run.id}>
                <a href={`/runs/${run.id}`} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 transition hover:bg-stone-50">
                  <div>
                    <p className="font-medium text-stone-900">{run.repo}</p>
                    <p className="font-mono text-xs text-stone-400">
                      {run.commitSha.slice(0, 7)}
                      {run.prNumber ? ` · PR #${run.prNumber}` : ""} ·{" "}
                      {run.startedAt?.toISOString().slice(0, 16).replace("T", " ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-mono text-xs text-stone-400">
                      ${(run.totalCostMicros / 1_000_000).toFixed(4)}
                    </span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[run.status] ?? statusStyles.error}`}>
                      {run.status}
                    </span>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
