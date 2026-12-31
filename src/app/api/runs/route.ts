import { NextRequest, NextResponse } from "next/server";
import { eq, desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { workspaceFromRequest } from "@/lib/workspace-auth";

export const dynamic = "force-dynamic";

interface IncomingResult {
  promptId?: string;
  model?: string;
  output?: string;
  similarity?: number;
  passed?: boolean;
  verdict?: string;
  diff?: { unified?: string[] };
  costMicros?: number;
}

/** Ingest a completed run from the Action (or CLI). */
export async function POST(req: NextRequest) {
  const ws = await workspaceFromRequest(req);
  if (!ws) return NextResponse.json({ error: "invalid or missing x-api-key" }, { status: 401 });

  let body: {
    repo?: string;
    commit_sha?: string;
    pr_number?: number;
    results?: IncomingResult[];
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  if (!body.repo || !body.commit_sha || !Array.isArray(body.results)) {
    return NextResponse.json({ error: "repo, commit_sha and results[] are required" }, { status: 400 });
  }
  if (body.results.length > 200) {
    return NextResponse.json({ error: "results[] capped at 200" }, { status: 400 });
  }

  const hasRegression = body.results.some((r) => r.verdict === "regression");
  const allBaselined = body.results.length > 0 && body.results.every((r) => r.verdict === "baselined");
  const status = hasRegression ? "regression" : allBaselined ? "baselined" : "pass";
  const totalCost = body.results.reduce((sum, r) => sum + Math.max(0, Math.floor(r.costMicros ?? 0)), 0);

  const run = await db
    .insert(schema.runs)
    .values({
      workspaceId: ws.id,
      repo: body.repo.slice(0, 200),
      commitSha: body.commit_sha.slice(0, 40),
      prNumber: body.pr_number ?? null,
      status,
      totalCostMicros: totalCost,
      finishedAt: new Date(),
    })
    .returning({ id: schema.runs.id });

  const runId = run[0].id;
  for (const r of body.results.slice(0, 200)) {
    await db.insert(schema.results).values({
      runId,
      promptId: (r.promptId ?? "?").slice(0, 120),
      model: (r.model ?? "?").slice(0, 120),
      output: (r.output ?? "").slice(0, 8000),
      diffJson: JSON.stringify({ unified: r.diff?.unified ?? [] }).slice(0, 16000),
      similarity: Math.round(Math.min(1, Math.max(0, r.similarity ?? 0)) * 10000),
      passed: r.verdict !== "regression",
      costMicros: Math.max(0, Math.floor(r.costMicros ?? 0)),
    });
  }

  return NextResponse.json({ run_id: runId, status }, { status: 201 });
}

/** List runs for the caller's workspace. */
export async function GET(req: NextRequest) {
  const ws = await workspaceFromRequest(req);
  if (!ws) return NextResponse.json({ error: "invalid or missing x-api-key" }, { status: 401 });
  const rows = await db
    .select()
    .from(schema.runs)
    .where(eq(schema.runs.workspaceId, ws.id))
    .orderBy(desc(schema.runs.id))
    .limit(100);
  return NextResponse.json({ runs: rows });
}
