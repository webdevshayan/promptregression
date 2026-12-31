import * as fs from "node:fs";
import * as path from "node:path";

export interface BaselineStore {
  /** Returns the recorded output, or null when no baseline exists. */
  get(repo: string, promptId: string, model: string): Promise<string | null>;
  put(repo: string, promptId: string, model: string, sha: string, content: string): Promise<void>;
  readonly mode: "local" | "remote";
}

const LOCAL_DIR = ".promptregression";

/** Resolved lazily so tests can chdir into a fixture workspace. */
function localFile(): string {
  return path.join(process.cwd(), LOCAL_DIR, "baseline.json");
}

interface LocalBaselineFile {
  version: 1;
  entries: Record<string, { sha: string; content: string }>;
}

function key(repo: string, promptId: string, model: string): string {
  return `${repo}::${promptId}::${model}`;
}

/** Baselines committed in the consumer repo at .promptregression/baseline.json. */
export class LocalBaselineStore implements BaselineStore {
  readonly mode = "local" as const;

  private read(): LocalBaselineFile {
    const file = localFile();
    if (!fs.existsSync(file)) return { version: 1, entries: {} };
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as LocalBaselineFile;
      return parsed.version === 1 && parsed.entries ? parsed : { version: 1, entries: {} };
    } catch {
      return { version: 1, entries: {} };
    }
  }

  async get(repo: string, promptId: string, model: string): Promise<string | null> {
    const entry = this.read().entries[key(repo, promptId, model)];
    return entry ? entry.content : null;
  }

  async put(repo: string, promptId: string, model: string, sha: string, content: string): Promise<void> {
    const file = this.read();
    file.entries[key(repo, promptId, model)] = { sha, content: content.slice(0, 32000) };
    fs.mkdirSync(path.dirname(localFile()), { recursive: true });
    fs.writeFileSync(localFile(), `${JSON.stringify(file, null, 2)}\n`);
  }
}

/** Remote baselines via the dashboard API (x-api-key auth). */
export class RemoteBaselineStore implements BaselineStore {
  readonly mode = "remote" as const;

  constructor(
    private readonly apiBaseUrl: string,
    private readonly apiKey: string,
  ) {}

  private headers(): Record<string, string> {
    return { "content-type": "application/json", "x-api-key": this.apiKey };
  }

  async get(repo: string, promptId: string, model: string): Promise<string | null> {
    const url = new URL("/api/baselines", this.apiBaseUrl);
    url.searchParams.set("repo", repo);
    url.searchParams.set("prompt_id", promptId);
    url.searchParams.set("model", model);
    const res = await fetch(url, { headers: this.headers() });
    if (!res.ok) return null;
    const data = (await res.json()) as { baselines?: { content: string }[] };
    return data.baselines?.[0]?.content ?? null;
  }

  async put(repo: string, promptId: string, model: string, sha: string, content: string): Promise<void> {
    const res = await fetch(new URL("/api/baselines", this.apiBaseUrl), {
      method: "PUT",
      headers: this.headers(),
      body: JSON.stringify({ repo, prompt_id: promptId, model, sha, content: content.slice(0, 32000) }),
    });
    if (!res.ok) {
      throw new Error(`baseline upload failed: HTTP ${res.status} (check api_key)`);
    }
  }
}

export function baselineStoreFor(
  apiBaseUrl: string | undefined,
  apiKey: string | undefined,
): BaselineStore {
  if (apiBaseUrl && apiKey) return new RemoteBaselineStore(apiBaseUrl, apiKey);
  return new LocalBaselineStore();
}
