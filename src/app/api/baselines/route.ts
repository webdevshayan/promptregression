import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { workspaceFromRequest } from "@/lib/workspace-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ws = await workspaceFromRequest(req);
  if (!ws) return NextResponse.json({ error: "invalid or missing x-api-key" }, { status: 401 });
  const rows = await db
    .select()
    .from(schema.baselines)
    .where(eq(schema.baselines.workspaceId, ws.id))
    .limit(500);
  return NextResponse.json({ baselines: rows });
}

/** Upsert one baseline (workspace-scoped). */
export async function PUT(req: NextRequest) {
  const ws = await workspaceFromRequest(req);
  if (!ws) return NextResponse.json({ error: "invalid or missing x-api-key" }, { status: 401 });
  let body: { repo?: string; prompt_id?: string; model?: string; sha?: string; content?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  if (!body.repo || !body.prompt_id || !body.model || body.content === undefined) {
    return NextResponse.json({ error: "repo, prompt_id, model, content are required" }, { status: 400 });
  }
  const existing = await db
    .select()
    .from(schema.baselines)
    .where(
      and(
        eq(schema.baselines.workspaceId, ws.id),
        eq(schema.baselines.repo, body.repo),
        eq(schema.baselines.promptId, body.prompt_id),
        eq(schema.baselines.model, body.model),
      ),
    )
    .get();

  if (existing) {
    await db
      .update(schema.baselines)
      .set({ content: body.content.slice(0, 32000), sha: (body.sha ?? existing.sha).slice(0, 40), updatedAt: new Date() })
      .where(eq(schema.baselines.id, existing.id));
    return NextResponse.json({ updated: true });
  }
  await db.insert(schema.baselines).values({
    workspaceId: ws.id,
    repo: body.repo.slice(0, 200),
    promptId: body.prompt_id.slice(0, 120),
    model: body.model.slice(0, 120),
    sha: (body.sha ?? "").slice(0, 40),
    content: body.content.slice(0, 32000),
  });
  return NextResponse.json({ created: true }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const ws = await workspaceFromRequest(req);
  if (!ws) return NextResponse.json({ error: "invalid or missing x-api-key" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const repo = searchParams.get("repo");
  const promptId = searchParams.get("prompt_id");
  const model = searchParams.get("model");
  if (!repo || !promptId || !model) {
    return NextResponse.json({ error: "repo, prompt_id, model query params required" }, { status: 400 });
  }
  await db
    .delete(schema.baselines)
    .where(
      and(
        eq(schema.baselines.workspaceId, ws.id),
        eq(schema.baselines.repo, repo),
        eq(schema.baselines.promptId, promptId),
        eq(schema.baselines.model, model),
      ),
    );
  return NextResponse.json({ deleted: true });
}
