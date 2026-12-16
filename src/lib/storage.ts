import { DEFAULT_PREFS, type ApiKeys, type Preferences } from "../types";

const PREFS_KEY = "hunch.prefs.v1";
const KEYS_KEY = "hunch.keys.v1";
const USAGE_KEY = "hunch.usage.v1";

export const EMPTY_KEYS: ApiKeys = { groq: "", gemini: "", monid: "", pumpdata: "" };

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return { ...fallback, ...(JSON.parse(raw) as T) };
  } catch {
    return fallback;
  }
}

export function loadPrefs(): Preferences {
  const prefs = safeParse(localStorage.getItem(PREFS_KEY), DEFAULT_PREFS);
  // Older builds shipped with the default agent name "Bloub". Move stale defaults to "Galet".
  if (prefs.agentName === "Bloub") prefs.agentName = DEFAULT_PREFS.agentName;
  return prefs;
}

export function savePrefs(prefs: Preferences): void {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export function loadKeys(): ApiKeys {
  return safeParse(localStorage.getItem(KEYS_KEY), EMPTY_KEYS);
}

export function saveKeys(keys: ApiKeys): void {
  localStorage.setItem(KEYS_KEY, JSON.stringify(keys));
}

/* Hunch-side soft usage caps for the no-BYOK ("free") mode. They are local counters only. */
export interface Usage {
  day: string;
  agentMessages: number;
  aiSummaries: number;
  socialCalls: number;
}

const FREE_LIMITS = { agentMessages: 40, aiSummaries: 12, socialCalls: 10 };

export function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function loadUsage(): Usage {
  const today = todayKey();
  const u = safeParse<Usage>(localStorage.getItem(USAGE_KEY), {
    day: today,
    agentMessages: 0,
    aiSummaries: 0,
    socialCalls: 0,
  });
  if (u.day !== today) return { day: today, agentMessages: 0, aiSummaries: 0, socialCalls: 0 };
  return u;
}

export function bumpUsage(field: keyof Omit<Usage, "day">, by = 1): Usage {
  const u = loadUsage();
  u[field] += by;
  localStorage.setItem(USAGE_KEY, JSON.stringify(u));
  return u;
}

export function checkFreeLimit(byok: boolean, field: "agentMessages" | "aiSummaries" | "socialCalls"): { allowed: boolean; reason?: string } {
  if (byok) return { allowed: true };
  const u = loadUsage();
  if (u[field] >= FREE_LIMITS[field]) {
    const what =
      field === "agentMessages"
        ? "agent messages"
        : field === "aiSummaries"
          ? "AI summaries"
          : "shared social lookups";
    return {
      allowed: false,
      reason: `Free mode limit reached: ${FREE_LIMITS[field]} ${what} per day. Turn on BYOK mode in Settings to remove the Hunch limit.`,
    };
  }
  return { allowed: true };
}

export function remainingFree(byok: boolean) {
  const u = loadUsage();
  return {
    byok,
    agentMessages: Math.max(0, FREE_LIMITS.agentMessages - u.agentMessages),
    aiSummaries: Math.max(0, FREE_LIMITS.aiSummaries - u.aiSummaries),
    socialCalls: Math.max(0, FREE_LIMITS.socialCalls - u.socialCalls),
    limits: FREE_LIMITS,
  };
}

export function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••••${key.slice(-4)}`;
}
