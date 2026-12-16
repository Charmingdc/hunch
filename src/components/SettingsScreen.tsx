import { useEffect, useMemo, useState } from "react";
import { useHunch } from "../state/HunchContext";
import { GROQ_MODELS, GEMINI_MODELS } from "../types";
import { remainingFree } from "../lib/storage";
import { effectiveMode, usesOwnKeys } from "../lib/aiConfig";
import { INTEREST_PRESETS, normalizeKeyword } from "../lib/keywords";
import { fetchFreeAiStatus, testAiConnection, type FreeAiStatus } from "../lib/providers/ai";
import * as db from "../lib/db";
import {
  IconAgent, IconBell, IconBookmark, IconChevronLeft, IconChevronRight, IconDownload, IconInfo, IconInstall, IconKey, IconPlus, IconRefresh, IconSettings, IconShield, IconTrash, IconSpark, IconClose,
} from "./Icons";

type Page = "main" | "agent" | "ai" | "keys" | "keywords" | "refresh" | "notify" | "data" | "guides" | "about" | "appearance";

const REGIONS = [
  ["US", "United States"], ["GB", "United Kingdom"], ["CA", "Canada"], ["AU", "Australia"], ["IN", "India"],
  ["DE", "Germany"], ["FR", "France"], ["ES", "Spain"], ["IT", "Italy"], ["NL", "Netherlands"], ["BR", "Brazil"],
  ["MX", "Mexico"], ["JP", "Japan"], ["KR", "South Korea"], ["ID", "Indonesia"], ["NG", "Nigeria"], ["ZA", "South Africa"],
  ["AE", "United Arab Emirates"], ["SG", "Singapore"], ["SE", "Sweden"], ["PL", "Poland"],
];

const REFRESH_OPTIONS = [
  { value: 0, label: "Manual only", note: "Recommended. You control every pull." },
  { value: 15, label: "Every 15 minutes", note: "Only while Hunch is open on this screen." },
  { value: 30, label: "Every 30 minutes", note: "Only while Hunch is open." },
  { value: 60, label: "Every hour", note: "Only while Hunch is open." },
];

function BackBar({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="sub-bar">
      <button className="icon-btn" onClick={onBack} aria-label="Back to settings">
        <IconChevronLeft />
      </button>
      <h1 className="sub-title">{title}</h1>
    </div>
  );
}

function KeyField({
  label,
  value,
  onChange,
  placeholder,
  help,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  help?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <div className="key-row">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value.trim())}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          inputMode="text"
        />
        <button type="button" className="mini-btn" onClick={() => setShow((s) => !s)}>
          {show ? "Hide" : "Show"}
        </button>
      </div>
      {help && <span className="field-help">{help}</span>}
    </label>
  );
}

export function SettingsScreen() {
  const { prefs, keys, updatePrefs, updateKeys, clearConversation, discoveries, demo, loadDemo, removeDemo, canInstall, installApp, addKeyword, removeKeyword, statuses } = useHunch();
  const [page, setPage] = useState<Page>("main");
  const [kwInput, setKwInput] = useState("");
  const [nameDraft, setNameDraft] = useState(prefs.agentName);
  const [keyDraft, setKeyDraft] = useState({ groq: keys.groq, gemini: keys.gemini, monid: keys.monid, pumpdata: keys.pumpdata });
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [freeStatus, setFreeStatus] = useState<FreeAiStatus | null>(null);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">(() =>
    "Notification" in window ? Notification.permission : "unsupported"
  );

  const mode = effectiveMode(prefs, keys);
  const ownKeys = usesOwnKeys(prefs, keys);

  useEffect(() => {
    if (page === "notify") setPerm("Notification" in window ? Notification.permission : "unsupported");
  }, [page]);

  useEffect(() => {
    if (page !== "ai" && page !== "main") return;
    let alive = true;
    void fetchFreeAiStatus().then((s) => {
      if (alive && s) setFreeStatus(s);
    });
    return () => {
      alive = false;
    };
  }, [page]);

  const say = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast((t) => (t && t.text === text ? null : t)), 5000);
  };

  const usage = useMemo(() => remainingFree(mode.ai === "byok"), [prefs.byok, prefs.keywords, keys, freeStatus]);
  const limits = freeStatus?.limits ?? usage.limits;
  const agentLeft = freeStatus?.remaining.agentMessages ?? usage.agentMessages;
  const summaryLeft = freeStatus?.remaining.aiSummaries ?? usage.aiSummaries;
  const keysSaved = Object.values(keys).filter((k) => k.trim()).length;
  const currentProviderKey = prefs.aiProvider === "groq" ? keyDraft.groq : keyDraft.gemini;

  const commitKey = (provider: "groq" | "gemini") => {
    const next = keyDraft[provider].trim();
    updateKeys({ [provider]: next });
    return next;
  };

  /* ---------- pages ---------- */

  const renderMain = () => (
    <>
      <header className="settings-head">
        <h1 className="display">Settings</h1>
        <p className="lede-sm">Local-first · no Hunch account · free mode built in</p>
      </header>

      <div className="profile-card">
        <img src="/icon.svg" alt="" width={48} height={48} className="avatar-lg" />
        <div>
          <div className="profile-name">{prefs.agentName}</div>
          <div className="profile-sub">Your discovery agent</div>
        </div>
        <span className={`pill ${ownKeys ? "pill-on" : ""}`} title={ownKeys ? "Using your saved keys and their provider limits." : "Using Hunch's shared free key and public sources with daily limits."}>
          {ownKeys ? "Using your keys" : "Free mode"}
        </span>
      </div>

      <div className="group-label">AI</div>
      <div className="list">
        <button className="row" onClick={() => setPage("ai")}>
          <IconSpark />
          <span className="row-text"><span className="row-title">AI provider & model</span><span className="row-sub">{mode.ai === "byok" ? "Your key" : "Free mode"} · {prefs.aiProvider === "groq" ? "Groq" : "Gemini"} · {prefs.aiProvider === "groq" ? prefs.groqModel : prefs.geminiModel}</span></span>
          <IconChevronRight className="row-chev" />
        </button>
        <button className="row" onClick={() => setPage("keys")}>
          <IconKey />
          <span className="row-text"><span className="row-title">API keys</span><span className="row-sub">{keysSaved ? `${keysSaved} of 4 saved on this device${ownKeys ? "" : " · not used in free mode"}` : "None saved · optional in free mode"}</span></span>
          <IconChevronRight className="row-chev" />
        </button>
        <button className="row" onClick={() => setPage("guides")}>
          <IconInfo />
          <span className="row-text"><span className="row-title">API setup guides</span><span className="row-sub">Step-by-step help for every key</span></span>
          <IconChevronRight className="row-chev" />
        </button>
      </div>

      <div className="group-label">Discovery</div>
      <div className="list">
        <button className="row" onClick={() => setPage("keywords")}>
          <IconBookmark />
          <span className="row-text"><span className="row-title">Keywords & interests</span><span className="row-sub">{prefs.keywords.length} active · trends and tokens use them separately</span></span>
          <IconChevronRight className="row-chev" />
        </button>
        <button className="row" onClick={() => setPage("refresh")}>
          <IconRefresh />
          <span className="row-text"><span className="row-title">Refresh preferences</span><span className="row-sub">{prefs.refreshMinutes ? `Every ${prefs.refreshMinutes} min while open` : "Manual only"} · region {prefs.region}</span></span>
          <IconChevronRight className="row-chev" />
        </button>
        <button className="row" onClick={() => setPage("notify")}>
          <IconBell />
          <span className="row-text"><span className="row-title">Notifications</span><span className="row-sub">{prefs.notifications ? "On (while Hunch is open)" : "Off"}</span></span>
          <IconChevronRight className="row-chev" />
        </button>
      </div>

      <div className="group-label">App</div>
      <div className="list">
        <button className="row" onClick={() => setPage("agent")}>
          <IconAgent />
          <span className="row-text"><span className="row-title">Agent name & icon</span><span className="row-sub">{prefs.agentName}</span></span>
          <IconChevronRight className="row-chev" />
        </button>
        <button className="row" onClick={() => setPage("appearance")}>
          <IconSpark />
          <span className="row-text"><span className="row-title">Appearance</span><span className="row-sub">{prefs.theme === "system" ? "Match device" : prefs.theme === "dark" ? "Dark" : "Light"}</span></span>
          <IconChevronRight className="row-chev" />
        </button>
        {canInstall ? (
          <button className="row" onClick={() => void installApp()}>
            <IconInstall />
            <span className="row-text"><span className="row-title">Install Hunch</span><span className="row-sub">Add to your device as an app</span></span>
            <IconChevronRight className="row-chev" />
          </button>
        ) : (
          <button className="row" onClick={() => setPage("about")}>
            <IconInstall />
            <span className="row-text"><span className="row-title">Install Hunch</span><span className="row-sub">Use your browser menu: “Install app” or “Add to Home Screen”</span></span>
            <IconChevronRight className="row-chev" />
          </button>
        )}
        <button className="row" onClick={() => setPage("data")}>
          <IconDownload />
          <span className="row-text"><span className="row-title">Data & storage</span><span className="row-sub">Export, demo data, clear local data</span></span>
          <IconChevronRight className="row-chev" />
        </button>
        <button className="row" onClick={() => setPage("about")}>
          <IconSettings />
          <span className="row-text"><span className="row-title">About Hunch</span><span className="row-sub">Version, limits, privacy</span></span>
          <IconChevronRight className="row-chev" />
        </button>
      </div>
      <p className="settings-foot">Hunch v0.1 · browser-first PWA · free mode works on load</p>
    </>
  );

  const renderAgent = () => (
    <>
      <BackBar title="Agent name & icon" onBack={() => setPage("main")} />
      <div className="page-body">
        <div className="icon-preview">
          <img src="/icon.svg" alt="Hunch agent icon" width={96} height={96} />
        </div>
        <p className="body-text dim center">This is the Hunch agent icon. It is supplied and stays the same for every agent.</p>
        <label className="field">
          <span className="field-label">Agent name</span>
          <input
            value={nameDraft}
            maxLength={24}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="Name your agent"
          />
        </label>
        <button
          className="btn btn-primary"
          onClick={() => {
            const clean = nameDraft.trim().slice(0, 24);
            if (!clean) return say("err", "Add a name first.");
            updatePrefs({ agentName: clean });
            say("ok", `Your agent is now called ${clean}.`);
          }}
        >
          Save name
        </button>
        <p className="field-help">The name appears in the agent screen and in AI replies. You can also tap the name at the top of the agent screen to rename it fast.</p>
      </div>
    </>
  );

  const renderAi = () => {
    const models = prefs.aiProvider === "groq" ? GROQ_MODELS : GEMINI_MODELS;
    const model = prefs.aiProvider === "groq" ? prefs.groqModel : prefs.geminiModel;
    const isPreset = models.some((m) => m.id === model);
    return (
      <>
        <BackBar title="AI provider & model" onBack={() => setPage("main")} />
        <div className="page-body">
          <div className="segmented segmented-full" role="tablist" aria-label="AI provider">
            <button role="tab" aria-selected={prefs.aiProvider === "groq"} className={`seg ${prefs.aiProvider === "groq" ? "seg-on" : ""}`} onClick={() => updatePrefs({ aiProvider: "groq" })}>Groq (default)</button>
            <button role="tab" aria-selected={prefs.aiProvider === "gemini"} className={`seg ${prefs.aiProvider === "gemini" ? "seg-on" : ""}`} onClick={() => updatePrefs({ aiProvider: "gemini" })}>Gemini (BYOK)</button>
          </div>

          <label className="field">
            <span className="field-label">Model</span>
            <select
              value={isPreset ? model : "__custom"}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "__custom") return;
                if (prefs.aiProvider === "groq") updatePrefs({ groqModel: v });
                else updatePrefs({ geminiModel: v });
              }}
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>{m.label} — {m.id}</option>
              ))}
              {!isPreset && <option value="__custom">Custom: {model}</option>}
            </select>
            <span className="field-help">
              {models.find((m) => m.id === model)?.note || "Custom model ID. Make sure your key can access it."}
            </span>
          </label>

          <label className="field">
            <span className="field-label">Custom model ID (optional)</span>
            <input
              value={isPreset ? "" : model}
              placeholder={prefs.aiProvider === "groq" ? "e.g. openai/gpt-oss-20b" : "e.g. gemini-3.5-flash-lite"}
              onChange={(e) => {
                const v = e.target.value.trim();
                if (prefs.aiProvider === "groq") updatePrefs({ groqModel: v });
                else updatePrefs({ geminiModel: v });
              }}
              onBlur={() => {
                if (!model.trim()) {
                  if (prefs.aiProvider === "groq") updatePrefs({ groqModel: GROQ_MODELS[0].id });
                  else updatePrefs({ geminiModel: GEMINI_MODELS[0].id });
                }
              }}
              autoCapitalize="off"
              spellCheck={false}
            />
          </label>

          <KeyField
            label={`${prefs.aiProvider === "groq" ? "Groq" : "Gemini"} API key`}
            value={currentProviderKey}
            onChange={(v) => setKeyDraft((d) => ({ ...d, [prefs.aiProvider]: v }))}
            placeholder={prefs.aiProvider === "groq" ? "gsk_..." : "AIza..."}
            help="Saved only in this browser (localStorage). Used in My keys mode; sent to the provider through Hunch's proxy."
          />
          <div className="btn-row">
            <button className="btn btn-primary" onClick={() => { const key = commitKey(prefs.aiProvider); if (key) { updatePrefs({ byok: true }); say("ok", "Key saved. Switched to your keys. Switch back to Free mode any time; the key stays saved."); } else say("ok", "Key removed from this browser."); }}>Save key</button>
            <button
              className="btn"
              disabled={testing || !currentProviderKey.trim()}
              onClick={async () => {
                commitKey(prefs.aiProvider);
                setTesting(true);
                try {
                  const msg = await testAiConnection({ provider: prefs.aiProvider, apiKey: currentProviderKey.trim(), model });
                  say("ok", msg);
                } catch (err) {
                  say("err", err instanceof Error ? err.message : "Connection test failed.");
                } finally {
                  setTesting(false);
                }
              }}
            >
              {testing ? "Testing…" : "Test connection"}
            </button>
          </div>
          {toast && <div className={`toast toast-${toast.kind}`}>{toast.text}</div>}

          <div className="info-card">
            <h3>How limits work</h3>
            <ul className="notes">
              <li><strong>Free mode:</strong> AI uses Hunch's shared Groq key through a small server route. Daily limits are enforced on the server: {limits.agentMessages} agent messages and {limits.aiSummaries} AI summaries per day (resets 00:00 UTC). Left today: {agentLeft} messages and {summaryLeft} summaries.{freeStatus?.configured === false ? " The shared key is not set up on this server right now; add your own key to use AI." : ""}</li>
              <li><strong>Your keys:</strong> when My keys is on and a key is saved, AI calls go to Groq or Gemini with your key. Hunch's daily limits do not apply; provider limits do.</li>
              <li><strong>Social sources:</strong> free mode uses keyless public sources (Hacker News, Lemmy, Mastodon, GitHub). A saved Monid key adds X and more Reddit results in My keys mode.</li>
              <li><strong>Groq free plan</strong> (as of Dec 2026): about 30 requests/min, 1,000 requests/day and 8k tokens/min on gpt-oss-120b, gpt-oss-20b and qwen3.8-27b. Check your console for exact numbers.</li>
              <li><strong>Gemini free tier:</strong> limits depend on your Google AI Studio project and model. Flash models have the most generous free limits.</li>
            </ul>
          </div>

          <div className="info-card">
            <h3>Usage mode</h3>
            <div className="segmented segmented-full" role="tablist" aria-label="Usage mode">
              <button role="tab" aria-selected={!prefs.byok} className={`seg ${!prefs.byok ? "seg-on" : ""}`} onClick={() => updatePrefs({ byok: false })}>Free mode</button>
              <button role="tab" aria-selected={prefs.byok} className={`seg ${prefs.byok ? "seg-on" : ""}`} onClick={() => updatePrefs({ byok: true })}>My keys</button>
            </div>
            <p className="field-help">
              {prefs.byok
                ? mode.ai === "byok"
                  ? "You are using your own key and your provider's limits. Switch to Free mode any time; your keys stay saved."
                  : "No key is saved for the selected AI provider, so AI still uses free mode. Add a key above to use your own. Social sources use your saved Monid key if present."
                : "You are on Free mode: Hunch's shared key and public social sources, with server-enforced daily limits. Saved keys stay saved but are not used until you switch to My keys."}
            </p>
          </div>

          <button className="link-btn" onClick={() => setPage("guides")}>Open API setup guides →</button>
        </div>
      </>
    );
  };

  const renderKeys = () => (
    <>
      <BackBar title="API keys" onBack={() => setPage("main")} />
      <div className="page-body">
        <div className="sec-note">
          <IconShield size={18} />
          <p>Keys are stored in this browser only (localStorage). In free mode they are not used. In My keys mode, Hunch's same-origin proxy forwards them to the provider you choose and does not store or log them. Hunch's shared free key is held on the server and is used only in free mode. Any script on this page, or anyone with access to this device, can read saved keys, so do not use keys on shared or public computers. Keys are not included in exports.</p>
        </div>

        <div className="group-label">AI keys</div>
        <KeyField label="Groq API key (default AI)" value={keyDraft.groq} onChange={(v) => setKeyDraft((d) => ({ ...d, groq: v }))} placeholder="gsk_..." help="Free key from console.groq.com/keys." />
        <KeyField label="Gemini API key (alternative AI)" value={keyDraft.gemini} onChange={(v) => setKeyDraft((d) => ({ ...d, gemini: v }))} placeholder="AIza..." help="Free key from aistudio.google.com/apikey." />
        <button className="btn btn-primary" onClick={() => { const groq = keyDraft.groq.trim(); const gemini = keyDraft.gemini.trim(); updateKeys({ groq, gemini }); if (groq || gemini) { updatePrefs({ byok: true }); say("ok", "AI keys saved. Switched to your keys. Switch back to Free mode any time; keys stay saved."); } else say("ok", "AI keys cleared from this browser."); }}>Save AI keys</button>

        <div className="group-label">Social discovery</div>
        <KeyField label="Monid API key (optional, best social results)" value={keyDraft.monid} onChange={(v) => setKeyDraft((d) => ({ ...d, monid: v }))} placeholder="monid_live_..." help="Adds X and more Reddit results in My keys mode. Free mode uses keyless public sources instead. Free tier: about 200 social calls/day across free tools (resets 00:00 UTC)." />
        <button className="btn btn-primary" onClick={() => { const monid = keyDraft.monid.trim(); updateKeys({ monid }); if (monid) { updatePrefs({ byok: true }); say("ok", "Monid key saved. Switched to your keys. Switch back to Free mode any time; the key stays saved."); } else say("ok", "Monid key cleared from this browser."); }}>Save Monid key</button>

        <div className="group-label">Market data</div>
        <KeyField label="PumpData API key (optional)" value={keyDraft.pumpdata} onChange={(v) => setKeyDraft((d) => ({ ...d, pumpdata: v }))} placeholder="pdk_..." help="Without a key, PumpData works with per-IP limits (30 calls / 5 min, 300 / day). A free key removes the daily cap." />
        <button className="btn btn-primary" onClick={() => { updateKeys({ pumpdata: keyDraft.pumpdata.trim() }); say("ok", "PumpData key saved on this device."); }}>Save PumpData key</button>

        <div className="group-label">Remove keys</div>
        <p className="field-help">Clear all saved keys from this browser. Other settings stay. If no own keys remain, Hunch uses free mode.</p>
        <button className="btn btn-danger" onClick={() => { updateKeys({ groq: "", gemini: "", monid: "", pumpdata: "" }); setKeyDraft({ groq: "", gemini: "", monid: "", pumpdata: "" }); say("ok", "All keys removed from this browser."); }}>Remove all keys</button>

        {toast && <div className={`toast toast-${toast.kind}`}>{toast.text}</div>}
        <button className="link-btn" onClick={() => setPage("guides")}>Open setup guides →</button>
      </div>
    </>
  );

  const renderKeywords = () => (
    <>
      <BackBar title="Keywords & interests" onBack={() => setPage("main")} />
      <div className="page-body">
        <p className="body-text">Keywords steer discovery. The agent adds and removes them when you chat. Trend discovery and token discovery each use these keywords in their own way.</p>
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            const k = normalizeKeyword(kwInput);
            if (!k) return;
            addKeyword(k);
            setKwInput("");
          }}
        >
          <input value={kwInput} onChange={(e) => setKwInput(e.target.value)} placeholder="Add a keyword" maxLength={40} aria-label="Add keyword" />
          <button className="btn btn-primary" type="submit" disabled={!kwInput.trim()}><IconPlus size={16} /> Add</button>
        </form>

        <div className="chips chips-wrap">
          {prefs.keywords.length ? (
            prefs.keywords.map((k) => (
              <span key={k} className="chip chip-removable">
                {k}
                <button onClick={() => removeKeyword(k)} aria-label={`Remove ${k}`}><IconClose size={12} /></button>
              </span>
            ))
          ) : (
            <span className="field-help">No keywords yet. Add one or pick a set below.</span>
          )}
        </div>

        <div className="group-label">Interest sets</div>
        <div className="preset-list">
          {INTEREST_PRESETS.map((p) => (
            <button key={p.label} className="preset" onClick={() => p.keywords.forEach(addKeyword)}>
              <span>
                <strong>{p.label}</strong>
                <em>{p.keywords.join(", ")}</em>
              </span>
              <IconPlus size={16} />
            </button>
          ))}
        </div>
        <p className="field-help">Adding keywords does not pull automatically. Open Discoveries and tap refresh, or ask your agent.</p>
      </div>
    </>
  );

  const renderRefresh = () => (
    <>
      <BackBar title="Refresh preferences" onBack={() => setPage("main")} />
      <div className="page-body">
        <div className="group-label">Automatic refresh</div>
        <div className="option-list">
          {REFRESH_OPTIONS.map((o) => (
            <label key={o.value} className={`option ${prefs.refreshMinutes === o.value ? "option-on" : ""}`}>
              <input type="radio" name="refresh" checked={prefs.refreshMinutes === o.value} onChange={() => updatePrefs({ refreshMinutes: o.value })} />
              <span><strong>{o.label}</strong><em>{o.note}</em></span>
            </label>
          ))}
        </div>
        <div className="info-card">
          <h3>While open only</h3>
          <p>Hunch can only pull new findings while this tab or app is open. It does not run in the background when closed. It does not pretend to monitor for you. Background discovery and push notifications need a future server, and are not part of v1.</p>
        </div>

        <label className="field">
          <span className="field-label">Google Trends region</span>
          <select value={prefs.region} onChange={(e) => updatePrefs({ region: e.target.value })}>
            {REGIONS.map(([code, label]) => (
              <option key={code} value={code}>{label} ({code})</option>
            ))}
          </select>
          <span className="field-help">Daily trending searches are loaded for this region.</span>
        </label>

        <div className="info-card">
          <h3>Sources run on their own</h3>
          <p>Trend sources (Google Trends, keyless public social sources and optional Monid) and token sources (DEX Screener, GeckoTerminal, PumpData) are fetched independently. If one fails, the others still load, and the Sources panel shows what failed.</p>
        </div>
      </div>
    </>
  );

  const toggleNotifications = async (next: boolean) => {
    if (!next) {
      updatePrefs({ notifications: false });
      return;
    }
    if (!("Notification" in window)) {
      setPerm("unsupported");
      say("err", "Notifications are not supported in this browser.");
      return;
    }
    let current: NotificationPermission | "unsupported" = Notification.permission;
    if (current !== "granted") {
      try {
        current = await Notification.requestPermission();
      } catch {
        current = Notification.permission;
      }
      setPerm(current);
    }
    if (current === "granted") {
      updatePrefs({ notifications: true });
      say("ok", "Notifications are on. Hunch can alert you after a pull while it is open.");
    } else if (current === "denied") {
      setPerm("denied");
      say("err", "This browser is blocking notifications for this site. Allow notifications in the site settings (tap the icon next to the address), reload the page, then try again.");
    } else {
      say("err", "Notification permission was not granted. Allow notifications for this site, then try again.");
    }
  };

  const renderNotify = () => (
    <>
      <BackBar title="Notifications" onBack={() => setPage("main")} />
      <div className="page-body">
        <div className="info-card">
          <h3>Local alerts while Hunch is open</h3>
          <p>When a pull finds new high-signal discoveries and Hunch is open, it can show a system notification. There is no push server, so alerts stop when you close Hunch.</p>
        </div>
        <div className="option-list">
          <label className={`option ${prefs.notifications ? "option-on" : ""}`}>
            <input
              type="checkbox"
              checked={prefs.notifications}
              disabled={perm === "unsupported"}
              onChange={(e) => {
                void toggleNotifications(e.target.checked);
              }}
            />
            <span>
              <strong>Notify me about new discoveries</strong>
              <em>Only after a pull, while the app is open. Minimum score 55/100.</em>
            </span>
          </label>
        </div>
        <dl className="signal-grid">
          <div className="signal"><dt>Browser support</dt><dd>{"Notification" in window ? "Supported" : "Not supported"}</dd></div>
          <div className="signal"><dt>Permission</dt><dd>{perm === "unsupported" ? "Unavailable" : perm}</dd></div>
          <div className="signal"><dt>Setting</dt><dd>{prefs.notifications ? "On" : "Off"}</dd></div>
        </dl>
        {perm === "denied" && (
          <div className="info-card">
            <h3>Notifications are blocked for this site</h3>
            <p>The browser is blocking notifications for this page. Open the site settings (tap the icon next to the address), set Notifications to Allow, then reload this page. After that, turn the switch on.</p>
            <button
              className="btn"
              onClick={() => {
                const now: NotificationPermission | "unsupported" = "Notification" in window ? Notification.permission : "unsupported";
                setPerm(now);
                if (now === "granted") say("ok", "Permission is granted now. Turn the switch on.");
                else say("err", `Permission is still ${now}. Check the site settings for this page.`);
              }}
            >
              Check permission again
            </button>
          </div>
        )}
        {perm === "unsupported" && <p className="field-help">This browser or context (for example some private modes) does not support notifications.</p>}
        {toast && <div className={`toast toast-${toast.kind}`}>{toast.text}</div>}
      </div>
    </>
  );

  const renderData = () => (
    <>
      <BackBar title="Data & storage" onBack={() => setPage("main")} />
      <div className="page-body">
        <div className="info-card">
          <h3>Where your data lives</h3>
          <ul className="notes">
            <li><strong>IndexedDB:</strong> conversations, findings, saved discoveries. Saved items stay readable offline.</li>
            <li><strong>LocalStorage:</strong> preferences, usage counters and API keys. Keys are never included in exports.</li>
            <li><strong>No Hunch account or database:</strong> chat and summary text go to the same site's <code>/api/ai</code> route in free mode, which calls Groq with Hunch's shared key and enforces daily limits. Your keys stay in this browser and are sent only to the provider you choose, through the same-origin proxy.</li>
          </ul>
        </div>
        <div className="group-label">Export</div>
        <button
          className="btn"
          onClick={async () => {
            try {
              const data = await db.exportAllLocalData();
              const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...data, discoveries }, null, 2)], { type: "application/json" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `hunch-export-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(url);
              say("ok", "Export downloaded. API keys are not included.");
            } catch (err) {
              say("err", err instanceof Error ? err.message : "Export failed.");
            }
          }}
        >
          <IconDownload size={16} /> Export my data (JSON)
        </button>

        <div className="group-label">Demo data</div>
        <p className="field-help">{discoveries.some((d) => d.isDemo) ? "Demo data is currently shown in Discoveries." : "Load clearly labelled demo data to explore the interface without provider keys."}</p>
        <div className="btn-row">
          <button className="btn" onClick={() => { void loadDemo(); say("ok", "Demo data loaded. It is labelled on every card."); }}>Load demo data</button>
          {demo && <button className="btn" onClick={() => { void removeDemo(); say("ok", "Demo data removed."); }}>Remove demo data</button>}
        </div>

        <div className="group-label">Clear local data</div>
        <div className="btn-row">
          <button className="btn" onClick={async () => { if (window.confirm("Delete all chat messages?")) { await clearConversation(); say("ok", "Conversation cleared."); } }}>Clear conversation</button>
          <button
            className="btn btn-danger"
            onClick={async () => {
              if (!window.confirm("Delete all local Hunch data: messages, discoveries, saved items, preferences and keys? This cannot be undone.")) return;
              await db.clearAllLocalData();
              ["hunch.prefs.v1", "hunch.keys.v1", "hunch.usage.v1"].forEach((k) => localStorage.removeItem(k));
              window.location.reload();
            }}
          >
            <IconTrash size={16} /> Clear all local data
          </button>
        </div>
        {toast && <div className={`toast toast-${toast.kind}`}>{toast.text}</div>}
      </div>
    </>
  );

  const renderGuides = () => (
    <>
      <BackBar title="API setup guides" onBack={() => setPage("main")} />
      <div className="page-body">
        <div className="guide">
          <h3>Groq — own key (optional, BYOK)</h3>
          <ol>
            <li>Open <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer noopener">console.groq.com/keys</a> and sign in (a Google account works).</li>
            <li>Select or create a project, then click <strong>Create API Key</strong>.</li>
            <li>Copy the key that starts with <code>gsk_</code>. It is shown only once.</li>
            <li>In Hunch, open Settings → API keys, paste it into <strong>Groq API key</strong> and tap Save.</li>
            <li>Go to Settings → AI provider, choose a model such as <code>openai/gpt-oss-120b</code>, and tap <strong>Test connection</strong>.</li>
          </ol>
          <p className="field-help">You do not need this key for free mode: Hunch works on first load with its shared Groq key and a daily limit. Add your own key to remove the Hunch limit. Free plan limits: about 30 requests/min, 1,000 requests/day and 8k tokens/min per model. If you see error 429, wait a minute or pick a lighter model.</p>
        </div>
        <div className="guide">
          <h3>Gemini — alternative AI provider (BYOK)</h3>
          <ol>
            <li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer noopener">aistudio.google.com/apikey</a> and sign in.</li>
            <li>Click <strong>Create API key</strong> and choose a Google Cloud project (or let it create one).</li>
            <li>Copy the key that starts with <code>AIza</code>.</li>
            <li>In Hunch, open Settings → API keys, paste it into <strong>Gemini API key</strong> and tap Save AI keys.</li>
            <li>Open Settings → AI provider, switch to <strong>Gemini</strong>, pick a model such as <code>gemini-3.5-flash-lite</code> and tap <strong>Test connection</strong>.</li>
          </ol>
          <p className="field-help">Free tier limits depend on your project and model. Flash and Flash Lite have the most generous limits. Enable billing only if you want higher quotas.</p>
        </div>
        <div className="guide">
          <h3>Monid — social discovery and X posts</h3>
          <ol>
            <li>Create an account at <a href="https://app.monid.ai/" target="_blank" rel="noreferrer noopener">app.monid.ai</a>. New accounts get a small free credit.</li>
            <li>Open <a href="https://app.monid.ai/access/api-keys" target="_blank" rel="noreferrer noopener">API keys</a> and create a key.</li>
            <li>Copy the key starting with <code>monid_live_</code> (shown once).</li>
            <li>In Hunch, paste it into Settings → API keys → <strong>Monid API key</strong> and save.</li>
          </ol>
          <p className="field-help">Monid is optional. Free mode already searches keyless public sources (Hacker News, Lemmy, Mastodon, GitHub). Add a Monid key and switch to My keys mode for X posts and more Reddit results. Hunch calls the free social search endpoints (<code>/free/x/search</code>, <code>/free/reddit/search</code>). Monid allows 50 free social calls/hour and 200/day across Reddit, TikTok and YouTube (50/hour for X). Limits reset at 00:00 UTC. Requests go through Hunch's small same-origin proxy. If a call fails, the Sources panel shows the error and the public sources still work.</p>
        </div>
        <div className="guide">
          <h3>PumpData — Solana launches (optional key)</h3>
          <ol>
            <li>You can use PumpData without a key. Keyless calls are limited by IP (30 calls per 5 minutes, 300 per day).</li>
            <li>For a free key with no daily cap, open <a href="https://pumpdata.fun/keys" target="_blank" rel="noreferrer noopener">pumpdata.fun/keys</a> and enter your email.</li>
            <li>Open the email link. Copy the key starting with <code>pdk_</code>.</li>
            <li>Paste it into Settings → API keys → <strong>PumpData API key</strong> and save.</li>
          </ol>
          <p className="field-help">Hunch uses <code>/trending.json</code> and <code>/launches/since.json</code> (free). DEX Screener and GeckoTerminal need no key.</p>
        </div>
        <div className="guide">
          <h3>Free mode vs your own keys</h3>
          <p><strong>Free mode</strong> works on first load. AI uses Hunch's shared Groq key through <code>/api/ai</code>, with daily limits enforced on the server: {limits.agentMessages} agent messages and {limits.aiSummaries} AI summaries per day. Social discovery uses keyless public sources: Hacker News, Lemmy, Mastodon and GitHub. Google Trends and the token providers need no key.</p>
          <p><strong>My keys</strong> uses the Groq or Gemini key saved in this browser, so Hunch's AI limits do not apply (provider limits still do). If saved, your Monid key adds X and more Reddit results. Saving a key switches to My keys. Switch back to Free mode in Settings → AI provider or from the chip under the agent chat. Saved keys are kept for later.</p>
        </div>
        <button className="link-btn" onClick={() => setPage("keys")}>Go to API keys →</button>
      </div>
    </>
  );

  const renderAppearance = () => (
    <>
      <BackBar title="Appearance" onBack={() => setPage("main")} />
      <div className="page-body">
        <p className="body-text">Hunch uses a monochrome palette from the Hunch design system. Light and dark sets share the same hierarchy.</p>
        <div className="option-list">
          {([["system", "Match device", "Follow your system light or dark setting."], ["light", "Light", "Near-white surfaces with near-black ink."], ["dark", "Dark", "Near-black surfaces with soft light ink."]] as const).map(([value, label, note]) => (
            <label key={value} className={`option ${prefs.theme === value ? "option-on" : ""}`}>
              <input type="radio" name="theme" checked={prefs.theme === value} onChange={() => updatePrefs({ theme: value })} />
              <span><strong>{label}</strong><em>{note}</em></span>
            </label>
          ))}
        </div>
      </div>
    </>
  );

  const renderAbout = () => (
    <>
      <BackBar title="About Hunch" onBack={() => setPage("main")} />
      <div className="page-body">
        <div className="icon-preview"><img src="/icon.svg" alt="" width={72} height={72} /></div>
        <h2 className="about-title">Hunch</h2>
        <p className="body-text center dim">Something's happening. Hunch helps you find it early.</p>
        <div className="info-card">
          <h3>What it does</h3>
          <p>Hunch is a browser-first, installable PWA. It combines a personal discovery agent with an editorial discovery feed for internet culture, memes, unusual websites, social trends and early memecoin narratives.</p>
        </div>
        <div className="info-card">
          <h3>Data sources</h3>
          <ul className="notes">
            <li>AI: Groq shared free key (default) or your own Groq / Gemini key</li>
            <li>Social discovery: Hacker News, Lemmy, Mastodon and GitHub (keyless); optional Monid for X and more Reddit</li>
            <li>Search trends: Google Trends</li>
            <li>Tokens & pairs: DEX Screener, GeckoTerminal, PumpData</li>
          </ul>
          <p className="footnote">Hunch never invents findings when a source fails. Cards show the source and retrieval time. Summaries written by AI are marked "AI summary"; other cards show a "Source excerpt".</p>
        </div>
        <div className="info-card">
          <h3>Install as an app</h3>
          <p>On Android or desktop Chrome / Edge, open the browser menu and choose <strong>Install app</strong> (or use the install button in Settings when your browser offers it). On iPhone or iPad, open Share → <strong>Add to Home Screen</strong>.</p>
          <p>Saved discoveries stay available offline. New pulls need a connection.</p>
        </div>
        <div className="nfa-box">
          <strong>Not financial advice.</strong> Hunch is a research and discovery tool. Nothing in it is an investment recommendation or a guarantee. Memecoins are very high risk.
        </div>
        <p className="settings-foot">Version 0.1.0 · React + TypeScript · IndexedDB + localStorage · small server route for free AI and API proxy</p>
        {statuses.length > 0 && (
          <button className="link-btn" onClick={() => setPage("main")}>Back to settings</button>
        )}
      </div>
    </>
  );

  return (
    <section className="screen settings-screen" data-testid="settings-screen">
      {page === "main" && renderMain()}
      {page === "agent" && renderAgent()}
      {page === "ai" && renderAi()}
      {page === "keys" && renderKeys()}
      {page === "keywords" && renderKeywords()}
      {page === "refresh" && renderRefresh()}
      {page === "notify" && renderNotify()}
      {page === "data" && renderData()}
      {page === "guides" && renderGuides()}
      {page === "about" && renderAbout()}
      {page === "appearance" && renderAppearance()}
      {page !== "main" && page !== "ai" && page !== "keys" && toast && <div className="toast-wrap"><div className={`toast toast-${toast.kind}`}>{toast.text}</div></div>}
    </section>
  );
}
