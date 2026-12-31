import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { workspaceFromRequest } from "@/lib/workspace-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const ws = await workspaceFromRequest(req);
  if (!ws) return NextResponse.json({ error: "invalid or missing x-api-key" }, { status: 401 });
  const { id } = await ctx.params;
  const runId = Number(id);
  if (!Number.isInteger(runId)) return NextResponse.json({ error: "bad run id" }, { status: 400 });

  const run = await db
    .select()
    .from(schema.runs)
    .where(and(eq(schema.runs.id, runId), eq(schema.runs.workspaceId, ws.id)))
    .get();
  if (!run) return NextResponse.json({ error: "run not found" }, { status: 404 });

  const results = await db.select().from(schema.results).where(eq(schema.results.runId, runId));
  return NextResponse.json({ run, results });
}
