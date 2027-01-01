import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { db, schema } from "@/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/baselines" },
};

export default async function BaselinesPage() {
  const rows = await db.select().from(schema.baselines).orderBy(desc(schema.baselines.id)).limit(200);

  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-stone-400">Baselines</p>
      <h1 className="mt-2 font-serif text-4xl leading-tight">The recorded truth.</h1>
      <p className="mt-3 max-w-2xl text-stone-500">
        Remote baselines live here, scoped per workspace. Local-mode baselines live in the consumer
        repo under <code className="font-mono text-xs">.promptregression/baseline.json</code> — this
        page only manages the remote kind.
      </p>

      {rows.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-stone-300 bg-white/60 p-12 text-center">
          <p className="font-serif text-2xl">No remote baselines.</p>
          <p className="mt-2 text-sm text-stone-500">
            Run the Action with baseline_mode: update and an api_key to record some.
          </p>
        </div>
      ) : (
        <ul className="mt-10 divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200 bg-white">
          {rows.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
              <div>
                <p className="font-medium text-stone-900">
                  {b.repo} · {b.promptId} · {b.model}
                </p>
                <p className="font-mono text-xs text-stone-400">
                  sha {b.sha.slice(0, 7) || "—"} · updated {b.updatedAt?.toISOString().slice(0, 10)}
                </p>
              </div>
              <span className="font-mono text-xs text-stone-400">{b.content.length} chars</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
