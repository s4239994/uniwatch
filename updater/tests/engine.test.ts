import { describe, expect, it, vi } from "vitest";
import { resolveReview, undoChange } from "../admin.ts";
import { checkCourse } from "../engine.ts";
import { MemoryStore } from "../store.ts";
import { baselineCourse, closedBanner, edit, FakeFetcher, makeDeps, realPage, UNIS } from "./helpers.ts";

const NOW = new Date("2026-10-01T03:00:00Z");

async function setup(u: (typeof UNIS)[number]) {
  const course = await baselineCourse(u, NOW);
  const store = new MemoryStore([course]);
  const fetcher = new FakeFetcher();
  const clock = { now: NOW };
  return { course, store, fetcher, clock, deps: makeDeps(store, fetcher, clock) };
}

describe.each(UNIS)("$name", (u) => {
  it("IF the page hasn't changed THEN only the last-checked date moves", async () => {
    const { course, store, fetcher, deps } = await setup(u);
    fetcher.serve(u.url, realPage(u));
    const log = await checkCourse(course.id, deps);
    const after = (await store.getCourse(course.id))!;
    expect(log.outcome).toBe("unchanged");
    expect(after.facts).toEqual(course.facts);
    expect(after.lastCheckedAt).toBe(NOW.toISOString());
    expect(after.lastChangedAt).toBeNull();
    expect(store.history).toHaveLength(0);
    expect(fetcher.calls).toHaveLength(1); // no second read
  });

  it("ELSE IF the change is small (description) THEN it is published automatically, with history", async () => {
    const { course, store, fetcher, deps } = await setup(u);
    fetcher.serve(u.url, edit(realPage(u), u.smallEdit));
    const log = await checkCourse(course.id, deps);
    const after = (await store.getCourse(course.id))!;
    expect(log.outcome).toBe("auto_published");
    expect(after.facts.description).toContain(u.smallEdit[1]);
    expect(after.status).toBe("ok");
    const h = store.history.find((x) => x.field === "description")!;
    expect(h.oldValue).toContain(u.smallEdit[0]);
    expect(h.newValue).toContain(u.smallEdit[1]);
    expect(h.source).toBe(u.url);
    expect(h.at).toBe(NOW.toISOString());
    expect(h.method).toBe("auto");
    expect(fetcher.calls).toHaveLength(1);
  });

  it("ELSE IF fees change, both reads match and the change is reasonable THEN publish", async () => {
    const { course, store, fetcher, deps } = await setup(u);
    const changed = edit(realPage(u), u.feeEdit);
    fetcher.serve(u.url, changed, changed);
    const log = await checkCourse(course.id, deps);
    const after = (await store.getCourse(course.id))!;
    expect(log.outcome).toBe("verified_published");
    expect(after.facts.feeInternational).toContain(u.feeEdit[1]);
    expect(fetcher.calls.map((c) => c.fresh)).toEqual([false, true]); // checked against the official page again
    expect(store.history.find((x) => x.field === "feeInternational")?.method).toBe("second_read");
  });

  it("ELSE IF a fee change is not reasonable THEN send to review and warn students", async () => {
    const { course, store, fetcher, deps } = await setup(u);
    const changed = edit(realPage(u), u.hugeFeeEdit);
    fetcher.serve(u.url, changed, changed);
    const log = await checkCourse(course.id, deps);
    const after = (await store.getCourse(course.id))!;
    expect(log.outcome).toBe("sent_to_review");
    expect(after.status).toBe("pending_review"); // site shows "This may have changed, check the official page"
    expect(after.facts.feeInternational).toBe(course.facts.feeInternational); // old value still shown
    const reviews = await store.listReviews(true);
    expect(reviews).toHaveLength(1);
    expect(reviews[0].reason).toMatch(/outside -25%..\+35%/);
  });

  it("ELSE IF the two reads disagree THEN send to review", async () => {
    const { course, store, fetcher, deps } = await setup(u);
    fetcher.serve(u.url, edit(realPage(u), u.feeEdit), realPage(u));
    const log = await checkCourse(course.id, deps);
    expect(log.outcome).toBe("sent_to_review");
    expect((await store.listReviews(true))[0].reason).toMatch(/did not match/);
    expect((await store.getCourse(course.id))!.facts.feeInternational).toBe(course.facts.feeInternational);
  });

  it("IF the page fails THEN keep the data, mark it unverified, retry 3 times over a week, then flag", async () => {
    const { course, store, fetcher, clock, deps } = await setup(u);
    fetcher.serve(u.url, 404);
    const outcomes: string[] = [];
    const retryDates: string[] = [];
    for (let i = 0; i < 4; i++) {
      outcomes.push((await checkCourse(course.id, deps)).outcome);
      const c = (await store.getCourse(course.id))!;
      expect(c.facts).toEqual(course.facts); // never deletes or blanks data
      expect(c.status).toBe("unverified");
      if (c.retryAt) {
        retryDates.push(c.retryAt.slice(0, 10));
        clock.now = new Date(c.retryAt);
      }
    }
    expect(outcomes).toEqual(["failed", "failed", "failed", "flagged"]);
    expect(retryDates).toEqual(["2026-10-02", "2026-10-04", "2026-10-08"]); // 3 retries within 7 days
    const c = (await store.getCourse(course.id))!;
    expect(c.flagged).toBe(true);
    expect(store.alerts.filter((a) => a.kind === "flagged")).toHaveLength(1);
    expect(await store.listCourses()).toHaveLength(1); // still there

    // The page comes back: status returns to ok and the flag clears.
    fetcher.serve(u.url, realPage(u));
    expect((await checkCourse(course.id, deps)).outcome).toBe("unchanged");
    const back = (await store.getCourse(course.id))!;
    expect(back.status).toBe("ok");
    expect(back.flagged).toBe(false);
  });

  it("IF a course is confirmed closed THEN mark it closed and suggest similar courses", async () => {
    const { course, store, fetcher, deps } = await setup(u);
    const other = { ...course, id: `${u.key}-2`, facts: { title: "Another IT course" } };
    const unrelated = { ...course, id: `${u.key}-3`, studyArea: "Nursing", facts: { title: "Nursing" } };
    await store.saveCourse(other);
    await store.saveCourse(unrelated);
    const page = closedBanner(realPage(u));
    fetcher.serve(u.url, page, page);
    const log = await checkCourse(course.id, deps);
    const after = (await store.getCourse(course.id))!;
    expect(log.outcome).toBe("closed");
    expect(after.status).toBe("closed");
    expect(after.similar).toEqual([other.id]);
    expect(after.facts).toEqual(course.facts);
  });

  it("A closure seen only once goes to review instead", async () => {
    const { course, store, fetcher, deps } = await setup(u);
    fetcher.serve(u.url, closedBanner(realPage(u)), realPage(u));
    expect((await checkCourse(course.id, deps)).outcome).toBe("sent_to_review");
    expect((await store.getCourse(course.id))!.status).toBe("pending_review");
  });

  it("Admin can approve a review item, and undo any change in one click", async () => {
    const { course, store, fetcher, deps } = await setup(u);
    const changed = edit(realPage(u), u.hugeFeeEdit);
    fetcher.serve(u.url, changed, changed);
    await checkCourse(course.id, deps);
    const [review] = await store.listReviews(true);
    await resolveReview(store, review.id, "approved", NOW);
    let c = (await store.getCourse(course.id))!;
    expect(c.status).toBe("ok");
    expect(c.facts.feeInternational).toContain(u.hugeFeeEdit[1].split(" ")[0]);

    const entry = store.history.find((h) => h.field === "feeInternational" && h.method === "admin_approved")!;
    await undoChange(store, entry.id, NOW);
    c = (await store.getCourse(course.id))!;
    expect(c.facts.feeInternational).toBe(course.facts.feeInternational);
    expect((await store.getHistory(entry.id))!.undoneBy).toBeTruthy();
    await expect(undoChange(store, entry.id)).rejects.toThrow(/Already undone/);
  });
});

describe("Deadlines (University of Auckland)", () => {
  const u = UNIS[2];
  it("a normal deadline shift confirmed by two reads is published", async () => {
    const { course, store, fetcher, deps } = await setup(u);
    const changed = edit(realPage(u), ["8 December 2026", "15 December 2026"]);
    fetcher.serve(u.url, changed, changed);
    expect((await checkCourse(course.id, deps)).outcome).toBe("verified_published");
    expect((await store.getCourse(course.id))!.facts.deadlines).toContain("15 December 2026");
  });
  it("a deadline already in the past goes to review", async () => {
    const { course, fetcher, deps } = await setup(u);
    const changed = edit(realPage(u), ["8 December 2026", "8 December 2025"]);
    fetcher.serve(u.url, changed, changed);
    const log = await checkCourse(course.id, deps);
    expect(log.outcome).toBe("sent_to_review");
    expect(log.detail).toMatch(/past/);
  });
});

describe("AI is used only on changed pages, within the budget", () => {
  const url = "https://www.example-university.edu/courses/bsc";
  const page = (fee: string) => `<html><body><main><h1>BSc</h1><p>Fee: ${fee}</p></main></body></html>`;
  const base = async () => {
    const course = await baselineCourse(UNIS[0], NOW, { id: "gen-1", url, universityId: "gen", facts: { title: "BSc", feeInternational: "US$30,000" } });
    const { contentHash } = await import("../content.ts");
    course.contentHash = await contentHash(page("US$30,000"));
    return course;
  };

  it("unchanged page: the AI is never called", async () => {
    const store = new MemoryStore([await base()]);
    const fetcher = new FakeFetcher();
    fetcher.serve(url, page("US$30,000"));
    const ai = vi.fn();
    const log = await checkCourse("gen-1", makeDeps(store, fetcher, { now: NOW }, ai));
    expect(log.outcome).toBe("unchanged");
    expect(ai).not.toHaveBeenCalled();
  });

  it("changed page: the AI reads it, its cost is logged", async () => {
    const store = new MemoryStore([await base()]);
    const fetcher = new FakeFetcher();
    fetcher.serve(url, page("US$31,000"));
    const ai = vi.fn(async () => ({ facts: { title: "BSc", feeInternational: "US$31,000" }, closed: false, costUsd: 0.05 }));
    const log = await checkCourse("gen-1", makeDeps(store, fetcher, { now: NOW }, ai));
    expect(log.outcome).toBe("verified_published");
    expect(ai).toHaveBeenCalledTimes(2); // first read + second read for a fee change
    expect(log.costUsd).toBeCloseTo(0.1);
  });

  it("stops automatic checks at the monthly limit and alerts once", async () => {
    const store = new MemoryStore([await base()]);
    await store.addLog({ id: "x", courseId: "gen-1", at: NOW.toISOString(), outcome: "verified_published", detail: "", costUsd: 4.99 });
    const fetcher = new FakeFetcher();
    fetcher.serve(url, page("US$31,000"));
    const ai = vi.fn();
    const deps = makeDeps(store, fetcher, { now: NOW }, ai, 5);
    expect((await checkCourse("gen-1", deps)).outcome).toBe("skipped_budget"); // 4.99 + 0.07 would cross $5
    await store.addLog({ id: "y", courseId: "gen-1", at: NOW.toISOString(), outcome: "unchanged", detail: "", costUsd: 0.01 });
    expect((await checkCourse("gen-1", deps)).outcome).toBe("skipped_budget");
    expect((await checkCourse("gen-1", deps)).outcome).toBe("skipped_budget");
    expect(ai).not.toHaveBeenCalled();
    expect(fetcher.calls).toHaveLength(1); // the first run fetched (free compare) but did not call the AI
    expect(store.alerts.filter((a) => a.kind === "budget")).toHaveLength(1);
  });
});
