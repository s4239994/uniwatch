// Parser for RMIT program plan pages (e.g. .../bachelor-of-computer-science-bp094/bp094p23auscy).
// Every RMIT plan page uses the same template: accordion sections ("Year One of Program",
// "Major: ...", "Minor: ...") holding rule sentences followed by subject tables.
import type { HTMLElement } from "node-html-parser";
import { meta, parseHtml, squash } from "../content.ts";
import type { PlanSection, ProgramPlan, RuleBlock, Subject } from "./types.ts";

// "Year One of Program", "Year 2 of Program" or "Stage A of Program" (some postgraduate plans).
const YEAR_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 };
const yearNumber = (w: string) => YEAR_WORDS[w.toLowerCase()] ?? (Number(w) || 1);

function subjectsFrom(table: HTMLElement, base: string): Subject[] {
  const out: Subject[] = [];
  for (const tr of table.querySelectorAll(":scope > tbody > tr.courseLine, :scope > tr.courseLine")) {
    const tds = tr.querySelectorAll(":scope > td");
    if (tds.length < 3) continue;
    const a = tds[0].querySelector("a");
    const title = squash(tds[0].text);
    const cp = Number(squash(tds[1].text));
    // Some subjects list several codes (one per campus) in a nested table: prefer City Campus.
    let code = squash(tds[2].text);
    let campus = squash(tds[3]?.text ?? "");
    const nested = tds[2].querySelector("table") ?? tr.querySelector("td table");
    if (nested) {
      const rows = nested.querySelectorAll("tr").map((r) => r.querySelectorAll("td").map((d) => squash(d.text))).filter((r) => r.length >= 2 && /^[A-Z]{4}\d{4}$/.test(r[0]));
      const city = rows.find((r) => /City/i.test(r[1])) ?? rows[0];
      if (city) [code, campus] = [city[0], city[1]];
    }
    if (!/^[A-Z]{4}\d{4}$/.test(code) || !cp) continue;
    out.push({ code, title, cp, campus: campus || undefined, url: a ? new URL(a.getAttribute("href")!, base).toString() : undefined });
  }
  return out;
}

export function parseRmitPlan(html: string, url: string, info: { universityId: string; programCode?: string; title?: string }): ProgramPlan | null {
  const root = parseHtml(html);
  root.querySelectorAll("script,style,noscript").forEach((n) => n.remove());
  const text = squash(root.text);
  const sections: PlanSection[] = [];
  const crossAt = html.search(/Cross-disciplinary Minors/i);

  for (const header of root.querySelectorAll("h2.accordion-header")) {
    const name = squash(header.text);
    const item = header.parentNode;
    if (!item) continue;
    const body = item.querySelector(".accordion-collapse") ?? header.nextElementSibling;
    if (!body) continue;
    const yearMatch = name.match(/^(?:Year|Stage) (\w+)(?: of Program)?\b/i);
    const kind = yearMatch ? "year" : /^Major:/i.test(name) ? "major" : /^Minor:/i.test(name) ? "minor" : "other";
    if (kind === "other") continue;

    // Walk the body in order: each rule sentence applies to the table (or combination note) after it.
    const blocks: RuleBlock[] = [];
    let pending: { cp: number; text: string } | null = null;
    const rule = (t: string) => {
      const m = t.match(/Complete (\d+) credit points from (the following|your Selected Combination)/i);
      if (!m) return;
      if (/Selected Combination/i.test(m[2])) blocks.push({ cp: Number(m[1]), subjects: null, text: t });
      else pending = { cp: Number(m[1]), text: t };
    };
    const walk = (el: HTMLElement) => {
      for (const child of el.childNodes as HTMLElement[]) {
        // Rule sentences are sometimes bare text nodes, sometimes inside <p>.
        if (!child.tagName) {
          const t = squash(child.text ?? "");
          if (t) rule(t);
          continue;
        }
        if (child.tagName === "TABLE" && !child.closest("td")) {
          if (pending) {
            blocks.push({ cp: pending.cp, subjects: subjectsFrom(child, url), text: pending.text });
            pending = null;
          }
          continue;
        }
        if (child.tagName === "P" || child.tagName === "LI" || child.tagName === "SPAN") {
          rule(squash(child.text));
          continue;
        }
        walk(child);
      }
    };
    walk(body);
    if (!blocks.length) continue;
    const position = html.indexOf(name.replace(/&/g, "&amp;"));
    sections.push({
      name: name.replace(/^(Major|Minor):\s*/i, ""),
      kind,
      year: yearMatch ? yearNumber(yearMatch[1]) : undefined,
      group: kind === "minor" ? (crossAt > 0 && position > crossAt ? "cross" : "discipline") : undefined,
      blocks,
    });
  }
  const years = sections.filter((s) => s.kind === "year");
  if (!years.length) return null;
  // The year sections add up to the program total; the stated "total of N credit points" is the fallback.
  const totalCp = years.flatMap((s) => s.blocks).reduce((n, b) => n + b.cp, 0) || Number(text.match(/total of (\d{2,3}) credit points/i)?.[1]) || 0;
  const planCode = url.split("/").filter(Boolean).pop()!.toUpperCase();
  const rulesStart = text.search(/(?:To graduate|Program structure|you must complete)/i);
  const rulesEnd = text.search(/Year One of Program/i);
  return {
    university: "RMIT University",
    universityId: info.universityId,
    programCode: info.programCode ?? planCode.slice(0, 5),
    planCode,
    title: info.title ?? meta(root, "title") ?? squash(root.querySelector("h1")?.text ?? planCode),
    url,
    retrievedAt: new Date().toISOString(),
    intake: text.match(/(20\d\d) intake/i)?.[1] ?? String(new Date().getUTCFullYear() + 1),
    totalCp,
    years: Math.max(...years.map((s) => s.year ?? 1)),
    sections,
    rulesText: rulesStart >= 0 && rulesEnd > rulesStart ? text.slice(rulesStart, Math.min(rulesEnd, rulesStart + 2500)) : "",
    handbookUrl: "https://handbook.rmit.edu.au/",
  };
}
