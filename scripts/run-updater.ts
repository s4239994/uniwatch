// The hourly server job (GitHub Actions). Checks every course that is due:
// retries first, then courses students opened while stale, then popular (weekly),
// then the rest (monthly). Stops at the monthly limit and opens a GitHub issue to alert.
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//      UPDATER_AI = "opencode" (default: OpenCode free models, $0) | "claude" (needs ANTHROPIC_API_KEY) | "none",
//      GITHUB_TOKEN + GITHUB_REPOSITORY for alerts.
import { createClient } from "@supabase/supabase-js";
import { checkCourse, type EngineDeps } from "../updater/engine.ts";
import { estimateAiReadUsd, extractWithAi } from "../updater/extract/ai.ts";
import { makeOpenCodeExtractor } from "../updater/extract/opencode.ts";
import { PoliteFetcher } from "../updater/fetcher.ts";
import { importCandidate } from "../updater/importer.ts";
import { dueCourses } from "../updater/schedule.ts";
import { SupabaseStore } from "../updater/supabaseStore.ts";
import type { Alert } from "../updater/types.ts";

const MAX_CHECKS_PER_RUN = Number(process.env.MAX_CHECKS_PER_RUN ?? 120);
const IMPORT_PER_RUN = Number(process.env.IMPORT_PER_RUN ?? 200);
const IMPORT_MINUTES = Number(process.env.IMPORT_MINUTES ?? 45);
/** Sites read at the same time in this job (also caps parallel OpenCode reads, x2 for the two reads of a page). */
const SITES_AT_ONCE = Number(process.env.SITES_AT_ONCE ?? 6);
/** Several copies of this job run in parallel; each takes the sites whose name hashes to its shard. */
const SHARD = Number(process.env.SHARD ?? 0);
const SHARDS = Number(process.env.SHARDS ?? 1);
const shardOf = (url: string) => {
  let h = 0;
  for (const ch of new URL(url).host) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % SHARDS;
};
const mine = (url: string) => shardOf(url) === SHARD;

/** Runs one list per site, at most `n` sites at a time. */
async function perSite<T>(items: T[], url: (t: T) => string, n: number, fn: (t: T) => Promise<boolean | void>) {
  const bySite = new Map<string, T[]>();
  for (const it of items) {
    const h = new URL(url(it)).host;
    if (!bySite.has(h)) bySite.set(h, []);
    bySite.get(h)!.push(it);
  }
  const lists = [...bySite.values()];
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < lists.length) {
        for (const it of lists[next++]) if ((await fn(it)) === false) return;
      }
    }),
  );
}
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY, GITHUB_TOKEN, GITHUB_REPOSITORY } = process.env;
const UPDATER_AI = process.env.UPDATER_AI ?? "opencode";
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const store = new SupabaseStore(db);

async function notify(a: Alert) {
  console.log(`ALERT [${a.kind}] ${a.message}`);
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) return;
  // A GitHub issue emails the repo owner. One open issue per kind; later alerts add a comment.
  const api = `https://api.github.com/repos/${GITHUB_REPOSITORY}/issues`;
  const headers = { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "uniwatch-updater" };
  const label = `alert:${a.kind}`;
  const open = await fetch(`${api}?state=open&labels=${encodeURIComponent(label)}`, { headers }).then((r) => r.json());
  if (Array.isArray(open) && open.length) {
    await fetch(`${api}/${open[0].number}/comments`, { method: "POST", headers, body: JSON.stringify({ body: a.message }) });
  } else {
    const title = a.kind === "budget" ? "Uniwatch: automatic checks stopped at the monthly limit" : a.kind === "flagged" ? "Uniwatch: course pages failing" : "Uniwatch: changes waiting for review";
    await fetch(api, { method: "POST", headers, body: JSON.stringify({ title, body: a.message, labels: [label] }) });
  }
}

async function main() {
  const now = new Date();
  const limit = Number((await db.from("settings").select("value").eq("key", "monthly_limit_usd").maybeSingle()).data?.value ?? 0);

  // Popularity: courses opened at least 5 times in the last 30 days are checked weekly.
  const since = new Date(+now - 30 * 864e5).toISOString().slice(0, 10);
  const { data: views } = await db.from("course_views").select("course_id, views").gte("day", since);
  const totals = new Map<string, number>();
  for (const v of views ?? []) totals.set(v.course_id, (totals.get(v.course_id) ?? 0) + v.views);

  const courses = await store.listCourses();
  if (SHARD === 0) for (const c of courses) {
    const popular = (totals.get(c.id) ?? 0) >= 5;
    if (popular !== c.popular) {
      c.popular = popular;
      await store.saveCourse(c);
    }
  }

  const { data: requests } = await db.from("recheck_requests").select("course_id");
  const requested = new Set((requests ?? []).map((r) => r.course_id as string));
  const due = dueCourses(courses.filter((c) => mine(c.url)), now, requested, MAX_CHECKS_PER_RUN);
  console.log(`shard ${SHARD + 1}/${SHARDS} · ${courses.length} courses, ${due.length} due, ${requested.size} student requests, limit $${limit}`);

  const fetcher = new PoliteFetcher();
  const deps: EngineDeps = {
    store,
    fetcher,
    // Pages with a site adapter never use AI. For the rest: OpenCode free models by default.
    ai: UPDATER_AI === "claude" && ANTHROPIC_API_KEY ? extractWithAi : UPDATER_AI === "opencode" ? makeOpenCodeExtractor() : undefined,
    now: () => new Date(),
    monthlyLimitUsd: limit,
    aiReadEstimateUsd: UPDATER_AI === "claude" ? estimateAiReadUsd() : 0,
    notify,
  };

  // Due checks: pages on one site one at a time, a few sites in parallel.
  const counts: Record<string, number> = {};
  let stopped = false;
  await perSite(due, (c) => c.url, SITES_AT_ONCE, async (c) => {
    if (stopped) return false;
    try {
      const log = await checkCourse(c.id, deps);
      counts[log.outcome] = (counts[log.outcome] ?? 0) + 1;
      console.log(`${log.outcome.padEnd(18)} ${c.id}  ${log.detail}`);
      if (log.outcome === "skipped_budget") stopped = true;
    } catch (e) {
      console.error(`error ${c.id}`, e);
    }
    await db.from("recheck_requests").delete().eq("course_id", c.id);
  });
  console.log("Checks:", counts);

  // Worldwide import: turn discovered pages into courses, a batch per hour.
  const deadline = Date.now() + IMPORT_MINUTES * 60_000;
  const { data: pending } = await db
    .from("course_candidates")
    .select("url, university_id, university_name, tries")
    .eq("status", "pending")
    .order("discovered_at")
    .limit(IMPORT_PER_RUN * SHARDS * 3);
  const myPending = (pending ?? []).filter((p) => mine(p.url)).slice(0, IMPORT_PER_RUN);
  const imported: Record<string, number> = {};
  const knownUrls = new Set(courses.map((c) => c.url));
  await perSite(myPending, (p) => p.url, SITES_AT_ONCE, async (p) => {
    if (Date.now() > deadline || stopped) return false;
    if (knownUrls.has(p.url)) {
      await db.from("course_candidates").update({ status: "imported", reason: "already a course", updated_at: new Date().toISOString() }).eq("url", p.url);
      return;
    }
    const r = await importCandidate({ url: p.url, universityId: p.university_id, universityName: p.university_name }, fetcher, deps.ai);
    const at = new Date().toISOString();
    if (r.ok) {
      await store.saveCourse(r.course);
      await db.from("course_candidates").update({ status: "imported", reason: `read by ${r.method}`, updated_at: at }).eq("url", p.url);
      imported.imported = (imported.imported ?? 0) + 1;
      console.log(`imported  ${r.course.facts.title} · ${p.university_name}`);
    } else {
      const tries = p.tries + 1;
      const status = r.retry && tries < 3 ? "pending" : r.retry ? "failed" : "rejected";
      await db.from("course_candidates").update({ status, reason: r.reason, tries, updated_at: at }).eq("url", p.url);
      imported[status] = (imported[status] ?? 0) + 1;
    }
  });
  console.log("Import:", imported);

  // Monday morning (UTC): remind about the review page if anything is waiting.
  if (SHARD === 0 && now.getUTCDay() === 1 && now.getUTCHours() === 0) {
    const open = await store.listReviews(true);
    if (open.length) await notify({ at: now.toISOString(), kind: "review", message: `${open.length} change(s) are waiting on the review page.` });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
