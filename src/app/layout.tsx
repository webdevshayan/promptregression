import type { Metadata } from "next";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

export const metadata: Metadata = {
  title: "PromptRegression — snapshot tests for prompts",
  description:
    "A GitHub Action that runs your prompts against a model pool on every PR and diffs the outputs against a baseline.",
};

const themeInit = `(function(){try{var t=localStorage.getItem('pr-theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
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
