import { useState, type KeyboardEvent } from "react";
import "../landing.css";

type Stage = "agent" | "feed" | "detail";

function readStage(): Stage {
  const view = new URLSearchParams(window.location.search).get("view");
  return view === "feed" || view === "detail" ? view : "agent";
}

const Arrow = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const ArrowUpRight = ({ size = 15 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 17L17 7M8 7h9v9" />
  </svg>
);

const Logo = ({ size = 26 }: { size?: number }) => (
  <img src="/icon.svg" alt="" width={size} height={size} className="lp-logo" />
);

const HERO_FINDINGS = [
  { art: "a", tag: "Accelerating", time: "2h ago", title: "The “Quiet Pebble” phenomenon", meta: "Farcaster · $PEBBLE narrative" },
  { art: "b", tag: "Emerging", time: "38m ago", title: "Slow-web audio gardens", meta: "Are.na · Unusual websites" },
  { art: "c", tag: "Emerging", time: "4h ago", title: "Local-first micro-agents on e-ink", meta: "GitHub · AI hardware" },
];

const FINDS = [
  { title: "Internet culture", text: "Memes, viral jokes, slang, online personalities and emerging communities." },
  { title: "Interesting corners of the internet", text: "Unusual websites, experiments, creative projects and things gaining unexpected attention." },
  { title: "Emerging narratives", text: "Technology, AI, social trends and conversations spreading across platforms." },
  { title: "Early memecoin narratives", text: "Discover the internet culture and conversations surrounding emerging tokens." },
];

const STEPS = [
  { n: "01", title: "Tell Hunch what interests you.", text: "Describe the topics, communities and internet activity you want to follow." },
  { n: "02", title: "Hunch investigates.", text: "Your agent looks for emerging conversations, unusual activity and interesting discoveries." },
  { n: "03", title: "Explore what it finds.", text: "Read the context, inspect sources and investigate related trends and tokens." },
];

const REASONS = [
  { title: "Beyond conventional trending lists", text: "Spot cultural shifts in small forums, repositories, and creative channels before algorithmic feeds amplify them." },
  { title: "Context instead of isolated metrics", text: "See the original discussions, creators, and story behind a signal. Never just raw numbers without meaning." },
  { title: "Culture and token discovery together", text: "Understand the memes and communities around emerging tokens, presented calmly with transparent observations." },
  { title: "Shaped around your interests", text: "Name your companion, refine your topics in plain language, and bring your own AI model whenever you want." },
];

const STAGE_TABS: { id: Stage; label: string }[] = [
  { id: "agent", label: "01 Agent" },
  { id: "feed", label: "02 Feed" },
  { id: "detail", label: "03 Detail" },
];

export function LandingPage() {
  const [stage, setStage] = useState<Stage>(readStage);

  const chooseStage = (next: Stage) => {
    setStage(next);
    const url = new URL(window.location.href);
    if (next === "agent") url.searchParams.delete("view");
    else url.searchParams.set("view", next);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  };

  const onTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const current = STAGE_TABS.findIndex((t) => t.id === stage);
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") nextIndex = (current + 1) % STAGE_TABS.length;
    else if (e.key === "ArrowLeft") nextIndex = (current - 1 + STAGE_TABS.length) % STAGE_TABS.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = STAGE_TABS.length - 1;
    if (nextIndex === null) return;
    e.preventDefault();
    const next = STAGE_TABS[nextIndex].id;
    chooseStage(next);
    document.getElementById(`lp-tab-${next}`)?.focus();
  };

  return (
    <div className="lp" id="top">
      <a className="lp-skip" href="#main">Skip to main content</a>
      <header className="lp-header">
        <div className="lp-wrap lp-nav">
          <a className="lp-brand" href="#top" aria-label="Hunch home">
            <Logo />
            <span>Hunch</span>
          </a>
          <nav className="lp-links" aria-label="Landing navigation">
            <a href="#product">Product</a>
            <a href="#what-it-finds">What it finds</a>
            <a href="#how-it-works">How it works</a>
            <a href="#why-hunch">Why Hunch</a>
          </nav>
          <div className="lp-nav-actions">
            <a className="lp-open" href="/app">Open app</a>
            <a className="lp-btn lp-btn-dark lp-btn-sm" href="/app">Try Hunch</a>
          </div>
        </div>
      </header>

      <main id="main">
        {/* Hero */}
        <section className="lp-hero">
          <div className="lp-wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <h1>Something’s happening.</h1>
              <p>
                There’s always something happening on the internet. Hunch is a personal AI discovery agent that finds emerging culture,
                unusual websites, and early narratives before they become mainstream.
              </p>
              <div className="lp-actions">
                <a className="lp-btn lp-btn-dark" href="/app">
                  Try Hunch <ArrowUpRight />
                </a>
                <a className="lp-btn lp-btn-ghost" href="#product">See how it works</a>
              </div>
            </div>

            <div className="lp-agent-card" aria-label="Hunch agent preview">
              <div className="lp-agent-head">
                <span className="lp-agent-name"><Logo size={18} /> Galet <em>·</em> Personal agent</span>
                <span className="lp-live">Live scan</span>
              </div>
              <div className="lp-agent-body">
                <div className="lp-agent-chat">
                  <div className="lp-prompt">What’s quietly gaining traction outside mainstream feeds?</div>
                  <div className="lp-reply">
                    <strong>Galet</strong>
                    Two distinct clusters formed in the last 4 hours: a minimalist black-stone reaction meme crossing into Solana, and
                    hand-coded weather audio gardens on Are.na.
                  </div>
                  <div className="lp-agent-input">
                    <span>Ask Galet anything…</span>
                    <span className="lp-send"><ArrowUpRight size={13} /></span>
                  </div>
                </div>
                <div className="lp-agent-feed">
                  {HERO_FINDINGS.map((f) => (
                    <a key={f.title} className="lp-finding" href="/app">
                      <span className={`lp-thumb lp-thumb-${f.art}`} aria-hidden="true" />
                      <span className="lp-finding-text">
                        <span className="lp-finding-meta"><b>{f.tag}</b> · {f.time}</span>
                        <strong>{f.title}</strong>
                        <small>{f.meta}</small>
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Product showcase */}
        <section id="product" className="lp-section lp-section-white lp-border-top">
          <div className="lp-wrap">
            <div className="lp-stage-head">
              <div>
                <span className="lp-kicker">The experience</span>
                <h2>Ask, browse, and investigate in one quiet loop.</h2>
              </div>
              <div className="lp-tabs" role="tablist" aria-label="Product views" onKeyDown={onTabKeyDown}>
                {STAGE_TABS.map((t) => (
                  <button
                    key={t.id}
                    id={`lp-tab-${t.id}`}
                    type="button"
                    role="tab"
                    aria-selected={stage === t.id}
                    aria-controls={`lp-panel-${t.id}`}
                    tabIndex={stage === t.id ? 0 : -1}
                    className={stage === t.id ? "is-active" : ""}
                    onClick={() => chooseStage(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lp-stage-surface">
              {stage === "agent" && (
                <div className="lp-stage-grid" role="tabpanel" id="lp-panel-agent" aria-labelledby="lp-tab-agent">
                  <div className="lp-stage-copy">
                    <h3>A personal companion, not a terminal.</h3>
                    <p>Start with a natural question. Hunch remembers your interests, scans niche communities, and replies with grounded findings instead of noisy link dumps.</p>
                    <a className="lp-text-link" href="/app">Preview Agent Home <Arrow size={15} /></a>
                  </div>
                  <div className="lp-panel">
                    <div className="lp-panel-title"><Logo size={26} /> What’s catching your attention?</div>
                    <div className="lp-chip-grid">
                      <span>Find emerging internet memes.</span>
                      <span>Discover unusual websites gaining attention.</span>
                      <span>Track early Solana meme narratives.</span>
                      <span>Watch for new AI-related trends.</span>
                    </div>
                  </div>
                </div>
              )}

              {stage === "feed" && (
                <div className="lp-stage-grid" role="tabpanel" id="lp-panel-feed" aria-labelledby="lp-tab-feed">
                  <div className="lp-stage-copy">
                    <h3>An editorial feed you can read in two minutes.</h3>
                    <p>Swipe left on mobile, or open the feed sidebar on desktop, to scan curated findings tagged by momentum: Emerging, Accelerating, or Established.</p>
                    <a className="lp-text-link" href="/app">Preview Discovery Feed <Arrow size={15} /></a>
                  </div>
                  <div className="lp-feed-grid">
                    <article className="lp-feed-card">
                      <span className="lp-feed-art lp-thumb-a" aria-hidden="true" />
                      <div>
                        <span className="lp-feed-meta">Farcaster · Accelerating</span>
                        <strong>The “Quiet Pebble” phenomenon</strong>
                        <p>Minimalist reaction meme crossing into indie web apps.</p>
                      </div>
                    </article>
                    <article className="lp-feed-card">
                      <span className="lp-feed-art lp-thumb-b" aria-hidden="true" />
                      <div>
                        <span className="lp-feed-meta">Are.na · Emerging</span>
                        <strong>Slow-web audio gardens</strong>
                        <p>Hand-coded sites playing weather-synced field recordings.</p>
                      </div>
                    </article>
                  </div>
                </div>
              )}

              {stage === "detail" && (
                <div className="lp-stage-grid" role="tabpanel" id="lp-panel-detail" aria-labelledby="lp-tab-detail">
                  <div className="lp-stage-copy">
                    <h3>Context, sources, and token observations together.</h3>
                    <p>Every finding explains why Hunch noticed it, links original discussions, and, when a cultural meme spawns a token, shows objective on-chain context with clear risk notes.</p>
                    <a className="lp-text-link" href="/app">Preview Discovery Detail <Arrow size={15} /></a>
                  </div>
                  <div className="lp-panel lp-detail">
                    <div className="lp-detail-top">
                      <span>Why Hunch noticed it</span>
                      <em>4.2x mention velocity</em>
                    </div>
                    <p>Cross-platform mentions jumped 4.2x across Farcaster, niche design Discords, and GitHub before mainstream coverage.</p>
                    <div className="lp-detail-foot">
                      <span>Quiet Pebble ($PEBBLE) · Solana</span>
                      <em>Liquidity $142.8k · NFA</em>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* What Hunch finds */}
        <section id="what-it-finds" className="lp-section lp-border-top">
          <div className="lp-wrap lp-finds-grid">
            <div>
              <span className="lp-kicker">What Hunch finds</span>
              <h2>Signals from the edges of the web.</h2>
            </div>
            <div className="lp-finds-list">
              {FINDS.map((f) => (
                <div key={f.title} className="lp-finds-row">
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="lp-section lp-section-white lp-border-top">
          <div className="lp-wrap">
            <span className="lp-kicker">How it works</span>
            <h2>Three steps from curiosity to context.</h2>
            <div className="lp-steps">
              {STEPS.map((s) => (
                <div key={s.n} className="lp-step">
                  <span className="lp-step-n">{s.n}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Why Hunch */}
        <section id="why-hunch" className="lp-section lp-border-top">
          <div className="lp-wrap lp-why-grid">
            <div className="lp-why-copy">
              <span className="lp-kicker">Why Hunch</span>
              <h2>Not another trending page or token screener.</h2>
              <p>Hunch connects internet culture with emerging narratives, helping you understand what is gaining attention and why, long before it hits a leaderboard.</p>
            </div>
            <div className="lp-why-grid2">
              {REASONS.map((r) => (
                <div key={r.title} className="lp-why-item">
                  <h3>{r.title}</h3>
                  <p>{r.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="lp-section lp-section-white lp-border-top lp-cta">
          <div className="lp-wrap lp-cta-inner">
            <Logo size={28} />
            <h2>Trust your hunch.</h2>
            <p>The next interesting thing is already happening somewhere.</p>
            <a className="lp-btn lp-btn-dark" href="/app">Start discovering <Arrow size={15} /></a>
          </div>
        </section>
      </main>

      <footer className="lp-footer lp-border-top">
        <div className="lp-wrap">
          <div className="lp-footer-grid">
            <div className="lp-footer-brand">
              <div className="lp-footer-mark"><Logo size={22} /><span>Hunch</span></div>
              <p>Something’s happening. A personal AI discovery agent for emerging internet culture, unusual websites, and early narratives.</p>
            </div>
            <div className="lp-footer-col">
              <span>Product</span>
              <a href="/app">Onboarding</a>
              <a href="/app">Agent Home</a>
              <a href="/app">Discovery Feed</a>
              <a href="/app">Settings</a>
            </div>
            <div className="lp-footer-col">
              <span>Resources</span>
              <a href="https://github.com/Charmingdc/hunch#readme" target="_blank" rel="noreferrer noopener">Documentation &amp; BYOK</a>
              <a href="#privacy">Privacy</a>
              <a href="#terms">Terms</a>
            </div>
            <div className="lp-footer-col">
              <span>Social</span>
              <a href="https://github.com/Charmingdc/hunch" target="_blank" rel="noreferrer noopener">GitHub</a>
              <a href="https://x.com/0xhaizen" target="_blank" rel="noreferrer noopener">X (Twitter)</a>
              <a href="https://farcaster.xyz" target="_blank" rel="noreferrer noopener">Farcaster</a>
            </div>
          </div>
          <div className="lp-footer-base">
            <span>© 2026 Hunch. All rights reserved.</span>
            <span>Informational discovery only · Not financial advice</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
