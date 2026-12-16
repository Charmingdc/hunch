import type { Discovery } from "../types";
import { formatUsd } from "../lib/engine";
import { timeAgo } from "../lib/format";
import { trendLevel } from "../lib/ranking";
import { IconBookmark, IconChevronRight, IconClose } from "./Icons";

interface Props {
  d: Discovery;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
  onDismiss: () => void;
}

export function DiscoveryCard({ d, saved, onOpen, onSave, onDismiss }: Props) {
  const level = trendLevel(d.score);
  return (
    <article className={`card ${d.isDemo ? "card-demo" : ""}`}>
      {d.imageUrl && (
        <div className="card-media">
          <img src={d.imageUrl} alt="" loading="lazy" onError={(e) => ((e.currentTarget.parentElement as HTMLElement).style.display = "none")} />
        </div>
      )}
      <div className="card-top">
        <span className={`badge ${d.kind === "token" ? "badge-token" : ""}`}>{d.kind === "token" ? `Token · ${d.source.name}` : d.source.name}</span>
        {d.isDemo && <span className="badge badge-demo">Demo data</span>}
        <span className="card-time">{timeAgo(d.discoveredAt)}</span>
        <span className="spacer" />
        <span className="trend-pill" title={`Hunch score ${Math.round(d.score * 100)} / 100`}>
          <span className="trend-arrows">{level.arrows}</span> {level.label}
        </span>
      </div>

      <h2 className="card-title" onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && onOpen()}>
        {d.title}
      </h2>
      <p className="card-summary">{d.summary}</p>

      {d.kind === "token" && d.token && (
        <div className="token-strip">
          <span><em>Chain</em>{d.token.chain === "solana" ? "Solana" : d.token.chain}</span>
          {d.token.liquidityUsd !== undefined && <span><em>Liquidity</em>{formatUsd(d.token.liquidityUsd)}</span>}
          {d.token.volume24h !== undefined && <span><em>24h vol</em>{formatUsd(d.token.volume24h)}</span>}
          {d.token.marketCap !== undefined && <span><em>Mkt value</em>{formatUsd(d.token.marketCap)}</span>}
        </div>
      )}

      <div className="card-keywords">
        {d.keywords.slice(0, 3).map((k) => (
          <span key={k} className="chip chip-mini">{k}</span>
        ))}
      </div>

      <div className="card-foot">
        <span className="footnote">
          {d.summarySource === "ai" ? "AI summary" : "Source excerpt"} · {d.source.provider} · retrieved {timeAgo(d.source.retrievedAt)}
        </span>
        <div className="card-actions">
          <button className={`act ${saved ? "act-on" : ""}`} onClick={onSave} aria-pressed={saved} aria-label={saved ? "Remove from saved" : "Save discovery"}>
            <IconBookmark /> {saved ? "Saved" : "Save"}
          </button>
          <button className="act" onClick={onOpen}>
            Open <IconChevronRight />
          </button>
          <button className="act act-icon" onClick={onDismiss} aria-label="Dismiss discovery" title="Dismiss">
            <IconClose />
          </button>
        </div>
      </div>
    </article>
  );
}
