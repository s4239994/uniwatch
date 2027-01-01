// Phase 1 of the framework: "complete curriculum extraction". Reads the study plan of
// every RMIT program (all levels) politely and writes public/data/plans/.
//   npx tsx scripts/crawl-rmit-plans.ts [--limit 20]
import fs from "node:fs";
import { parseRmitPlan } from "../updater/curriculum/rmitPlan.ts";
import type { ProgramPlan } from "../updater/curriculum/types.ts";
import { PoliteFetcher, USER_AGENT } from "../updater/fetcher.ts";

const OUT = "public/data/plans";
const limitArg = process.argv.indexOf("--limit");
const LIMIT = limitArg > 0 ? Number(process.argv[limitArg + 1]) : 10_000;
fs.mkdirSync(`${OUT}/rmit`, { recursive: true });

const xml = await fetch("https://www.rmit.edu.au/sitemap.xml", { headers: { "User-Agent": USER_AGENT } }).then((r) => r.text());
const programs = [
  ...new Set(
    [...xml.matchAll(/<loc>([^<]*\/(?:bachelor-degrees|masters-by-coursework|graduate-diplomas|graduate-certificates|associate-degrees|honours-degrees|diplomas)\/[^</]*-([a-z]{2}\d{3})[a-z]*)<\/loc>/g)].map((m) => m[1]),
  ),
].slice(0, LIMIT);
console.log(`${programs.length} RMIT programs`);

const f = new PoliteFetcher();
const index: Omit<ProgramPlan, "sections" | "rulesText">[] = [];
let done = 0;
for (const programUrl of programs) {
  done++;
  const page = await f.fetchPage(programUrl);
  if (!page.ok) continue;
  const path = new URL(programUrl).pathname.replace(/\/$/, "");
  const code = programUrl.match(/-([a-z]{2}\d{3})[a-z]*$/)?.[1]?.toUpperCase();
  const title = page.html.match(/<meta[^>]*content="([^"]+)"[^>]*name="product_name"/)?.[1] ?? page.html.match(/<h1[^>]*>([^<]+)</)?.[1]?.trim();
  // Plan links look like <program path>/<plan code>, e.g. .../bp094/bp094p23auscy. Prefer the Australian city campus plan.
  const links = [...new Set([...page.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((h) => h.startsWith(path + "/") && /\/[a-z]{2}\d{3}[a-z0-9]+$/i.test(h)))];
  const planPath = links.find((l) => /auscy$/i.test(l)) ?? links.find((l) => /aus/i.test(l)) ?? links[0];
  if (!planPath) {
    process.stdout.write("-");
    continue;
  }
  const planUrl = new URL(planPath, programUrl).toString();
  const planPage = await f.fetchPage(planUrl);
  if (!planPage.ok) continue;
  const plan = parseRmitPlan(planPage.html, planUrl, { universityId: "Q1057890", programCode: code, title });
  if (!plan) {
    process.stdout.write("x");
    continue;
  }
  (plan as ProgramPlan & { programUrl?: string }).programUrl = programUrl;
  fs.writeFileSync(`${OUT}/rmit/${plan.planCode}.json`, JSON.stringify(plan));
  const { sections, rulesText, ...summary } = plan;
  index.push({ ...summary, programUrl } as (typeof index)[number]);
  process.stdout.write(".");
  if (done % 20 === 0) fs.writeFileSync(`${OUT}/index.json`, JSON.stringify(index));
}
fs.writeFileSync(`${OUT}/index.json`, JSON.stringify(index));
console.log(`\nSaved ${index.length} plans.`);
