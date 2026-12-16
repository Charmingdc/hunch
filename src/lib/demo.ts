/* Clearly labelled demo data for interface development. NEVER mixed with real provider results silently. */
import type { Discovery, DiscoveryResult } from "../types";
import { scoreToken, scoreTrend, tokenMetrics } from "./ranking";

const now = new Date().toISOString();
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

const trendItems: Array<Partial<Discovery> & { title: string; summary: string; category: Discovery["category"]; keywords: string[]; trend: NonNullable<Discovery["trend"]> }> = [
  {
    title: "“Office-core” lo-fi web pages",
    summary: "Simple single-purpose web tools with no signup are being shared as a reaction to cluttered apps.",
    body: "DEMO CONTENT. Shows how a discovery detail reads: what it is, why it is spreading, and what to watch next. Replace with real provider results once keys are added.",
    category: "website",
    keywords: ["viral website", "web tool"],
    trend: { novelty: 0.82, velocity: 0.58, crossPlatform: 0.6, relevance: 0.78, recency: 0.9 },
    signals: [{ label: "Source", value: "Demo dataset" }, { label: "Category", value: "Website" }],
    evidence: [{ title: "Demo evidence: example discussion thread", url: "https://example.com/demo-thread", source: "Demo", snippet: "This is placeholder evidence for interface development." }],
    observations: ["Demo observation: interest is early and tied to a small set of creators."],
    risks: ["Demo only. Not a real finding."],
  },
  {
    title: "“Sleep-score” short-video format",
    summary: "Creators post mock sleep ratings of everyday objects in a deadpan format.",
    category: "meme",
    keywords: ["new meme", "short video"],
    trend: { novelty: 0.76, velocity: 0.72, crossPlatform: 0.8, relevance: 0.64, recency: 0.85 },
    signals: [{ label: "Source", value: "Demo dataset" }, { label: "Category", value: "Meme" }],
    evidence: [{ title: "Demo evidence: example short video", url: "https://example.com/demo-video", source: "Demo", snippet: "Placeholder evidence for interface development." }],
    observations: ["Demo observation: the format copies easily across languages."],
    risks: ["Demo only. Not a real finding."],
  },
  {
    title: "Small-model agent workflows",
    summary: "Builders describe running local agents on cheap mini models for routine tasks.",
    category: "tech",
    keywords: ["AI", "agent"],
    trend: { novelty: 0.6, velocity: 0.66, crossPlatform: 0.5, relevance: 0.72, recency: 0.88 },
    signals: [{ label: "Source", value: "Demo dataset" }, { label: "Category", value: "Technology" }],
    evidence: [{ title: "Demo evidence: example blog post", url: "https://example.com/demo-blog", source: "Demo", snippet: "Placeholder evidence for interface development." }],
    observations: ["Demo observation: cost savings drive sharing."],
    risks: ["Demo only. Not a real finding."],
  },
  {
    title: "“Slow internet” nostalgia reels",
    summary: "Reels that romanticise old web pages and loading screens are gaining shares.",
    category: "culture",
    keywords: ["internet culture", "slang"],
    trend: { novelty: 0.7, velocity: 0.4, crossPlatform: 0.45, relevance: 0.55, recency: 0.8 },
    signals: [{ label: "Source", value: "Demo dataset" }, { label: "Category", value: "Internet culture" }],
    evidence: [{ title: "Demo evidence: example post", url: "https://example.com/demo-post", source: "Demo", snippet: "Placeholder evidence for interface development." }],
    observations: ["Demo observation: mostly visual, low text footprint."],
    risks: ["Demo only. Not a real finding."],
  },
];

const demoToken = {
  address: "DemoMint1111111111111111111111111111111111",
  chain: "solana",
  name: "Demo Signal",
  symbol: "DEMO",
  priceUsd: 0.00042,
  liquidityUsd: 48000,
  volume24h: 61000,
  marketCap: 310000,
  fdv: 310000,
  pairCreatedAt: hoursAgo(5),
  ageHours: 5,
  dexId: "raydium",
  url: "https://example.com/demo-token",
};

export function buildDemoResult(): DiscoveryResult {
  const discoveries: Discovery[] = trendItems.map((item, i) => {
    const trend = item.trend!;
    return {
      id: `demo-trend-${i + 1}`,
      kind: "trend",
      category: item.category,
      title: item.title,
      summary: item.summary,
      body: item.body,
      source: { name: "Demo dataset", url: "https://example.com/demo", provider: "Hunch demo", retrievedAt: now },
      discoveredAt: now,
      keywords: item.keywords,
      trend,
      score: scoreTrend(trend),
      evidence: item.evidence || [],
      signals: item.signals || [],
      observations: item.observations,
      risks: item.risks,
      isDemo: true,
    };
  });

  const tm = tokenMetrics(demoToken, ["memecoin", "Solana"]);
  discoveries.push({
    id: "demo-token-1",
    kind: "token",
    category: "token",
    title: `Demo Signal (DEMO) — Solana`,
    summary: "DEMO token card. Shows contract, chain, liquidity, volume and age fields.",
    body: "DEMO CONTENT. This token does not exist. It only shows how the token panel looks.",
    source: { name: "Demo dataset", url: "https://example.com/demo", provider: "Hunch demo", retrievedAt: now },
    discoveredAt: now,
    keywords: ["memecoin", "Solana"],
    tokenScore: tm,
    score: scoreToken(tm),
    evidence: [],
    signals: [
      { label: "Chain", value: "Solana" },
      { label: "DEX", value: "raydium" },
    ],
    token: demoToken,
    observations: ["Demo observation: liquidity is small compared with market value."],
    risks: ["Demo only. Memecoins are high risk and can lose all value."],
    isDemo: true,
  });

  return {
    discoveries,
    statuses: [
      { id: "demo", name: "Demo dataset", state: "ok", count: discoveries.length, detail: "Clearly labelled demo data. Not real findings.", retrievedAt: now },
    ],
    fetchedAt: now,
    demo: true,
  };
}
