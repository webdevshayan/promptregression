import { z } from "zod";
import YAML from "yaml";
import * as fs from "node:fs";
import * as path from "node:path";

export const assertionSchema = z.object({
  type: z.enum(["equals", "contains", "not_contains", "regex", "json_path", "length_max", "length_min"]),
  value: z.string(),
  severity: z.enum(["error", "warn"]).optional(),
});

export const modelSchema = z.object({
  id: z.string().min(1),
  provider: z.enum(["openai-compatible", "mock"]).default("openai-compatible"),
  model: z.string().min(1),
  base_url: z.string().url().optional(),
  temperature: z.number().min(0).max(2).optional(),
  max_tokens: z.number().int().positive().max(32000).optional(),
});

export const promptSchema = z.object({
  id: z.string().min(1),
  text: z.string().optional(),
  file: z.string().optional(),
  models: z.array(z.string()).optional(),
  threshold: z.number().min(0).max(1).optional(),
  assertions: z.array(assertionSchema).default([]),
});

export const configSchema = z.object({
  version: z.literal(1).default(1),
  models: z.array(modelSchema).min(1),
  prompts: z.array(promptSchema).min(1),
});

export type PRConfig = z.infer<typeof configSchema>;
export type PRModel = z.infer<typeof modelSchema>;
export type PRPrompt = z.infer<typeof promptSchema>;

export class ConfigError extends Error {}

export function parseConfig(raw: string): PRConfig {
  let doc: unknown;
  try {
    doc = YAML.parse(raw);
  } catch (e) {
    throw new ConfigError(`promptregression.yml is not valid YAML: ${(e as Error).message}`);
  }
  const parsed = configSchema.safeParse(doc);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new ConfigError(`promptregression.yml failed validation: ${issues}`);
  }
  const ids = new Set<string>();
  for (const p of parsed.data.prompts) {
    if (ids.has(p.id)) throw new ConfigError(`duplicate prompt id: ${p.id}`);
    ids.add(p.id);
    if (!p.text && !p.file) throw new ConfigError(`prompt ${p.id} needs "text" or "file"`);
  }
  return parsed.data;
}

export function loadConfig(configPath: string): { config: PRConfig; configDir: string } {
  const full = path.resolve(process.cwd(), configPath);
  if (!fs.existsSync(full)) {
    throw new ConfigError(`config not found: ${configPath}`);
  }
  return { config: parseConfig(fs.readFileSync(full, "utf8")), configDir: path.dirname(full) };
}

export function resolvePromptText(prompt: PRPrompt, configDir: string): string {
  if (prompt.text !== undefined) return prompt.text;
  const full = path.resolve(configDir, prompt.file as string);
  if (!fs.existsSync(full)) throw new ConfigError(`prompt ${prompt.id}: file not found: ${prompt.file}`);
  return fs.readFileSync(full, "utf8");
}

export function modelsForPrompt(prompt: PRPrompt, config: PRConfig): PRModel[] {
  if (!prompt.models || prompt.models.length === 0) return config.models;
  const byId = new Map(config.models.map((m) => [m.id, m]));
  const out: PRModel[] = [];
  for (const id of prompt.models) {
    const m = byId.get(id);
    if (!m) throw new ConfigError(`prompt ${prompt.id} references unknown model "${id}"`);
    out.push(m);
  }
  return out;
}
