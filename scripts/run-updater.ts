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
import { dueCourses } from "../updater/schedule.ts";
import { SupabaseStore } from "../updater/supabaseStore.ts";
import type { Alert } from "../updater/types.ts";

const MAX_CHECKS_PER_RUN = Number(process.env.MAX_CHECKS_PER_RUN ?? 120);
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
  for (const c of courses) {
    const popular = (totals.get(c.id) ?? 0) >= 5;
    if (popular !== c.popular) {
      c.popular = popular;
      await store.saveCourse(c);
    }
  }

  const { data: requests } = await db.from("recheck_requests").select("course_id");
  const requested = new Set((requests ?? []).map((r) => r.course_id as string));
  const due = dueCourses(courses, now, requested, MAX_CHECKS_PER_RUN);
  console.log(`${courses.length} courses, ${due.length} due, ${requested.size} student requests, limit $${limit}`);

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

  // Different universities are checked in parallel; pages on one site go one at a time.
  const byHost = new Map<string, typeof due>();
  for (const c of due) {
    const h = new URL(c.url).host;
    if (!byHost.has(h)) byHost.set(h, []);
    byHost.get(h)!.push(c);
  }
  const counts: Record<string, number> = {};
  await Promise.all(
    [...byHost.values()].map(async (list) => {
      for (const c of list) {
        try {
          const log = await checkCourse(c.id, deps);
          counts[log.outcome] = (counts[log.outcome] ?? 0) + 1;
          console.log(`${log.outcome.padEnd(18)} ${c.id}  ${log.detail}`);
          if (log.outcome === "skipped_budget") return;
        } catch (e) {
          console.error(`error ${c.id}`, e);
        }
        await db.from("recheck_requests").delete().eq("course_id", c.id);
      }
    }),
  );
  console.log("Summary:", counts);

  // Monday morning (UTC): remind about the review page if anything is waiting.
  if (now.getUTCDay() === 1 && now.getUTCHours() === 0) {
    const open = await store.listReviews(true);
    if (open.length) await notify({ at: now.toISOString(), kind: "review", message: `${open.length} change(s) are waiting on the review page.` });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
