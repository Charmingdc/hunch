/* Heuristic ranking for trend and token discoveries. Scores are 0..1 and explainable, not predictions. */
import type { TokenInfo, TokenMetrics, TrendMetrics } from "../types";

export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function keywordOverlap(title: string, text: string, keywords: string[]): number {
  if (!keywords.length) return 0.35;
  const hay = `${title} ${text}`.toLowerCase();
  let hits = 0;
  for (const kw of keywords) {
    const parts = kw.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
    if (!parts.length) continue;
    if (parts.some((p) => hay.includes(p))) hits += 1;
  }
  return clamp01(hits / Math.min(keywords.length, 3));
}

export function recencyFromIso(iso: string | undefined, halfLifeHours = 24): number {
  if (!iso) return 1;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return 1;
  const ageH = Math.max(0, (Date.now() - t) / 3_600_000);
  return clamp01(Math.exp(-ageH / (halfLifeHours * 2)));
}

export function engagementVelocity(likes = 0, comments = 0, shares = 0, views = 0): number {
  const score = likes + comments * 2 + shares * 2 + views / 100;
  if (score <= 0) return 0.25;
  return clamp01(Math.log10(score + 1) / 4.5); // ~31k → 1
}

const GENERIC = new Set([
  "ai", "meme", "memes", "crypto", "news", "viral", "internet", "culture", "trend", "trends", "token", "solana", "tech", "tools", "website", "websites",
]);

export function keywordNovelty(keywords: string[]): number {
  if (!keywords.length) return 0.5;
  let specific = 0;
  for (const kw of keywords) {
    const words = kw.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.some((w) => !GENERIC.has(w) && w.length > 3)) specific += 1;
  }
  return clamp01(0.35 + 0.65 * (specific / keywords.length));
}

export function scoreTrend(m: TrendMetrics): number {
  return clamp01(m.novelty * 0.25 + m.velocity * 0.25 + m.crossPlatform * 0.2 + m.relevance * 0.2 + m.recency * 0.1);
}

export function scoreToken(m: TokenMetrics): number {
  return clamp01(m.novelty * 0.25 + m.liquidity * 0.2 + m.volume * 0.2 + m.relevance * 0.2 + m.recency * 0.15);
}

export function tokenMetrics(token: TokenInfo, keywords: string[]): TokenMetrics {
  const ageH = token.ageHours ?? 999;
  const novelty = clamp01(1 - Math.log10(ageH + 1) / 3); // under ~1h ≈ 1, ~1000h ≈ 0
  const liq = token.liquidityUsd || 0;
  const liquidity = clamp01(Math.log10(liq + 1) / 7); // $10M ≈ 1
  const vol = token.volume24h || 0;
  const volume = liq > 0 ? clamp01(vol / liq / 3) : vol > 0 ? 0.4 : 0.1;
  const relevance = keywordOverlap(token.name, token.symbol, keywords);
  const recency = clamp01(Math.exp(-ageH / 72));
  return { novelty, liquidity, volume, relevance, recency };
}

export function trendLevel(score: number): { label: string; arrows: string } {
  if (score >= 0.75) return { label: "Rising fast", arrows: "▲▲▲" };
  if (score >= 0.55) return { label: "Warming up", arrows: "▲▲" };
  if (score >= 0.35) return { label: "Early signal", arrows: "▲" };
  return { label: "Quiet", arrows: "·" };
}

export function scoreBreakdown(kind: "trend" | "token", metrics: TrendMetrics | TokenMetrics | undefined) {
  if (!metrics) return [];
  if (kind === "trend") {
    const m = metrics as TrendMetrics;
    return [
      { label: "Novelty", value: m.novelty, weight: 25 },
      { label: "Mention velocity", value: m.velocity, weight: 25 },
      { label: "Cross-platform spread", value: m.crossPlatform, weight: 20 },
      { label: "Keyword relevance", value: m.relevance, weight: 20 },
      { label: "Recency", value: m.recency, weight: 10 },
    ];
  }
  const m = metrics as TokenMetrics;
  return [
    { label: "Novelty", value: m.novelty, weight: 25 },
    { label: "Liquidity", value: m.liquidity, weight: 20 },
    { label: "Trading volume", value: m.volume, weight: 20 },
    { label: "Keyword relevance", value: m.relevance, weight: 20 },
    { label: "Recency", value: m.recency, weight: 15 },
  ];
}
