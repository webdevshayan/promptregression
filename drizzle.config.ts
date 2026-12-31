import { defineConfig } from "drizzle-kit";

// Local file DBs use the sqlite dialect; remote Turso (libsql://) uses turso.
const url = (process.env.DATABASE_URL ?? "file:local.db").trim();

export default defineConfig({
  dialect: url.startsWith("libsql://") ? "turso" : "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url,
    authToken: process.env.DATABASE_AUTH_TOKEN,
  },
});
