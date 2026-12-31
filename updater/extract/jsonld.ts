// Structured course data that many universities embed for search engines
// (schema.org Course / EducationalOccupationalProgram in JSON-LD). Free, instant
// and exact, so it is tried before any AI.
import type { HTMLElement } from "node-html-parser";
import { squash } from "../content.ts";
import type { CourseFacts } from "../types.ts";

const TYPES = /^(Course|EducationalOccupationalProgram|CollegeOrUniversityProgram|WorkBasedProgram)$/;

function flat(v: unknown): string | undefined {
  if (v == null || v === "") return undefined;
  if (typeof v === "string") return squash(v.replace(/<[^>]+>/g, " ")) || undefined;
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return v.map(flat).filter(Boolean).join("; ") || undefined;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return flat(o.name ?? o.text ?? o.description ?? o["@value"]);
  }
  return undefined;
}

function isoDuration(s: string | undefined): string | undefined {
  const m = s?.match(/^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?/);
  if (!m || !m.slice(1).some(Boolean)) return s;
  const [, y, mo, w] = m;
  return [y && `${y} year${y === "1" ? "" : "s"}`, mo && `${mo} months`, w && `${w} weeks`].filter(Boolean).join(" ") || s;
}

function price(offers: unknown): string | undefined {
  const list = Array.isArray(offers) ? offers : offers ? [offers] : [];
  const parts = list
    .map((o) => o as Record<string, unknown>)
    .map((o) => {
      const p = o.price ?? (o.priceSpecification as Record<string, unknown> | undefined)?.price;
      if (p == null) return undefined;
      const cur = (o.priceCurrency ?? (o.priceSpecification as Record<string, unknown> | undefined)?.priceCurrency ?? "") as string;
      const cat = flat(o.category ?? o.name);
      return `${cur ? cur + " " : ""}${Number(p).toLocaleString("en")}${cat ? ` (${cat})` : ""}`;
    })
    .filter(Boolean);
  return parts.join("; ") || undefined;
}

export function extractJsonLd(root: HTMLElement): CourseFacts | null {
  const nodes: Record<string, unknown>[] = [];
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(s.text);
      const stack = Array.isArray(data) ? [...data] : [data];
      while (stack.length) {
        const n = stack.pop() as Record<string, unknown>;
        if (!n || typeof n !== "object") continue;
        if (Array.isArray(n["@graph"])) stack.push(...(n["@graph"] as unknown[]));
        const t = n["@type"];
        if ((Array.isArray(t) ? t : [t]).some((x) => typeof x === "string" && TYPES.test(x))) nodes.push(n);
      }
    } catch {
      /* invalid JSON-LD on the page: ignore */
    }
  }
  const n = nodes[0];
  if (!n) return null;
  const title = flat(n.name);
  if (!title) return null;
  const instance = (Array.isArray(n.hasCourseInstance) ? n.hasCourseInstance[0] : n.hasCourseInstance) as Record<string, unknown> | undefined;
  const facts: CourseFacts = {
    title,
    description: flat(n.description)?.slice(0, 400),
    duration: isoDuration(flat(n.timeToComplete ?? instance?.courseWorkload)),
    studyMode: flat(n.educationalProgramMode ?? instance?.courseMode),
    location: flat((instance?.location as Record<string, unknown> | undefined)?.name ?? instance?.location),
    requiredSubjects: flat(n.coursePrerequisites ?? n.programPrerequisites),
    feeInternational: price(n.offers),
    deadlines: flat(n.applicationDeadline),
    intakes: flat(n.startDate ?? instance?.startDate),
    careers: flat(n.occupationalCategory ?? n.occupationalCredentialAwarded),
  };
  for (const k of Object.keys(facts) as (keyof CourseFacts)[]) if (!facts[k]) delete facts[k];
  return facts;
}

/** Enough for a student to act on: at least two facts besides the name and description. */
export function usefulFacts(f: CourseFacts | null): boolean {
  if (!f) return false;
  return Object.keys(f).filter((k) => k !== "title" && k !== "description").length >= 2;
}
