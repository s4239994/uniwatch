// The update engine: one call checks one course against its official page and
// applies the if/else rules. Every decision is written to the check log.
import { contentHash } from "./content.ts";
import { newId } from "./ids.ts";
import { adapterFor } from "./extract/adapters.ts";
import { extractFacts, type AiExtractor } from "./extract/index.ts";
import type { PageFetcher } from "./fetcher.ts";
import { diffFacts, isReasonable, readsAgree, splitChanges } from "./rules.ts";
import { monthSpendUsd, monthStart, type Store } from "./store.ts";
import { FIELD_LABELS, setFact, type Alert, type ChangeMethod, type CheckLog, type CheckOutcome, type Course, type FieldChange } from "./types.ts";

export interface EngineDeps {
  store: Store;
  fetcher: PageFetcher;
  ai?: AiExtractor;
  now: () => Date;
  /** Automatic checks stop for the month once this much has been spent. */
  monthlyLimitUsd: number;
  /** Expected cost of one AI read, so a read never starts if it would cross the limit. */
  aiReadEstimateUsd: number;
  notify?: (a: Alert) => Promise<void>;
}

/** Retry delays after a failed check: 1, 2 and 4 days = 3 retries over a week. */
export const RETRY_DELAYS_DAYS = [1, 2, 4];

export { newId };

const DAY = 864e5;

async function alert(deps: EngineDeps, kind: Alert["kind"], message: string) {
  const a: Alert = { at: deps.now().toISOString(), kind, message };
  await deps.store.addAlert(a);
  await deps.notify?.(a);
}

/** True when automatic checks must stop. Sends one budget alert per month. */
export async function budgetExceeded(deps: EngineDeps, extraUsd = 0): Promise<boolean> {
  const now = deps.now();
  const spent = await monthSpendUsd(deps.store, now);
  // Stop once the limit is reached, and never start a paid read that would cross it.
  // A $0 limit therefore allows free checks only.
  const reached = deps.monthlyLimitUsd > 0 && spent >= deps.monthlyLimitUsd;
  if (!reached && spent + extraUsd <= deps.monthlyLimitUsd) return false;
  const alerts = await deps.store.listAlerts();
  if (!alerts.some((a) => a.kind === "budget" && a.at >= monthStart(now)))
    await alert(deps, "budget", `Automatic checks stopped: $${spent.toFixed(2)} spent of the $${deps.monthlyLimitUsd.toFixed(2)} monthly limit.`);
  return true;
}

async function publish(deps: EngineDeps, course: Course, changes: FieldChange[], method: ChangeMethod) {
  const at = deps.now().toISOString();
  for (const c of changes) {
    setFact(course.facts, c.field, c.newValue);
    await deps.store.addHistory({
      id: newId("h"),
      courseId: course.id,
      field: c.field,
      oldValue: c.oldValue,
      newValue: c.newValue,
      at,
      source: course.url,
      method,
      undoneBy: null,
    });
  }
  if (changes.length) course.lastChangedAt = at;
}

async function setStatus(deps: EngineDeps, course: Course, status: Course["status"], method: ChangeMethod = "auto") {
  if (course.status === status) return;
  await deps.store.addHistory({
    id: newId("h"),
    courseId: course.id,
    field: "status",
    oldValue: course.status,
    newValue: status,
    at: deps.now().toISOString(),
    source: course.url,
    method,
    undoneBy: null,
  });
  course.status = status;
}

/** Courses in the same study area, same university first. Used when a course closes. */
export function similarCourses(course: Course, all: Course[], n = 5): string[] {
  return all
    .filter((c) => c.id !== course.id && c.status !== "closed" && c.studyArea === course.studyArea)
    .sort((a, b) => Number(b.universityId === course.universityId) - Number(a.universityId === course.universityId))
    .slice(0, n)
    .map((c) => c.id);
}

async function markGoodRead(course: Course, now: Date, hash: string) {
  course.contentHash = hash;
  course.lastCheckedAt = now.toISOString();
  course.failCount = 0;
  course.retryAt = null;
  course.flagged = false;
}

async function handleFailure(deps: EngineDeps, course: Course, reason: string): Promise<{ outcome: CheckOutcome; detail: string }> {
  // Keep every published value. Never delete a course because a check failed.
  const now = deps.now();
  course.failCount += 1;
  if (course.status === "ok") await setStatus(deps, course, "unverified");
  const retriesUsed = course.failCount - 1;
  if (retriesUsed < RETRY_DELAYS_DAYS.length) {
    course.retryAt = new Date(+now + RETRY_DELAYS_DAYS[retriesUsed] * DAY).toISOString();
    return { outcome: "failed", detail: `${reason}. Retry ${retriesUsed + 1} of 3 on ${course.retryAt.slice(0, 10)}` };
  }
  course.retryAt = null;
  if (!course.flagged) {
    course.flagged = true;
    await alert(deps, "flagged", `${course.universityName}: "${course.facts.title}" failed 3 retries over a week (${reason}).`);
  }
  return { outcome: "flagged", detail: `${reason}. Failed 3 retries over a week; flagged for review` };
}

export async function checkCourse(courseId: string, deps: EngineDeps): Promise<CheckLog> {
  const { store, fetcher } = deps;
  const course = await store.getCourse(courseId);
  if (!course) throw new Error(`No course ${courseId}`);
  const now = deps.now();
  let cost = 0;

  const finish = async (outcome: CheckOutcome, detail: string): Promise<CheckLog> => {
    await store.saveCourse(course);
    const log: CheckLog = { id: newId("l"), courseId, at: now.toISOString(), outcome, detail, costUsd: cost };
    await store.addLog(log);
    return log;
  };

  if (await budgetExceeded(deps)) return finish("skipped_budget", "Monthly limit reached");
  if (!(await fetcher.allowed(course.url))) return finish("skipped_robots", "robots.txt does not allow this page");

  // 1. Fetch the official page.
  const first = await fetcher.fetchPage(course.url);
  if (!first.ok) {
    const f = await handleFailure(deps, course, first.error ?? `HTTP ${first.status}`);
    return finish(f.outcome, f.detail);
  }

  // 2. Compare the page content first. Unchanged = only the last-checked date moves.
  const hash = await contentHash(first.html);
  if (hash === course.contentHash) {
    const wasUnverified = course.status === "unverified";
    await markGoodRead(course, now, hash);
    if (wasUnverified) await setStatus(deps, course, "ok");
    return finish("unchanged", "Page content identical; last-checked date updated");
  }

  // 3. The page changed: read the facts (adapter = free, AI = only now, and only within budget).
  if (deps.ai && !adapterFor(course.url) &&(await budgetExceeded(deps, deps.aiReadEstimateUsd)))
    return finish("skipped_budget", "An AI read would cross the monthly limit");
  const read1 = await extractFacts(first.html, course.url, first.finalUrl, deps.ai);
  cost += read1.costUsd;

  // 3a. Closed? Confirm with a second, fresh read before marking it.
  if (read1.closed) {
    const again = await fetcher.fetchPage(course.url, { fresh: true });
    const read2 = again.ok ? await extractFacts(again.html, course.url, again.finalUrl, deps.ai) : null;
    cost += read2?.costUsd ?? 0;
    if (read2?.closed) {
      await markGoodRead(course, now, hash);
      await setStatus(deps, course, "closed");
      course.similar = similarCourses(course, await store.listCourses());
      return finish("closed", "Official page says the course is no longer offered (confirmed by two reads)");
    }
    await store.addReview({
      id: newId("r"),
      courseId,
      changes: [{ field: "title", oldValue: course.facts.title, newValue: course.facts.title }],
      reason: "The page may say this course has closed, but a second read did not confirm it",
      createdAt: now.toISOString(),
      resolvedAt: null,
      resolution: null,
    });
    await markGoodRead(course, now, hash);
    await setStatus(deps, course, "pending_review");
    return finish("sent_to_review", "Possible closure not confirmed by a second read");
  }

  if (!read1.facts) {
    const f = await handleFailure(deps, course, "Page changed and the course facts could not be read");
    return finish(f.outcome, f.detail);
  }

  // AI wording varies between reads, so AI reads are compared by meaning.
  const loose = read1.method === "ai";
  // First read of a new course: an import, not a change (still needs two matching reads).
  const firstRead = !course.lastCheckedAt;
  const changes = diffFacts(course.facts, read1.facts, loose);
  if (!changes.length) {
    const wasUnverified = course.status === "unverified";
    await markGoodRead(course, now, hash);
    if (wasUnverified) await setStatus(deps, course, "ok");
    return finish("cosmetic", "Page changed but none of the course facts did");
  }

  const { critical, minor } = splitChanges(changes);

  // 4. Small changes only (description, careers...): publish automatically.
  await publish(deps, course, minor, "auto");
  if (!critical.length) {
    const wasUnverified = course.status === "unverified";
    await markGoodRead(course, now, hash);
    if (wasUnverified) await setStatus(deps, course, "ok");
    return finish("auto_published", `Published: ${minor.map((c) => FIELD_LABELS[c.field]).join(", ")}`);
  }

  // 5. Entry requirements, subjects, fees or deadlines changed: read the official page again.
  const again = await fetcher.fetchPage(course.url, { fresh: true });
  const read2 = again.ok ? await extractFacts(again.html, course.url, again.finalUrl, deps.ai) : null;
  cost += read2?.costUsd ?? 0;
  const critical2 = read2?.facts ? splitChanges(diffFacts(course.facts, read2.facts, loose)).critical : [];
  const agree = !!read2?.facts && readsAgree(critical, critical2, loose);
  const verdicts = critical.map((c) => ({ c, v: firstRead && !c.oldValue ? { ok: true, why: "first read of this course" } : isReasonable(c, now) }));
  const unreasonable = verdicts.filter((x) => !x.v.ok);

  await markGoodRead(course, now, hash);
  if (agree && !unreasonable.length) {
    await publish(deps, course, critical, "second_read");
    if (course.status !== "ok") await setStatus(deps, course, "ok");
    return finish("verified_published", `Both reads matched and looked normal: ${verdicts.map((x) => `${FIELD_LABELS[x.c.field]} (${x.v.why})`).join("; ")}`);
  }

  // 6. Otherwise: to the review page, and students see "This may have changed".
  const reason = !agree
    ? "The two reads of the official page did not match"
    : unreasonable.map((x) => `${FIELD_LABELS[x.c.field]}: ${x.v.why}`).join("; ");
  const open = (await store.listReviews(true)).find((r) => r.courseId === courseId);
  const sameAsOpen = open && readsAgree(open.changes, critical, loose);
  if (!sameAsOpen) {
    if (open) await store.saveReview({ ...open, resolution: "rejected", resolvedAt: now.toISOString() });
    await store.addReview({ id: newId("r"), courseId, changes: critical, reason, createdAt: now.toISOString(), resolvedAt: null, resolution: null });
  }
  await setStatus(deps, course, "pending_review");
  return finish("sent_to_review", reason);
}
