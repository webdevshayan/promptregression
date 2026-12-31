import * as core from "@actions/core";
import * as github from "@actions/github";
import { loadConfig } from "./config";
import { ConfigError } from "./config";
import { runSuite, updateBaselines } from "./runner";
import { baselineStoreFor } from "./baselines";
import { buildComment, formatConfigError, COMMENT_MARKER } from "./comment";

export interface ActionOutputs {
  passed: boolean;
  regressions: number;
  reportUrl?: string;
}

/** Entry point, separated from I/O glue for testability. */
export async function run(): Promise<ActionOutputs> {
  const configPath = core.getInput("config_path") || "promptregression.yml";
  const mode = (core.getInput("baseline_mode") || "compare") as "compare" | "update";
  const includeOutputs = (core.getInput("include_outputs") || "false") === "true";
  const failOnRegression = (core.getInput("fail_on_regression") || "true") === "true";
  const apiBaseUrl = core.getInput("api_base_url") || undefined;
  const apiKey = core.getInput("api_key") || undefined;
  const githubToken = core.getInput("github_token");

  if (apiKey) core.setSecret(apiKey);
  if (githubToken) core.setSecret(githubToken);
  for (const name of ["OPENAI_API_KEY", "OPENROUTER_API_KEY"]) {
    const v = process.env[name];
    if (v) core.setSecret(v);
  }

  const ctx = github.context;
  const repo = `${ctx.repo.owner}/${ctx.repo.repo}`;
  const sha = ctx.sha;
  const prNumber = ctx.payload.pull_request?.number;

  const baseline = baselineStoreFor(apiBaseUrl, apiKey);

  let results;
  try {
    const { config, configDir } = loadConfig(configPath);
    core.info(
      `Running ${config.prompts.length} prompt(s) × ${config.models.length} model config(s) — mode=${mode}`,
    );
    results = await runSuite(config, configDir, { repo, sha, env: process.env, baseline });
  } catch (e) {
    if (e instanceof ConfigError) {
      core.error(e.message);
      if (prNumber && githubToken) {
        await postComment(formatConfigError(e), prNumber, githubToken);
      }
      core.setFailed(e.message);
      throw e;
    }
    throw e;
  }

  const regressions = results.filter((r) => r.verdict === "regression").length;
  const errors = results.filter((r) => r.error).length;
  let baselinesWritten = 0;
  if (mode === "update") {
    baselinesWritten = await updateBaselines(results, { repo, sha, env: process.env, baseline });
    core.info(`Recorded ${baselinesWritten} baseline(s).`);
  }

  let reportUrl: string | undefined;
  if (apiBaseUrl && apiKey) {
    try {
      const res = await fetch(new URL("/api/runs", apiBaseUrl), {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": apiKey },
        body: JSON.stringify({
          repo,
          commit_sha: sha,
          pr_number: prNumber,
          results: results.map((r) => ({
            promptId: r.promptId,
            model: r.model,
            output: r.output,
            similarity: r.similarity,
            verdict: r.verdict,
            diff: { unified: r.diffUnified },
            costMicros: r.costMicros,
          })),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { run_id?: number };
        if (data.run_id) reportUrl = `${apiBaseUrl.replace(/\/$/, "")}/runs/${data.run_id}`;
      } else {
        core.warning(`dashboard run upload failed: HTTP ${res.status}`);
      }
    } catch (e) {
      core.warning(`dashboard unreachable: ${(e as Error).message}`);
    }
  }

  if (prNumber && githubToken) {
    const comment = buildComment(results, { repo, sha, mode, baselinesWritten, reportUrl, includeOutputs });
    await postComment(comment, prNumber, githubToken);
  }

  core.setOutput("passed", regressions === 0 && errors === 0 ? "true" : "false");
  core.setOutput("regressions", String(regressions));
  if (reportUrl) core.setOutput("report_url", reportUrl);
  core.summary
    .addHeading("PromptRegression")
    .addTable([
      [{ data: "Prompt", header: true }, { data: "Model", header: true }, { data: "Verdict", header: true }],
      ...results.map((r) => [r.promptId, r.model, r.error ?? r.verdict]),
    ])
    .write();

  const passed = regressions === 0 && errors === 0;
  if (!passed && failOnRegression) {
    core.setFailed(`PromptRegression: ${regressions} regression(s), ${errors} error(s).`);
  }
  return { passed, regressions, reportUrl };
}

async function postComment(body: string, prNumber: number, githubToken: string): Promise<void> {
  const octokit = github.getOctokit(githubToken);
  const ctx = github.context;
  const { data: comments } = await octokit.rest.issues.listComments({
    ...ctx.repo,
    issue_number: prNumber,
    per_page: 100,
  });
  const existing = comments.find((c) => c.body?.includes(COMMENT_MARKER));
  if (existing) {
    await octokit.rest.issues.updateComment({ ...ctx.repo, comment_id: existing.id, body });
  } else {
    await octokit.rest.issues.createComment({ ...ctx.repo, issue_number: prNumber, body });
  }
}

// Execute when run as the Action entrypoint (not under vitest).
if (process.env.VITEST === undefined && process.env.JEST === undefined) {
  run().catch((e) => {
    core.setFailed((e as Error).message);
  });
}
