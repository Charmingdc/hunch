import type { TokenInfo } from "../../types";
import { proxiedFetch } from "../proxy";

const BASE = "https://api.dexscreener.com/latest/dex";

interface Pair {
  chainId?: string;
  dexId?: string;
  url?: string;
  pairAddress?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  priceUsd?: string;
  priceChange?: { h1?: number; h6?: number; h24?: number };
  liquidity?: { usd?: number };
  volume?: { h24?: number; h6?: number; h1?: number };
  marketCap?: number;
  fdv?: number;
  pairCreatedAt?: number;
  info?: { imageUrl?: string };
}

export function pairToToken(p: Pair): TokenInfo | null {
  const base = p.baseToken;
  if (!base?.address || !base.symbol || !p.chainId) return null;
  const created = p.pairCreatedAt ? new Date(p.pairCreatedAt).toISOString() : undefined;
  return {
    address: base.address,
    chain: p.chainId,
    name: base.name || base.symbol,
    symbol: base.symbol,
    priceUsd: p.priceUsd ? Number(p.priceUsd) : undefined,
    priceChange1h: p.priceChange?.h1,
    priceChange6h: p.priceChange?.h6,
    priceChange24h: p.priceChange?.h24,
    liquidityUsd: p.liquidity?.usd,
    volume24h: p.volume?.h24,
    marketCap: p.marketCap ?? p.fdv,
    fdv: p.fdv,
    pairCreatedAt: created,
    ageHours: p.pairCreatedAt ? Math.max(0, (Date.now() - p.pairCreatedAt) / 3_600_000) : undefined,
    dexId: p.dexId,
    url: p.url,
    imageUrl: p.info?.imageUrl,
  };
}

export async function searchPairs(query: string, signal?: AbortSignal): Promise<TokenInfo[]> {
  const res = await proxiedFetch(`${BASE}/search?q=${encodeURIComponent(query)}`, { signal });
  if (!res.ok) throw new Error(`DEX Screener returned ${res.status}.`);
  const data = await res.json();
  const pairs: Pair[] = Array.isArray(data?.pairs) ? data.pairs : [];
  const tokens = pairs
    .map(pairToToken)
    .filter((t): t is TokenInfo => !!t && (t.liquidityUsd || 0) >= 5000)
    .sort((a, b) => (b.liquidityUsd || 0) - (a.liquidityUsd || 0));
  // one result per symbol+chain, keep the deepest pair
  const seen = new Set<string>();
  const out: TokenInfo[] = [];
  for (const t of tokens) {
    const key = `${t.chain}:${t.symbol.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out.slice(0, 8);
}

/** One token with its best pair (by liquidity) across chains for a contract address. */
export async function tokenByAddress(address: string, signal?: AbortSignal): Promise<TokenInfo | null> {
  const res = await proxiedFetch(`${BASE}/tokens/${encodeURIComponent(address)}`, { signal });
  if (!res.ok) throw new Error(`DEX Screener returned ${res.status}.`);
  const data = await res.json();
  const pairs: Pair[] = Array.isArray(data?.pairs) ? data.pairs : [];
  const tokens = pairs
    .map(pairToToken)
    .filter((t): t is TokenInfo => !!t)
    .sort((a, b) => (b.liquidityUsd || 0) - (a.liquidityUsd || 0));
  return tokens[0] || null;
}
