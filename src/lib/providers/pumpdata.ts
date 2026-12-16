/* PumpData (pumpdata.fun) adapter: Solana launchpad trending coins and recent launches. */
import type { TokenInfo } from "../../types";
import { proxiedFetch } from "../proxy";

const BASE = "https://pumpdata.fun";

interface TrendingCoin {
  mint?: string;
  name?: string;
  symbol?: string;
  created?: string;
  age_min?: number;
  market_cap_usd_now?: number;
  market_cap_sol_now?: number;
  net_sol?: number;
  net_sol_1h?: number;
  buy_sol?: number;
  sell_sol?: number;
  trades?: number;
  buyers_in_window?: number;
  largest_buy_sol?: number;
  graduated?: boolean;
  venue_now?: string;
  buy?: string;
  last_trade?: string;
}

export interface PumpDataResult {
  coins: TokenInfo[];
  meta: { asOf?: string; window?: string; solUsd?: number; lane?: string; graduated?: boolean; netSol?: number; buyers?: number; trades?: number };
}

export async function fetchTrending(apiKey: string, window: "1h" | "6h" | "12h" = "6h", limit = 12, signal?: AbortSignal): Promise<PumpDataResult> {
  const res = await proxiedFetch(`${BASE}/trending.json?window=${window}&lane=both&limit=${limit}`, {
    headers: apiKey.trim() ? { "x-api-key": apiKey.trim() } : undefined,
    signal,
  });
  if (!res.ok) throw new Error(`PumpData returned ${res.status}.`);
  const data = await res.json();
  const solUsd = Number(data?.sol_usd) || undefined;
  const raw: (TrendingCoin & { lane?: string })[] = [...(Array.isArray(data?.hot) ? data.hot : []), ...(Array.isArray(data?.new) ? data.new : [])].slice(0, limit + 6);
  const coins: TokenInfo[] = raw
    .filter((c) => c.mint && c.symbol)
    .map((c) => ({
      address: c.mint as string,
      chain: "solana",
      name: c.name || c.symbol || "Unknown",
      symbol: c.symbol as string,
      marketCap: c.market_cap_usd_now,
      volume24h: undefined,
      liquidityUsd: undefined,
      pairCreatedAt: c.created,
      ageHours: typeof c.age_min === "number" ? c.age_min / 60 : undefined,
      url: `https://pumpdata.fun/buy/${c.mint}`,
      dexId: c.venue_now || "pump.fun",
    }));
  return {
    coins,
    meta: { asOf: data?.as_of, window: data?.window || window, solUsd },
  };
}

export interface LaunchInfo {
  mint: string;
  createdAt?: string;
}

/** Recent pump.fun launches (last ~10 minutes by default). */
export async function fetchRecentLaunches(apiKey: string, limit = 8, signal?: AbortSignal): Promise<LaunchInfo[]> {
  const res = await proxiedFetch(`${BASE}/launches/since.json`, {
    headers: apiKey.trim() ? { "x-api-key": apiKey.trim() } : undefined,
    signal,
  });
  if (!res.ok) throw new Error(`PumpData launches returned ${res.status}.`);
  const data = await res.json();
  const columns: string[] = Array.isArray(data?.columns) ? data.columns : [];
  const rows: unknown[][] = Array.isArray(data?.launches) ? data.launches : [];
  const mintIdx = columns.indexOf("mint");
  const createdIdx = columns.indexOf("created");
  if (mintIdx < 0) return [];
  return rows
    .slice(-limit)
    .map((row) => ({
      mint: String(row[mintIdx] ?? ""),
      createdAt: createdIdx >= 0 ? String(row[createdIdx] ?? "") : undefined,
    }))
    .filter((l) => l.mint)
    .reverse();
}
