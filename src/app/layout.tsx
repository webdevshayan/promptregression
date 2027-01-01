import type { Metadata } from "next";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://promptregression.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "PromptRegression — snapshot tests for prompts",
  description:
    "A GitHub Action that runs your prompts against a model pool on every PR and diffs the outputs against a baseline.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "PromptRegression",
    title: "PromptRegression — snapshot tests for prompts",
    description:
      "A GitHub Action that runs your prompts against a model pool on every PR and diffs the outputs against a baseline.",
    url: "/",
  },
  twitter: {
    card: "summary",
    title: "PromptRegression — snapshot tests for prompts",
    description:
      "A GitHub Action that runs your prompts against a model pool on every PR and diffs the outputs against a baseline.",
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: "PromptRegression",
      url: SITE_URL,
      description:
        "Snapshot tests for prompts: run prompts against a model pool on every PR and diff the outputs against a recorded baseline.",
    },
    {
      "@type": "SoftwareApplication",
      name: "PromptRegression",
      url: SITE_URL,
      description:
        "A GitHub Action that catches prompt drift in review, not in production, with a pass/regression table on every PR.",
    },
  ],
};

const themeInit = `(function(){try{var t=localStorage.getItem('pr-theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="min-h-screen antialiased">
        <div className="tile-bg pointer-events-none fixed inset-0" aria-hidden="true" />
        <header className="relative border-b border-stone-200/70">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
            <a href="/" className="font-serif text-2xl tracking-tight">
              prompt<span className="text-amber-600">regression</span>
            </a>
            <nav className="flex items-center gap-5 text-sm">
              <a href="/baselines" className="text-stone-500 hover:text-amber-700">Baselines</a>
              <a href="/docs" className="text-stone-500 hover:text-amber-700">Docs</a>
              <ThemeToggle />
            </nav>
          </div>
        </header>
        <main className="relative mx-auto max-w-6xl px-6 py-10">{children}</main>
        <footer className="relative border-t border-stone-200/70 py-8 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-stone-400">
            Snapshot tests for prompts · nothing stored but your runs
          </p>
        </footer>
      </body>
    </html>
  );
}
