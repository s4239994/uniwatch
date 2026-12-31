// Test run for the admin page: real pages from RMIT, ANU and Auckland with FAKE
// edits, pushed through the real engine over simulated dates. Writes
// public/data/test-run.json. This data is labelled as a test everywhere it appears.
//
//   npx tsx scripts/test-run.ts
import fs from "node:fs";
import { checkCourse } from "../updater/engine.ts";
import { MemoryStore } from "../updater/store.ts";
import { baselineCourse, closedBanner, edit, FakeFetcher, makeDeps, realPage, UNIS } from "../updater/tests/helpers.ts";

const [rmit, anu, akl] = UNIS;
const clock = { now: new Date("2026-12-01T02:00:00Z") };
const day = (d: number) => (clock.now = new Date(Date.UTC(2026, 11, d, 2)));

const courses = await Promise.all([
  baselineCourse(rmit, clock.now, { id: "rmit-bachelor-of-computer-science-bp094", popular: true }),
  baselineCourse(anu, clock.now, { id: "anu-aacom" }),
  baselineCourse(akl, clock.now, { id: "auckland-bachelor-of-science-bsc", studyArea: "Science & Maths" }),
  baselineCourse(akl, clock.now, { id: "auckland-closure-test", studyArea: "Science & Maths" }),
]);
courses[3].facts = { ...courses[3].facts, title: "Bachelor of Science BSc (closure test copy)" };
courses[3].url = akl.url + "?closure-test";
const store = new MemoryStore(courses);
const fetcher = new FakeFetcher();
const deps = makeDeps(store, fetcher, clock, undefined, 5);
const run = (id: string) => checkCourse(id, deps);

// Day 1: nothing changed at ANU; RMIT rewrote its description; Auckland raised a fee 4%.
day(1);
fetcher.serve(anu.url, realPage(anu));
await run("anu-aacom");
fetcher.serve(rmit.url, edit(realPage(rmit), rmit.smallEdit));
await run(courses[0].id);
const aklFee = edit(realPage(akl), akl.feeEdit);
fetcher.serve(akl.url, aklFee, aklFee);
await run(courses[2].id);

// Day 8: RMIT shows an unbelievable fee (review); ANU's page starts failing.
day(8);
const huge = edit(edit(realPage(rmit), rmit.smallEdit), rmit.hugeFeeEdit);
fetcher.serve(rmit.url, huge, huge);
await run(courses[0].id);
fetcher.serve(anu.url, 503);
await run("anu-aacom");

// Retries on days 9, 11 and 15, then flagged.
for (const d of [9, 11, 15]) {
  day(d);
  await run("anu-aacom");
}

// Day 16: Auckland's deadline goes into the past on the first read only (reads disagree).
day(16);
fetcher.serve(akl.url, edit(aklFee, ["4 July 2027", "4 July 2025"]), aklFee);
await run(courses[2].id);

// Day 20: the closure test copy says "no longer offered" twice.
day(20);
const closed = closedBanner(realPage(akl));
fetcher.serve(courses[3].url, closed, closed);
await run(courses[3].id);

const snapshot = {
  label: "Test run with fake changes (not real data)",
  courses: await store.listCourses(),
  reviews: await store.listReviews(),
  history: await store.listHistory(),
  logs: await store.listLogs(),
  alerts: await store.listAlerts(),
  monthlyLimitUsd: 0,
};
fs.writeFileSync("public/data/test-run.json", JSON.stringify(snapshot));
for (const l of snapshot.logs) console.log(l.at.slice(0, 10), l.outcome.padEnd(18), l.courseId.padEnd(42), l.detail.slice(0, 90));
