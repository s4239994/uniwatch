// Polite fetching: obeys robots.txt (Allow/Disallow/Crawl-delay), waits between
// requests to the same site, and identifies itself honestly.

export const USER_AGENT = "uniwatch-bot/0.1 (+https://github.com/s4239994/uniwatch)";
const DEFAULT_DELAY_MS = 5_000;

export interface FetchResult {
  ok: boolean;
  status: number;
  html: string;
  finalUrl: string;
  error?: string;
}

export interface PageFetcher {
  fetchPage(url: string, opts?: { fresh?: boolean }): Promise<FetchResult>;
  allowed(url: string): Promise<boolean>;
}

interface Rules {
  allow: string[];
  disallow: string[];
  delayMs: number;
}

/** Minimal robots.txt parser covering the parts that matter for us. */
export function parseRobots(txt: string, agent = "uniwatch-bot"): Rules {
  const groups: { agents: string[]; lines: [string, string][] }[] = [];
  let cur: { agents: string[]; lines: [string, string][] } | null = null;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!cur || cur.lines.length) groups.push((cur = { agents: [], lines: [] }));
      cur.agents.push(val.toLowerCase());
    } else if (cur) cur.lines.push([key, val]);
  }
  const mine = groups.find((g) => g.agents.some((a) => a !== "*" && agent.toLowerCase().includes(a)));
  const group = mine ?? groups.find((g) => g.agents.includes("*"));
  const rules: Rules = { allow: [], disallow: [], delayMs: DEFAULT_DELAY_MS };
  for (const [k, v] of group?.lines ?? []) {
    if (k === "allow" && v) rules.allow.push(v);
    if (k === "disallow" && v) rules.disallow.push(v);
    if (k === "crawl-delay" && !isNaN(Number(v))) rules.delayMs = Math.max(DEFAULT_DELAY_MS, Number(v) * 1000);
  }
  return rules;
}

function patternToRegex(p: string): RegExp {
  const esc = p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + (esc.endsWith("\\$") ? esc.slice(0, -2) + "$" : esc));
}

export function isAllowed(rules: Rules, path: string): boolean {
  // Longest matching rule wins; Allow wins ties.
  let best = { len: -1, allow: true };
  for (const p of rules.allow) if (patternToRegex(p).test(path) && p.length >= best.len) best = { len: p.length, allow: true };
  for (const p of rules.disallow) if (patternToRegex(p).test(path) && p.length > best.len) best = { len: p.length, allow: false };
  return best.allow;
}

export class PoliteFetcher implements PageFetcher {
  private robots = new Map<string, Promise<Rules>>();
  private lastHit = new Map<string, number>();

  constructor(private sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))) {}

  private rulesFor(origin: string): Promise<Rules> {
    let p = this.robots.get(origin);
    if (!p) {
      p = fetch(`${origin}/robots.txt`, { headers: { "User-Agent": USER_AGENT } })
        .then(async (r) => (r.ok ? parseRobots(await r.text()) : parseRobots("")))
        .catch(() => parseRobots(""));
      this.robots.set(origin, p);
    }
    return p;
  }

  /** Polite fetch of a text file (sitemaps, robots.txt). null if missing, disallowed or blocked. */
  async fetchText(url: string): Promise<string | null> {
    try {
      const u = new URL(url);
      if (!u.pathname.endsWith("robots.txt") && !(await this.allowed(url))) return null;
      if (u.pathname.endsWith(".gz")) return null;
      const r = await this.fetchPage(url);
      return r.ok ? r.html : null;
    } catch {
      return null;
    }
  }

  async allowed(url: string): Promise<boolean> {
    const u = new URL(url);
    return isAllowed(await this.rulesFor(u.origin), u.pathname + u.search);
  }

  async fetchPage(url: string, opts: { fresh?: boolean } = {}): Promise<FetchResult> {
    const u = new URL(url);
    const rules = await this.rulesFor(u.origin);
    const wait = (this.lastHit.get(u.host) ?? 0) + rules.delayMs - Date.now();
    if (wait > 0) await this.sleep(wait);
    this.lastHit.set(u.host, Date.now());
    try {
      const res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(30_000),
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "text/html",
          ...(opts.fresh ? { "Cache-Control": "no-cache", Pragma: "no-cache" } : {}),
        },
      });
      const html = await res.text();
      // A bot challenge is not the course page: treat it as a failed check, never as content.
      if (/<title>Just a moment\.\.\.<\/title>|cf-challenge|challenge-platform/i.test(html.slice(0, 5000)))
        return { ok: false, status: res.status, html: "", finalUrl: res.url, error: "Blocked by a bot challenge" };
      return { ok: res.ok, status: res.status, html: res.ok ? html : "", finalUrl: res.url, error: res.ok ? undefined : `HTTP ${res.status}` };
    } catch (e) {
      return { ok: false, status: 0, html: "", finalUrl: url, error: e instanceof Error ? e.message : String(e) };
    }
  }
}
