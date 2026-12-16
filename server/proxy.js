/* Small same-origin proxy for provider APIs that block browser CORS.
 * Only allowlisted hosts are reachable. Credentials are forwarded to the
 * intended provider and are never stored. */

const ALLOWED_HOSTS = new Set([
  "trends.google.com",
  "api.monid.ai",
  "api.dexscreener.com",
  "api.geckoterminal.com",
  "pumpdata.fun",
  "api.groq.com",
  "generativelanguage.googleapis.com",
  // Keyless public social sources used in free mode
  "hn.algolia.com",
  "lemmy.world",
  "mastodon.social",
  "api.github.com",
]);

const FORWARD_HEADERS = ["accept", "content-type", "authorization", "x-api-key", "x-goog-api-key"];

function jsonError(message, status) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/** Returns a Response for /api/proxy requests, or null for every other path. */
export async function handleProxy(request) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/proxy") return null;

  const target = url.searchParams.get("url");
  if (!target) return jsonError("Missing url parameter.", 400);

  let targetUrl;
  try {
    targetUrl = new URL(target);
  } catch {
    return jsonError("Invalid url parameter.", 400);
  }
  if (targetUrl.protocol !== "https:" && targetUrl.protocol !== "http:") {
    return jsonError("Only http and https URLs are allowed.", 400);
  }
  if (!ALLOWED_HOSTS.has(targetUrl.hostname)) {
    return jsonError("This host is not allowed through the proxy.", 403);
  }

  const headers = new Headers();
  for (const name of FORWARD_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const init = { method: request.method, headers, redirect: "follow" };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  let upstream;
  try {
    upstream = await fetch(targetUrl.toString(), init);
  } catch {
    return jsonError("The provider could not be reached.", 502);
  }

  const out = new Headers();
  out.set("content-type", upstream.headers.get("content-type") || "application/json; charset=utf-8");
  out.set("cache-control", "no-store");
  return new Response(upstream.body, { status: upstream.status, headers: out });
}
