import { describe, expect, it, vi } from "vitest";
import { contentHash } from "../content.ts";
import { checkCourse } from "../engine.ts";
import { parseOpenCodeOutput } from "../extract/opencode.ts";
import { MemoryStore } from "../store.ts";
import type { Course } from "../types.ts";
import { FakeFetcher, makeDeps } from "./helpers.ts";

const NOW = new Date("2026-10-01T03:00:00Z");
const url = "https://www.example-university.edu/courses/bsc";
const page = (extra: string) => `<html><body><main><h1>BSc</h1><p>${extra}</p></main></body></html>`;

async function course(over: Partial<Course> = {}): Promise<Course> {
  return {
    id: "c", universityId: "x", universityName: "Example University", url, studyArea: "Science & Maths", level: "Bachelor",
    facts: { title: "BSc", feeInternational: "US$30,000 per year (2027)", duration: "3 years full-time" },
    status: "ok", popular: false, contentHash: await contentHash(page("v1")), lastCheckedAt: "2026-09-01T00:00:00Z",
    lastChangedAt: null, failCount: 0, retryAt: null, flagged: false, ...over,
  };
}

describe("OpenCode output parsing", () => {
  it("reads the JSON after the CLI header and flattens lists", () => {
    const out = '\x1b[0m\n> build · deepseek-v4.1-flash-free\n{"title":"Bachelor of Science","intakes":["Semester One – 1 March 2027","Semester Two – 19 July 2027"],"deadlines":[{"intake":"Semester One 2027","deadline":"8 December 2026"}],"feeDomestic":null,"closed":false}';
    const r = parseOpenCodeOutput(out);
    expect(r.facts).toEqual({ title: "Bachelor of Science", intakes: "Semester One – 1 March 2027; Semester Two – 19 July 2027", deadlines: "Semester One 2027 8 December 2026" });
    expect(r.closed).toBe(false);
    expect(r.isCourse).toBeNull();
    expect(parseOpenCodeOutput('{"title":"News","isDegreePage":false}').isCourse).toBe(false);
  });
  it("returns nothing for output without a usable object", () => {
    expect(parseOpenCodeOutput("sorry, I can't").facts).toBeNull();
    expect(parseOpenCodeOutput('{"duration":"3 years"}').facts).toBeNull(); // no title
  });
});

describe("AI reads are compared by meaning, not wording", () => {
  it("the same facts in new words is not a change", async () => {
    const store = new MemoryStore([await course()]);
    const f = new FakeFetcher();
    f.serve(url, page("v2 (an unrelated part of the page changed)"));
    const ai = vi.fn(async () => ({ facts: { title: "BSc", feeInternational: "2027: US$30,000 annually", duration: "3 years, full-time" }, closed: false, costUsd: 0 }));
    const log = await checkCourse("c", makeDeps(store, f, { now: NOW }, ai));
    expect(log.outcome).toBe("cosmetic");
    expect(store.history).toHaveLength(0);
  });
  it("a real fee change worded differently in the two reads is still confirmed", async () => {
    const store = new MemoryStore([await course()]);
    const f = new FakeFetcher();
    f.serve(url, page("v2"));
    const ai = vi
      .fn()
      .mockResolvedValueOnce({ facts: { title: "BSc", feeInternational: "US$31,000 per year (2027)" }, closed: false, costUsd: 0 })
      .mockResolvedValueOnce({ facts: { title: "BSc", feeInternational: "2027 tuition: US$31,000 a year" }, closed: false, costUsd: 0 });
    const log = await checkCourse("c", makeDeps(store, f, { now: NOW }, ai));
    expect(log.outcome).toBe("verified_published");
  });
  it("a fee for a different year is a change even if the amount is the same", async () => {
    const store = new MemoryStore([await course()]);
    const f = new FakeFetcher();
    f.serve(url, page("v2"));
    const ai = vi.fn(async () => ({ facts: { title: "BSc", feeInternational: "US$30,000 per year (2028)" }, closed: false, costUsd: 0 }));
    expect((await checkCourse("c", makeDeps(store, f, { now: NOW }, ai))).outcome).toBe("verified_published");
    expect(store.history[0].newValue).toContain("2028");
  });
});

describe("First read of a new course", () => {
  it("is imported after two matching reads", async () => {
    const store = new MemoryStore([await course({ facts: { title: "(not read yet)" }, contentHash: null, lastCheckedAt: null })]);
    const f = new FakeFetcher();
    f.serve(url, page("v1"));
    const ai = vi.fn(async () => ({ facts: { title: "BSc", feeInternational: "US$30,000 per year (2027)" }, closed: false, costUsd: 0 }));
    const log = await checkCourse("c", makeDeps(store, f, { now: NOW }, ai));
    expect(log.outcome).toBe("verified_published");
    expect((await store.getCourse("c"))!.facts.feeInternational).toContain("30,000");
  });
});

describe("Free mode ($0 monthly limit)", () => {
  it("free checks run, paid reads never start", async () => {
    const store = new MemoryStore([await course()]);
    const f = new FakeFetcher();
    f.serve(url, page("v2"));
    const free = vi.fn(async () => ({ facts: { title: "BSc", feeInternational: "US$30,000 per year (2027)" }, closed: false, costUsd: 0 }));
    const deps = { ...makeDeps(store, f, { now: NOW }, free, 0), aiReadEstimateUsd: 0 };
    expect((await checkCourse("c", deps)).outcome).toBe("cosmetic");
    expect(free).toHaveBeenCalled();

    const paid = vi.fn();
    f.serve(url, page("v3"));
    const paidDeps = { ...makeDeps(store, f, { now: NOW }, paid, 0), aiReadEstimateUsd: 0.066 };
    expect((await checkCourse("c", paidDeps)).outcome).toBe("skipped_budget");
    expect(paid).not.toHaveBeenCalled();
  });
});
