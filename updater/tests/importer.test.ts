import { describe, expect, it, vi } from "vitest";
import { looksLikeDegreePage } from "../discover.ts";
import { courseId, importCandidate, levelFor } from "../importer.ts";
import { FakeFetcher, realPage, UNIS } from "./helpers.ts";

const cand = { url: "https://www.example.ac.uk/study/undergraduate/bsc-physics", universityId: "Q1", universityName: "Example University" };
const html = "<html><body><main><h1>BSc Physics</h1></main></body></html>";

describe("discovery heuristics", () => {
  it("accepts degree pages and rejects news, lists and modules", () => {
    expect(looksLikeDegreePage("https://www.uni.edu/study/undergraduate/bachelor-of-science")).toBe(true);
    expect(looksLikeDegreePage("https://www.uni.edu/courses/msc-data-science/")).toBe(true);
    expect(looksLikeDegreePage("https://www.uni.edu/news/2026/new-bachelor-launched")).toBe(false);
    expect(looksLikeDegreePage("https://www.uni.edu/study/comparison/bachelor")).toBe(false);
    expect(looksLikeDegreePage("https://www.uni.edu/courses/module-physics-101")).toBe(false);
  });
  it("levels and ids", () => {
    expect(levelFor("Master of Data Science")).toBe("Master");
    expect(levelFor("Bachelor of Arts")).toBe("Bachelor");
    expect(levelFor("Postgraduate Doctorate")).toBe("Doctorate");
    expect(courseId(cand)).toMatch(/^q1-bsc-physics-[a-z0-9]+$/);
  });
});

describe("importing a discovered page", () => {
  it("imports a real adapter page without any AI", async () => {
    const u = UNIS[0];
    const f = new FakeFetcher();
    f.serve(u.url, realPage(u));
    const ai = vi.fn();
    const r = await importCandidate({ url: u.url, universityId: "Q1057890", universityName: u.name }, f, ai);
    expect(r.ok).toBe(true);
    expect(ai).not.toHaveBeenCalled();
    if (r.ok) expect(r.course.facts.feeInternational).toContain("45,120");
  });
  it("rejects pages the reader says are not about one degree", async () => {
    const f = new FakeFetcher();
    f.serve(cand.url, html);
    const ai = vi.fn(async () => ({ facts: { title: "Study with us", duration: "3 years", intakes: "Feb" }, closed: false, costUsd: 0, isCourse: false }));
    const r = await importCandidate(cand, f, ai);
    expect(r).toMatchObject({ ok: false, reason: "Not a page about one degree" });
  });
  it("publishes important facts only where both reads agree", async () => {
    const f = new FakeFetcher();
    f.serve(cand.url, html);
    const ai = vi
      .fn()
      .mockResolvedValueOnce({ facts: { title: "BSc Physics", duration: "3 years", feeInternational: "£24,000 (2027)", entryScore: "AAA" }, closed: false, costUsd: 0, isCourse: true })
      .mockResolvedValueOnce({ facts: { title: "BSc Physics", duration: "3 years", feeInternational: "£24,000 for 2027", entryScore: "A*AA" }, closed: false, costUsd: 0, isCourse: true });
    const r = await importCandidate(cand, f, ai);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.course.facts.feeInternational).toBe("£24,000 (2027)");
      expect(r.course.facts.entryScore).toBeUndefined(); // reads disagreed: not shown
      expect(r.course.level).toBe("Bachelor");
    }
  });
  it("rejects pages with too few facts", async () => {
    const f = new FakeFetcher();
    f.serve(cand.url, html);
    const ai = vi.fn(async () => ({ facts: { title: "BSc Physics", description: "Great course" }, closed: false, costUsd: 0, isCourse: true }));
    expect(await importCandidate(cand, f, ai)).toMatchObject({ ok: false, reason: "Too few facts to help a student" });
  });
});
