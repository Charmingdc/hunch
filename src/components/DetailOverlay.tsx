import { useEffect, useRef, useState } from "react";
import { useHunch } from "../state/HunchContext";
import { IconBookmark, IconChevronLeft, IconClose, IconCopy, IconCheck, IconExternal, IconSpark } from "./Icons";
import { formatDateTime, timeAgo } from "../lib/format";
import { chainLabel, formatAge, formatUsd } from "../lib/engine";
import { scoreBreakdown, trendLevel } from "../lib/ranking";

export function DetailOverlay() {
  const { detailId, discoveries, prefs, closeDetail, openDetail, toggleSave, dismissDiscovery, askAgent } = useHunch();
  const d = detailId ? discoveries.find((x) => x.id === detailId) : undefined;
  const [copied, setCopied] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    setCopied(false);
  }, [detailId]);

  useEffect(() => {
    if (!detailId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDetail();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [detailId, closeDetail]);

  if (!d) return null;
  const saved = prefs.savedDiscoveries.includes(d.id);
  const level = trendLevel(d.score);
  const breakdown = scoreBreakdown(d.kind, d.kind === "trend" ? d.trend : d.tokenScore);
  const relatedTokens = discoveries
    .filter((x) => x.id !== d.id && x.kind === "token" && !x.isDemo === !d.isDemo && x.keywords.some((k) => d.keywords.includes(k)))
    .slice(0, 4);

  const copyAddress = async () => {
    if (!d.token?.address) return;
    try {
      await navigator.clipboard.writeText(d.token.address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  const kindLabel = d.kind === "token" ? "Token discovery" : d.category.charAt(0).toUpperCase() + d.category.slice(1);

  return (
    <div className="detail-overlay" role="dialog" aria-modal="true" aria-label={d.title} data-testid="detail-overlay">
      <div className="detail-sheet">
        <header className="detail-bar">
          <button className="icon-btn" onClick={closeDetail} aria-label="Back">
            <IconChevronLeft />
          </button>
          <span className="detail-bar-title">{d.source.name}</span>
          <div className="detail-bar-actions">
            <button className={`icon-btn ${saved ? "icon-btn-on" : ""}`} onClick={() => toggleSave(d.id)} aria-label={saved ? "Remove from saved" : "Save"} aria-pressed={saved}>
              <IconBookmark />
            </button>
            <button className="icon-btn" onClick={() => dismissDiscovery(d.id)} aria-label="Dismiss">
              <IconClose />
            </button>
          </div>
        </header>

        <div className="detail-scroll" ref={scrollRef}>
          <div className="detail-meta">
            <span className="badge">{kindLabel}</span>
            {d.isDemo && <span className="badge badge-demo">Demo data</span>}
            <span className="card-time">{timeAgo(d.discoveredAt)}</span>
            <span className="spacer" />
            <span className="trend-pill">
              <span className="trend-arrows">{level.arrows}</span> {level.label}
            </span>
          </div>

          <h1 className="detail-title">{d.title}</h1>

          <div className="detail-summary">
            <span className="eyebrow">{d.summarySource === "ai" ? "AI summary" : "Source excerpt"}</span>
            <p>{d.summary}</p>
          </div>

          <section className="detail-section">
            <h2 className="section-title">What this is</h2>
            <p className="body-text">{d.body || d.summary}</p>
          </section>

          <section className="detail-section">
            <h2 className="section-title">Why it ranks here</h2>
            <div className="score-row">
              <span className="score-num">{Math.round(d.score * 100)}</span>
              <div>
                <div className="score-label">Hunch score</div>
                <div className="footnote">Heuristic rank from the signals below. Not a prediction.</div>
              </div>
            </div>
            <div className="bars">
              {breakdown.map((b) => (
                <div className="bar-row" key={b.label}>
                  <div className="bar-head">
                    <span>{b.label}</span>
                    <span className="mono">{Math.round(b.value * 100)}% · weight {b.weight}%</span>
                  </div>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(3, b.value * 100)}%` }} /></div>
                </div>
              ))}
            </div>
          </section>

          {d.signals.length > 0 && (
            <section className="detail-section">
              <h2 className="section-title">Data from {d.source.name}</h2>
              <dl className="signal-grid">
                {d.signals.map((s) => (
                  <div key={s.label} className="signal">
                    <dt>{s.label}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {d.token && (
            <section className="detail-section token-panel">
              <h2 className="section-title">Token details</h2>
              <div className="token-name">
                <strong>{d.token.name}</strong> <span className="mono">${d.token.symbol}</span>
              </div>
              <div className="contract-row">
                <div>
                  <span className="eyebrow">Contract · {chainLabel(d.token.chain)}</span>
                  <code className="contract">{d.token.address}</code>
                </div>
                <button className="icon-btn" onClick={copyAddress} aria-label="Copy contract address">
                  {copied ? <IconCheck /> : <IconCopy />}
                </button>
              </div>
              <dl className="signal-grid">
                <div className="signal"><dt>Chain</dt><dd>{chainLabel(d.token.chain)}</dd></div>
                <div className="signal"><dt>Liquidity</dt><dd>{formatUsd(d.token.liquidityUsd)}</dd></div>
                <div className="signal"><dt>24h volume</dt><dd>{formatUsd(d.token.volume24h)}</dd></div>
                <div className="signal"><dt>Age</dt><dd>{formatAge(d.token.ageHours)}</dd></div>
                <div className="signal"><dt>Market value</dt><dd>{formatUsd(d.token.marketCap)}</dd></div>
                {d.token.fdv !== undefined && <div className="signal"><dt>FDV</dt><dd>{formatUsd(d.token.fdv)}</dd></div>}
                {d.token.priceUsd !== undefined && (
                  <div className="signal"><dt>Price</dt><dd>${d.token.priceUsd < 0.01 ? d.token.priceUsd.toPrecision(3) : d.token.priceUsd.toFixed(4)}</dd></div>
                )}
                {d.token.pairCreatedAt && <div className="signal"><dt>Pair created</dt><dd>{formatDateTime(d.token.pairCreatedAt)}</dd></div>}
              </dl>
              {d.token.url && (
                <a className="ext-link" href={d.token.url} target="_blank" rel="noreferrer noopener">
                  View market page <IconExternal size={14} />
                </a>
              )}
              <p className="footnote">Market data from {d.source.provider}, retrieved {formatDateTime(d.source.retrievedAt)}. Values can change at any moment.</p>
            </section>
          )}

          <section className="detail-section">
            <h2 className="section-title">Original posts & evidence</h2>
            {d.evidence.length ? (
              <ul className="evidence-list">
                {d.evidence.map((ev, i) => (
                  <li key={`${ev.url}-${i}`} className="evidence">
                    <a href={ev.url} target="_blank" rel="noreferrer noopener">
                      <span className="evidence-title">{ev.title} <IconExternal size={13} /></span>
                      <span className="evidence-meta">{ev.source}{ev.at ? ` · ${formatDateTime(ev.at)}` : ""}</span>
                    </a>
                    {ev.snippet && <p className="evidence-snip">{ev.snippet}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="body-text dim">No external links were returned with this finding.</p>
            )}
            <p className="footnote">Source: {d.source.name} · retrieved {formatDateTime(d.source.retrievedAt)}</p>
          </section>

          <section className="detail-section">
            <h2 className="section-title">Related memes & images</h2>
            {d.imageUrl ? (
              <div className="detail-media">
                <img src={d.imageUrl} alt={`Media related to ${d.title}`} loading="lazy" />
                <span className="footnote">Image provided by {d.source.provider}.</span>
              </div>
            ) : (
              <p className="body-text dim">No related images were returned by the providers for this finding.</p>
            )}
          </section>

          <section className="detail-section">
            <h2 className="section-title">Related keywords</h2>
            <div className="chips">
              {d.keywords.map((k) => (
                <span key={k} className="chip">{k}</span>
              ))}
            </div>
          </section>

          {relatedTokens.length > 0 && (
            <section className="detail-section">
              <h2 className="section-title">Related token discoveries</h2>
              <ul className="related-list">
                {relatedTokens.map((t) => (
                  <li key={t.id}>
                    <button className="related-item" onClick={() => openDetail(t.id)}>
                      <span>
                        <strong>{t.title}</strong>
                        <em>{t.summary.slice(0, 110)}</em>
                      </span>
                      <span className="trend-arrows">{trendLevel(t.score).arrows}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="detail-section">
            <h2 className="section-title">Research observations</h2>
            {d.observations?.length ? (
              <ul className="notes">
                {d.observations.map((o, i) => <li key={i}>{o}</li>)}
              </ul>
            ) : (
              <p className="body-text dim">No research notes yet. Ask your agent to look closer at this finding.</p>
            )}
          </section>

          <section className="detail-section">
            <h2 className="section-title">Potential risks</h2>
            <ul className="notes notes-risk">
              {(d.risks?.length ? d.risks : ["Always check original sources. Early signals can be wrong or short-lived."]).map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </section>

          <button className="btn btn-primary btn-wide" onClick={() => askAgent(d)}>
            <IconSpark size={16} /> Ask {prefs.agentName} about this
          </button>

          <div className="nfa-box" role="note">
            <strong>Not financial advice (NFA).</strong> Hunch shares discoveries for research and curiosity. Nothing here is a recommendation, an offer, or a promise of returns. Memecoins and new tokens are very high risk. Verify every source and contract address yourself.
          </div>
        </div>
      </div>
    </div>
  );
}
