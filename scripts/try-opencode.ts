// Checks one real course page from a university without a site adapter, using
// OpenCode's free models as the reader. Runs the real engine twice: the first
// check reads the page with AI, the second finds it unchanged and skips the AI.
//
//   OPENCODE_BIN=<path to opencode> npx tsx scripts/try-opencode.ts <url>
import { checkCourse } from "../updater/engine.ts";
import type { AiExtractor } from "../updater/extract/index.ts";
import { makeOpenCodeExtractor } from "../updater/extract/opencode.ts";
import { PoliteFetcher } from "../updater/fetcher.ts";
import { MemoryStore } from "../updater/store.ts";
import type { Course } from "../updater/types.ts";

const url = process.argv[2] ?? "https://www.canterbury.ac.nz/study/academic-study/qualifications/bachelor-of-science";
const inner = makeOpenCodeExtractor();
let aiCalls = 0;
const ai: AiExtractor = async (text, u) => {
  aiCalls++;
  const t = Date.now();
  const r = await inner(text, u);
  console.log(`  OpenCode read the page in ${Math.round((Date.now() - t) / 1000)}s`);
  return r;
};

const course: Course = {
  id: "try-1",
  universityId: "try",
  universityName: new URL(url).host,
  url,
  studyArea: "Science & Maths",
  level: "Bachelor",
  facts: { title: "(not read yet)" },
  status: "ok",
  popular: false,
  contentHash: null,
  lastCheckedAt: null,
  lastChangedAt: null,
  failCount: 0,
  retryAt: null,
  flagged: false,
};
const store = new MemoryStore([course]);
const deps = { store, fetcher: new PoliteFetcher(), ai, now: () => new Date(), monthlyLimitUsd: 5, aiReadEstimateUsd: 0 };

console.log(`Check 1: ${url}`);
const first = await checkCourse(course.id, deps);
console.log(`  outcome: ${first.outcome} · cost $${first.costUsd.toFixed(2)} · ${first.detail.slice(0, 120)}`);
console.log(JSON.stringify((await store.getCourse(course.id))!.facts, null, 2));

console.log("Check 2 (same page):");
const before = aiCalls;
const second = await checkCourse(course.id, deps);
console.log(`  outcome: ${second.outcome} · AI calls this check: ${aiCalls - before}`);
