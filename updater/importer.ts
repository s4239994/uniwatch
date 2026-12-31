// Imports a discovered page as a new course. Same caution as the update rules:
// the page is read twice, and fees, entry scores, subjects and deadlines are
// published only where both reads agree. Pages that are not about one degree,
// or have too few facts to help a student, are rejected.
import { contentHash } from "./content.ts";
import { DEGREE_TITLE } from "./discover.ts";
import { extractFacts, type AiExtractor } from "./extract/index.ts";
import { usefulFacts } from "./extract/jsonld.ts";
import type { PageFetcher } from "./fetcher.ts";
import { diffFacts, isCritical, readsAgree } from "./rules.ts";
import { FACT_FIELDS, type Course, type CourseFacts } from "./types.ts";
import { studyAreaFor } from "../src/lib/areas.ts";

export interface Candidate {
  url: string;
  universityId: string;
  universityName: string;
}

export type ImportResult =
  | { ok: true; course: Course; method: string }
  | { ok: false; reason: string; retry: boolean };

export function levelFor(title: string): string {
  if (/\b(doctor(ate|al)?|phd|dphil|doctorado|doutorado)\b/i.test(title)) return "Doctorate";
  if (/\b(master|msc|mba|llm|meng|m\.?a\.?|mres|mphil|maestr[ií]a|máster)\b/i.test(title)) return "Master";
  if (/\b(diploma|certificate|associate)\b/i.test(title)) return "Diploma";
  return "Bachelor";
}

export function courseId(c: Candidate): string {
  const u = new URL(c.url);
  const slug = (u.pathname.split("/").filter(Boolean).pop() ?? "course").replace(/\.[a-z]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60);
  let h = 0;
  for (const ch of c.url) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `${c.universityId.toLowerCase()}-${slug}-${h.toString(36)}`;
}

export async function importCandidate(c: Candidate, fetcher: PageFetcher, ai: AiExtractor | undefined, now = new Date()): Promise<ImportResult> {
  if (!(await fetcher.allowed(c.url))) return { ok: false, reason: "robots.txt does not allow this page", retry: false };
  const first = await fetcher.fetchPage(c.url);
  if (!first.ok) return { ok: false, reason: first.error ?? `HTTP ${first.status}`, retry: true };
  // Both reads of the official page are fetched first (politely, seconds apart), then
  // read at the same time, so a slow AI read is waited for once instead of twice.
  const again = await fetcher.fetchPage(c.url, { fresh: true });
  const [r1, r2] = await Promise.all([
    extractFacts(first.html, c.url, first.finalUrl, ai),
    again.ok ? extractFacts(again.html, c.url, again.finalUrl, ai) : Promise.resolve(null),
  ]);
  if (r1.closed) return { ok: false, reason: "Page says the course is no longer offered", retry: false };
  if (!r1.facts) return { ok: false, reason: "No course facts could be read", retry: r1.method === "ai" };
  if (r1.isCourse === false) return { ok: false, reason: "Not a page about one degree", retry: false };
  if (r1.isCourse === null && !DEGREE_TITLE.test(r1.facts.title)) return { ok: false, reason: "Not clearly a degree page", retry: false };
  if (!usefulFacts(r1.facts)) return { ok: false, reason: "Too few facts to help a student", retry: false };

  // Keep important facts only where both reads agree.
  const loose = r1.method === "ai";
  const facts: CourseFacts = { title: r1.facts.title };
  const dropped: string[] = [];
  for (const f of FACT_FIELDS) {
    const v = r1.facts[f];
    if (!v || f === "title") continue;
    if (isCritical(f)) {
      const v2 = r2?.facts?.[f];
      const agree = !!v2 && readsAgree(diffFacts({ title: "" }, { title: "", [f]: v }), diffFacts({ title: "" }, { title: "", [f]: v2 }), loose);
      if (!agree) {
        dropped.push(f);
        continue;
      }
    }
    facts[f] = v;
  }
  if (!usefulFacts(facts)) return { ok: false, reason: `The two reads disagreed (${dropped.join(", ")})`, retry: true };

  const at = now.toISOString();
  return {
    ok: true,
    method: r1.method,
    course: {
      id: courseId(c),
      universityId: c.universityId,
      universityName: c.universityName,
      url: c.url,
      studyArea: studyAreaFor(facts.title),
      level: levelFor(facts.title),
      facts,
      status: "ok",
      popular: false,
      contentHash: await contentHash(first.html),
      lastCheckedAt: at,
      lastChangedAt: null,
      failCount: 0,
      retryAt: null,
      flagged: false,
      readBy: r1.method === "none" ? undefined : r1.method,
    },
  };
}
