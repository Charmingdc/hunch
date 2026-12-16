/* Monid social discovery adapter. Uses the free social endpoints on api.monid.ai with a user-supplied key.
 * Requests go through the same-origin /api/proxy to avoid browser CORS blocks. */
import type { Evidence } from "../../types";
import { proxiedFetch } from "../proxy";

const MONID_BASE = "https://api.monid.ai";
const MONID_PROVIDER = "sft"; // Monid social tools provider slug

export type SocialPlatform = "x" | "reddit" | "tiktok" | "youtube" | "hackernews" | "lemmy" | "mastodon" | "github";
export type SocialProvider = "monid" | "hackernews" | "lemmy" | "mastodon" | "github";

export interface SocialPost {
  id: string;
  platform: SocialPlatform;
  provider: SocialProvider;
  title: string;
  text: string;
  url: string;
  author?: string;
  createdAt?: string;
  likes?: number;
  comments?: number;
  views?: number;
  shares?: number;
}

function toNumber(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(/,/g, ""));
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function pick(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) if (obj[k] !== undefined && obj[k] !== null && obj[k] !== "") return obj[k];
  return undefined;
}

function findArray(output: unknown): Record<string, unknown>[] {
  if (Array.isArray(output)) return output.filter((x) => x && typeof x === "object") as Record<string, unknown>[];
  if (!output || typeof output !== "object") return [];
  const o = output as Record<string, unknown>;
  for (const key of ["items", "posts", "results", "data", "videos", "tweets", "list", "records"]) {
    if (Array.isArray(o[key])) return o[key] as Record<string, unknown>[];
  }
  if (o.output) return findArray(o.output);
  return [];
}

function normalize(raw: Record<string, unknown>, platform: SocialPlatform, index: number): SocialPost | null {
  const url = pick(raw, ["url", "link", "permalink", "tweetUrl", "postUrl", "webVideoUrl", "videoUrl"]);
  const text =
    pick(raw, ["text", "full_text", "title", "caption", "description", "content", "body", "post_text", "selftext"]) || "";
  if (typeof text !== "string" || !text.trim()) return null;
  const userRaw = pick(raw, ["author", "user", "username", "screen_name", "authorName", "channelName", "subreddit"]);
  const author =
    typeof userRaw === "string"
      ? userRaw
      : userRaw && typeof userRaw === "object"
        ? ((userRaw as Record<string, unknown>).name as string) ||
          ((userRaw as Record<string, unknown>).screen_name as string) ||
          ((userRaw as Record<string, unknown>).username as string)
        : undefined;
  const idRaw = pick(raw, ["id", "id_str", "post_id", "video_id"]);
  return {
    id: String(idRaw ?? `${platform}-${index}`),
    platform,
    provider: "monid",
    title: (pick(raw, ["title", "headline"]) as string) || "",
    text: text.trim(),
    url: typeof url === "string" ? url : "",
    author: typeof author === "string" ? author : undefined,
    createdAt: (pick(raw, ["createdAt", "created_at", "publishedAt", "date", "timestamp"]) as string) || undefined,
    likes: toNumber(pick(raw, ["likes", "likeCount", "like_count", "diggCount", "favorite_count", "score", "upvotes", "ups"])),
    comments: toNumber(pick(raw, ["comments", "commentCount", "comment_count", "num_comments", "replyCount"])),
    views: toNumber(pick(raw, ["views", "viewCount", "view_count", "playCount", "impressions"])),
    shares: toNumber(pick(raw, ["shares", "shareCount", "retweets", "retweet_count", "reposts"])),
  };
}

async function pollRun(runId: string, apiKey: string): Promise<unknown> {
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r, 2500));
    const res = await proxiedFetch(`${MONID_BASE}/v1/runs/${runId}`, { headers: { Authorization: `Bearer ${apiKey}` } });
    if (!res.ok) throw new Error(`Monid run status error ${res.status}`);
    const data = await res.json();
    if (["COMPLETED", "FAILED", "BLOCKED", "STOPPED", "TIMED_OUT"].includes(data.status)) {
      if (data.status !== "COMPLETED") throw new Error(`Monid run ended: ${data.status}`);
      return data.output;
    }
  }
  throw new Error("Monid run did not finish in time.");
}

export async function searchSocial(
  apiKey: string,
  query: string,
  platform: SocialPlatform,
  limit = 10,
  signal?: AbortSignal
): Promise<SocialPost[]> {
  if (!apiKey.trim()) throw new Error("No Monid API key set.");
  const res = await proxiedFetch(`${MONID_BASE}/v1/run`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      provider: MONID_PROVIDER,
      endpoint: `/free/${platform}/search`,
      input: { query, limit: Math.min(Math.max(limit, 1), platform === "tiktok" ? 20 : 10) },
    }),
    signal,
  });
  if (res.status === 202) {
    const data = await res.json();
    const output = await pollRun(data.runId, apiKey);
    return findArray(output)
      .map((r, i) => normalize(r, platform, i))
      .filter((p): p is SocialPost => !!p);
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Monid error ${res.status}: ${body.slice(0, 180)}`);
  }
  const data = await res.json();
  if (data.status && data.status !== "COMPLETED") throw new Error(`Monid run ${data.status}: ${data.reason || "no output"}`);
  const output = data.output ?? data;
  return findArray(output)
    .map((r, i) => normalize(r, platform, i))
    .filter((p): p is SocialPost => !!p);
}

export function postToTitle(post: SocialPost): string {
  const base = (post.title || post.text).replace(/\s+/g, " ").trim();
  return base.length > 96 ? `${base.slice(0, 93)}…` : base;
}

export function postToEvidence(post: SocialPost, sourceName: string): Evidence {
  return {
    title: postToTitle(post),
    url: post.url,
    source: sourceName,
    snippet: post.text.slice(0, 220),
    at: post.createdAt,
  };
}
