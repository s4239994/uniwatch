// Daily server job: finds degree pages on universities not yet visited and queues
// them for import. Biggest universities first. Polite: robots.txt, 5+ s between
// requests to the same site, capped requests per university.
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DISCOVER_PER_RUN (default 300)
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import { discoverCourseUrls } from "../updater/discover.ts";
import { ADAPTERS } from "../updater/extract/adapters.ts";
import { PoliteFetcher } from "../updater/fetcher.ts";

const PER_RUN = Number(process.env.DISCOVER_PER_RUN ?? 300);
const PARALLEL = 16;
const PER_UNI_MS = 300_000;
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

interface Uni {
  id: string;
  name: string;
  website?: string;
  domains: string[];
  students?: number;
  wikipedia?: string;
}

async function done(): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("discovery_progress").select("university_id").range(from, from + 999);
    if (error) throw new Error(error.message);
    data.forEach((r) => ids.add(r.university_id));
    if (data.length < 1000) return ids;
  }
}

const dir = "public/data/universities/by-country";
const all: Uni[] = fs.readdirSync(dir).flatMap((f) => JSON.parse(fs.readFileSync(`${dir}/${f}`, "utf8")) as Uni[]);
const adapterDomains = ADAPTERS.flatMap((a) => a.hosts.map((h) => h.replace(/^(www|programsandcourses)\./, "")));
const visited = await done();
const queue = all
  .filter((u) => u.website && !visited.has(u.id) && !u.domains.some((d) => adapterDomains.includes(d)))
  .sort((a, b) => (b.students ?? 0) - (a.students ?? 0) || Number(!!b.wikipedia) - Number(!!a.wikipedia))
  .slice(0, PER_RUN);
console.log(`${all.length} universities, ${visited.size} already visited, ${queue.length} this run`);

const fetcher = new PoliteFetcher();
let found = 0;
let withCourses = 0;
let next = 0;
async function worker() {
  while (next < queue.length) {
    const u = queue[next++];
    let urls: string[] = [];
    try {
      urls = await Promise.race([
        discoverCourseUrls(u.website!, fetcher, { maxUrls: 400 }),
        new Promise<string[]>((_, reject) => setTimeout(() => reject(new Error("timeout")), PER_UNI_MS)),
      ]);
    } catch {
      urls = [];
    }
    if (urls.length) {
      const { error } = await db
        .from("course_candidates")
        .upsert(urls.map((url) => ({ url, university_id: u.id, university_name: u.name })), { onConflict: "url", ignoreDuplicates: true });
      if (error) console.error(error.message);
      withCourses++;
      found += urls.length;
    }
    await db.from("discovery_progress").upsert({ university_id: u.id, website: u.website, found: urls.length });
    console.log(`${String(urls.length).padStart(3)}  ${u.name}`);
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker));
console.log(`Done: ${found} degree pages queued from ${withCourses} of ${queue.length} universities.`);
