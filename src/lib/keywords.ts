/* Keyword extraction and search-term shaping. Works with AI (JSON action) or a local heuristic fallback. */

const STOP = new Set(
  `a an the and or but if then than so to of in on at for with from by about into over after before under between out up down off
  i me my we our you your he she it they them their this that these those is are was were be been being am do does did done have has had
  can could should would will just very really more most some any all every no not only also too as like want wanna need show find tell give
  what whats which who when where why how much many please help looking look for something anything things stuff new latest trending today now right
  guys bro dude man yeah ok okay hey hi hello thanks thank im ive id ill you're it's dont doesnt cant wont
  people week month year time stuff lmk any many get got make making talk talking saying share shared appeared appearing
  network connection offline internet dont didnt cant wont isnt arent wasnt couldnt wouldnt shouldnt
  there their theyre heres theres whats hows whys whos`.split(/\s+/)
);

export function normalizeKeyword(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

export function localExtractKeywords(text: string): string[] {
  const words = text.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
  const bigrams: string[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i];
    const b = words[i + 1];
    if (a.length < 3 || b.length < 3 || a.endsWith("ing") || b.endsWith("ing")) continue;
    const bg = `${a} ${b}`;
    if (!bigrams.includes(bg)) bigrams.push(bg);
  }
  const used = new Set(bigrams.slice(0, 2).flatMap((b) => b.split(" ")));
  const singles = words.filter((w) => !used.has(w) && !w.endsWith("ing"));
  const out: string[] = [];
  for (const k of [...bigrams.slice(0, 2), ...singles]) if (!out.includes(k)) out.push(k);
  return out.slice(0, 4);
}

export function keywordOverlapLocal(keyword: string, text: string): boolean {
  const t = text.toLowerCase();
  const parts = keyword.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  return parts.some((p) => t.includes(p));
}

export function applyKeywordChanges(existing: string[], add: string[], remove: string[]): { keywords: string[]; added: string[]; removed: string[] } {
  const removed = new Set(remove.map(normalizeKeyword).filter(Boolean));
  const kept = existing.filter((k) => !removed.has(k));
  const added: string[] = [];
  for (const raw of add) {
    const k = normalizeKeyword(raw);
    if (k.length < 3) continue;
    const words = k.split(/\s+/).filter(Boolean);
    if (words.some((w) => STOP.has(w))) continue;
    if (words.every((w) => w.length < 3)) continue;
    if (existing.includes(k) || added.includes(k)) continue;
    added.push(k);
  }
  return { keywords: [...kept, ...added].slice(0, 24), added, removed: [...removed] };
}

/** Short, plain search fragments from user keywords (drop filler words that confuse APIs). */
const TOKEN_FILLER = new Set(["memecoin", "memecoins", "token", "tokens", "narrative", "narratives", "launch", "launches", "new", "early", "emerging", "viral", "website", "websites", "internet", "experiment", "experiments", "culture", "social", "trend", "trends"]);

export function searchTerms(keywords: string[], limit = 3): string[] {
  const terms: string[] = [];
  for (const kw of keywords) {
    const cleaned = kw
      .split(/\s+/)
      .filter((w) => w.length > 2 && !TOKEN_FILLER.has(w))
      .join(" ")
      .trim();
    if (cleaned && !terms.includes(cleaned)) terms.push(cleaned);
  }
  if (!terms.length) terms.push("internet culture", "ai");
  return terms.slice(0, limit);
}

export const INTEREST_PRESETS: { label: string; keywords: string[] }[] = [
  { label: "Viral websites & experiments", keywords: ["viral website", "internet experiment", "weird website"] },
  { label: "Memes & formats", keywords: ["new meme", "meme format", "brainrot"] },
  { label: "Internet culture & slang", keywords: ["internet culture", "slang", "creator"] },
  { label: "Tech & social narratives", keywords: ["AI", "emerging tech", "social narrative"] },
  { label: "Memecoin narratives", keywords: ["memecoin", "pump.fun", "Solana"] },
];

export function categoryFromText(text: string, fallback: "culture" | "meme" | "tech" | "website" | "narrative" = "culture") {
  const t = text.toLowerCase();
  if (/(meme|brainrot|tiktok|edit|skibidi|slang|viral clip|reaction)/.test(t)) return "meme" as const;
  if (/(ai |model|openai|llm|agent|robot|chip|startup|tech|crypto|web3|software|app )/.test(t)) return "tech" as const;
  if (/(website|site|web app|experiment|interactive|tool|game)/.test(t)) return "website" as const;
  if (/(memecoin|token|pump\.fun|solana|coin|narrative)/.test(t)) return "narrative" as const;
  return fallback;
}
