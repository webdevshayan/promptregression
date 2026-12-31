import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export type AppDb = ReturnType<typeof drizzle<typeof schema>>;

export function createDb(url: string = process.env.DATABASE_URL ?? "file:local.db"): {
  client: Client;
  db: AppDb;
} {
  const authToken = process.env.DATABASE_AUTH_TOKEN?.trim() || undefined;
  const client = createClient({ url, authToken });
  const db = drizzle(client, { schema });
  return { client, db };
}

/**
 * Lazy singleton: no connection is opened until the first query, so module
 * imports (including Next.js build-time page-data collection) never touch
 * the database.
 */
function getDb(): AppDb {
  const g = globalThis as typeof globalThis & { __promptregressionDb?: AppDb };
  if (!g.__promptregressionDb) {
    g.__promptregressionDb = createDb().db;
  }
  return g.__promptregressionDb;
}

export const db = new Proxy({} as AppDb, {
  get(_target, prop, receiver) {
    return Reflect.get(getDb(), prop, receiver);
  },
});

export { schema };
