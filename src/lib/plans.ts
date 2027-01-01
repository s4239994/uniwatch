// Study plans extracted from official program pages (public/data/plans).
import type { ProgramPlan } from "../../updater/curriculum/types.ts";

export type PlanSummary = Omit<ProgramPlan, "sections" | "rulesText"> & { programUrl?: string };

const BASE = import.meta.env.BASE_URL;
let index: Promise<PlanSummary[]> | null = null;

export function loadPlanIndex(): Promise<PlanSummary[]> {
  index ??= fetch(`${BASE}data/plans/index.json`)
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
  return index;
}

export async function loadPlan(planCode: string): Promise<ProgramPlan | null> {
  const r = await fetch(`${BASE}data/plans/rmit/${planCode}.json`);
  return r.ok ? r.json() : null;
}

/** The plan for a course page, matched by its official program URL. */
export async function planForCourseUrl(url: string): Promise<PlanSummary | null> {
  const clean = (u: string) => u.replace(/\/$/, "").toLowerCase();
  return (await loadPlanIndex()).find((p) => p.programUrl && clean(p.programUrl) === clean(url)) ?? null;
}

export const DEFAULT_PLAN = "BP094P23AUSCY";
