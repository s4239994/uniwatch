// Queues every program page (all levels) at the universities with exact parsers,
// so they show their full course lists. The hourly updater imports them for free.
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/enqueue-adapter-unis.ts
import { createClient } from "@supabase/supabase-js";
import { USER_AGENT } from "../updater/fetcher.ts";

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const get = (url: string) => fetch(url, { headers: { "User-Agent": USER_AGENT } }).then((r) => r.text());

const year = new Date().getUTCMonth() >= 6 ? new Date().getUTCFullYear() + 1 : new Date().getUTCFullYear();
const sources = [
  {
    id: "Q1057890",
    name: "RMIT University",
    list: async () => {
      const xml = await get("https://www.rmit.edu.au/sitemap.xml");
      const re = /<loc>([^<]*\/(?:bachelor-degrees|masters-by-coursework|graduate-diplomas|graduate-certificates|associate-degrees|honours-degrees|diplomas)\/[^</]*-[a-z]{2}\d{3}[a-z]*)<\/loc>/g;
      return [...new Set([...xml.matchAll(re)].map((m) => m[1]))];
    },
  },
  {
    id: "Q127990",
    name: "Australian National University",
    list: async () => {
      const urls: string[] = [];
      for (const kind of ["UnderGraduate", "PostGraduate"]) {
        const j = JSON.parse(await get(`https://programsandcourses.anu.edu.au/data/ProgramSearch/GetPrograms${kind}?AppliedFilter=FilterByPrograms&ShowAll=true&PageIndex=0&MaxPageSize=500&PageSize=500&SelectedYear=${year}`));
        for (const p of j.Items as { AcademicPlanCode: string; ProgramName: string }[])
          if (!/Flexible Double Degree/.test(p.ProgramName)) urls.push(`https://programsandcourses.anu.edu.au/program/${p.AcademicPlanCode.toLowerCase()}`);
      }
      return [...new Set(urls)];
    },
  },
  {
    id: "Q492467",
    name: "University of Auckland",
    list: async () => {
      const xml = await get("https://www.auckland.ac.nz/en.sitemap.xml");
      return [...new Set([...xml.matchAll(/<loc>([^<]*find-a-study-option\/[^<]*\.html)<\/loc>/g)].map((m) => m[1]))];
    },
  },
];

// Existing courses keep their rows: skip their URLs.
const existing = new Set<string>();
for (let from = 0; ; from += 1000) {
  const { data } = await db.from("courses").select("url").range(from, from + 999);
  (data ?? []).forEach((r) => existing.add(r.url));
  if ((data ?? []).length < 1000) break;
}
for (const s of sources) {
  const urls = (await s.list()).filter((u) => !existing.has(u));
  for (let i = 0; i < urls.length; i += 500) {
    const { error } = await db
      .from("course_candidates")
      .upsert(urls.slice(i, i + 500).map((url) => ({ url, university_id: s.id, university_name: s.name })), { onConflict: "url", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  console.log(`${s.name}: ${urls.length} more program pages queued`);
}
