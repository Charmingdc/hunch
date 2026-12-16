export type AiProviderId = "groq" | "gemini";

export interface ApiKeys {
  groq: string;
  gemini: string;
  monid: string;
  pumpdata: string;
}

export interface Preferences {
  agentName: string;
  theme: "light" | "dark" | "system";
  aiProvider: AiProviderId;
  groqModel: string;
  geminiModel: string;
  keywords: string[];
  refreshMinutes: number; // 0 = manual
  region: string; // Google Trends region code
  notifications: boolean;
  byok: boolean;
  savedDiscoveries: string[];
  dismissedDiscoveries: string[];
  seenDiscoveries: string[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  at: string;
  pending?: boolean;
  error?: boolean;
  chart?: number[];
  references?: { id: string; title: string }[];
}

export interface Evidence {
  title: string;
  url: string;
  source: string;
  snippet?: string;
  at?: string;
}

export interface TrendMetrics {
  novelty: number;
  velocity: number;
  crossPlatform: number;
  relevance: number;
  recency: number;
}

export interface TokenMetrics {
  novelty: number;
  liquidity: number;
  volume: number;
  relevance: number;
  recency: number;
}

export interface TokenInfo {
  address: string;
  chain: string;
  name: string;
  symbol: string;
  priceUsd?: number;
  priceChange1h?: number;
  priceChange6h?: number;
  priceChange24h?: number;
  liquidityUsd?: number;
  volume24h?: number;
  marketCap?: number;
  fdv?: number;
  pairCreatedAt?: string;
  ageHours?: number;
  dexId?: string;
  url?: string;
  imageUrl?: string;
}

export type DiscoveryKind = "trend" | "token";
export type TrendCategory = "website" | "meme" | "culture" | "tech" | "narrative";

export interface Discovery {
  id: string;
  kind: DiscoveryKind;
  category: TrendCategory | "token";
  title: string;
  summary: string;
  summarySource?: "ai" | "source";
  body?: string;
  imageUrl?: string;
  source: { name: string; url: string; provider: string; retrievedAt: string };
  discoveredAt: string;
  keywords: string[];
  trend?: TrendMetrics;
  tokenScore?: TokenMetrics;
  score: number;
  evidence: Evidence[];
  signals: { label: string; value: string }[];
  token?: TokenInfo;
  relatedTokens?: TokenInfo[];
  risks?: string[];
  observations?: string[];
  isDemo?: boolean;
  savedAt?: string;
}

export interface ProviderStatus {
  id: string;
  name: string;
  state: "ok" | "empty" | "error" | "skipped";
  count: number;
  detail: string;
  retrievedAt: string;
}

export interface DiscoveryResult {
  discoveries: Discovery[];
  statuses: ProviderStatus[];
  fetchedAt: string;
  demo: boolean;
}

export const FALLBACK_KEYWORDS = [
  "viral website",
  "internet experiment",
  "new meme",
  "brainrot",
  "internet culture",
  "AI tools",
  "memecoin",
  "pump.fun",
  "Solana",
];

export const DEFAULT_PREFS: Preferences = {
  agentName: "Galet",
  theme: "system",
  aiProvider: "groq",
  groqModel: "openai/gpt-oss-120b",
  geminiModel: "gemini-3.5-flash-lite",
  keywords: ["viral websites", "internet experiments", "memes", "internet culture", "AI", "memecoin"],
  refreshMinutes: 0,
  region: "US",
  notifications: false,
  byok: false,
  savedDiscoveries: [],
  dismissedDiscoveries: [],
  seenDiscoveries: [],
};

export const GROQ_MODELS = [
  { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B", note: "Best quality · free plan" },
  { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B", note: "Faster · free plan" },
  { id: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B", note: "Alternative voice · free plan" },
];

export const GEMINI_MODELS = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite", note: "Latest · free tier" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", note: "Fast · free tier available" },
  { id: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite", note: "Lightest · free tier" },
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", note: "Stronger reasoning · lower free limits" },
];
