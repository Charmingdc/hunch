import { useEffect, useRef, useState } from "react";
import { useHunch } from "../state/HunchContext";
import { effectiveMode, hasAnyKey, usesOwnKeys } from "../lib/aiConfig";
import { IconSend } from "./Icons";

const SUGGESTIONS = [
  "Find unusual websites people are sharing this week",
  "Which new memes are starting to spread on Reddit and X?",
  "I want early memecoin narratives on Solana",
  "What are people saying about AI agent tools?",
];

export function AgentScreen() {
  const { prefs, keys, updatePrefs, messages, thinking, sendMessage, discoveries, setScreen, freeAi, prefs: p } = useHunch();
  const mode = effectiveMode(prefs, keys);
  const ownKeys = usesOwnKeys(prefs, keys);
  const anyKeySaved = hasAnyKey(keys);

  /** Subtle mode switch: own keys <-> free mode. Saved keys are kept either way. */
  const toggleMode = () => {
    if (ownKeys) updatePrefs({ byok: false });
    else if (anyKeySaved) updatePrefs({ byok: true });
    else setScreen("settings");
  };
  const [input, setInput] = useState("");
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(prefs.agentName);
  const listRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el && (messages.length > 0 || thinking)) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, thinking]);

  const autoGrow = () => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 128)}px`;
  };

  const submit = (text?: string) => {
    const value = (text ?? input).trim();
    if (!value || thinking) return;
    setInput("");
    requestAnimationFrame(() => {
      if (taRef.current) taRef.current.style.height = "auto";
    });
    void sendMessage(value);
  };

  const saveName = () => {
    const clean = draftName.trim().slice(0, 24);
    if (clean) updatePrefs({ agentName: clean });
    else setDraftName(prefs.agentName);
    setEditing(false);
  };

  const unreadCount = discoveries.filter((d) => !prefs.dismissedDiscoveries.includes(d.id) && !prefs.seenDiscoveries.includes(d.id)).length;

  return (
    <section className="screen agent-screen" data-testid="agent-screen">
      <header className="agent-header">
        <img src="/icon.svg" alt={`${prefs.agentName} avatar`} className="avatar" width={40} height={40} />
        <div className="agent-head-text">
          {editing ? (
            <input
              className="agent-name-input"
              value={draftName}
              maxLength={24}
              autoFocus
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveName();
                if (e.key === "Escape") {
                  setDraftName(prefs.agentName);
                  setEditing(false);
                }
              }}
              aria-label="Agent name"
            />
          ) : (
            <button
              className="agent-name"
              onClick={() => {
                setDraftName(prefs.agentName);
                setEditing(true);
              }}
              title="Tap to rename your agent"
            >
              {prefs.agentName}
            </button>
          )}
          <span className="agent-sub">
            {p.keywords.length ? `Following ${p.keywords.length} ${p.keywords.length === 1 ? "keyword" : "keywords"}` : "No keywords yet"}
          </span>
        </div>
        {unreadCount > 0 && (
          <button className="feed-pill" onClick={() => setScreen("feed")}>
            {unreadCount} new {unreadCount === 1 ? "discovery" : "discoveries"}
          </button>
        )}
      </header>

      {p.keywords.length > 0 && (
        <div className="keyword-rail" aria-label="Current discovery keywords">
          {p.keywords.slice(0, 8).map((k) => (
            <button key={k} className="chip chip-mini" onClick={() => setScreen("settings")} title="Manage keywords in Settings">
              {k}
            </button>
          ))}
          {p.keywords.length > 8 && (
            <button className="chip chip-mini chip-more" onClick={() => setScreen("settings")}>+{p.keywords.length - 8}</button>
          )}
        </div>
      )}

      <div className="chat" ref={listRef}>
        {messages.length === 0 && !thinking ? (
          <div className="agent-empty">
            <img src="/icon.svg" alt="" className="hero-icon" width={92} height={92} />
            <h1 className="display">Hi, I'm {prefs.agentName}.</h1>
            <p className="lede">
              Something's happening. Tell me what you are curious about, and I will help you find it early.
            </p>
            <div className="suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="suggestion" onClick={() => submit(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="message-list">
            {messages.map((m) => (
              <div key={m.id} className={`msg msg-${m.role} ${m.error ? "msg-error" : ""}`}>
                {m.role === "assistant" && <img src="/icon.svg" alt="" className="msg-avatar" width={24} height={24} />}
                <div className="msg-body">
                  {m.content.split("\n").map((line, i) => (
                    <p key={i}>{line || "\u00A0"}</p>
                  ))}
                </div>
              </div>
            ))}
            {thinking && (
              <div className="msg msg-assistant">
                <img src="/icon.svg" alt="" className="msg-avatar" width={24} height={24} />
                <div className="msg-body typing" aria-label="Thinking">
                  <span /><span /><span />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="composer-wrap">
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <textarea
            ref={taRef}
            rows={1}
            value={input}
            placeholder={`Ask ${prefs.agentName} what to find…`}
            onChange={(e) => {
              setInput(e.target.value);
              autoGrow();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            aria-label="Message your agent"
          />
          <button type="submit" className="send-btn" disabled={!input.trim() || thinking} aria-label="Send message">
            <IconSend />
          </button>
        </form>
        <div className="composer-hint">
          <button
            type="button"
            className={`mode-chip ${ownKeys ? "mode-chip-own" : ""}`}
            onClick={toggleMode}
            title={
              ownKeys
                ? "Using your saved keys and their provider limits. Tap to switch to free mode. Your keys stay saved."
                : anyKeySaved
                  ? "Using free mode with Hunch's shared key and public sources. Tap to switch to your saved keys."
                  : "Using free mode with Hunch's shared key and public sources. Tap to add your own keys."
            }
          >
            {ownKeys ? "Your keys" : "Free mode"}
          </button>
          <span>
            {mode.ai === "byok"
              ? `AI: ${prefs.aiProvider === "groq" ? prefs.groqModel : prefs.geminiModel}`
              : freeAi?.configured === false
                ? "Free AI not set up on this server · add a key in Settings"
                : "AI: shared free key"}
          </span>
          <span className="hint-dot">·</span>
          <span>Swipe left for discoveries</span>
        </div>
      </div>
    </section>
  );
}
