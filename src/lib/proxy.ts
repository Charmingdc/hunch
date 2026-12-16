/* Same-origin proxy for provider requests. Works on the deployed worker and in Vite dev.
 * Some public token APIs rate-limit the shared worker address, so a failed proxy call
 * falls back to a direct browser request when the provider allows it. */
export function proxyUrl(url: string): string {
  return `/api/proxy?url=${encodeURIComponent(url)}`;
}

export async function proxiedFetch(url: string, init?: RequestInit): Promise<Response> {
  let proxied: Response | null = null;
  let proxyError: unknown = null;
  try {
    proxied = await fetch(proxyUrl(url), init);
  } catch (err) {
    if (init?.signal?.aborted) throw err;
    proxyError = err;
  }
  const retryDirect = !proxied || proxied.status === 429 || proxied.status === 502 || proxied.status === 503 || proxied.status === 504;
  if (!retryDirect) return proxied as Response;
  try {
    return await fetch(url, init);
  } catch (err) {
    if (init?.signal?.aborted) throw err;
    if (proxied) return proxied;
    throw proxyError || err;
  }
}
