// Algorithmic subject selection (section 6 of the framework):
//   x_i ∈ {0,1},  Σ C_i x_i = total CP,  maximise Z = Σ S_i x_i
//   Σ_t y_it = x_i,  Σ_i C_i y_it = load per semester (48 CP standard)
// subject to: compulsory subjects, choice rules, the program's option combinations
// (major / two minors / minor + options / electives), no double counting, and
// sequencing by the official year structure.
import type { PathwayScore } from "./mcda.ts";
import { scoreSubject, type SubjectScore } from "./subjects.ts";
import type { PlanSection, ProgramPlan, RuleBlock, Subject } from "./types.ts";

export type Category = "core" | "choice" | "major" | "minor" | "option" | "elective";

export interface Selected {
  subject: Subject;
  category: Category;
  stream?: string;
  score: SubjectScore;
  year: number;
  semester: number;
}

export interface Combination {
  id: string;
  label: string;
  /** e.g. "Major: Cyber Security" or "Minor: Data Science + Minor: Bioinformatics" */
  streams: string[];
}

export interface Check {
  id: string;
  label: string;
  status: "pass" | "fail" | "verify";
  detail: string;
}

export interface Roadmap {
  combination: Combination;
  z: number;
  selected: Selected[];
  semesters: { semester: number; year: number; cp: number; subjects: Selected[] }[];
  totalCp: number;
  checks: Check[];
  valid: boolean;
}

const ELECTIVE: Subject = { code: "ELECTIVE", title: "University elective (your choice)", cp: 12 };

/** Best subset of `pool` whose credit points add up to exactly `cp` (0/1 knapsack, exact fill). */
export function bestExact(pool: SubjectScore[], cp: number): SubjectScore[] | null {
  // dp[c] = best (score, items) reaching exactly c credit points
  const dp: ({ z: number; items: SubjectScore[] } | null)[] = Array(cp + 1).fill(null);
  dp[0] = { z: 0, items: [] };
  for (const s of pool) {
    for (let c = cp; c >= s.subject.cp; c--) {
      const prev = dp[c - s.subject.cp];
      if (prev && (!dp[c] || prev.z + s.suitability > dp[c]!.z)) dp[c] = { z: prev.z + s.suitability, items: [...prev.items, s] };
    }
  }
  return dp[cp]?.items ?? null;
}

const sumCp = (xs: { subject: Subject }[]) => xs.reduce((n, x) => n + x.subject.cp, 0);

/** Earlier-looking subjects first: bootcamps, foundations, "1" before "2", projects last. */
function stage(title: string): number {
  if (/bootcamp|introduct|foundation|fundamental|essentials|getting started|\b1\b/i.test(title)) return 0;
  if (/project|capstone|case studies|industry|\b2\b|advanced|professional/i.test(title)) return 2;
  return 1;
}

interface Picked {
  /** year = the year of the rule a subject was chosen for (choice blocks). */
  items: { s: SubjectScore; category: Category; stream?: string; year?: number }[];
  z: number;
}

/** Satisfy one major/minor's blocks without reusing subjects already taken. */
function fillStream(section: PlanSection, taken: Set<string>, scored: Map<string, SubjectScore>, category: Category): Picked | null {
  const items: Picked["items"] = [];
  const used = new Set(taken);
  for (const block of section.blocks) {
    if (!block.subjects) continue;
    const pool = block.subjects.filter((s) => !used.has(s.code)).map((s) => scored.get(s.code)!);
    const best = bestExact(pool, block.cp);
    if (!best) return null;
    best.forEach((b) => used.add(b.subject.code));
    items.push(...best.map((s) => ({ s, category, stream: section.name })));
  }
  return { items, z: items.reduce((n, x) => n + x.s.suitability, 0) };
}

export function planRoadmaps(plan: ProgramPlan, pathwayScores: PathwayScore[], codingPreference: number, limit = 3): Roadmap[] {
  const all = new Map<string, Subject>();
  for (const sec of plan.sections) for (const b of sec.blocks) for (const s of b.subjects ?? []) if (!all.has(s.code)) all.set(s.code, s);
  const scored = new Map([...all.values()].map((s) => [s.code, scoreSubject(s, pathwayScores, codingPreference)]));
  scored.set(ELECTIVE.code, { subject: ELECTIVE, suitability: 4, coding: 5, pathways: [] });

  // 1. Compulsory subjects and choice blocks, year by year.
  const fixed: Picked["items"] = [];
  const comboCpByYear = new Map<number, number>();
  const years = plan.sections.filter((s) => s.kind === "year");
  for (const y of years) {
    for (const block of y.blocks) {
      if (!block.subjects) {
        comboCpByYear.set(y.year!, (comboCpByYear.get(y.year!) ?? 0) + block.cp);
        continue;
      }
      const total = block.subjects.reduce((n, s) => n + s.cp, 0);
      if (total <= block.cp) fixed.push(...block.subjects.map((s) => ({ s: scored.get(s.code)!, category: "core" as Category, stream: y.name })));
    }
  }
  const coreCodes = new Set(fixed.map((f) => f.s.subject.code));
  const choiceBlocks: { year: number; block: RuleBlock }[] = years.flatMap((y) => y.blocks.filter((b) => b.subjects && b.subjects.reduce((n, s) => n + s.cp, 0) > b.cp).map((block) => ({ year: y.year!, block })));
  const comboTotal = [...comboCpByYear.values()].reduce((a, b) => a + b, 0);

  // 2. Option combinations (the program's "Selected Combination" rules).
  const majors = plan.sections.filter((s) => s.kind === "major");
  const minors = plan.sections.filter((s) => s.kind === "minor");
  const optionPool = [...new Set([...majors, ...minors.filter((m) => m.group !== "cross")].flatMap((s) => s.blocks.flatMap((b) => b.subjects ?? [])).map((s) => s.code))];
  const candidates: { combo: Combination; picked: Picked }[] = [];
  const consider = (combo: Combination, parts: (Picked | null)[]) => {
    if (parts.some((p) => !p)) return;
    const items = parts.flatMap((p) => p!.items);
    const codes = items.map((i) => i.s.subject.code).filter((c) => c !== "ELECTIVE");
    if (new Set(codes).size !== codes.length) return; // no double counting
    if (sumCp(items.map((i) => i.s)) !== comboTotal) return;
    candidates.push({ combo, picked: { items, z: items.reduce((n, x) => n + x.s.suitability, 0) } });
  };
  const options = (taken: Set<string>, cp: number): Picked | null => {
    const pool = optionPool.filter((c) => !taken.has(c)).map((c) => scored.get(c)!);
    const best = bestExact(pool, cp);
    return best ? { items: best.map((s) => ({ s, category: "option" as Category, stream: "Option courses" })), z: best.reduce((n, x) => n + x.suitability, 0) } : null;
  };
  const electives = (cp: number): Picked => {
    const items = Array.from({ length: Math.round(cp / 12) }, () => ({ s: scored.get("ELECTIVE")!, category: "elective" as Category, stream: "University electives" }));
    return { items, z: items.length * 4 };
  };
  if (comboTotal > 0) {
    for (const m of majors) {
      consider({ id: `major:${m.name}`, label: `Major: ${m.name}`, streams: [`Major: ${m.name}`] }, [fillStream(m, coreCodes, scored, "major")]);
    }
    for (const a of minors.filter((m) => m.group !== "cross")) {
      const pa = fillStream(a, coreCodes, scored, "minor");
      if (!pa) continue;
      const takenA = new Set([...coreCodes, ...pa.items.map((i) => i.s.subject.code)]);
      for (const b of minors) {
        if (b === a || (b.group !== "cross" && b.name < a.name)) continue;
        consider({ id: `minors:${a.name}|${b.name}`, label: `Minors: ${a.name} + ${b.name}`, streams: [`Minor: ${a.name}`, `Minor: ${b.name}`] }, [pa, fillStream(b, takenA, scored, "minor")]);
      }
      const rest = comboTotal - sumCp(pa.items.map((i) => i.s));
      if (rest > 0) {
        consider({ id: `minor+options:${a.name}`, label: `Minor: ${a.name} + option courses`, streams: [`Minor: ${a.name}`, "Option courses"] }, [pa, options(takenA, rest)]);
        consider({ id: `minor+electives:${a.name}`, label: `Minor: ${a.name} + university electives`, streams: [`Minor: ${a.name}`, "University electives"] }, [pa, electives(rest)]);
      }
    }
    if (!candidates.length) consider({ id: "options", label: "Option courses", streams: ["Option courses"] }, [options(coreCodes, comboTotal)]);
  } else {
    consider({ id: "set", label: "Set program", streams: [] }, [{ items: [], z: 0 }]);
  }

  // 3. Each candidate: choose the best subjects for the choice blocks (not already used), then schedule and validate.
  const roadmaps = candidates.map(({ combo, picked }) => {
    const used = new Set([...coreCodes, ...picked.items.map((i) => i.s.subject.code)]);
    const chosen: Picked["items"] = [];
    let choiceOk = true;
    for (const { block, year } of choiceBlocks) {
      const best = bestExact(block.subjects!.filter((s) => !used.has(s.code)).map((s) => scored.get(s.code)!), block.cp);
      if (!best) {
        choiceOk = false;
        continue;
      }
      best.forEach((b) => used.add(b.subject.code));
      chosen.push(...best.map((s) => ({ s, category: "choice" as Category, stream: "Choice", year })));
    }
    return schedule(plan, combo, fixed, chosen, picked, comboCpByYear, choiceBlocks, choiceOk);
  });
  return roadmaps.sort((a, b) => Number(b.valid) - Number(a.valid) || b.z - a.z).filter((r, i, arr) => arr.findIndex((x) => x.combination.label === r.combination.label) === i).slice(0, limit);
}

function schedule(
  plan: ProgramPlan,
  combination: Combination,
  fixed: Picked["items"],
  chosen: Picked["items"],
  picked: Picked,
  comboCpByYear: Map<number, number>,
  choiceBlocks: { year: number; block: RuleBlock }[],
  choiceOk: boolean,
): Roadmap {
  const semestersCount = plan.years * 2;
  const load = plan.totalCp / semestersCount;
  const yearOf = new Map<string, number>();
  for (const sec of plan.sections.filter((s) => s.kind === "year")) for (const b of sec.blocks) for (const s of b.subjects ?? []) if (!yearOf.has(s.code)) yearOf.set(s.code, sec.year!);
  for (const c of choiceBlocks) for (const s of c.block.subjects!) yearOf.set(s.code, c.year);

  // Option subjects go into the years that have combination slots, foundations first.
  const combo = [...picked.items].sort((a, b) => stage(a.s.subject.title) - stage(b.s.subject.title) || b.s.suitability - a.s.suitability);
  const comboYear: number[] = [];
  const slots = [...comboCpByYear.entries()].sort((a, b) => a[0] - b[0]);
  let si = 0;
  let left = slots[0]?.[1] ?? 0;
  for (const item of combo) {
    while (si < slots.length && left < item.s.subject.cp) left = slots[++si]?.[1] ?? 0;
    comboYear.push(slots[Math.min(si, slots.length - 1)]?.[0] ?? plan.years);
    left -= item.s.subject.cp;
  }

  const items = [
    ...fixed.map((f) => ({ ...f, year: yearOf.get(f.s.subject.code) ?? 1 })),
    ...chosen.map((f) => ({ ...f, year: f.year ?? yearOf.get(f.s.subject.code) ?? plan.years })),
    ...combo.map((f, i) => ({ ...f, year: comboYear[i] })),
  ];

  // Within a year: listed order for compulsory subjects, then by stage; first fit into its two semesters.
  const semesters = Array.from({ length: semestersCount }, (_, i) => ({ semester: i + 1, year: Math.floor(i / 2) + 1, cp: 0, subjects: [] as Selected[] }));
  for (let y = 1; y <= plan.years; y++) {
    const inYear = items.filter((i) => i.year === y);
    const ordered = [...inYear.filter((i) => i.category === "core"), ...inYear.filter((i) => i.category !== "core").sort((a, b) => stage(a.s.subject.title) - stage(b.s.subject.title))];
    for (const it of ordered) {
      const a = semesters[(y - 1) * 2];
      const b = semesters[(y - 1) * 2 + 1];
      const target = a.cp + it.s.subject.cp <= load ? a : b.cp + it.s.subject.cp <= load ? b : a.cp <= b.cp ? a : b;
      const sel: Selected = { subject: it.s.subject, category: it.category, stream: it.stream, score: it.s, year: y, semester: target.semester };
      target.subjects.push(sel);
      target.cp += it.s.subject.cp;
    }
  }
  const selected = semesters.flatMap((s) => s.subjects);
  const totalCp = selected.reduce((n, s) => n + s.subject.cp, 0);
  const codes = selected.map((s) => s.subject.code).filter((c) => c !== "ELECTIVE");
  const checks: Check[] = [
    { id: "total", label: `Total credit points = ${plan.totalCp}`, status: totalCp === plan.totalCp ? "pass" : "fail", detail: `${totalCp} CP selected` },
    { id: "load", label: `Every semester = ${load} CP`, status: semesters.every((s) => s.cp === load) ? "pass" : "fail", detail: semesters.map((s) => `S${s.semester}: ${s.cp}`).join(" · ") },
    { id: "core", label: "All compulsory subjects included (programming included, whatever your coding preference)", status: fixed.every((f) => codes.includes(f.s.subject.code)) ? "pass" : "fail", detail: `${fixed.length} compulsory subjects` },
    { id: "choice", label: "Choice rules satisfied", status: choiceOk ? "pass" : "fail", detail: choiceBlocks.map((c) => c.block.text).join(" ") || "No choice blocks" },
    { id: "combination", label: "Option combination satisfied", status: sumCp(picked.items.map((i) => i.s)) === [...comboCpByYear.values()].reduce((a, b) => a + b, 0) ? "pass" : "fail", detail: combination.label },
    { id: "double", label: "No subject counted twice", status: new Set(codes).size === codes.length ? "pass" : "fail", detail: `${codes.length} distinct subjects` },
    { id: "prereq", label: "Prerequisites", status: "verify", detail: "Ordered by the official year structure. Check enforced prerequisites in the university handbook before enrolling." },
    { id: "offer", label: "Semester availability", status: "verify", detail: "Offerings change each year. Confirm each subject runs in its semester." },
    { id: "adviser", label: "Student and academic adviser approval", status: "verify", detail: "Take this roadmap to your program adviser." },
  ];
  return {
    combination,
    z: Math.round((picked.z + chosen.reduce((n, c) => n + c.s.suitability, 0)) * 100) / 100,
    selected,
    semesters,
    totalCp,
    checks,
    valid: checks.every((c) => c.status !== "fail"),
  };
}
