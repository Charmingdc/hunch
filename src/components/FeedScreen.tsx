import { useMemo, useState } from "react";
import { useHunch } from "../state/HunchContext";
import { DiscoveryCard } from "./DiscoveryCard";
import { IconInfo, IconRefresh, IconWifiOff } from "./Icons";
import { formatDateTime, timeAgo } from "../lib/format";
import type { ProviderStatus } from "../types";

type Tab = "all" | "trend" | "token" | "saved";

const LOW_THRESHOLD = 0.35;

function StatusList({ statuses }: { statuses: ProviderStatus[] }) {
  if (!statuses.length) return null;
  return (
    <ul className="source-list">
      {statuses.map((s) => (
        <li key={s.id} className="source-item">
          <span className={`dot dot-${s.state}`} aria-hidden />
          <div className="source-text">
            <div className="source-head">
              <span className="source-name">{s.name}</span>
              <span className="source-state">
                {s.state === "ok" ? `${s.count} found` : s.state === "skipped" ? "not connected" : s.state === "empty" ? "no results" : "failed"}
              </span>
            </div>
            <p className="source-detail">{s.detail}</p>
            <span className="source-time">Retrieved {formatDateTime(s.retrievedAt)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function FeedScreen() {
  const { prefs, discoveries, statuses, loading, fetchedAt, demo, refresh, loadDemo, removeDemo, toggleSave, dismissDiscovery, openDetail, online, setScreen, aiReady } = useHunch();
  const [tab, setTab] = useState<Tab>("all");
  const [showSources, setShowSources] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [source, setSource] = useState<string>("all");
  const [minScore, setMinScore] = useState<number>(0);
  const [sort, setSort] = useState<"importance" | "newest" | "oldest">("importance");
  const [showLow, setShowLow] = useState(false);

  const visible = useMemo(() => discoveries.filter((d) => !prefs.dismissedDiscoveries.includes(d.id)), [discoveries, prefs.dismissedDiscoveries]);

  const categories = useMemo(() => Array.from(new Set(visible.map((d) => d.category))), [visible]);
  const sources = useMemo(() => Array.from(new Set(visible.map((d) => d.source.name))), [visible]);

  const counts = useMemo(
    () => ({
      all: visible.length,
      trend: visible.filter((d) => d.kind === "trend").length,
      token: visible.filter((d) => d.kind === "token").length,
      saved: visible.filter((d) => prefs.savedDiscoveries.includes(d.id)).length,
    }),
    [visible, prefs.savedDiscoveries]
  );

  const lowCount = useMemo(() => visible.filter((d) => d.score < LOW_THRESHOLD).length, [visible]);

  const list = useMemo(() => {
    let items = visible;
    if (tab === "trend") items = items.filter((d) => d.kind === "trend");
    if (tab === "token") items = items.filter((d) => d.kind === "token");
    if (tab === "saved") items = items.filter((d) => prefs.savedDiscoveries.includes(d.id));
    if (category !== "all") items = items.filter((d) => d.category === category);
    if (source !== "all") items = items.filter((d) => d.source.name === source);
    if (minScore > 0) items = items.filter((d) => d.score >= minScore);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      items = items.filter((d) => `${d.title} ${d.summary} ${d.keywords.join(" ")}`.toLowerCase().includes(q));
    }
    if (!showLow && tab !== "saved") items = items.filter((d) => d.score >= LOW_THRESHOLD);
    const sorted = [...items].sort((a, b) => {
      if (tab === "saved") return (b.savedAt || "").localeCompare(a.savedAt || "");
      if (sort === "newest") return (b.discoveredAt || "").localeCompare(a.discoveredAt || "");
      if (sort === "oldest") return (a.discoveredAt || "").localeCompare(b.discoveredAt || "");
      return b.score - a.score;
    });
    return sorted;
  }, [visible, tab, category, source, minScore, query, showLow, sort, prefs.savedDiscoveries]);

  const errors = statuses.filter((s) => s.state === "error").length;
  const okCount = statuses.filter((s) => s.state === "ok").length;

  return (
    <section className="screen feed-screen" data-testid="feed-screen">
      <header className="feed-header">
        <div>
          <h1 className="display">Discoveries</h1>
          <p className="lede-sm">
            {fetchedAt ? `Last pull ${timeAgo(fetchedAt)}` : "Nothing pulled yet"}
            {demo && " · demo data"}
            {!online && " · offline"}
          </p>
        </div>
        <button className={`icon-btn ${loading ? "spin" : ""}`} onClick={() => void refresh()} disabled={loading || !online} aria-label="Refresh discoveries" title={online ? "Pull fresh discoveries" : "You are offline"}>
          <IconRefresh />
        </button>
      </header>

      {!online && (
        <div className="banner banner-info">
          <IconWifiOff size={16} />
          <span>You are offline. Saved discoveries stay readable. New pulls need a connection.</span>
        </div>
      )}

      {demo && (
        <div className="banner banner-demo">
          <IconInfo size={16} />
          <span>You are viewing clearly labelled demo data. It is not real provider output.</span>
          <button className="link-btn" onClick={() => void removeDemo()}>Remove</button>
        </div>
      )}

      <div className="segmented" role="tablist" aria-label="Discovery filters">
        {(["all", "trend", "token", "saved"] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`seg ${tab === t ? "seg-on" : ""}`} onClick={() => setTab(t)}>
            {t === "all" ? "All" : t === "trend" ? "Trends" : t === "token" ? "Tokens" : "Saved"}
            {counts[t] > 0 && <span className="seg-count">{counts[t]}</span>}
          </button>
        ))}
      </div>

      <div className="feed-filters">
        <input
          className="feed-filter-input"
          type="search"
          placeholder="Search discoveries..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search discoveries"
        />
        <select className="feed-filter-select" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select className="feed-filter-select" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Filter by source">
          <option value="all">All sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select className="feed-filter-select" value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} aria-label="Minimum importance">
          <option value={0}>Any importance</option>
          <option value={0.55}>Medium+</option>
          <option value={0.75}>High only</option>
        </select>
        <select className="feed-filter-select" value={sort} onChange={(e) => setSort(e.target.value as any)} aria-label="Sort order">
          <option value="importance">By importance</option>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>

      {lowCount > 0 && tab !== "saved" && (
        <div className="feed-low-toggle">
          <button className="link-btn" onClick={() => setShowLow((v) => !v)}>
            {showLow ? "Hide" : "Show"} low-importance findings ({lowCount})
          </button>
        </div>
      )}

      {(statuses.length > 0 || loading) && (
        <div className="sources">
          <button className="sources-toggle" onClick={() => setShowSources((v) => !v)} aria-expanded={showSources}>
            <span className="sources-title">Sources</span>
            <span className="sources-sum">
              {loading ? (
                "Pulling from providers…"
              ) : (
                <>
                  {okCount} active{errors ? ` · ${errors} failed` : ""} · tap for details
                </>
              )}
            </span>
          </button>
          {showSources && <StatusList statuses={statuses} />}
        </div>
      )}

      {loading && visible.length === 0 && (
        <div className="skeleton-list" aria-label="Loading discoveries">
          {[0, 1, 2].map((i) => (
            <div key={i} className="card skeleton">
              <div className="sk sk-sm" />
              <div className="sk sk-lg" />
              <div className="sk sk-md" />
              <div className="sk sk-md sk-short" />
            </div>
          ))}
        </div>
      )}

      {!loading && list.length > 0 && (
        <div className="card-list">
          {list.map((d) => (
            <DiscoveryCard
              key={d.id}
              d={d}
              saved={prefs.savedDiscoveries.includes(d.id)}
              onOpen={() => openDetail(d.id)}
              onSave={() => toggleSave(d.id)}
              onDismiss={() => dismissDiscovery(d.id)}
            />
          ))}
          <p className="nfa-mini">Not financial advice. Discoveries are for research and curiosity. Always verify sources and contract addresses.</p>
        </div>
      )}

      {!loading && list.length === 0 && (
        <div className="empty-state">
          <img src="/icon.svg" alt="" width={56} height={56} />
          {visible.length === 0 ? (
            <>
              <h2>{demo ? "Demo data removed" : "No discoveries yet"}</h2>
              <p>
                Hunch shows only findings from real providers. Give your agent a few interests, then pull the latest findings. Nothing is invented when a source fails.
              </p>
              <div className="empty-actions">
                <button className="btn btn-primary" onClick={() => void refresh()} disabled={loading || !online}>
                  {loading ? "Pulling…" : "Pull discoveries"}
                </button>
                <button className="btn" onClick={() => setScreen("agent")}>Ask {prefs.agentName}</button>
                {!aiReady && <button className="btn" onClick={() => setScreen("settings")}>Connect providers</button>}
              </div>
              <button className="link-btn" onClick={() => void loadDemo()}>Load labelled demo data</button>
              {statuses.length > 0 && (
                <div className="empty-statuses">
                  <StatusList statuses={statuses} />
                </div>
              )}
            </>
          ) : (
            <>
              <h2>{tab === "saved" ? "Nothing saved yet" : `No ${tab === "trend" ? "trend" : "token"} discoveries`}</h2>
              <p>
                {tab === "saved"
                  ? "Tap Save on a card to keep it here. Saved discoveries stay in this browser and work offline."
                  : "Try another filter or pull fresh discoveries from the sources."}
              </p>
              <div className="empty-actions">
                <button className="btn" onClick={() => setTab("all")}>Show all</button>
              </div>
            </>
          )}
        </div>
      )}

      {visible.length > 0 && !loading && (
        <div className="feed-end">
          <button className="btn btn-quiet" onClick={() => void refresh()} disabled={loading || !online}>
            Pull again
          </button>
          {!demo && (
            <button className="link-btn" onClick={() => void loadDemo()}>Load demo data</button>
          )}
        </div>
      )}
    </section>
  );
}