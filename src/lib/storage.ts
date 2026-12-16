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

/* Free-mode daily limits. The server enforces the same numbers on /api/ai; these local
 * counters mirror them so the UI can show remaining usage and pre-check requests. */
export const FREE_LIMITS = { agentMessages: 40, aiSummaries: 12 };
export type FreeField = keyof typeof FREE_LIMITS;

export interface Usage {
  day: string;
  agentMessages: number;
  aiSummaries: number;
}

export function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function loadUsage(): Usage {
  const today = todayKey();
  const u = safeParse<Usage>(localStorage.getItem(USAGE_KEY), {
    day: today,
    agentMessages: 0,
    aiSummaries: 0,
  });
  if (u.day !== today) return { day: today, agentMessages: 0, aiSummaries: 0 };
  return u;
}

export function bumpUsage(field: FreeField, by = 1): Usage {
  const u = loadUsage();
  u[field] += by;
  localStorage.setItem(USAGE_KEY, JSON.stringify(u));
  return u;
}

/** Replace local counters with the values reported by the server route. */
export function syncServerUsage(remaining: Partial<Record<FreeField, number>>, limits: Partial<Record<FreeField, number>> = FREE_LIMITS): void {
  const u = loadUsage();
  let changed = false;
  for (const field of Object.keys(FREE_LIMITS) as FreeField[]) {
    const rem = remaining[field];
    if (typeof rem !== "number" || !Number.isFinite(rem)) continue;
    const lim = typeof limits[field] === "number" && Number.isFinite(limits[field]) ? (limits[field] as number) : FREE_LIMITS[field];
    const used = Math.max(0, lim - rem);
    if (u[field] !== used) {
      u[field] = used;
      changed = true;
    }
  }
  if (changed) localStorage.setItem(USAGE_KEY, JSON.stringify(u));
}

export function checkFreeLimit(byok: boolean, field: FreeField): { allowed: boolean; reason?: string } {
  if (byok) return { allowed: true };
  const u = loadUsage();
  if (u[field] >= FREE_LIMITS[field]) {
    const what = field === "agentMessages" ? "agent messages" : "AI summaries";
    return {
      allowed: false,
      reason: `Free mode daily limit reached: ${FREE_LIMITS[field]} ${what} per day. Switch to your own keys in Settings to continue now, or wait until 00:00 UTC.`,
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
    limits: FREE_LIMITS,
  };
}

export function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••••${key.slice(-4)}`;
}
