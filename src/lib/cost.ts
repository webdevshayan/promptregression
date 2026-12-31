import type { PRModel } from "./config";

/** Micro-dollars per 1K tokens (input, output). Unknown models cost 0 — flagged, not guessed. */
const PRICE_TABLE: Record<string, [number, number]> = {
  "gpt-4o": [2.5, 10],
  "gpt-4o-mini": [0.15, 0.6],
  "gpt-4.1": [2, 8],
  "gpt-4.1-mini": [0.4, 1.6],
  "gpt-4.1-nano": [0.1, 0.4],
  "o4-mini": [1.1, 4.4],
};

export function costMicros(model: PRModel, tokensIn: number, tokensOut: number): number {
  const price = PRICE_TABLE[model.model];
  if (!price) return 0;
  const micro = price[0] * (tokensIn / 1000) * 1_000_000 + price[1] * (tokensOut / 1000) * 1_000_000;
  return Math.round(micro);
}

export function knownModel(model: PRModel): boolean {
  return PRICE_TABLE[model.model] !== undefined;
}

export function formatCost(micros: number): string {
  return `$${(micros / 1_000_000).toFixed(4)}`;
}
