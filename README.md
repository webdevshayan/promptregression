# promptregression

**Snapshot tests for prompts.** A GitHub Action that runs your prompts against a
model pool on every PR, diffs the outputs against a recorded baseline, and
comments a pass/regression table — so prompt drift gets caught in review, not
in production.

```yaml
- uses: webdevshayan/promptregression@v1
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
  with:
    github_token: ${{ secrets.GITHUB_TOKEN }}
```

## How it works

1. You declare prompts, models, and assertions in `promptregression.yml`.
2. On each PR the Action runs every prompt × model (parallel, 30s per call).
3. Outputs are diffed against baselines (token-level similarity + assertions).
4. A single PR comment reports the verdict per prompt × model. Prompt and
   output content **never** appear in the comment unless you opt in with
   `include_outputs: true`.
5. New prompts are recorded as `baselined` — first sighting never fails.

Verdicts: `pass` · `regression` (assertion error or similarity < threshold) ·
`warn` (only warn-severity assertions failed) · `baselined` (new).

## Baselines

- **Local (default):** `.promptregression/baseline.json` committed in your repo.
  Run with `baseline_mode: update` on your baseline branch to refresh.
- **Remote:** pass `api_base_url` + `api_key` (a dashboard workspace key) and
  baselines/runs live server-side, with history and cost tracking in the
  dashboard.

## The dashboard

Self-host the Next.js app for run history, per-result diffs, baseline
management, and cost tracking:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fwebdevshayan%2Fpromptregression&env=DATABASE_URL&project-name=promptregression)

| Env var | Purpose |
|---|---|
| `DATABASE_URL` | `file:local.db` locally; your Turso `libsql://…` URL in prod |
| `PROMPTREGRESSION_API_KEY` | (not needed — workspace keys are created via `POST /api/workspaces` and shown once) |
| `LLM_PROVIDER` | `mock` for deterministic no-network runs |
| `OPENAI_API_KEY` / `OPENROUTER_API_KEY` | real model runs |
| `OPENAI_BASE_URL` | optional OpenAI-compatible gateway override |

```bash
npm ci && npm run db:push && npm run dev   # http://localhost:3000
```

## Security notes

- Workspace API keys are stored **hashed** (SHA-256) and shown exactly once.
- The Action masks every secret input via `core.setSecret` and never logs
  key material or prompt content.
- PR comments are content-free by default (verdicts, similarity, cost only).
- All dashboard API routes are workspace-scoped; cross-workspace reads return 404.

## Development

```bash
npm ci && npm test            # app unit + integration tests (mock provider)
cd action && npm ci && npm t  # action tests; npm run build refreshes action/dist
```

CI enforces that the committed `action/dist/index.js` matches the source
(stale bundles fail the build).

## Limitations (honest ones)

- Cost estimates use a small static price table; unknown models report $0.
- Similarity is token-level Jaccard — good drift detector, not a semantic judge.
- The Action reads baselines from the current checkout in `compare` mode; use
  `baseline_mode: update` on a dedicated branch to refresh baselines.

MIT licensed. Built by [webdevshayan](https://github.com/webdevshayan).
