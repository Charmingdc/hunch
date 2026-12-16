import { useEffect, useState } from "react";
import {
  IconAgent,
  IconCheck,
  IconChevronRight,
  IconExternal,
  IconFeed,
  IconInfo,
  IconInstall,
  IconKey,
  IconShield,
} from "./Icons";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const SOURCES = ["Google Trends", "DEX Screener", "GeckoTerminal", "PumpData", "Hacker News", "Lemmy", "Mastodon", "GitHub"];

const FEATURES = [
  {
    Icon: IconAgent,
    title: "Galet, your discovery agent",
    text: "Talk naturally. Your agent turns interests into keywords, follows live coin and trend data, and keeps the feed focused on what you care about.",
  },
  {
    Icon: IconFeed,
    title: "A calm, swipeable feed",
    text: "Trend discovery and token discovery run on their own. New findings are ranked by novelty, velocity, spread, relevance and recency.",
  },
  {
    Icon: IconInfo,
    title: "Details with evidence",
    text: "Open any card for the explanation, signals, related items, research notes, risks and token data. Every source shows its link and retrieval time.",
  },
];

const PRINCIPLES = [
  { Icon: IconShield, title: "Sources on every card", text: "Each finding names its provider, links to the original item and shows when it was pulled." },
  { Icon: IconInfo, title: "No invented findings", text: "When a provider fails or is empty, Hunch says so. It does not fill the gap with made-up items." },
  { Icon: IconAgent, title: "Honest about time", text: "Hunch only pulls while it is open. It does not pretend to watch the web when you close it." },
  { Icon: IconKey, title: "Keys stay on your device", text: "API keys live in this browser only. Free mode works on load without any key." },
];

const FAQ = [
  {
    q: "Do I need an API key to use Hunch?",
    a: "No. Free mode works on first load with a shared AI key on the server and public data sources. You can add your own Groq, Gemini or Monid key later for higher limits and extra social results.",
  },
  {
    q: "Is Hunch free?",
    a: "Yes. Free mode has small daily limits that are enforced on the server: 40 agent messages and 12 AI summaries per day. Your own keys remove the Hunch AI limit; your provider's limits still apply.",
  },
  {
    q: "Can I install it as an app?",
    a: "Yes. Hunch is an installable PWA. On Android or desktop Chrome and Edge use the browser menu or the install button. On iPhone or iPad use Share, then Add to Home Screen. The installed app opens straight to the app screen.",
  },
  {
    q: "Does Hunch monitor the web when it is closed?",
    a: "No. Discovery runs only while the app is open. There is no background server watching for you, and there are no push alerts after you close it.",
  },
  {
    q: "Does the agent use live data in chat?",
    a: "Yes. Ask about a coin, a contract address or what is trending, and the agent calls live providers such as DEX Screener, PumpData and Google Trends. The reply includes the data with its source and time.",
  },
  {
    q: "Is any of this financial advice?",
    a: "No. Hunch is a research and discovery tool. Memecoins are extremely volatile and can lose all value. Always check a contract on a block explorer before any action.",
  },
];

function Brand() {
  return (
    <a className="landing-brand" href="/" aria-label="Hunch home">
      <img src="/icon.svg" alt="" width={30} height={30} />
      <span>Hunch</span>
      <em>Early</em>
    </a>
  );
}

export function LandingPage() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const install = async () => {
    if (!installEvent) {
      setNote("Open Hunch, then use your browser menu: Install app (or Share, then Add to Home Screen on iPhone).");
      return;
    }
    await installEvent.prompt();
    try {
      await installEvent.userChoice;
    } finally {
      setInstallEvent(null);
      setNote("");
    }
  };

  return (
    <div className="landing">
      <header className="landing-header">
        <nav className="landing-nav" aria-label="Landing navigation">
          <Brand />
          <div className="landing-links">
            <a href="#how">How it works</a>
            <a href="#live">Live data</a>
            <a href="#free">Free mode</a>
            <a href="#faq">FAQ</a>
          </div>
          <a className="btn btn-primary landing-nav-cta" href="/app">
            Open app <IconChevronRight size={16} />
          </a>
        </nav>
      </header>

      <main>
        <section className="landing-hero">
          <span className="eyebrow">Discovery agent for internet culture</span>
          <h1 className="landing-title">
            Something’s happening.
            <br />
            Find it early.
          </h1>
          <p className="landing-lede">
            Hunch is a calm, personal agent for emerging internet culture, viral memes, unusual websites, social trends and early
            memecoin narratives. It pulls live signals together, shows the source, and keeps the noise out.
          </p>
          <div className="landing-actions">
            <a className="btn btn-primary landing-btn" href="/app">
              Open Hunch <IconChevronRight size={16} />
            </a>
            <button type="button" className="btn landing-btn" onClick={() => void install()}>
              <IconInstall size={17} /> Install app
            </button>
          </div>
          <p className="landing-meta">Free mode works on load · No account · API keys optional</p>
          {note && (
            <p className="landing-note" role="status">
              {note}
            </p>
          )}

          <div className="landing-window" aria-hidden="true">
            <div className="landing-window-bar">
              <span />
              <span />
              <span />
              <em>hunch — your agent</em>
            </div>
            <div className="landing-preview">
              <div className="landing-pane landing-pane-chat">
                <div className="landing-pane-label">Galet · discovery agent</div>
                <div className="lp-bubble lp-user">Lookup the coin $native</div>
                <div className="lp-bubble lp-bot">
                  <strong>$NATIVE on Ethereum</strong>
                  <p>Price $0.0629 · Liquidity $31.46M · Market value $62.91M</p>
                  <span>Contract 0x1fb3…2009 · DEX Screener · live</span>
                </div>
                <div className="lp-bubble lp-user">What’s its ca?</div>
                <div className="lp-bubble lp-bot">
                  <p>Contract: 0x1fb3407b2046ef22288ad124ff150e9eF0bD2009</p>
                  <span>Live token lookup · market data, not financial advice</span>
                </div>
              </div>
              <div className="landing-pane landing-pane-feed">
                <div className="landing-pane-label">Discoveries · ranked feed</div>
                <div className="lp-card">
                  <span className="lp-tag">Token · DEX Screener</span>
                  <strong>New pair on Solana · 4h old</strong>
                  <p>$84K liquidity · $310K 24h volume · 12% of market value</p>
                </div>
                <div className="lp-card">
                  <span className="lp-tag">Trend · Google Trends</span>
                  <strong>Rising searches in the US</strong>
                  <p>Search volume, linked coverage and region attached to each item.</p>
                </div>
                <div className="lp-card">
                  <span className="lp-tag">Social · Hacker News</span>
                  <strong>Public posts people are sharing now</strong>
                  <p>Hacker News, Lemmy, Mastodon and GitHub in free mode.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-sources" aria-label="Live data sources">
          <div className="landing-source-box">
            <span className="eyebrow">Live sources · no mock data</span>
            <div className="landing-source-row">
              {SOURCES.map((s) => (
                <span key={s} className="landing-source">
                  {s}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section id="how" className="landing-section">
          <div className="landing-section-head">
            <span className="eyebrow">How it works</span>
            <h2>One quiet place to catch what is next.</h2>
            <p>Three simple parts work together: an agent, a swipeable feed and evidence-first details.</p>
          </div>
          <div className="landing-grid-3">
            {FEATURES.map(({ Icon, title, text }) => (
              <article key={title} className="landing-card">
                <span className="landing-icon">
                  <Icon size={20} />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="live" className="landing-section landing-split">
          <div>
            <span className="eyebrow">Live data in chat</span>
            <h2>Ask about a coin. Get real numbers, not guesses.</h2>
            <p className="landing-copy">
              The agent does not rely on memory for market data. It calls live providers when your question needs them and returns the
              figures as part of the answer.
            </p>
            <ul className="landing-checks">
              <li>
                <span className="landing-check"><IconCheck size={12} /></span>
                <span>Look up a symbol like <code>$native</code>, a token name or a contract address.</span>
              </li>
              <li>
                <span className="landing-check"><IconCheck size={12} /></span>
                <span>Ask follow-ups like “what’s its ca” and Hunch reuses the token from the chat.</span>
              </li>
              <li>
                <span className="landing-check"><IconCheck size={12} /></span>
                <span>Ask what is trending for live Google Trends and PumpData token trends.</span>
              </li>
            </ul>
          </div>
          <div className="landing-reply">
            <div className="landing-reply-head">
              <span className="eyebrow">Example reply</span>
              <span className="badge">Live</span>
            </div>
            <p className="landing-reply-line">
              <strong>You</strong> Lookup the coin $native
            </p>
            <div className="landing-reply-block">
              <p>The $NATIVE token on Ethereum is priced at $0.0629, with $31.46M liquidity and a $62.91M market value.</p>
              <div className="landing-reply-data">
                <span>Live token data · DEX Screener · retrieved 07:35 UTC</span>
                <strong>$NATIVE on Ethereum · uniswap</strong>
                <span>Contract: 0x1fb3407b2046ef22288ad124ff150e9eF0bD2009</span>
                <span>Market data only, not financial advice.</span>
              </div>
            </div>
          </div>
        </section>

        <section id="free" className="landing-section">
          <div className="landing-section-head">
            <span className="eyebrow">Free mode and your own keys</span>
            <h2>Works on load. Better with keys, if you want.</h2>
            <p>No setup is required to start. Free mode covers the full loop; your own keys add headroom and more social sources.</p>
          </div>
          <div className="landing-mode-grid">
            <article className="landing-mode-card landing-mode-free">
              <div className="landing-mode-head">
                <h3>Free mode</h3>
                <span className="badge badge-token">Default</span>
              </div>
              <ul className="landing-list">
                <li>Works on first load with no key and no account.</li>
                <li>Agent chat and AI summaries use a shared server key.</li>
                <li>40 agent messages and 12 AI summaries per day, enforced on the server.</li>
                <li>Public social sources: Hacker News, Lemmy, Mastodon and GitHub.</li>
                <li>Google Trends, DEX Screener, GeckoTerminal and PumpData.</li>
                <li>Live coin and trend lookups in chat.</li>
              </ul>
            </article>
            <article className="landing-mode-card">
              <div className="landing-mode-head">
                <h3>Your own keys</h3>
                <span className="badge">Optional</span>
              </div>
              <ul className="landing-list">
                <li>Add a free Groq or Gemini key for AI.</li>
                <li>Hunch's AI daily limits do not apply. Provider limits still do.</li>
                <li>Add Monid for X and more Reddit results.</li>
                <li>Switch back to free mode any time. Saved keys stay saved.</li>
                <li>Keys are stored in this browser only.</li>
                <li>A small chip under the chat shows which mode is active.</li>
              </ul>
            </article>
          </div>
        </section>

        <section className="landing-section landing-principles">
          <div className="landing-section-head">
            <span className="eyebrow">What Hunch stands for</span>
            <h2>Calm by design. Honest by default.</h2>
          </div>
          <div className="landing-principles-grid">
            {PRINCIPLES.map(({ Icon, title, text }) => (
              <article key={title} className="landing-principle">
                <Icon size={18} />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="faq" className="landing-section">
          <div className="landing-section-head">
            <span className="eyebrow">Questions</span>
            <h2>Good to know before you start.</h2>
          </div>
          <div className="landing-faq">
            {FAQ.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="landing-cta-wrap">
          <div className="landing-cta">
            <img src="/icon.svg" alt="" width={56} height={56} />
            <h2>Something’s happening. Go find it.</h2>
            <p>Open the app and let Galet pull the first findings for you.</p>
            <div className="landing-actions">
              <a className="btn btn-primary landing-btn" href="/app">
                Open Hunch <IconChevronRight size={16} />
              </a>
              <button type="button" className="btn landing-btn" onClick={() => void install()}>
                <IconInstall size={17} /> Install app
              </button>
            </div>
            <p className="landing-meta">Free mode · no account · not financial advice</p>
            {note && (
              <p className="landing-note" role="status">
                {note}
              </p>
            )}
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <div className="landing-footer-brand">
            <Brand />
            <p>Calm discovery for internet culture, trends and early narratives.</p>
          </div>
          <div className="landing-footer-links">
            <a href="/app">Open app</a>
            <a href="#how">How it works</a>
            <a href="#free">Free mode</a>
            <a href="https://github.com/Charmingdc/hunch" target="_blank" rel="noreferrer noopener">
              GitHub <IconExternal size={13} />
            </a>
          </div>
        </div>
        <div className="landing-footer-base">
          <span>© 2026 Hunch · React + TypeScript PWA</span>
          <span>Not financial advice. Memecoins are very high risk.</span>
        </div>
      </footer>
    </div>
  );
}
