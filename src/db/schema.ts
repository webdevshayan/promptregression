import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const workspaces = sqliteTable("workspaces", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  apiKeyHash: text("api_key_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

export const runs = sqliteTable("runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull(),
  repo: text("repo").notNull(),
  commitSha: text("commit_sha").notNull(),
  prNumber: integer("pr_number"),
  startedAt: integer("started_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  finishedAt: integer("finished_at", { mode: "timestamp" }),
  status: text("status").notNull(), // pass | regression | baselined | error
  totalCostMicros: integer("total_cost_micros").notNull().default(0),
});

export const results = sqliteTable("results", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  runId: integer("run_id").notNull(),
  promptId: text("prompt_id").notNull(),
  model: text("model").notNull(),
  output: text("output").notNull(),
  diffJson: text("diff_json").notNull(),
  similarity: integer("similarity").notNull(), // 0-10000 (2dp pct)
  passed: integer("passed", { mode: "boolean" }).notNull(),
  costMicros: integer("cost_micros").notNull().default(0),
});

export const baselines = sqliteTable("baselines", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: integer("workspace_id").notNull(),
  repo: text("repo").notNull(),
  promptId: text("prompt_id").notNull(),
  model: text("model").notNull(),
  sha: text("sha").notNull(),
  content: text("content").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});
