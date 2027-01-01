import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/docs" },
};

const workflowExample = `name: Prompt Regression
on:
  pull_request:
jobs:
  prompts:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0   # baseline diffing needs the base branch
      - uses: webdevshayan/promptregression@v1
        env:
          OPENAI_API_KEY: \${{ secrets.OPENAI_API_KEY }}
        with:
          github_token: \${{ secrets.GITHUB_TOKEN }}
          config_path: promptregression.yml
          # include_outputs: true          # opt-in: post prompt outputs in the PR comment
          # baseline_mode: update          # on a baseline branch, record new baselines
          # api_base_url: https://your-dashboard.vercel.app
          # api_key: \${{ secrets.PROMPTREGRESSION_API_KEY }}`;

const configExample = `version: 1

models:
  - id: gpt4o
    provider: openai-compatible
    model: gpt-4o
    temperature: 0
  - id: mini
    provider: openai-compatible
    model: gpt-4o-mini
  - id: mock
    provider: mock
    model: mock-1          # deterministic — great for CI without keys

prompts:
  - id: summarize-refund-policy
    text: "Summarize our refund policy in one sentence: 30 days, unused items, receipt required."
    assertions:
      - type: contains
        value: "30 days"
      - type: length_max
        value: "220"
  - id: support-tone
    file: prompts/support.txt
    models: [gpt4o, mini]
    threshold: 0.85        # similarity floor vs baseline (default 0.85)
    assertions:
      - type: not_contains
        value: "I cannot"
        severity: warn`;

export default function DocsPage() {
  return (
    <>
      <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-stone-400">Docs</p>
      <h1 className="mt-2 font-serif text-4xl leading-tight">Wire it up in five minutes.</h1>

      <section className="mt-10 grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-amber-700">Workflow</h2>
          <pre className="mt-3 overflow-auto rounded-2xl bg-stone-950 p-5 font-mono text-xs leading-relaxed text-stone-300">
            {workflowExample}
          </pre>
        </div>
        <div>
          <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-amber-700">promptregression.yml</h2>
          <pre className="mt-3 overflow-auto rounded-2xl bg-stone-950 p-5 font-mono text-xs leading-relaxed text-stone-300">
            {configExample}
          </pre>
        </div>
      </section>

      <section className="mt-10 rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <h2 className="font-serif text-2xl">How verdicts work</h2>
        <ul className="mt-4 space-y-2 text-sm text-stone-600">
          <li><strong className="text-stone-900">pass</strong> — assertions hold and similarity ≥ threshold.</li>
          <li><strong className="text-stone-900">regression</strong> — an error-severity assertion failed or similarity dropped below threshold.</li>
          <li><strong className="text-stone-900">warn</strong> — only warn-severity assertions failed; the check still passes.</li>
          <li><strong className="text-stone-900">baselined</strong> — first sighting: output recorded, never fails.</li>
        </ul>
        <p className="mt-4 text-sm text-stone-500">
          Baselines live in-repo (<code className="font-mono text-xs">.promptregression/baseline.json</code>) or remote
          via the dashboard API. Prompt content never appears in PR comments unless you pass
          <code className="mx-1 font-mono text-xs">include_outputs: true</code> — pass/fail and similarity go out by default.
        </p>
      </section>
    </>
  );
}
