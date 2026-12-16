/* Keyless public sources used in free mode. No API keys are needed.
 * Each source is independent: if one fails or rate-limits the request, the others still work. */
import { proxiedFetch } from "../proxy";
import type { SocialPost } from "./monid";

async function fetchJson(url: string, signal?: AbortSignal): Promise<any> {
  const res = await proxiedFetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function toNumber(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  return undefined;
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function searchHackerNews(query: string, limit: number, signal?: AbortSignal): Promise<SocialPost[]> {
  const url = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=${Math.min(limit, 20)}`;
  const data = await fetchJson(url, signal);
  const hits: any[] = Array.isArray(data?.hits) ? data.hits : [];
  const out: SocialPost[] = [];
  for (const h of hits) {
    const title = typeof h?.title === "string" ? h.title.trim() : "";
    if (!title || !h?.objectID) continue;
    out.push({
      id: String(h.objectID),
      platform: "hackernews",
      provider: "hackernews",
      title,
      text: title,
      url: typeof h.url === "string" && h.url ? h.url : `https://news.ycombinator.com/item?id=${h.objectID}`,
      author: typeof h.author === "string" ? h.author : undefined,
      createdAt: typeof h.created_at === "string" ? h.created_at : undefined,
      likes: toNumber(h.points),
      comments: toNumber(h.num_comments),
    });
  }
  return out;
}

async function searchLemmy(query: string, limit: number, signal?: AbortSignal): Promise<SocialPost[]> {
  const url = `https://lemmy.world/api/v3/search?q=${encodeURIComponent(query)}&type_=Posts&sort_=New&limit=${Math.min(limit, 20)}`;
  const data = await fetchJson(url, signal);
  const rows: any[] = Array.isArray(data?.posts) ? data.posts : [];
  const out: SocialPost[] = [];
  for (const row of rows) {
    const p = row?.post;
    if (!p || !p.id) continue;
    const name = typeof p.name === "string" ? p.name.trim() : "";
    const body = typeof p.body === "string" ? p.body.trim() : "";
    const text = [name, body].filter(Boolean).join("\n");
    if (!text) continue;
    const url = typeof p.ap_id === "string" && p.ap_id ? p.ap_id : `https://lemmy.world/post/${p.id}`;
    out.push({
      id: String(p.id),
      platform: "lemmy",
      provider: "lemmy",
      title: name,
      text,
      url,
      author: typeof row?.creator?.name === "string" ? row.creator.name : undefined,
      createdAt: typeof p.published === "string" ? p.published : undefined,
      likes: toNumber(row?.counts?.score),
      comments: toNumber(row?.counts?.comments),
    });
  }
  return out;
}

/** Mastodon public hashtag timeline. Uses the longest word in the query as the tag. */
function mastodonTag(query: string): string {
  const words = query
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ""))
    .filter((w) => w.length >= 2)
    .sort((a, b) => b.length - a.length);
  return (words[0] || "culture").toLowerCase();
}

async function searchMastodon(query: string, limit: number, signal?: AbortSignal): Promise<SocialPost[]> {
  const tag = encodeURIComponent(mastodonTag(query));
  const url = `https://mastodon.social/api/v1/timelines/tag/${tag}?limit=${Math.min(limit, 20)}`;
  const data = await fetchJson(url, signal);
  const posts: any[] = Array.isArray(data) ? data : [];
  const out: SocialPost[] = [];
  for (const s of posts) {
    const text = typeof s?.content === "string" ? stripHtml(s.content) : "";
    if (!text || !s?.id) continue;
    const author = typeof s?.account?.acct === "string" ? s.account.acct : typeof s?.account?.username === "string" ? s.account.username : undefined;
    out.push({
      id: String(s.id),
      platform: "mastodon",
      provider: "mastodon",
      title: "",
      text,
      url: typeof s.url === "string" && s.url ? s.url : typeof s.uri === "string" ? s.uri : "",
      author,
      createdAt: typeof s.created_at === "string" ? s.created_at : undefined,
      likes: toNumber(s.favourites_count),
      comments: toNumber(s.replies_count),
      shares: toNumber(s.reblogs_count),
    });
  }
  return out.filter((p) => p.url);
}

async function searchGitHub(query: string, limit: number, signal?: AbortSignal): Promise<SocialPost[]> {
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=${Math.min(limit, 10)}`;
  const data = await fetchJson(url, signal);
  const items: any[] = Array.isArray(data?.items) ? data.items : [];
  const out: SocialPost[] = [];
  for (const r of items) {
    const fullName = typeof r?.full_name === "string" ? r.full_name.trim() : "";
    if (!fullName || !r?.id || !r?.html_url) continue;
    const description = typeof r.description === "string" ? r.description.trim() : "";
    out.push({
      id: String(r.id),
      platform: "github",
      provider: "github",
      title: fullName,
      text: description ? `${fullName}: ${description}` : fullName,
      url: r.html_url,
      author: typeof r?.owner?.login === "string" ? r.owner.login : undefined,
      createdAt: typeof r.pushed_at === "string" ? r.pushed_at : typeof r.updated_at === "string" ? r.updated_at : undefined,
      likes: toNumber(r.stargazers_count),
      comments: toNumber(r.open_issues_count),
      shares: toNumber(r.forks_count),
    });
  }
  return out;
}

export interface KeylessSocialSource {
  id: "hackernews" | "lemmy" | "mastodon" | "github";
  name: string;
  search: (query: string, limit: number, signal?: AbortSignal) => Promise<SocialPost[]>;
}

export const KEYLESS_SOCIAL_SOURCES: KeylessSocialSource[] = [
  { id: "hackernews", name: "Hacker News", search: searchHackerNews },
  { id: "lemmy", name: "Lemmy", search: searchLemmy },
  { id: "mastodon", name: "Mastodon", search: searchMastodon },
  { id: "github", name: "GitHub", search: searchGitHub },
];
