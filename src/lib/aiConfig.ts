import type { AiConfig } from "./providers/ai";
import type { ApiKeys, Preferences } from "../types";

/** Model used by the shared server free route (env.GROQ_MODEL can override it on the server). */
export const FREE_AI_MODEL = "openai/gpt-oss-120b";

export function hasOwnAiKey(prefs: Preferences, keys: ApiKeys): boolean {
  return (prefs.aiProvider === "groq" ? keys.groq : keys.gemini).trim().length > 0;
}

/** True when at least one key that affects AI or social discovery is saved. */
export function hasAnyKey(keys: ApiKeys): boolean {
  return !!(keys.groq.trim() || keys.gemini.trim() || keys.monid.trim());
}

/**
 * Returns the AI config to use.
 * - Own-keys mode (prefs.byok) with a key for the selected provider: use that key.
 * - Otherwise: use Hunch's shared free route (/api/ai). Keys stay saved either way.
 */
export function resolveAi(prefs: Preferences, keys: ApiKeys): AiConfig {
  const provider = prefs.aiProvider;
  const apiKey = (provider === "groq" ? keys.groq : keys.gemini).trim();
  if (prefs.byok && apiKey) {
    return { provider, apiKey, model: provider === "groq" ? prefs.groqModel : prefs.geminiModel, free: false };
  }
  return { provider: "groq", apiKey: "", model: FREE_AI_MODEL, free: true };
}

export interface EffectiveMode {
  /** "byok" when AI calls use the user's own key, "free" when they use the shared route. */
  ai: "free" | "byok";
  /** "monid" when Monid runs with the user's key, "public" when only keyless sources run. */
  social: "public" | "monid";
}

export function effectiveMode(prefs: Preferences, keys: ApiKeys): EffectiveMode {
  return {
    ai: prefs.byok && hasOwnAiKey(prefs, keys) ? "byok" : "free",
    social: prefs.byok && keys.monid.trim() ? "monid" : "public",
  };
}

/** True when at least one capability runs on the user's own keys. */
export function usesOwnKeys(prefs: Preferences, keys: ApiKeys): boolean {
  const mode = effectiveMode(prefs, keys);
  return mode.ai === "byok" || mode.social === "monid";
}
