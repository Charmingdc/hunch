/* Free-mode AI route (/api/ai). Uses a shared Groq key held by the server (env.GROQ_API_KEY).
 * Daily free limits are enforced here, per client address and UTC day. User keys are never
 * accepted on this route; BYOK requests go directly to the chosen provider through /api/proxy. */

const FREE_LIMITS = { agentMessages: 40, aiSummaries: 12 };
const DEFAULT_MODEL = "openai/gpt-oss-120b";
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

/* Fallback store for local dev (Node has no Cache API). */
const memoryUsage = new Map();

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extraHeaders },
  });
}

function errorResponse(message, status, code, extraHeaders = {}) {
  return json({ error: { message, code } }, status, extraHeaders);
}

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

function secondsUntilUtcMidnight() {
  const now = new Date();
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(60, Math.ceil((end - now.getTime()) / 1000));
}

function clientId(request) {
  const h = request.headers;
  const ip =
    h.get("cf-connecting-ip") ||
    (h.get("x-forwarded-for") || "").split(",")[0].trim() ||
    h.get("x-real-ip") ||
    "local";
  return ip.slice(0, 96);
}

function emptyUsage(day) {
  return { day, agentMessages: 0, aiSummaries: 0 };
}

function hasEdgeCache() {
  return typeof caches !== "undefined" && caches && caches.default;
}

function cacheRequest(client, day) {
  return new Request(`https://hunch.internal/__free-ai-usage/${day}/${encodeURIComponent(client)}`);
}

async function readUsage(client, day) {
  if (hasEdgeCache()) {
    try {
      const hit = await caches.default.match(cacheRequest(client, day));
      if (hit) {
        const data = await hit.json();
        if (data && data.day === day) return { ...emptyUsage(day), ...data };
      }
      return emptyUsage(day);
    } catch {
      /* fall through to memory */
    }
  }
  const mem = memoryUsage.get(`${client}:${day}`);
  if (mem) return { ...emptyUsage(day), ...mem };
  // Keep the local dev map small.
  if (memoryUsage.size > 5000) memoryUsage.clear();
  return emptyUsage(day);
}

async function writeUsage(client, usage) {
  if (hasEdgeCache()) {
    try {
      await caches.default.put(
        cacheRequest(client, usage.day),
        new Response(JSON.stringify(usage), {
          headers: {
            "content-type": "application/json",
            "cache-control": `max-age=${secondsUntilUtcMidnight()}`,
          },
        })
      );
      return;
    } catch {
      /* fall through to memory */
    }
  }
  memoryUsage.set(`${client}:${usage.day}`, usage);
}

function remainingFrom(usage) {
  return {
    agentMessages: Math.max(0, FREE_LIMITS.agentMessages - usage.agentMessages),
    aiSummaries: Math.max(0, FREE_LIMITS.aiSummaries - usage.aiSummaries),
  };
}

function usageHeaders(usage) {
  const rem = remainingFrom(usage);
  return {
    "x-hunch-remaining-agent": String(rem.agentMessages),
    "x-hunch-remaining-summary": String(rem.aiSummaries),
  };
}

function upstreamMessage(text, status) {
  try {
    const parsed = JSON.parse(text);
    return parsed?.error?.message || parsed?.message || `Groq error ${status}.`;
  } catch {
    return text.slice(0, 200) || `Groq error ${status}.`;
  }
}

async function handleStatus(request, env) {
  const day = dayKey();
  const usage = await readUsage(clientId(request), day);
  const apiKey = typeof env?.GROQ_API_KEY === "string" ? env.GROQ_API_KEY.trim() : "";
  return json({
    ok: true,
    configured: !!apiKey,
    model: (typeof env?.GROQ_MODEL === "string" && env.GROQ_MODEL.trim()) || DEFAULT_MODEL,
    limits: FREE_LIMITS,
    remaining: remainingFrom(usage),
    day,
  });
}

async function handleChat(request, env) {
  const apiKey = typeof env?.GROQ_API_KEY === "string" ? env.GROQ_API_KEY.trim() : "";
  if (!apiKey) {
    return errorResponse(
      "Free AI is not set up on this server yet. Add your own Groq or Gemini key in Settings → AI provider, or ask the server owner to set GROQ_API_KEY.",
      503,
      "free_ai_unconfigured"
    );
  }

  if (Number(request.headers.get("content-length") || 0) > 200_000) {
    return errorResponse("Request is too large.", 413, "too_large");
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Request body must be JSON.", 400, "bad_json");
  }
  if (!body || typeof body !== "object") return errorResponse("Request body must be JSON.", 400, "bad_json");

  if (!Array.isArray(body.messages) || !body.messages.length) {
    return errorResponse("messages must be a non-empty array.", 400, "bad_messages");
  }
  if (body.messages.length > 24) return errorResponse("Too many messages in one request.", 400, "bad_messages");

  const messages = [];
  let totalChars = 0;
  for (const m of body.messages) {
    if (!m || typeof m !== "object" || typeof m.content !== "string") {
      return errorResponse("Each message needs a role and text content.", 400, "bad_messages");
    }
    if (m.role !== "system" && m.role !== "user" && m.role !== "assistant" && m.role !== "tool") {
      return errorResponse("Message role must be system, user, assistant or tool.", 400, "bad_messages");
    }
    totalChars += m.content.length;
    if (totalChars > 24_000) return errorResponse("Conversation is too long for one request.", 400, "too_long");
    const msg = { role: m.role, content: m.content.slice(0, 12_000) };
    if (m.role === "tool" && typeof m.tool_call_id === "string") msg.tool_call_id = m.tool_call_id;
    if (m.role === "assistant" && Array.isArray(m.tool_calls)) msg.tool_calls = m.tool_calls;
    messages.push(msg);
  }

  const purpose = body.purpose === "summary" ? "summary" : "agent";
  const kind = purpose === "summary" ? "aiSummaries" : "agentMessages";
  const client = clientId(request);
  const day = dayKey();
  const usage = await readUsage(client, day);

  if (usage[kind] >= FREE_LIMITS[kind]) {
    const what = kind === "agentMessages" ? "agent messages" : "AI summaries";
    return errorResponse(
      `Free mode daily limit reached: ${FREE_LIMITS[kind]} ${what} per day. Switch to your own keys in Settings to continue now, or wait until 00:00 UTC.`,
      429,
      "free_limit",
      usageHeaders(usage)
    );
  }

  // Count the request before calling upstream, then refund if the call fails.
  usage[kind] += 1;
  await writeUsage(client, usage);

  const temperature = typeof body.temperature === "number" && Number.isFinite(body.temperature) ? Math.min(1, Math.max(0, body.temperature)) : 0.4;
  const maxTokens = typeof body.max_tokens === "number" && Number.isFinite(body.max_tokens) ? Math.min(2000, Math.max(64, Math.round(body.max_tokens))) : 700;
  const jsonMode = body.response_format && body.response_format.type === "json_object";
  const tools = Array.isArray(body.tools) ? body.tools : null;
  const toolChoice = typeof body.tool_choice === "string" ? body.tool_choice : null;
  const disableToolValidation = body.disable_tool_validation === true;
  const model = (typeof env?.GROQ_MODEL === "string" && env.GROQ_MODEL.trim()) || DEFAULT_MODEL;

  const refund = async () => {
    usage[kind] = Math.max(0, usage[kind] - 1);
    await writeUsage(client, usage);
  };

  let upstream;
  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        ...(tools ? { tools, tool_choice: toolChoice || "auto" } : {}),
        ...(disableToolValidation ? { disable_tool_validation: true } : {}),
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      await refund();
      if (res.status === 429) {
        return errorResponse(
          "The shared free AI is busy right now. Try again in a moment, or switch to your own keys in Settings.",
          429,
          "upstream_busy",
          usageHeaders(usage)
        );
      }
      if (res.status === 401 || res.status === 403) {
        return errorResponse("The shared free AI key was rejected by Groq. Use your own key in Settings for now.", 503, "upstream_auth");
      }
      return errorResponse(`Free AI error ${res.status}: ${upstreamMessage(text, res.status)}`, 502, "upstream_error");
    }
    upstream = await res.text();
  } catch {
    await refund();
    return errorResponse("The shared free AI could not be reached. Try again, or use your own key in Settings.", 502, "upstream_unreachable");
  }

  return new Response(upstream, {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...usageHeaders(usage),
    },
  });
}

/** Returns a Response for /api/ai requests, or null for every other path. */
export async function handleFreeAi(request, env = {}) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/ai") return null;
  if (request.method === "GET" || request.method === "HEAD") return handleStatus(request, env);
  if (request.method === "POST") return handleChat(request, env);
  return json({ error: "Method not allowed." }, 405, { allow: "GET, POST" });
}

export { FREE_LIMITS };
