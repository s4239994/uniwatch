// Test helpers. The fixtures are real pages saved from the three universities' sites;
// tests apply FAKE edits to copies of them to prove each rule. No fake data is published.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { contentHash } from "../content.ts";
import type { EngineDeps } from "../engine.ts";
import { extractFacts, type AiExtractor } from "../extract/index.ts";
import type { FetchResult, PageFetcher } from "../fetcher.ts";
import { MemoryStore } from "../store.ts";
import type { Course } from "../types.ts";

const here = path.dirname(fileURLToPath(import.meta.url));

export const UNIS = [
  {
    key: "rmit",
    name: "RMIT University",
    fixture: "rmit-bp094.html",
    url: "https://www.rmit.edu.au/study-with-us/levels-of-study/undergraduate-study/bachelor-degrees/bachelor-of-computer-science-bp094",
    // Fake edits used by the tests:
    smallEdit: ["This top-ranking Bachelor of Computer Science will provide", "This highly ranked Bachelor of Computer Science gives"],
    feeEdit: ["AU$45,120", "AU$46,920"], // +4%, normal yearly rise
    hugeFeeEdit: ["AU$45,120", "AU$145,120"], // +222%, not believable
  },
  {
    key: "anu",
    name: "Australian National University",
    fixture: "anu-aacom.html",
    url: "https://programsandcourses.anu.edu.au/program/aacom",
    smallEdit: ["This is a unique, interdisciplinary program", "This is a distinctive, interdisciplinary program"],
    feeEdit: ["$57,640.00", "$59,950.00"],
    hugeFeeEdit: ["$57,640.00", "$157,640.00"],
  },
  {
    key: "auckland",
    name: "University of Auckland",
    fixture: "auckland-bsc.html",
    url: "https://www.auckland.ac.nz/en/study/study-options/find-a-study-option/bachelor-of-science-bsc.html",
    smallEdit: ["With so many options to choose from", "With so many study options to pick from"],
    feeEdit: ["NZ$48,426", "NZ$50,365"],
    hugeFeeEdit: ["NZ$48,426 – $60,910", "NZ$148,426 – $160,910"],
  },
] as const;

export type Uni = (typeof UNIS)[number];

export const realPage = (u: Uni) => fs.readFileSync(path.join(here, "fixtures", u.fixture), "utf8");
export const edit = (html: string, [from, to]: readonly [string, string]) => {
  if (!html.includes(from)) throw new Error(`Fixture does not contain "${from}"`);
  return html.split(from).join(to);
};
export const closedBanner = (html: string) =>
  html.replace(/<body([^>]*)>/i, `<body$1><main><p>This program is no longer offered. Applications are closed.</p></main>`);

/** Serves queued responses per URL; repeats the last one when the queue runs out. */
export class FakeFetcher implements PageFetcher {
  queues = new Map<string, FetchResult[]>();
  calls: { url: string; fresh: boolean }[] = [];
  serve(url: string, ...pages: (string | number)[]) {
    this.queues.set(
      url,
      pages.map((p) => (typeof p === "number" ? { ok: false, status: p, html: "", finalUrl: url, error: `HTTP ${p}` } : { ok: true, status: 200, html: p, finalUrl: url })),
    );
  }
  async allowed() {
    return true;
  }
  async fetchPage(url: string, opts: { fresh?: boolean } = {}) {
    this.calls.push({ url, fresh: !!opts.fresh });
    const q = this.queues.get(url);
    if (!q?.length) throw new Error(`No page queued for ${url}`);
    return q.length > 1 ? q.shift()! : q[0];
  }
}

export async function baselineCourse(u: Uni, now: Date, extra: Partial<Course> = {}): Promise<Course> {
  const html = realPage(u);
  const { facts } = await extractFacts(html, u.url, u.url);
  return {
    id: `${u.key}-1`,
    universityId: u.key,
    universityName: u.name,
    url: u.url,
    studyArea: "Information technology",
    level: "Bachelor",
    facts: facts!,
    status: "ok",
    popular: false,
    contentHash: await contentHash(html),
    lastCheckedAt: new Date(+now - 40 * 864e5).toISOString(),
    lastChangedAt: null,
    failCount: 0,
    retryAt: null,
    flagged: false,
    ...extra,
  };
}

export function makeDeps(store: MemoryStore, fetcher: PageFetcher, clock: { now: Date }, ai?: AiExtractor, limit = 20): EngineDeps {
  return { store, fetcher, ai, now: () => clock.now, monthlyLimitUsd: limit, aiReadEstimateUsd: 0.07 };
}
