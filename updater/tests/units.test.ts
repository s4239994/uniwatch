import { describe, expect, it } from "vitest";
import { isAllowed, parseRobots } from "../fetcher.ts";
import { roadmapChanges, saveRoadmap } from "../roadmap.ts";
import { isReasonable, moneyAmounts, parseDates } from "../rules.ts";
import { dueCourses, isDue, isStale } from "../schedule.ts";
import type { Course } from "../types.ts";

const NOW = new Date("2026-10-01T00:00:00Z");
const daysAgo = (n: number) => new Date(+NOW - n * 864e5).toISOString();
const course = (over: Partial<Course>): Course => ({
  id: "c",
  universityId: "u",
  universityName: "U",
  url: "https://u.example/c",
  studyArea: "IT",
  level: "Bachelor",
  facts: { title: "C", feeDomestic: "A$10,000", entryScore: "ATAR 80" },
  status: "ok",
  popular: false,
  contentHash: "x",
  lastCheckedAt: daysAgo(1),
  lastChangedAt: null,
  failCount: 0,
  retryAt: null,
  flagged: false,
  ...over,
});

describe("schedule", () => {
  it("popular courses weekly, other courses monthly", () => {
    expect(isDue(course({ popular: true, lastCheckedAt: daysAgo(6) }), NOW)).toBe(false);
    expect(isDue(course({ popular: true, lastCheckedAt: daysAgo(7) }), NOW)).toBe(true);
    expect(isDue(course({ lastCheckedAt: daysAgo(29) }), NOW)).toBe(false);
    expect(isDue(course({ lastCheckedAt: daysAgo(30) }), NOW)).toBe(true);
  });
  it("retries override the schedule; closed courses are not checked", () => {
    expect(isDue(course({ retryAt: daysAgo(0) }), NOW)).toBe(true);
    expect(isDue(course({ status: "closed", lastCheckedAt: daysAgo(90) }), NOW)).toBe(false);
  });
  it("a course opened by a student and not checked in 30 days is rechecked first", () => {
    const stale = course({ id: "stale", lastCheckedAt: daysAgo(31) });
    const popular = course({ id: "pop", popular: true, lastCheckedAt: daysAgo(8) });
    const retry = course({ id: "retry", retryAt: daysAgo(0) });
    expect(isStale(stale, NOW)).toBe(true);
    expect(dueCourses([popular, stale, retry], NOW, new Set(["stale"])).map((c) => c.id)).toEqual(["retry", "stale", "pop"]);
  });
});

describe("reasonable-change limits", () => {
  const ch = (field: Course["facts"] extends infer F ? keyof F : never, oldValue: string, newValue: string) =>
    isReasonable({ field: field as never, oldValue, newValue }, NOW);
  it("fees", () => {
    expect(moneyAmounts("AU$45,120 (2027 annual)")).toEqual([45120]);
    expect(ch("feeDomestic", "A$10,000", "A$10,500").ok).toBe(true);
    expect(ch("feeDomestic", "A$10,000", "A$20,000").ok).toBe(false);
    expect(ch("feeDomestic", "Commonwealth Supported Places", "A$9,000").ok).toBe(false);
  });
  it("entry scores", () => {
    expect(ch("entryScore", "ATAR 75.10", "ATAR 77.35").ok).toBe(true);
    expect(ch("entryScore", "ATAR 75.10", "ATAR 95.00").ok).toBe(false);
  });
  it("deadlines", () => {
    expect(parseDates("Semester One 2027 8 December 2026").length).toBe(1);
    expect(ch("deadlines", "Closes 8 December 2026", "Closes 15 December 2026").ok).toBe(true);
    expect(ch("deadlines", "Closes 8 December 2026", "Closes 8 December 2025").ok).toBe(false);
    expect(ch("deadlines", "Closes 8 December 2026", "Closes 8 December 2027").ok).toBe(false);
  });
  it("requirement text", () => {
    expect(ch("requiredSubjects", "VCE Maths Methods score 20", "VCE Maths Methods score 25").ok).toBe(true);
    expect(ch("requiredSubjects", "VCE Maths Methods score 20", "Portfolio and interview").ok).toBe(false);
  });
});

describe("robots.txt", () => {
  const rules = parseRobots(`User-agent: *\nDisallow: /search?*\nDisallow: /archived/programs/\nAllow: /archived/programs/ok\nCrawl-delay: 10`);
  it("obeys Allow/Disallow and Crawl-delay", () => {
    expect(isAllowed(rules, "/study/bp094")).toBe(true);
    expect(isAllowed(rules, "/search?q=x")).toBe(false);
    expect(isAllowed(rules, "/archived/programs/x")).toBe(false);
    expect(isAllowed(rules, "/archived/programs/ok")).toBe(true);
    expect(rules.delayMs).toBe(10_000);
  });
  it("never goes faster than one request per 5 seconds per site", () => {
    expect(parseRobots("User-agent: *\nCrawl-delay: 1").delayMs).toBe(5_000);
  });
});

describe("student roadmaps", () => {
  it("shows what changed since the roadmap was saved", () => {
    const c = course({});
    const saved = saveRoadmap(c, NOW);
    expect(roadmapChanges(saved, c)).toEqual([]);
    const changed = course({ facts: { ...c.facts, feeDomestic: "A$10,400" }, status: "pending_review" });
    const diff = roadmapChanges(saved, changed);
    expect(diff.map((d) => d.field)).toEqual(["feeDomestic", "status"]);
    expect(diff[0]).toMatchObject({ before: "A$10,000", after: "A$10,400" });
  });
});

describe("money in any currency", () => {
  it("reads amounts from many formats", () => {
    const cases: [string, number[]][] = [
      ["AU$45,120 (2027 annual)", [45120]],
      ["NZ$8,072.40 – $10,766.40", [8072.4, 10766.4]],
      ["£24,000 (2027)", [24000]],
      ["€ 1.500,00 per semester", [1500]],
      ["EUR 12 500 per year", [12500]],
      ["₹ 2,50,000", [250000]],
      ["R$ 3.200 por mês", [3200]],
      ["18,000 € par an", [18000]],
      ["Commonwealth Supported Places", []],
    ];
    for (const [s, want] of cases) expect(moneyAmounts(s)).toEqual(want);
  });
});
