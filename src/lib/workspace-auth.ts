import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, schema } from "@/db";

/** Resolve the caller's workspace from the x-api-key header (SHA-256 lookup). */
export function workspaceFromRequest(req: NextRequest) {
  const key = req.headers.get("x-api-key");
  if (!key) return null;
  const hash = createHash("sha256").update(key).digest("hex");
  return db.select().from(schema.workspaces).where(eq(schema.workspaces.apiKeyHash, hash)).get();
}
