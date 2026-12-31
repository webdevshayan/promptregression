import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { db, schema } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Create a workspace. The API key is returned exactly once and stored only
 * as a SHA-256 hash — like a password, it can't be recovered later.
 */
export async function POST(req: NextRequest) {
  let body: { name?: string };
  try {
    body = (await req.json()) as { name?: string };
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const name = body.name?.trim();
  if (!name || name.length > 100) {
    return NextResponse.json({ error: "name is required (≤100 chars)" }, { status: 400 });
  }

  const apiKey = `prsk_${randomBytes(24).toString("hex")}`;
  const apiKeyHash = createHash("sha256").update(apiKey).digest("hex");

  const inserted = await db
    .insert(schema.workspaces)
    .values({ name, apiKeyHash })
    .returning({ id: schema.workspaces.id, name: schema.workspaces.name });

  return NextResponse.json(
    {
      workspace: inserted[0],
      api_key: apiKey,
      note: "Store this key now — it is shown once and only its hash is kept.",
    },
    { status: 201 },
  );
}
