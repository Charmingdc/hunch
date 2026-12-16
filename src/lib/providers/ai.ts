import type { AiProviderId } from "../../types";
import { proxiedFetch } from "../proxy";
import { syncServerUsage } from "../storage";

export interface AiConfig {
  provider: AiProviderId;
  apiKey: string;
  model: string;
  /** True when requests go through Hunch's /api/ai route with the shared server key. */
  free?: boolean;
}

export interface Turn {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AiOptions {
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  purpose?: "agent" | "summary";
}

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface AiToolResult {
  content: string;
  toolCalls: ToolCall[];
}

export interface FreeAiStatus {
  ok: boolean;
  configured: boolean;
  model: string;
  limits: { agentMessages: number; aiSummaries: number };
  remaining: { agentMessages: number; aiSummaries: number };
  day: string;
}

function readableError(status: number, body: string, provider: AiProviderId): Error {
  let detail = body.slice(0, 260);
  try {
    const parsed = JSON.parse(body);
    detail = parsed?.error?.message || parsed?.message || detail;
  } catch {
    /* keep raw text */
  }
  if (status === 401 || status === 403) return new Error(`${provider === "groq" ? "Groq" : "Gemini"} rejected the API key (${status}). Check the key in Settings. ${detail}`);
  if (status === 429) return new Error(`${provider === "groq" ? "Groq" : "Gemini"} rate limit reached (429). Wait a moment or switch model. ${detail}`);
  return new Error(`${provider === "groq" ? "Groq" : "Gemini"} error ${status}: ${detail}`);
}

async function fetchWithTimeout(url: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  const onAbort = () => ctrl.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    return await proxiedFetch(url, { ...init, signal: ctrl.signal });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw new Error("The AI request timed out.");
    throw new Error("Could not reach the AI provider through the proxy. Check your connection.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

async function callGroq(cfg: AiConfig, messages: Turn[], opts: AiOptions): Promise<string> {
  const res = await fetchWithTimeout(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: opts.temperature ?? 0.4,
        max_tokens: opts.maxTokens ?? 700,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
    },
    opts.signal
  );
  if (!res.ok) throw readableError(res.status, await res.text(), "groq");
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Groq returned an empty response.");
  return content;
}

async function callGemini(cfg: AiConfig, messages: Turn[], opts: AiOptions): Promise<string> {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
      body: JSON.stringify({
        ...(system ? { system_instruction: { parts: [{ text: system }] } } : {}),
        contents,
        generationConfig: {
          temperature: opts.temperature ?? 0.4,
          maxOutputTokens: opts.maxTokens ?? 700,
          ...(opts.json ? { responseMimeType: "application/json" } : {}),
        },
      }),
    },
    opts.signal
  );
  if (!res.ok) throw readableError(res.status, await res.text(), "gemini");
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("");
  if (!text) throw new Error("Gemini returned an empty response.");
  return text;
}

function syncFreeHeaders(res: Response): void {
  const agent = res.headers.get("x-hunch-remaining-agent");
  const summary = res.headers.get("x-hunch-remaining-summary");
  const remaining: { agentMessages?: number; aiSummaries?: number } = {};
  if (agent !== null && Number.isFinite(Number(agent))) remaining.agentMessages = Number(agent);
  if (summary !== null && Number.isFinite(Number(summary))) remaining.aiSummaries = Number(summary);
  if (Object.keys(remaining).length) syncServerUsage(remaining);
}

async function callFreeRoute(messages: Turn[], opts: AiOptions): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  const onAbort = () => ctrl.abort();
  opts.signal?.addEventListener("abort", onAbort);
  let res: Response;
  try {
    res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages,
        temperature: opts.temperature ?? 0.4,
        max_tokens: opts.maxTokens ?? 700,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
        purpose: opts.purpose || "agent",
      }),
      signal: ctrl.signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw new Error("The AI request timed out.");
    throw new Error("Could not reach the Hunch free AI route. Check your connection.");
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", onAbort);
  }

  syncFreeHeaders(res);
  if (!res.ok) {
    const body = await res.text();
    let message = body.slice(0, 260);
    try {
      const parsed = JSON.parse(body);
      message = parsed?.error?.message || parsed?.message || message;
    } catch {
      /* keep raw text */
    }
    if (res.status === 404) {
      throw new Error("The free AI route is not available on this server. Add your own Groq or Gemini key in Settings → AI provider.");
    }
    throw new Error(message || `Free AI error ${res.status}.`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Free AI returned an empty response.");
  return content;
}

export async function callAi(cfg: AiConfig, messages: Turn[], opts: AiOptions = {}): Promise<string> {
  if (cfg.free) return callFreeRoute(messages, opts);
  if (!cfg.apiKey.trim()) throw new Error("No API key is set for this AI provider. Add one in Settings → AI provider.");
  return cfg.provider === "groq" ? callGroq(cfg, messages, opts) : callGemini(cfg, messages, opts);
}

async function callGroqWithTools(cfg: AiConfig, messages: any[], tools: any[], opts: AiOptions): Promise<AiToolResult> {
  const res = await fetchWithTimeout(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: opts.temperature ?? 0.4,
        max_tokens: opts.maxTokens ?? 700,
        tools,
        tool_choice: "auto",
        disable_tool_validation: true,
      }),
    },
    opts.signal
  );
  if (!res.ok) throw readableError(res.status, await res.text(), "groq");
  const data = await res.json();
  const msg = data?.choices?.[0]?.message || {};
  const content = typeof msg.content === "string" ? msg.content : "";
  const toolCalls: ToolCall[] = Array.isArray(msg.tool_calls)
    ? msg.tool_calls.map((tc: any) => ({
        id: tc.id || `call_${Math.random().toString(36).slice(2)}`,
        type: "function",
        function: { name: tc.function?.name || "", arguments: tc.function?.arguments || "{}" },
      }))
    : [];
  return { content, toolCalls };
}

async function callGeminiWithTools(cfg: AiConfig, messages: Turn[], tools: any[], opts: AiOptions): Promise<AiToolResult> {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const functionDeclarations = tools.map((t: any) => ({
    name: t.function.name,
    description: t.function.description,
    parameters: t.function.parameters,
  }));
  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
      body: JSON.stringify({
        ...(system ? { system_instruction: { parts: [{ text: system }] } } : {}),
        contents,
        tools: [{ functionDeclarations }],
        generationConfig: { temperature: opts.temperature ?? 0.4, maxOutputTokens: opts.maxTokens ?? 700 },
      }),
    },
    opts.signal
  );
  if (!res.ok) throw readableError(res.status, await res.text(), "gemini");
  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts.map((p: any) => p.text || "").join("");
  const toolCalls: ToolCall[] = parts
    .filter((p: any) => p.functionCall)
    .map((p: any, i: number) => ({
      id: `gem_${i}`,
      type: "function",
      function: { name: p.functionCall.name, arguments: JSON.stringify(p.functionCall.args || {}) },
    }));
  return { content: text, toolCalls };
}

async function callFreeRouteWithTools(messages: any[], tools: any[], opts: AiOptions): Promise<AiToolResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  opts.signal?.addEventListener("abort", () => ctrl.abort());
  let res: Response;
  try {
    res = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages,
        temperature: opts.temperature ?? 0.4,
        max_tokens: opts.maxTokens ?? 700,
        tools,
        tool_choice: "auto",
        disable_tool_validation: true,
        purpose: opts.purpose || "agent",
      }),
      signal: ctrl.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if ((err as Error).name === "AbortError") throw new Error("The AI request timed out.");
    throw new Error("Could not reach the Hunch free AI route. Check your connection.");
  }
  clearTimeout(timer);
  syncFreeHeaders(res);
  if (!res.ok) {
    const body = await res.text();
    let message = body.slice(0, 260);
    try {
      const parsed = JSON.parse(body);
      message = parsed?.error?.message || parsed?.message || message;
    } catch {
      /* keep raw text */
    }
    throw new Error(message || `Free AI error ${res.status}.`);
  }
  const data = await res.json();
  const msg = data?.choices?.[0]?.message || {};
  const content = typeof msg.content === "string" ? msg.content : "";
  const toolCalls: ToolCall[] = Array.isArray(msg.tool_calls)
    ? msg.tool_calls.map((tc: any) => ({
        id: tc.id || `call_${Math.random().toString(36).slice(2)}`,
        type: "function",
        function: { name: tc.function?.name || "", arguments: tc.function?.arguments || "{}" },
      }))
    : [];
  return { content, toolCalls };
}

export async function callAiWithTools(cfg: AiConfig, messages: any[], tools: any[], opts: AiOptions = {}): Promise<AiToolResult> {
  if (cfg.free) return callFreeRouteWithTools(messages, tools, opts);
  if (!cfg.apiKey.trim()) throw new Error("No API key is set for this AI provider. Add one in Settings → AI provider.");
  return cfg.provider === "groq"
    ? callGroqWithTools(cfg, messages, tools, opts)
    : callGeminiWithTools(cfg, messages, tools, opts);
}

/** Reads the status and remaining daily free limits from the server route. */
export async function fetchFreeAiStatus(signal?: AbortSignal): Promise<FreeAiStatus | null> {
  try {
    const res = await fetch("/api/ai", { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as FreeAiStatus;
    if (!data || typeof data.configured !== "boolean") return null;
    if (data.limits && data.remaining) syncServerUsage(data.remaining, data.limits);
    return data;
  } catch {
    return null;
  }
}

/** Lightweight key check: lists models and confirms the configured model is visible. */
export async function testAiConnection(cfg: AiConfig): Promise<string> {
  if (!cfg.apiKey.trim()) throw new Error("Add an API key first.");
  if (cfg.provider === "groq") {
    let res: Response;
    try {
      res = await proxiedFetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${cfg.apiKey}` } });
    } catch {
      throw new Error("Could not reach Groq through the proxy. Check your connection.");
    }
    if (!res.ok) throw readableError(res.status, await res.text(), "groq");
    const data = await res.json();
    const ids: string[] = Array.isArray(data?.data) ? data.data.map((m: { id?: string }) => m.id || "") : [];
    const hasModel = ids.includes(cfg.model);
    return hasModel
      ? `Key works. Model ${cfg.model} is available (${ids.length} models listed).`
      : `Key works, but ${cfg.model} is not in the model list. Choose another model.`;
  }
  let res: Response;
  try {
    res = await proxiedFetch("https://generativelanguage.googleapis.com/v1beta/models", { headers: { "x-goog-api-key": cfg.apiKey } });
  } catch {
    throw new Error("Could not reach Gemini through the proxy. Check your connection.");
  }
  if (!res.ok) throw readableError(res.status, await res.text(), "gemini");
  const data = await res.json();
  const names: string[] = Array.isArray(data?.models) ? data.models.map((m: { name?: string }) => (m.name || "").replace("models/", "")) : [];
  return names.includes(cfg.model)
    ? `Key works. Model ${cfg.model} is available (${names.length} models listed).`
    : `Key works, but ${cfg.model} is not in the model list. Choose another model.`;
}

/** Extract the first JSON object/array from a model reply. */
export function parseJsonReply<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.search(/[[{]/);
    const end = Math.max(cleaned.lastIndexOf("}"), cleaned.lastIndexOf("]"));
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        /* fall through */
      }
    }
    throw new Error("The AI reply was not valid JSON.");
  }
}
