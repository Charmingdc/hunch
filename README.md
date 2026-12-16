# Hunch

Hunch is a browser-first, installable PWA for finding emerging internet culture, viral memes, unusual websites, social trends and early memecoin narratives. It has a small discovery agent, a swipeable discovery feed and a detail view with evidence, signals and risks.

Free mode works on first load with no keys. Users can add their own keys (BYOK) for higher limits and extra social sources, and switch between free mode and their own keys at any time.

## Stack

- React 19 + TypeScript, built with Vite 6.
- IndexedDB for messages, findings and metadata. `localStorage` for preferences, keys and usage counters.
- Hand-written service worker (`public/sw.js`) and web manifest (`public/manifest.webmanifest`). No PWA plugin.
- Small server code in `server/`:
  - `POST /api/ai`: server-side free-mode AI route. Uses a shared Groq key from `GROQ_API_KEY` and enforces daily limits.
  - `/api/proxy?url=...`: same-origin proxy for provider APIs that block browser CORS or need no CORS headers.
- Server code runs in two places: the Cloudflare Worker (`server/worker.js`) in production, and Vite dev/preview middleware (`vite.config.ts`) locally.

## Requirements

- Node.js 20 or newer (Node 22 recommended).
- npm 10 or newer (the repo has `package-lock.json`).
- Git.
- A free Groq API key only if you want free mode AI to work in your local dev server or deployment.

## Quick start

```bash
git clone https://github.com/Charmingdc/hunch.git
cd hunch
npm ci
cp .env.example .env
npm run dev
```

Open `http://localhost:3000`.

Without `GROQ_API_KEY` in `.env`, the app still loads, fetches Google Trends, token data and public social sources, and BYOK keys still work. The agent and AI summaries will show "Free AI is not set up on this server" until you set the key.

To enable local free-mode AI, put your Groq key in `.env`:

```bash
GROQ_API_KEY=gsk_your_key_here
```

Restart `npm run dev` after changing `.env`. Never commit `.env` (it is gitignored).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start Vite on `0.0.0.0:3000` with the `/api/ai` and `/api/proxy` middleware. Landing page is at `/`, the app is at `/app`. |
| `npm run build` | Typecheck with `tsc -b`, then build the production site into `dist/`. |
| `npm run preview` | Serve the built site on port 3000 with the same API middleware. |
| `npm run typecheck` | Run TypeScript in check-only mode. |

`npm run build` is the main check before a commit.

## Environment variables

These exist only on the server side. They are read from `process.env` / Worker bindings, never bundled into the browser code.

| Name | Where | Purpose |
| --- | --- | --- |
| `GROQ_API_KEY` | `.env` for local dev; Worker secret for deployment | Shared Groq key for `/api/ai` free mode. Required for agent chat and AI summaries without user keys. |
| `GROQ_MODEL` | Optional in both places | Override the free-mode Groq model. Default: `openai/gpt-oss-120b`. |

## Routes and PWA launch

- `/` shows the landing page (`src/components/LandingPage.tsx`). It explains the product, sources, live chat lookups, free mode and own keys, and links to the app.
- `/app` shows the full app (agent, discoveries, settings).
- The web manifest sets `start_url` and `id` to `/app`, so an installed PWA opens the app directly.
- A small inline script in `index.html` checks for standalone display mode (`display-mode: standalone`, iOS `navigator.standalone`, or an `android-app://` referrer). If an installed app opens `/`, it replaces the URL with `/app` before the landing page renders.
- The Worker and Vite both use SPA fallback, so `/app` serves `index.html` and the client router in `src/main.tsx` picks the screen.

## How free mode and own keys work

`preferences.byok` is the mode switch:

- `false` = **Free mode** (default). Saved keys are kept but not used.
- `true` = **My keys**. Hunch uses saved keys where they exist.

The effective mode is computed in `src/lib/aiConfig.ts`:

| Capability | Free mode | My keys mode |
| --- | --- | --- |
| Agent chat and AI summaries | `POST /api/ai` with the shared server Groq key. Daily limits enforced on the server. | Groq or Gemini API with the user's key for the selected provider, through `/api/proxy`. No Hunch AI limits; provider limits apply. If the selected provider has no key, AI falls back to free mode for that request. |
| Social discovery | Keyless public sources: Hacker News (Algolia), Lemmy, Mastodon public hashtag timeline, GitHub repository search. | The same public sources plus Monid (`/free/x/search` and `/free/reddit/search`) when a Monid key is saved. |
| Search trends | Google Trends | Google Trends |
| Tokens | DEX Screener, GeckoTerminal, PumpData (PumpData key optional) | Same |

When a user saves a Groq, Gemini or Monid key, Hunch switches to My keys automatically. The agent screen shows a small chip under the composer (`Free mode` or `Your keys`). Tap it to switch modes. Switching back to free mode never deletes saved keys. Settings → AI provider has the same Free mode / My keys control and a short status line.

### Server-side free limits

`server/freeAi.js` enforces limits per client address and UTC day:

- 40 agent messages
- 12 AI summaries

Counters are stored in the Worker Cache API (`caches.default`) with an expiry at 00:00 UTC. In local Node dev, Cache API is absent, so the module uses an in-memory map that resets when the dev server restarts. Requests are counted before calling Groq and refunded if Groq fails. Successful responses include `x-hunch-remaining-agent` and `x-hunch-remaining-summary` headers; the browser mirrors them into `hunch.usage.v1` so Settings can show the real remaining count.

`GET /api/ai` returns `{ configured, model, limits, remaining, day }` and is used for the status and health check. `POST /api/ai` accepts `{ messages, temperature, max_tokens, response_format, purpose }`, where `purpose` is `"agent"` or `"summary"`. It ignores client-supplied keys and models.

The user's own keys are only sent to `/api/proxy?url=...` for the chosen provider. The proxy forwards only `accept`, `content-type`, `authorization`, `x-api-key` and `x-goog-api-key`, and never stores them.

## Live data in chat

`src/lib/liveLookup.ts` runs before the agent reply. It reads the message and recent chat history, then fetches real data when needed:

- Token lookups: `$SYMBOL`, "coin X", "price of X", a contract address, or follow-ups like "what's its ca" reuse the token from earlier messages. It queries DEX Screener (`searchPairs`, `tokenByAddress`) and PumpData trending, then de-duplicates and sorts by liquidity.
- Trending requests: Google Trends for general trends, PumpData for trending tokens.

The live result is passed to the AI as a `LIVE DATA` context block and also appended to the reply as a sourced block with retrieval time. If the AI route is unavailable or the daily free AI limit is reached, the reply still shows the live provider data. If all providers fail, no data is shown.

## Providers

| Provider | File | Key | Notes |
| --- | --- | --- | --- |
| Groq (shared free route) | `server/freeAi.js`, `src/lib/providers/ai.ts` | Server `GROQ_API_KEY` | Free mode AI. |
| Groq (BYOK) | `src/lib/providers/ai.ts` | User key in Settings | Default own-key AI. |
| Gemini (BYOK) | `src/lib/providers/ai.ts` | User key in Settings | Alternative own-key AI. |
| Google Trends | `src/lib/providers/trends.ts` | None | Daily trending searches by region. |
| Hacker News | `src/lib/providers/social.ts` | None | Algolia search API. |
| Lemmy | `src/lib/providers/social.ts` | None | `lemmy.world` public search. |
| Mastodon | `src/lib/providers/social.ts` | None | `mastodon.social` public hashtag timeline. Uses the longest word of the query as the tag. |
| GitHub | `src/lib/providers/social.ts` | None | Public repository search sorted by update time. Good for early tech and tool signals. Unauthenticated search is rate-limited (about 10 requests/min); a 403 error is shown in Sources and does not stop other sources. |
| Monid | `src/lib/providers/monid.ts` | User key in Settings | Optional; runs in My keys mode. Adds X and Reddit results. |
| DEX Screener | `src/lib/providers/dexscreener.ts` | None | Token pair search. |
| GeckoTerminal | `src/lib/providers/geckoterminal.ts` | None | New Solana pools. |
| PumpData | `src/lib/providers/pumpdata.ts` | Optional | Works keyless with IP limits. |

Every discovery keeps its source name, source link and retrieval time. If a provider fails, the Sources panel records the error and the other providers still load. Hunch never invents findings.

## Proxy allowlist

The proxy only reaches hosts in `ALLOWED_HOSTS` in `server/proxy.js`. Current hosts:

`trends.google.com`, `api.monid.ai`, `api.dexscreener.com`, `api.geckoterminal.com`, `pumpdata.fun`, `api.groq.com`, `generativelanguage.googleapis.com`, `hn.algolia.com`, `lemmy.world`, `mastodon.social`, `api.github.com`.

To add a provider: add its host to that set, add a small adapter in `src/lib/providers/`, and call it through `proxiedFetch` from `src/lib/proxy.ts`. `proxiedFetch` tries the proxy first and falls back to a direct browser request when the proxy fails or returns 429/502/503/504.

## Project layout

```
.
├─ public/                 PWA shell: sw.js, manifest, icons, OG image
├─ scripts/                Asset generation (generate-assets.mjs)
├─ server/
│  ├─ worker.js            Worker entry: /api/ai -> /api/proxy -> static assets
│  ├─ freeAi.js            Free-mode AI route + server-side daily limits
│  ├─ freeAi.d.ts          Types for Vite config
│  ├─ proxy.js             Allowlisted same-origin proxy
│  └─ proxy.d.ts
├─ src/
│  ├─ components/          Screens and UI pieces (LandingPage, Agent, Feed, Detail, Settings, Icons)
│  ├─ lib/
│  │  ├─ aiConfig.ts       Free mode vs own keys resolution
│  │  ├─ agent.ts          Agent prompt and reply parsing
│  │  ├─ engine.ts         Discovery orchestration and sorting
│  │  ├─ ranking.ts        Score formulas
│  │  ├─ keywords.ts       Keyword parsing and search terms
│  │  ├─ storage.ts        localStorage prefs, keys, usage
│  │  ├─ db.ts             IndexedDB wrapper
│  │  ├─ proxy.ts          proxiedFetch
│  │  └─ providers/        One adapter per provider
│  ├─ state/HunchContext.tsx  App state, refresh, chat, mode
│  ├─ styles.css           Design tokens and styles
│  └─ types.ts             Shared types and defaults
├─ vite.config.ts          Vite plugins + Node middleware for /api/ai and /api/proxy
└─ .env.example            Template for server-side keys
```

## Data on the device

- IndexedDB `hunch`: stores `messages`, `discoveries`, `meta` (`fetchedAt`, `statuses`).
- `localStorage` keys: `hunch.prefs.v1` (preferences, keywords, seen/saved/dismissed ids, `byok`), `hunch.keys.v1` (provider keys), `hunch.usage.v1` (local mirror of daily free usage).
- Keys are never included in the JSON export. "Clear all local data" in Settings removes IndexedDB and the three `localStorage` keys.

## Service worker

`public/sw.js` caches the app shell and same-origin assets. `/api/*` requests are never cached. When you change the shell or assets and deploy, bump `VERSION` in `public/sw.js` (for example `hunch-v3` → `hunch-v4`) so old caches are dropped.

## Deployment

The app is a static site plus one Worker script.

1. Run `npm run build`. Output goes to `dist/`.
2. Set the Worker secret `GROQ_API_KEY` in the hosting dashboard (and optional `GROQ_MODEL`). Do not put it in client code or a committed file.
3. Deploy the Worker with `server/worker.js` as the entry point, `server/proxy.js` and `server/freeAi.js` as ES modules, and `dist/` as the static assets directory. If the host uses a manifest (for example freebuff Sites), list all three server files in `modules`:
   - `worker.js`
   - `proxy.js`
   - `freeAi.js`
4. Make sure the Worker route handles `/api/ai` and `/api/proxy` before the static asset fallback. `server/worker.js` already does this.
5. Verify after deploy: `GET /api/ai` should return `configured: true`, and a refresh in the feed should show social sources and AI summaries without any user key.

If a host does not support Worker secrets or Cache API, free mode AI will return `configured: false` / 503 and free limits fall back to in-memory counters in that isolate. BYOK keys still work in that case.

## Troubleshooting

- **"Free AI is not set up on this server"**: `GROQ_API_KEY` is missing in `.env` or in the Worker secrets. Add it and restart or redeploy.
- **"Free mode daily limit reached"**: the server limit for this address and UTC day is used up. Wait until 00:00 UTC, or switch to My keys in Settings.
- **"The shared free AI is busy right now"**: the shared Groq key hit its rate limit. Retry shortly or use your own key.
- **"This host is not allowed through the proxy"**: add the host to `ALLOWED_HOSTS` in `server/proxy.js`.
- **A social source shows an error but others work**: normal. Public APIs can rate-limit or block a server address (for example GitHub unauthenticated search, or Lemmy/Mastodon during outages). Check the Sources panel for per-source status.
- **Port 3000 is in use**: stop the other process or run `npm run dev -- --port 3001`. The proxy middleware is same-origin, so no extra config is needed.
- **Old assets after a deploy**: bump `VERSION` in `public/sw.js` and hard-refresh once to replace the service worker.
- **Notifications switch will not turn on**: the browser is blocking notifications for the site. Open the site settings (the icon next to the address bar), set Notifications to Allow, reload the page, then turn the switch on. The Notifications page in Settings has a "Check permission again" button for this case.

## Checks and conventions

- Run `npm run build` before committing.
- Keep provider results honest: every card must show a real source and retrieval time, and failed providers must be reported, not hidden.
- Keep the monochrome design tokens in `src/styles.css`. Do not add new colors, gradients or shadows unless the design system changes.
- Keep server-only secrets in environment variables. Never hardcode keys.
