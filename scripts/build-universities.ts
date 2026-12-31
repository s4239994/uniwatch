// Builds the global university list from two open sources:
//   1. Hipo university-domains-list (official websites/domains, ~10k institutions, MIT licence)
//   2. Wikidata (the database behind Wikipedia, CC0): founding year, students, city, Wikipedia link
// Run monthly on the server; it only rewrites the files when a source has a new release.
//
//   npx tsx scripts/build-universities.ts [--force]
import fs from "node:fs";
import path from "node:path";

const OUT = "public/data/universities";
const RAW = "data-raw";
const UA = "uniwatch-data-builder/0.1 (https://github.com/s4239994/uniwatch)";
const HIPO_URL = "https://raw.githubusercontent.com/Hipo/university-domains-list/master/world_universities_and_domains.json";
const force = process.argv.includes("--force");

// Wikidata classes that mean "university" (and close equivalents), queried one by one
// so each query stays under the public endpoint's 60-second limit.
const TYPES: Record<string, string> = {
  Q3918: "university",
  Q875538: "public university",
  Q902104: "private university",
  Q23002054: "private not-for-profit educational institution",
  Q15936437: "research university",
  Q1371037: "institute of technology",
  Q62078547: "public research university",
  Q38723: "higher education institution",
};

interface Hipo {
  name: string;
  country: string;
  alpha_two_code: string;
  domains: string[];
  web_pages: string[];
  "state-province": string | null;
}

interface Uni {
  id: string;
  name: string;
  /** Other name (e.g. the older official name), searchable. */
  aka?: string;
  cc: string;
  country: string;
  city?: string;
  website?: string;
  domains: string[];
  wikipedia?: string;
  wikidata?: string;
  founded?: number;
  students?: number;
  lat?: number;
  lon?: number;
  sources: string[];
}

const host = (u: string) => {
  try {
    return new URL(u.startsWith("http") ? u : `https://${u}`).hostname.replace(/^www\d?\./, "").toLowerCase();
  } catch {
    return "";
  }
};

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") row.push(cell), (cell = "");
    else if (ch === "\n") row.push(cell.replace(/\r$/, "")), rows.push(row), (row = []), (cell = "");
    else cell += ch;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows;
}

async function sparql(type: string, attempt = 1): Promise<string[][]> {
  const query = `SELECT ?u ?uLabel ?cc ?countryLabel ?web ?article ?inception ?students ?coord ?cityLabel WHERE {
    ?u wdt:P31 wd:${type} .
    FILTER NOT EXISTS { ?u wdt:P576 ?dissolved }
    OPTIONAL { ?u wdt:P17 ?country . OPTIONAL { ?country wdt:P297 ?cc } }
    OPTIONAL { ?u wdt:P856 ?web }
    OPTIONAL { ?article schema:about ?u ; schema:isPartOf <https://en.wikipedia.org/> }
    OPTIONAL { ?u wdt:P571 ?inception }
    OPTIONAL { ?u wdt:P2196 ?students }
    OPTIONAL { ?u wdt:P625 ?coord }
    OPTIONAL { ?u wdt:P131 ?city }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,es,fr,de,pt,it,ru,zh,ja,ar,tr,id,pl,uk". }
  }`;
  const url = "https://query.wikidata.org/sparql?query=" + encodeURIComponent(query);
  const res = await fetch(url, { headers: { Accept: "text/csv", "User-Agent": UA } });
  const text = await res.text();
  // A timed-out query returns a Java stack trace after partial rows.
  if (!res.ok || /java\.|QueryTimeoutException|TimeoutException/.test(text.slice(-3000))) {
    if (attempt >= 3) throw new Error(`Wikidata ${type} failed after 3 attempts (HTTP ${res.status})`);
    console.warn(`  ${type}: ${res.status}, retrying in ${attempt * 20}s`);
    await new Promise((r) => setTimeout(r, attempt * 20_000));
    return sparql(type, attempt + 1);
  }
  return parseCsv(text).slice(1).filter((r) => r.length >= 10);
}

async function main() {
  fs.mkdirSync(RAW, { recursive: true });
  fs.mkdirSync(path.join(OUT, "by-country"), { recursive: true });
  const metaFile = path.join(OUT, "meta.json");
  const prev = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, "utf8")) : null;

  // --- New release check (Hipo: latest commit of the data file) ---
  const commit = await fetch("https://api.github.com/repos/Hipo/university-domains-list/commits?path=world_universities_and_domains.json&per_page=1", {
    headers: { "User-Agent": UA, Accept: "application/vnd.github+json" },
  })
    .then((r) => r.json())
    .catch(() => null);
  const hipoSha: string = commit?.[0]?.sha ?? "unknown";
  const monthKey = new Date().toISOString().slice(0, 7);
  if (!force && prev && prev.sources.hipo.sha === hipoSha && prev.sources.wikidata.month === monthKey) {
    console.log("No new release since the last build. Nothing to do.");
    return;
  }

  console.log("Downloading Hipo list…");
  const hipo: Hipo[] = await fetch(HIPO_URL, { headers: { "User-Agent": UA } }).then((r) => r.json());
  console.log(`  ${hipo.length} institutions`);

  console.log("Querying Wikidata…");
  const wd = new Map<string, Uni & { webs: Set<string> }>();
  for (const [type, label] of Object.entries(TYPES)) {
    const rows = await sparql(type);
    console.log(`  ${label}: ${rows.length} rows`);
    for (const [u, name, cc, country, web, article, inception, students, coord, city] of rows) {
      const qid = u.split("/").pop()!;
      if (/^Q\d+$/.test(name) || !cc) continue; // no readable name or country
      let e = wd.get(qid);
      if (!e) {
        e = { id: qid, wikidata: qid, name, cc, country, domains: [], webs: new Set(), sources: ["wikidata"] };
        wd.set(qid, e);
      }
      if (web) e.webs.add(web);
      if (article) e.wikipedia = article;
      const y = Number(inception?.slice(0, inception.startsWith("-") ? 5 : 4));
      if (y && (!e.founded || y < e.founded)) e.founded = y;
      const s = Math.round(Number(students));
      if (s > 0 && (!e.students || s > e.students)) e.students = s;
      const m = coord?.match(/Point\(([-\d.]+) ([-\d.]+)\)/);
      if (m && e.lat === undefined) (e.lon = +(+m[1]).toFixed(4)), (e.lat = +(+m[2]).toFixed(4));
      if (city && !/^Q\d+$/.test(city) && !e.city) e.city = city;
    }
    await new Promise((r) => setTimeout(r, 3000)); // be gentle with the public endpoint
  }

  // --- Merge: Hipo is the base (official domains); Wikidata adds facts ---
  const byDomain = new Map<string, Uni & { webs: Set<string> }>();
  for (const e of wd.values()) for (const w of e.webs) if (host(w)) byDomain.set(host(w), e);

  const out: Uni[] = [];
  const usedQ = new Set<string>();
  for (const h of hipo) {
    const domains = [...new Set(h.domains.map(host).filter(Boolean))];
    const match = domains.map((d) => byDomain.get(d)).find((x) => x && x.cc === h.alpha_two_code);
    const u: Uni = {
      id: match?.id ?? `h-${domains[0] ?? h.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      // Wikipedia's current English name when matched; the domain list's name stays searchable.
      name: match && match.cc === h.alpha_two_code ? match.name : h.name,
      aka: match && match.name !== h.name ? h.name : undefined,
      cc: h.alpha_two_code,
      country: h.country,
      city: match?.city ?? h["state-province"] ?? undefined,
      website: h.web_pages[0],
      domains,
      sources: ["hipo"],
    };
    if (match && !usedQ.has(match.id)) {
      usedQ.add(match.id);
      Object.assign(u, { wikidata: match.id, wikipedia: match.wikipedia, founded: match.founded, students: match.students, lat: match.lat, lon: match.lon });
      u.sources.push("wikidata");
    } else if (match) u.id = `h-${domains[0]}`;
    out.push(u);
  }
  const hipoDomains = new Set(out.flatMap((u) => u.domains));
  for (const e of wd.values()) {
    if (usedQ.has(e.id)) continue;
    const webs = [...e.webs];
    const domains = [...new Set(webs.map(host).filter(Boolean))];
    if (domains.some((d) => hipoDomains.has(d))) continue; // same institution already listed
    if (!webs.length && !e.wikipedia) continue; // nothing a student could follow
    const { webs: _w, ...rest } = e;
    out.push({ ...rest, website: webs.find((w) => w.startsWith("https")) ?? webs[0], domains });
  }

  // De-duplicate ids, sort, write.
  const seen = new Set<string>();
  const unis = out.filter((u) => (seen.has(u.id) ? false : (seen.add(u.id), true))).sort((a, b) => a.name.localeCompare(b.name));
  const countries: Record<string, { name: string; count: number }> = {};
  const byCc = new Map<string, Uni[]>();
  for (const u of unis) {
    countries[u.cc] ??= { name: u.country, count: 0 };
    countries[u.cc].count++;
    if (!byCc.has(u.cc)) byCc.set(u.cc, []);
    byCc.get(u.cc)!.push(u);
  }
  for (const f of fs.readdirSync(path.join(OUT, "by-country"))) fs.unlinkSync(path.join(OUT, "by-country", f));
  for (const [cc, list] of byCc) fs.writeFileSync(path.join(OUT, "by-country", `${cc}.json`), JSON.stringify(list));
  // Compact search index: [id, name, countryCode, city, otherName]
  fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify(unis.map((u) => [u.id, u.name, u.cc, u.city ?? "", u.aka ?? ""])));
  fs.writeFileSync(path.join(OUT, "countries.json"), JSON.stringify(countries));
  const meta = {
    builtAt: new Date().toISOString(),
    total: unis.length,
    countries: Object.keys(countries).length,
    withWikipedia: unis.filter((u) => u.wikipedia).length,
    sources: {
      hipo: { url: "https://github.com/Hipo/university-domains-list", sha: hipoSha, count: hipo.length, licence: "MIT" },
      wikidata: { url: "https://query.wikidata.org/", month: monthKey, count: wd.size, licence: "CC0" },
    },
  };
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
  console.log(`Wrote ${unis.length} universities in ${meta.countries} countries (${meta.withWikipedia} with a Wikipedia article).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
