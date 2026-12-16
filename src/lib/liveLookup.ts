/* Live chat lookups: when a chat message asks about a coin or for live trends,
 * fetch real data from provider adapters and return a sourced block for the reply.
 * No provider result is invented. If providers fail, this returns null. */
import type { ChatMessage, TokenInfo } from "../types";
import { searchPairs, tokenByAddress } from "./providers/dexscreener";
import { fetchTrending } from "./providers/pumpdata";
import { fetchTrends } from "./providers/trends";
import { chainLabel, formatAge, formatUsd } from "./engine";

export interface LiveLookupOptions {
  region: string;
  pumpdataKey: string;
  history: ChatMessage[];
}

export interface LiveLookupResult {
  kind: "token" | "trends";
  /** Context block passed to the AI so its reply is grounded in live data. */
  context: string;
  /** Formatted, sourced text block shown as part of the chat reply. */
  text: string;
  /** Structured token data when kind is token, for inline charts and references. */
  token?: TokenInfo;
  tokens?: TokenInfo[];
}

const STOP = new Set(
  `address price market cap contract lookup look up the a an of for what whats what's it its it's that this coin token ticker info data live current now chart liquidity volume holders supply about more on in is are me tell latest news internet culture meme memes website websites viral trends trending happening hot today ca dex dexes`.split(/\s+/)
);

const EVM_RE = /\b0x[a-fA-F0-9]{40}\b/;
const SOL_RE = /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/;

function utcTime(iso: string): string {
  return `${iso.slice(11, 16)} UTC`;
}

async function withTimeout<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fn(ctrl.signal);
  } finally {
    clearTimeout(timer);
  }
}

function extractAddress(text: string): string | null {
  const evm = text.match(EVM_RE);
  if (evm) return evm[0];
  const sol = text.match(SOL_RE);
  return sol ? sol[0] : null;
}

function extractSymbol(text: string): string | null {
  const trimmed = text.trim();
  if (/^[A-Za-z0-9_]{2,20}$/.test(trimmed) && !STOP.has(trimmed.toLowerCase())) return trimmed;
  const dollar = text.match(/\$([a-zA-Z][a-zA-Z0-9_]{1,14})\b/);
  if (dollar) return dollar[1];
  const patterns = [
    /\b(?:coin|token|ticker)\s+(?:called\s+|named\s+)?\$?([a-zA-Z0-9_]{2,20})\b/i,
    /\b(?:price|market\s*cap|liquidity|volume|chart|contract(?:\s+address)?|ca)\s+(?:of|for)\s+\$?([a-zA-Z0-9_]{2,20})\b/i,
    /\blook\s*up\s+(?:the\s+)?(?:coin|token)?\s*\$?([a-zA-Z0-9_]{2,20})\b/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && !STOP.has(m[1].toLowerCase())) return m[1];
  }
  return null;
}

/** Short follow-up questions such as "what's its ca" reuse the token from earlier turns. */
function isFollowUp(text: string): boolean {
  return (
    /\b(ca|contract(?:\s+address)?|address|price|market\s*cap|liquidity|volume|chart|holders|dex(?:es)?)\b/i.test(text) ||
    /^\s*(?:what'?s|whats|what\s+is)?\s*(?:it'?s|its|it|that|this)\b/i.test(text)
  );
}

function findSymbolInHistory(history: ChatMessage[]): string | null {
  for (let i = history.length - 1; i >= 0; i--) {
    const content = history[i].content;
    const dollar = content.match(/\$([a-zA-Z][a-zA-Z0-9_]{1,14})\b/);
    if (dollar) return dollar[1];
    if (history[i].role === "user") {
      const direct = extractSymbol(content);
      if (direct) return direct;
    }
  }
  return null;
}

function isTrendRequest(text: string): boolean {
  return /\b(trending|what'?s\s+(?:hot|happening|going\s+on|new)|what\s+is\s+(?:hot|happening|trending)|rising\s+searches|google\s+trends|live\s+trends)\b/i.test(text);
}

function isCoinTrendRequest(text: string): boolean {
  return /\b(coin|coins|token|tokens|memecoin|memecoins|crypto)s?\b/i.test(text) && /\b(trending|hot|top|pumping|new|launches|movers)\b/i.test(text);
}

function tokenDisplayName(t: TokenInfo): string {
  return t.name.toLowerCase() === t.symbol.toLowerCase() ? `$${t.symbol}` : `${t.name} ($${t.symbol})`;
}

function formatTokenBlock(t: TokenInfo): string[] {
  const lines: string[] = [];
  lines.push(`${tokenDisplayName(t)} on ${chainLabel(t.chain)}${t.dexId ? ` · ${t.dexId}` : ""}`);
  const bits: string[] = [];
  if (t.priceUsd !== undefined) bits.push(`Price ${formatUsd(t.priceUsd)}`);
  if (t.liquidityUsd !== undefined) bits.push(`Liquidity ${formatUsd(t.liquidityUsd)}`);
  if (t.volume24h !== undefined) bits.push(`24h volume ${formatUsd(t.volume24h)}`);
  if (t.marketCap !== undefined) bits.push(`Market value ${formatUsd(t.marketCap)}`);
  if (t.ageHours !== undefined) bits.push(`Age ${formatAge(t.ageHours)}`);
  if (bits.length) lines.push(bits.join(" · "));
  lines.push(`Contract: ${t.address}`);
  if (t.url) lines.push(`Source: ${t.url}`);
  return lines;
}

async function lookupToken(address: string | null, symbol: string | null, opts: LiveLookupOptions): Promise<LiveLookupResult | null> {
  const retrievedAt = new Date().toISOString();
  const sources: string[] = [];
  const tokens: TokenInfo[] = [];

  const jobs: Promise<void>[] = [];
  if (address) {
    jobs.push(
      withTimeout(12000, (s) => tokenByAddress(address, s))
        .then((t) => {
          if (t) {
            tokens.push(t);
            if (!sources.includes("DEX Screener")) sources.push("DEX Screener");
          }
        })
        .catch(() => {})
    );
  } else if (symbol) {
    jobs.push(
      withTimeout(12000, (s) => searchPairs(symbol, s))
        .then((list) => {
          if (!list.length) return;
          const lower = symbol.toLowerCase();
          const exact = list.filter((t) => t.symbol.toLowerCase() === lower);
          tokens.push(...(exact.length ? exact : list).slice(0, 3));
          if (!sources.includes("DEX Screener")) sources.push("DEX Screener");
        })
        .catch(() => {})
    );
    jobs.push(
      withTimeout(12000, (s) => fetchTrending(opts.pumpdataKey, "6h", 30, s))
        .then((res) => {
          const lower = symbol.toLowerCase();
          const exact = res.coins.filter((c) => c.symbol.toLowerCase() === lower || c.name.toLowerCase() === lower);
          if (exact.length) {
            tokens.push(...exact.slice(0, 2));
            if (!sources.includes("PumpData")) sources.push("PumpData");
          }
        })
        .catch(() => {})
    );
  }

  await Promise.all(jobs);
  if (!tokens.length) return null;

  // Dedupe by chain+address, keep the deepest market data first.
  const seen = new Set<string>();
  const top: TokenInfo[] = [];
  const sorted = [...tokens].sort((a, b) => {
    const la = a.liquidityUsd ?? 0;
    const lb = b.liquidityUsd ?? 0;
    if (lb !== la) return lb - la;
    return (b.volume24h ?? 0) - (a.volume24h ?? 0);
  });
  for (const t of sorted) {
    const key = `${t.chain}:${t.address}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    top.push(t);
    if (top.length >= 3) break;
  }

  const label = `Live token data · ${sources.join(" + ") || "DEX Screener"} · retrieved ${utcTime(retrievedAt)}`;
  const lines: string[] = [label];
  top.forEach((t, i) => {
    if (i > 0) lines.push("");
    lines.push(...formatTokenBlock(t));
  });
  lines.push("");
  lines.push("Market data only, not financial advice.");

  const text = lines.join("\n");
  const context = `LIVE DATA (token lookup, retrieved ${retrievedAt}, sources: ${sources.join(", ") || "DEX Screener"}):\n${text}\nUse these exact values. Do not invent missing numbers. Mention the live source and that this is market data, not financial advice.`;
  return { kind: "token", context, text, token: top[0], tokens: top };
}

async function lookupCoinTrends(opts: LiveLookupOptions): Promise<LiveLookupResult | null> {
  try {
    const res = await withTimeout(12000, (s) => fetchTrending(opts.pumpdataKey, "6h", 8, s));
    const coins = res.coins.slice(0, 5);
    if (!coins.length) return null;
    const retrievedAt = new Date().toISOString();
    const lines: string[] = [`Live trending tokens · PumpData (${res.meta.window || "6h"})${res.meta.solUsd ? ` · SOL $${res.meta.solUsd}` : ""} · retrieved ${utcTime(retrievedAt)}`];
    coins.forEach((t, i) => {
      const bits: string[] = [];
      if (t.marketCap !== undefined) bits.push(`market value ${formatUsd(t.marketCap)}`);
      if (t.ageHours !== undefined) bits.push(formatAge(t.ageHours));
      lines.push(`${i + 1}. ${tokenDisplayName(t)} on ${chainLabel(t.chain)}${bits.length ? ` · ${bits.join(" · ")}` : ""} · contract ${t.address}`);
    });
    lines.push("");
    lines.push("Live market data only, not financial advice.");
    const text = lines.join("\n");
    const context = `LIVE DATA (trending tokens, retrieved ${retrievedAt}, source: PumpData):\n${text}\nUse these exact values and do not invent other tokens or numbers.`;
    return { kind: "trends", context, text };
  } catch {
    return null;
  }
}

async function lookupTrends(region: string): Promise<LiveLookupResult | null> {
  try {
    const items = await withTimeout(12000, (s) => fetchTrends(region, s));
    if (!items.length) return null;
    const retrievedAt = new Date().toISOString();
    const lines: string[] = [`Live search trends · Google Trends · region ${region} · retrieved ${utcTime(retrievedAt)}`];
    items.slice(0, 6).forEach((item, i) => {
      const extra = [item.traffic ? `volume ${item.traffic}` : "", item.newsTitle ? item.newsTitle : ""].filter(Boolean).join(" · ");
      lines.push(`${i + 1}. ${item.title}${extra ? ` — ${extra}` : ""}`);
    });
    lines.push("");
    lines.push(`Source: https://trends.google.com/trending?geo=${encodeURIComponent(region)}`);
    const text = lines.join("\n");
    const context = `LIVE DATA (search trends, retrieved ${retrievedAt}, source: Google Trends):\n${text}\nUse only these exact trending items.`;
    return { kind: "trends", context, text };
  } catch {
    return null;
  }
}

export async function lookupLive(message: string, opts: LiveLookupOptions): Promise<LiveLookupResult | null> {
  if (!navigator.onLine) return null;
  const address = extractAddress(message);
  const directSymbol = extractSymbol(message);
  let symbol = directSymbol;
  if (!symbol && !address && isFollowUp(message)) symbol = findSymbolInHistory(opts.history);

  if (symbol || address) return lookupToken(address, symbol, opts);
  if (isCoinTrendRequest(message)) return lookupCoinTrends(opts);
  if (isTrendRequest(message)) return lookupTrends(opts.region);
  return null;
}
