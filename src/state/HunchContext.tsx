import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ApiKeys, ChatMessage, Discovery, Preferences, ProviderStatus } from "../types";
import { bumpUsage, checkFreeLimit, loadKeys, loadPrefs, saveKeys, savePrefs } from "../lib/storage";
import * as db from "../lib/db";
import { effectiveMode, resolveAi } from "../lib/aiConfig";
import { fetchFreeAiStatus, type FreeAiStatus } from "../lib/providers/ai";
import { fetchDiscoveries } from "../lib/engine";
import { agentTurn } from "../lib/agent";
import { applyKeywordChanges, localExtractKeywords, normalizeKeyword } from "../lib/keywords";
import { buildDemoResult } from "../lib/demo";
import { lookupLive } from "../lib/liveLookup";

export type Screen = "agent" | "feed" | "settings";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface HunchContextValue {
  prefs: Preferences;
  keys: ApiKeys;
  updatePrefs: (patch: Partial<Preferences>) => void;
  updateKeys: (patch: Partial<ApiKeys>) => void;
  messages: ChatMessage[];
  thinking: boolean;
  sendMessage: (text: string, context?: string) => Promise<void>;
  clearConversation: () => Promise<void>;
  discoveries: Discovery[];
  statuses: ProviderStatus[];
  loading: boolean;
  fetchedAt: string | null;
  demo: boolean;
  refresh: () => Promise<void>;
  loadDemo: () => Promise<void>;
  removeDemo: () => Promise<void>;
  toggleSave: (id: string) => void;
  dismissDiscovery: (id: string) => void;
  screen: Screen;
  setScreen: (s: Screen) => void;
  detailId: string | null;
  openDetail: (id: string) => void;
  closeDetail: () => void;
  askAgent: (d: Discovery) => void;
  addKeyword: (k: string) => void;
  removeKeyword: (k: string) => void;
  online: boolean;
  canInstall: boolean;
  installApp: () => Promise<void>;
  aiReady: boolean;
  freeAi: FreeAiStatus | null;
}

const Ctx = createContext<HunchContextValue | null>(null);

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** Apply saved state and keep the list sorted by score. */
function finalize(items: Discovery[], savedIds: string[]): Discovery[] {
  return items
    .map((d) =>
      savedIds.includes(d.id)
        ? { ...d, savedAt: d.savedAt || new Date().toISOString() }
        : { ...d, savedAt: undefined }
    )
    .sort((a, b) => b.score - a.score);
}

export function HunchProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(() => loadPrefs());
  const [keys, setKeys] = useState<ApiKeys>(() => loadKeys());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [thinking, setThinking] = useState(false);
  const [discoveries, setDiscoveries] = useState<Discovery[]>([]);
  const [statuses, setStatuses] = useState<ProviderStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [screen, setScreen] = useState<Screen>("agent");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [freeAi, setFreeAi] = useState<FreeAiStatus | null>(null);

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const keysRef = useRef(keys);
  keysRef.current = keys;
  const discoveriesRef = useRef(discoveries);
  discoveriesRef.current = discoveries;
  const demoRef = useRef(demo);
  demoRef.current = demo;
  const refreshing = useRef(false);

  /* theme */
  useEffect(() => {
    const apply = () => {
      const dark =
        prefs.theme === "dark" ||
        (prefs.theme === "system" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#111113" : "#0a0a0c");
    };
    apply();
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener("change", apply);
    return () => mq?.removeEventListener("change", apply);
  }, [prefs.theme]);

  /* online state + install prompt */
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    const bip = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener("beforeinstallprompt", bip);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener("beforeinstallprompt", bip);
    };
  }, []);

  /* check the shared free AI route once on load */
  useEffect(() => {
    let alive = true;
    void fetchFreeAiStatus().then((status) => {
      if (alive && status) setFreeAi(status);
    });
    return () => {
      alive = false;
    };
  }, []);

  /* load persisted state */
  useEffect(() => {
    (async () => {
      try {
        const [msgs, cached, savedAt, savedStatuses] = await Promise.all([
          db.getAllMessages(),
          db.getAllDiscoveries(),
          db.getMeta<string>("fetchedAt"),
          db.getMeta<ProviderStatus[]>("statuses"),
        ]);
        setMessages(msgs);
        if (cached.length) {
          setDiscoveries(cached);
          setDemo(cached.some((d) => d.isDemo));
        }
        if (savedAt) setFetchedAt(savedAt);
        if (savedStatuses?.length) setStatuses(savedStatuses);
      } catch {
        /* IndexedDB unavailable (private mode): app still works in memory */
      }
    })();
  }, []);

  /* one place for preference and key updates so refs never go stale */
  const mutatePrefs = useCallback((fn: (prev: Preferences) => Preferences) => {
    const prev = prefsRef.current;
    const next = fn(prev);
    if (next === prev) return;
    prefsRef.current = next;
    savePrefs(next);
    setPrefs(next);
  }, []);

  const updatePrefs = useCallback((patch: Partial<Preferences>) => mutatePrefs((prev) => ({ ...prev, ...patch })), [mutatePrefs]);

  const updateKeys = useCallback((patch: Partial<ApiKeys>) => {
    const next = { ...keysRef.current, ...patch };
    keysRef.current = next;
    saveKeys(next);
    setKeys(next);
  }, []);

  /* pull fresh findings and keep saved real items */
  const refresh = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    setLoading(true);
    const p = prefsRef.current;
    const k = keysRef.current;
    const prev = discoveriesRef.current;
    const prevIds = new Set(prev.map((d) => d.id));
    try {
      const result = await fetchDiscoveries({ prefs: p, keys: k, ai: resolveAi(p, k) });
      const fresh = result.discoveries;
      const freshIds = new Set(fresh.map((d) => d.id));
      const keptSaved = prev.filter((d) => !d.isDemo && p.savedDiscoveries.includes(d.id) && !freshIds.has(d.id));
      const next = finalize([...fresh, ...keptSaved], p.savedDiscoveries);
      discoveriesRef.current = next;
      setDiscoveries(next);
      setStatuses(result.statuses);
      setFetchedAt(result.fetchedAt);
      setDemo(false);
      await db.replaceDiscoveries(next);
      await Promise.all([db.putMeta("fetchedAt", result.fetchedAt), db.putMeta("statuses", result.statuses)]);
      if (p.notifications && "Notification" in window && Notification.permission === "granted" && prevIds.size) {
        const newOnes = fresh.filter((d) => !prevIds.has(d.id) && d.score >= 0.55);
        if (newOnes.length) {
          try {
            new Notification(`${newOnes.length} new ${newOnes.length === 1 ? "discovery" : "discoveries"} on Hunch`, {
              body: newOnes.slice(0, 2).map((d) => d.title).join(" · "),
              icon: "/icons/icon-192.png",
              tag: "hunch-discoveries",
            });
          } catch {
            /* notifications blocked */
          }
        }
      }
    } catch (err) {
      setStatuses([
        { id: "engine", name: "Discovery engine", state: "error", count: 0, detail: err instanceof Error ? err.message : "Refresh failed.", retrievedAt: new Date().toISOString() },
      ]);
    } finally {
      refreshing.current = false;
      setLoading(false);
    }
  }, []);

  const loadDemo = useCallback(async () => {
    const res = buildDemoResult();
    const p = prefsRef.current;
    const savedReal = discoveriesRef.current.filter((d) => !d.isDemo && p.savedDiscoveries.includes(d.id));
    const demoIds = new Set(res.discoveries.map((d) => d.id));
    const next = finalize([...res.discoveries, ...savedReal.filter((d) => !demoIds.has(d.id))], p.savedDiscoveries);
    discoveriesRef.current = next;
    setDiscoveries(next);
    setStatuses(res.statuses);
    setFetchedAt(res.fetchedAt);
    setDemo(true);
    mutatePrefs((prev) => ({ ...prev, seenDiscoveries: prev.seenDiscoveries.filter((id) => savedReal.some((d) => d.id === id)) }));
    await db.replaceDiscoveries(next);
  }, [mutatePrefs]);

  const removeDemo = useCallback(async () => {
    const removed = discoveriesRef.current.filter((d) => d.isDemo).map((d) => d.id);
    const kept = discoveriesRef.current.filter((d) => !d.isDemo);
    discoveriesRef.current = kept;
    setDiscoveries(kept);
    setStatuses((s) => s.filter((x) => x.id !== "demo"));
    setDemo(false);
    setFetchedAt(null);
    try {
      await Promise.all([...removed.map((id) => db.deleteDiscovery(id)), db.putMeta("fetchedAt", null), db.putMeta("statuses", [])]);
    } catch {
      /* ignore persistence errors */
    }
  }, []);

  const toggleSave = useCallback(
    (id: string) => {
      const prev = prefsRef.current;
      const wasSaved = prev.savedDiscoveries.includes(id);
      const savedAt = wasSaved ? undefined : new Date().toISOString();
      mutatePrefs((p) => ({
        ...p,
        savedDiscoveries: wasSaved ? p.savedDiscoveries.filter((x) => x !== id) : [...p.savedDiscoveries, id],
        dismissedDiscoveries: p.dismissedDiscoveries.filter((x) => x !== id),
      }));
      const target = discoveriesRef.current.find((d) => d.id === id);
      setDiscoveries((items) => items.map((d) => (d.id === id ? { ...d, savedAt } : d)));
      if (target && !target.isDemo) void db.putDiscoveries([{ ...target, savedAt }]);
    },
    [mutatePrefs]
  );

  const dismissDiscovery = useCallback(
    (id: string) => {
      mutatePrefs((p) => {
        if (p.dismissedDiscoveries.includes(id) && !p.savedDiscoveries.includes(id)) return p;
        return {
          ...p,
          dismissedDiscoveries: p.dismissedDiscoveries.includes(id) ? p.dismissedDiscoveries : [...p.dismissedDiscoveries, id],
          savedDiscoveries: p.savedDiscoveries.filter((x) => x !== id),
        };
      });
      setDiscoveries((items) => items.map((d) => (d.id === id ? { ...d, savedAt: undefined } : d)));
      setDetailId((cur) => (cur === id ? null : cur));
    },
    [mutatePrefs]
  );

  const addKeyword = useCallback(
    (raw: string) => {
      const k = normalizeKeyword(raw);
      if (!k) return;
      mutatePrefs((p) => (p.keywords.includes(k) ? p : { ...p, keywords: [...p.keywords, k].slice(0, 24) }));
    },
    [mutatePrefs]
  );

  const removeKeyword = useCallback(
    (k: string) => mutatePrefs((p) => ({ ...p, keywords: p.keywords.filter((x) => x !== k) })),
    [mutatePrefs]
  );

  const pushMessage = useCallback(async (msg: ChatMessage) => {
    setMessages((m) => [...m, msg]);
    try {
      await db.putMessage(msg);
    } catch {
      /* ignore persistence errors */
    }
  }, []);

  const sendMessage = useCallback(
    async (text: string, context?: string) => {
      const clean = text.trim();
      if (!clean || thinking) return;
      const p = prefsRef.current;
      const k = keysRef.current;
      await pushMessage({ id: uid(), role: "user", content: clean, at: new Date().toISOString() });
      setThinking(true);

      const finish = async (content: string, error = false, extras: { chart?: number[]; references?: { id: string; title: string }[] } = {}) => {
        await pushMessage({ id: uid(), role: "assistant", content, at: new Date().toISOString(), ...(error ? { error: true } : {}), ...(extras.chart ? { chart: extras.chart } : {}), ...(extras.references ? { references: extras.references } : {}) });
        setThinking(false);
      };

      const mode = effectiveMode(p, k);
      const captureKeywords = () => {
        const merged = applyKeywordChanges(p.keywords, localExtractKeywords(clean), []);
        if (merged.added.length) updatePrefs({ keywords: merged.keywords });
        return merged.added;
      };

      const ai = resolveAi(p, k);
      const groqMode = ai.provider === "groq";

      // Always fetch live data so it is available as context and fallback.
      let live: Awaited<ReturnType<typeof lookupLive>> = null;
      try {
        live = await lookupLive(clean, { region: p.region, pumpdataKey: k.pumpdata, history: messages });
      } catch {
        live = null;
      }

      // Local mirror check; the server also enforces the free limit on /api/ai.
      const limit = checkFreeLimit(mode.ai === "byok", "agentMessages");
      if (!limit.allowed) {
        captureKeywords();
        if (live) {
          await finish(`${live.text}\n\nFree mode daily AI limit reached, so this reply is live data only. Switch to your own keys in Settings for AI chat, or wait until 00:00 UTC.`);
        } else {
          await finish(limit.reason || "Free mode limit reached.", true);
        }
        return;
      }

      const fullContext = [context, live?.context].filter(Boolean).join("\n\n") || undefined;

      // Build a small chart + references when the reply touches a known token discovery.
      const symMatch = clean.match(/\$([a-zA-Z][a-zA-Z0-9_]{1,14})\b/);
      const tokenDiscovery = symMatch
        ? discoveriesRef.current.find((d) => d.kind === "token" && d.token?.symbol?.toLowerCase() === symMatch[1].toLowerCase())
        : undefined;
      let chartData = tokenDiscovery?.tokenScore
        ? [tokenDiscovery.tokenScore.novelty, tokenDiscovery.tokenScore.liquidity, tokenDiscovery.tokenScore.volume, tokenDiscovery.tokenScore.relevance, tokenDiscovery.tokenScore.recency]
        : undefined;
      // Build an inline chart from live token price changes when available.
      if (!chartData && live?.token && live.token.priceUsd !== undefined) {
        const c24 = live.token.priceChange24h ?? 0;
        const c6 = live.token.priceChange6h ?? 0;
        const c1 = live.token.priceChange1h ?? 0;
        const series = [c24, c6, c1, 0];
        const min = Math.min(...series);
        const max = Math.max(...series);
        const span = max - min;
        if (span > 0) chartData = series.map((v) => (v - min) / span);
      }
      const references = tokenDiscovery ? [{ id: tokenDiscovery.id, title: tokenDiscovery.title }] : undefined;

      try {
        const reply = await agentTurn(ai, p.agentName, p.keywords, messages, clean, fullContext, { region: p.region, pumpdataKey: k.pumpdata, history: messages, discoveries: discoveriesRef.current });
        const merged = applyKeywordChanges(p.keywords, reply.addKeywords, reply.removeKeywords);
        if (merged.added.length || merged.removed.length) updatePrefs({ keywords: merged.keywords });
        if (mode.ai === "free") {
          bumpUsage("agentMessages");
          setFreeAi((prev) =>
            prev
              ? {
                  ...prev,
                  remaining: {
                    ...prev.remaining,
                    agentMessages: Math.max(0, prev.remaining.agentMessages - 1),
                  },
                }
              : prev
          );
        }
        const finalChart = reply.chart && reply.chart.length ? reply.chart : chartData;
        const finalRefs = reply.references && reply.references.length ? reply.references : references;
        const body = groqMode || !live ? reply.reply : `${reply.reply}\n\n${live.text}`;
        await finish(body, false, { chart: finalChart, references: finalRefs });
        if (merged.added.length && navigator.onLine) void refresh();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "The agent could not reply.";
        if (live) {
          await finish(`${live.text}\n\nAI summary is not available right now, so this reply shows only the live provider data above.`);
        } else {
          await finish(msg, true);
        }
      }
    },
    [messages, pushMessage, refresh, thinking, updatePrefs]
  );

  const clearConversation = useCallback(async () => {
    setMessages([]);
    try {
      await db.deleteAllMessages();
    } catch {
      /* ignore persistence errors */
    }
  }, []);

  const askAgent = useCallback(
    (d: Discovery) => {
      const ctx = `Current discovery the user is viewing:\nTitle: ${d.title}\nKind: ${d.kind}\nSource: ${d.source.name} (${d.source.url})\nRetrieved: ${d.source.retrievedAt}\nSummary: ${d.summary}\nDetails: ${(d.body || "").slice(0, 1200)}\nSignals: ${d.signals.map((s) => `${s.label}: ${s.value}`).join("; ")}`;
      setDetailId(null);
      setScreen("agent");
      void sendMessage(`Tell me more about this discovery: ${d.title}`, ctx);
    },
    [sendMessage]
  );

  /* optional auto refresh while the app is open */
  useEffect(() => {
    if (!prefs.refreshMinutes || prefs.refreshMinutes <= 0) return;
    const ms = Math.max(15, prefs.refreshMinutes) * 60_000;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible" && navigator.onLine && !demoRef.current) void refresh();
    }, ms);
    return () => window.clearInterval(id);
  }, [prefs.refreshMinutes, refresh]);

  const installApp = useCallback(async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    try {
      await installEvent.userChoice;
    } finally {
      setInstallEvent(null);
    }
  }, [installEvent]);

  const value = useMemo<HunchContextValue>(
    () => ({
      prefs,
      keys,
      updatePrefs,
      updateKeys,
      messages,
      thinking,
      sendMessage,
      clearConversation,
      discoveries,
      statuses,
      loading,
      fetchedAt,
      demo,
      refresh,
      loadDemo,
      removeDemo,
      toggleSave,
      dismissDiscovery,
      screen,
      setScreen,
      detailId,
      openDetail: (id) => {
        setDetailId(id);
        mutatePrefs((p) => (p.seenDiscoveries.includes(id) ? p : { ...p, seenDiscoveries: [...p.seenDiscoveries, id].slice(-1000) }));
      },
      closeDetail: () => setDetailId(null),
      askAgent,
      addKeyword,
      removeKeyword,
      online,
      canInstall: !!installEvent,
      installApp,
      aiReady: effectiveMode(prefs, keys).ai === "byok" || freeAi?.configured !== false,
      freeAi,
    }),
    [
      prefs, keys, updatePrefs, updateKeys, messages, thinking, sendMessage, clearConversation, discoveries, statuses,
      loading, fetchedAt, demo, refresh, loadDemo, removeDemo, toggleSave, dismissDiscovery, screen, detailId,
      askAgent, addKeyword, removeKeyword, online, installEvent, installApp, mutatePrefs, freeAi,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useHunch(): HunchContextValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useHunch must be used inside HunchProvider");
  return ctx;
}
