// Collects real bachelor-degree pages from the universities that have a site adapter,
// politely (robots.txt, one request per 5+ seconds per site), and writes
// public/data/courses.json. Everything comes from the official pages.
//
//   npx tsx scripts/seed-courses.ts [--limit 20]
import fs from "node:fs";
import { contentHash } from "../updater/content.ts";
import { extractFacts } from "../updater/extract/index.ts";
import { PoliteFetcher, USER_AGENT } from "../updater/fetcher.ts";
import type { Course } from "../updater/types.ts";
import { studyAreaFor } from "../src/lib/areas.ts";

const limitArg = process.argv.indexOf("--limit");
const LIMIT = limitArg > 0 ? Number(process.argv[limitArg + 1]) : 1000;
const OUT = "public/data/courses.json";
const onlyArg = process.argv.indexOf("--only");
const ONLY = onlyArg > 0 ? process.argv[onlyArg + 1] : null;

interface Source {
  key: string;
  domain: string;
  list(f: PoliteFetcher): Promise<string[]>;
}

const get = (url: string) => fetch(url, { headers: { "User-Agent": USER_AGENT } }).then((r) => r.text());

const SOURCES: Source[] = [
  {
    key: "rmit",
    domain: "rmit.edu.au",
    async list() {
      const xml = await get("https://www.rmit.edu.au/sitemap.xml");
      return [...new Set([...xml.matchAll(/<loc>([^<]*\/bachelor-degrees\/[^</]*-bp[0-9a-z]+)<\/loc>/g)].map((m) => m[1]))];
    },
  },
  {
    key: "anu",
    domain: "anu.edu.au",
    async list() {
      const year = new Date().getUTCMonth() >= 6 ? new Date().getUTCFullYear() + 1 : new Date().getUTCFullYear();
      const url = `https://programsandcourses.anu.edu.au/data/ProgramSearch/GetProgramsUnderGraduate?AppliedFilter=FilterByPrograms&ShowAll=true&PageIndex=0&MaxPageSize=500&PageSize=500&SelectedYear=${year}`;
      const data = JSON.parse(await get(url)) as { Items: { AcademicPlanCode: string; ProgramName: string; StudyAsText: string }[] };
      return data.Items.filter((p) => ["Single", "Flexible"].includes(p.StudyAsText) && /^Bachelor/.test(p.ProgramName)).map(
        (p) => `https://programsandcourses.anu.edu.au/program/${p.AcademicPlanCode.toLowerCase()}`,
      );
    },
  },
  {
    key: "auckland",
    domain: "auckland.ac.nz",
    async list() {
      const xml = await get("https://www.auckland.ac.nz/en.sitemap.xml");
      return [...new Set([...xml.matchAll(/<loc>([^<]*find-a-study-option\/(bachelor-[^<]*)\.html)<\/loc>/g)].filter((m) => (m[2].match(/bachelor/g) ?? []).length === 1).map((m) => m[1]))];
    },
  },
];

function findUniversity(domain: string): { id: string; name: string } {
  const dir = "public/data/universities/by-country";
  for (const f of fs.readdirSync(dir)) {
    const list = JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")) as { id: string; name: string; domains: string[] }[];
    const u = list.find((x) => x.domains.includes(domain));
    if (u) return u;
  }
  throw new Error(`University with domain ${domain} not found; run data:universities first`);
}

async function crawl(src: Source, fetcher: PoliteFetcher): Promise<Course[]> {
  const uni = findUniversity(src.domain);
  const urls = (await src.list(fetcher)).slice(0, LIMIT);
  console.log(`${uni.name}: ${urls.length} bachelor pages`);
  const out: Course[] = [];
  const failed: string[] = [];
  const queue = [...urls];
  let retried = false;
  while (queue.length || (!retried && failed.length)) {
    if (!queue.length) {
      // One retry pass for pages that failed (network blips), after a pause.
      retried = true;
      console.log(`
  retrying ${failed.length} failed pages`);
      await new Promise((r) => setTimeout(r, 30_000));
      queue.push(...failed.splice(0));
    }
    const url = queue.shift()!;
    if (!(await fetcher.allowed(url))) {
      console.log(`  skip (robots.txt) ${url}`);
      continue;
    }
    const page = await fetcher.fetchPage(url);
    if (!page.ok) {
      console.log(`  failed ${page.error} ${url}`);
      if (!retried) failed.push(url);
      continue;
    }
    const ex = await extractFacts(page.html, url, page.finalUrl);
    if (!ex.facts || ex.closed) {
      console.log(`  no facts / closed ${url}`);
      continue;
    }
    const now = new Date().toISOString();
    out.push({
      id: `${src.key}-${url.split("/").pop()!.replace(/\.html$/, "")}`,
      universityId: uni.id,
      universityName: uni.name,
      url,
      studyArea: studyAreaFor(ex.facts.title),
      level: "Bachelor",
      facts: ex.facts,
      status: "ok",
      popular: false,
      contentHash: await contentHash(page.html),
      lastCheckedAt: now,
      lastChangedAt: null,
      failCount: 0,
      retryAt: null,
      flagged: false,
    });
    process.stdout.write(".");
  }
  console.log(`\n${uni.name}: ${out.length} courses saved`);
  return out;
}

const fetcher = new PoliteFetcher();
const selected = SOURCES.filter((s) => !ONLY || s.key === ONLY);
const results = await Promise.all(selected.map((s) => crawl(s, fetcher)));
// With --only, keep the other universities' courses from the existing file.
const kept = ONLY && fs.existsSync(OUT) ? (JSON.parse(fs.readFileSync(OUT, "utf8")) as Course[]).filter((c) => !c.id.startsWith(ONLY + "-")) : [];
const courses = [...kept, ...results.flat()].sort((a, b) => a.universityName.localeCompare(b.universityName) || a.facts.title.localeCompare(b.facts.title));
fs.writeFileSync(OUT, JSON.stringify(courses, null, 1));
console.log(`Wrote ${courses.length} courses to ${OUT}`);
