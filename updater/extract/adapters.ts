// Site adapters: exact parsers for universities whose pages we know.
// They need no AI, so a changed page costs nothing to re-read.
import type { HTMLElement } from "node-html-parser";
import { meta, squash } from "../content.ts";
import type { CourseFacts } from "../types.ts";

export interface Adapter {
  id: string;
  hosts: string[];
  extract(root: HTMLElement, text: string): CourseFacts | null;
}

const after = (text: string, label: string | RegExp, len = 200): string | undefined => {
  const re = typeof label === "string" ? new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) : label;
  const m = re.exec(text);
  return m ? text.slice(m.index + m[0].length, m.index + m[0].length + len).trim() : undefined;
};

const firstSentences = (s: string | undefined, n = 2) =>
  s ? (s.match(/[^.!?]+[.!?]+/g) ?? [s]).slice(0, n).join(" ").trim() : undefined;

const unique = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))];


// ---------------- RMIT University ----------------
// Every key fact is in a <meta> tag; prerequisites are in accordion panels.
const rmit: Adapter = {
  id: "rmit",
  hosts: ["www.rmit.edu.au"],
  extract(root, text) {
    // Only program pages carry a product code (e.g. BP094); anything else is not a course.
    const title = meta(root, "product_name");
    if (!title || !meta(root, "product_code")) return null;
    // Domestic prerequisites: the first "Prerequisites" block, up to the next section.
    const prereq = after(text, /Prerequisites (?=Victorian|[A-Z][a-z]+ )/, 1200)?.split(
      /\s(?:Rankings and adjustment factors|Selection tasks|Pathways|English language requirements|Entry requirements)\b/,
    )[0];
    const english = text.match(/IELTS \(Academic\): [^)]*\)/)?.[0];
    const dom = meta(root, "duration_domestic");
    const intl = meta(root, "duration_international");
    return {
      title,
      description: meta(root, "description"),
      duration: dom ?? intl,
      intakes: meta(root, "next_intake_domestic") ?? meta(root, "next_intake_international"),
      location: meta(root, "location_domestic") ?? meta(root, "location_international"),
      studyMode: meta(root, "learning_mode_domestic"),
      entryScore: meta(root, "atar"),
      requiredSubjects: prereq || undefined,
      entryRequirements: english ? `International students: ${english}` : undefined,
      feeDomestic: meta(root, "fees_domestic"),
      feeInternational: meta(root, "fees_international"),
      careers: meta(root, "s_career"),
    };
  },
};

// ---------------- Australian National University ----------------
const anu: Adapter = {
  id: "anu",
  hosts: ["programsandcourses.anu.edu.au"],
  extract(root, text) {
    const title = meta(root, "program-name");
    if (!title) return null;
    const summary = (cls: string, label?: string) => {
      const li = root.querySelectorAll(`.${cls}`).find((el) => !label || squash(el.querySelector("span")?.text ?? "") === label);
      if (!li) return undefined;
      const heading = li.querySelector("span")?.text ?? "";
      return squash(li.text.replace(heading, ""));
    };
    // Prerequisites: paragraphs after the "Prerequisites" heading, up to the next heading.
    let prereq: string | undefined;
    const h = root.querySelectorAll("h2,h3").find((e) => squash(e.text) === "Prerequisites");
    if (h) {
      const parts: string[] = [];
      let sib = h.nextElementSibling;
      while (sib && !/^H[1-3]$/.test(sib.tagName) && parts.length < 8) {
        const t = squash(sib.text);
        if (t) parts.push(t);
        sib = sib.nextElementSibling;
      }
      prereq = parts.join(" ") || undefined;
    }
    const rank = after(text, /SELECTION RANK\s*/, 6)?.match(/^\d{2}(?:\.\d+)?/)?.[0];
    const intlFee = after(text, "Annual indicative fee for international students", 30)?.match(/\$[\d,]+(?:\.\d+)?/)?.[0];
    const descHtml = meta(root, "program-description");
    return {
      title,
      description: firstSentences(descHtml?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")),
      duration: summary("degree-summary__requirements-length"),
      studyMode: summary("degree-summary__code", "Mode of delivery"),
      location: "Canberra",
      entryScore: rank ? `Selection rank ${rank}` : undefined,
      requiredSubjects: prereq,
      feeDomestic: /Commonwealth Supported Place/.test(text) ? "Commonwealth Supported Place (CSP)" : undefined,
      feeInternational: intlFee ? `${intlFee} (annual indicative)` : undefined,
    };
  },
};

// ---------------- University of Auckland ----------------
const auckland: Adapter = {
  id: "auckland",
  hosts: ["www.auckland.ac.nz"],
  extract(root, text) {
    const title = squash(root.querySelector("h1")?.text ?? "") || meta(root, "og:title");
    // Qualification pages have a quick-facts box with a duration; subject and info pages do not.
    if (!title || !root.querySelector("dt.quick-facts__heading")) return null;
    const fact = (label: string) => {
      const dt = root.querySelectorAll("dt.quick-facts__heading").find((e) => squash(e.text) === label);
      if (!dt) return undefined;
      const dds: string[] = [];
      let sib = dt.nextElementSibling;
      while (sib && sib.tagName === "DD") {
        dds.push(squash(sib.text));
        sib = sib.nextElementSibling;
      }
      return dds.join("; ") || undefined;
    };
    const scores = root
      .querySelectorAll(".rank-score__score")
      .map((el) => {
        const q = squash(el.querySelector(".rank-score__name")?.text ?? "");
        const t = squash(el.text);
        const m = t.match(/Qualification\s+(\S+).*Score required\s+(\d+)/);
        return m ? `${m[1]} ${m[2]}` : q || undefined;
      });
    const closing = root.querySelector(".closing-dates");
    const fees = after(text, /\d{4} fees\s+/, 220);
    const dom = fees?.match(/Domestic students\s+(NZ\$[\d,.]+(?:\s*[–-]\s*\$[\d,.]+)?)/)?.[1];
    const intl = fees?.match(/International students\s+(NZ\$[\d,.]+(?:\s*[–-]\s*\$[\d,.]+)?)/)?.[1];
    const year = text.match(/(\d{4}) fees/)?.[1];
    return {
      title,
      description: meta(root, "description"),
      duration: fact("Duration"),
      intakes: fact("Next start date"),
      location: fact("Available locations"),
      entryScore: unique(scores.filter((x) => /^(NCEA|CIE|IB) \d/.test(x ?? ""))).join(", ") || undefined,
      entryRequirements: unique(scores.filter((x) => /^(IELTS|GPA|GPE)\b/.test(x ?? ""))).join(", ") || undefined,
      feeDomestic: dom ? `${dom} (${year} annual)` : undefined,
      feeInternational: intl ? `${intl} (${year} annual)` : undefined,
      deadlines: closing ? squash(closing.text) : undefined,
    };
  },
};

export const ADAPTERS: Adapter[] = [rmit, anu, auckland];

export function adapterFor(url: string): Adapter | undefined {
  const host = new URL(url).host;
  return ADAPTERS.find((a) => a.hosts.includes(host));
}
