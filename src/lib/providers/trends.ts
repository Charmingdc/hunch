/* Google Trends adapter (daily trending searches RSS).
 * NOTE: trends.google.com does not send CORS headers for browsers. The request is isolated here so a
 * lightweight proxy can replace TRENDS_URL later. Failures are reported, never hidden. */

const TRENDS_URL = (geo: string) => `https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`;

export interface TrendItem {
  title: string;
  traffic?: string;
  pubDate?: string;
  newsTitle?: string;
  newsUrl?: string;
  newsSource?: string;
  picture?: string;
}

function tag(block: string, name: string): string | undefined {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, "i"));
  if (!m) return undefined;
  return m[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim();
}

export function parseTrendsRss(xml: string): TrendItem[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  return items
    .map((block) => {
      const title = tag(block, "title");
      if (!title) return null;
      const newsBlock = block.match(/<ht:news_item>[\s\S]*?<\/ht:news_item>/i)?.[0] || "";
      const item: TrendItem = {
        title,
        traffic: tag(block, "ht:approx_traffic"),
        pubDate: tag(block, "pubDate"),
        newsTitle: newsBlock ? tag(newsBlock, "ht:news_item_title") : undefined,
        newsUrl: newsBlock ? tag(newsBlock, "ht:news_item_url") : undefined,
        newsSource: newsBlock ? tag(newsBlock, "ht:news_item_source") : undefined,
        picture: tag(block, "ht:picture"),
      };
      return item;
    })
    .filter((x): x is TrendItem => !!x);
}

export async function fetchTrends(region: string, signal?: AbortSignal): Promise<TrendItem[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort);
  let res: Response;
  try {
    res = await fetch(TRENDS_URL(region), { signal: ctrl.signal });
  } catch {
    throw new Error("Browser could not read Google Trends (CORS, blocked, or no answer). This source needs a server-side proxy in a future build.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
  if (!res.ok) throw new Error(`Google Trends returned ${res.status}.`);
  const xml = await res.text();
  return parseTrendsRss(xml);
}
