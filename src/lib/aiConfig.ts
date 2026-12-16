import type { AiConfig } from "./providers/ai";
import type { ApiKeys, Preferences } from "../types";

export function resolveAi(prefs: Preferences, keys: ApiKeys): AiConfig | null {
  const provider = prefs.aiProvider;
  const apiKey = (provider === "groq" ? keys.groq : keys.gemini).trim();
  if (!apiKey) return null;
  return { provider, apiKey, model: provider === "groq" ? prefs.groqModel : prefs.geminiModel };
}
