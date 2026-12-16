import type { TokenInfo } from "../../types";
import { proxiedFetch } from "../proxy";

const BASE = "https://api.geckoterminal.com/api/v2";

interface PoolAttributes {
  name?: string;
  address?: string;
  base_token_price_usd?: string;
  pool_created_at?: string;
  reserve_in_usd?: string;
  market_cap_usd?: string | null;
  fdv_usd?: string | null;
  volume_usd?: { h24?: string };
  base_token_price_native_currency?: string;
}

interface Pool {
  id?: string;
  attributes?: PoolAttributes;
  relationships?: { base_token?: { data?: { id?: string } }; dex?: { data?: { id?: string } } };
}

function num(v: string | null | undefined): number | undefined {
  if (v === null || v === undefined) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

export function mapNewPool(pool: Pool): TokenInfo | null {
  const a = pool.attributes;
  if (!a) return null;
  const id = pool.relationships?.base_token?.data?.id || "";
  const address = id.includes("_") ? id.split("_").slice(1).join("_") : pool.id?.split("_").slice(1).join("_");
  const nameAttr = a.name || "";
  const symbol = nameAttr.split(/\s*\/\s*/)[0] || "?";
  if (!address) return null;
  const created = a.pool_created_at ? new Date(a.pool_created_at) : undefined;
  return {
    address,
    chain: "solana",
    name: symbol,
    symbol,
    priceUsd: num(a.base_token_price_usd),
    liquidityUsd: num(a.reserve_in_usd),
    volume24h: num(a.volume_usd?.h24),
    marketCap: num(a.market_cap_usd),
    fdv: num(a.fdv_usd),
    pairCreatedAt: created?.toISOString(),
    ageHours: created ? Math.max(0, (Date.now() - created.getTime()) / 3_600_000) : undefined,
    dexId: pool.relationships?.dex?.data?.id,
    url: `https://www.geckoterminal.com/solana/pools/${a.address || ""}`,
  };
}

export async function fetchNewPools(network = "solana", signal?: AbortSignal): Promise<TokenInfo[]> {
  const res = await proxiedFetch(`${BASE}/networks/${network}/new_pools?page=1`, {
    headers: { Accept: "application/json;version=20230302" },
    signal,
  });
  if (!res.ok) throw new Error(`GeckoTerminal returned ${res.status}.`);
  const data = await res.json();
  const pools: Pool[] = Array.isArray(data?.data) ? data.data : [];
  return pools.map(mapNewPool).filter((t): t is TokenInfo => !!t);
}
