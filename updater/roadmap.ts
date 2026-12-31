// Student roadmaps: built from a course's facts, saved with a snapshot, and
// compared with the current facts when the student comes back.
import { CRITICAL_FIELDS, FIELD_LABELS, type Course, type CourseFacts, type FactField } from "./types.ts";

export interface RoadmapStep {
  id: string;
  label: string;
  detail: string;
}

export interface SavedRoadmap {
  courseId: string;
  savedAt: string;
  snapshot: CourseFacts;
  status: Course["status"];
  steps: RoadmapStep[];
}

export interface RoadmapChange {
  field: FactField | "status";
  label: string;
  before: string;
  after: string;
}

export function buildRoadmap(c: Course): RoadmapStep[] {
  const f = c.facts;
  const steps: RoadmapStep[] = [];
  if (f.requiredSubjects) steps.push({ id: "subjects", label: "Take the required subjects", detail: f.requiredSubjects });
  if (f.entryScore) steps.push({ id: "score", label: "Aim for the entry score", detail: f.entryScore });
  if (f.entryRequirements) steps.push({ id: "reqs", label: "Meet the entry requirements", detail: f.entryRequirements });
  if (f.deadlines) steps.push({ id: "deadline", label: "Apply before the deadline", detail: f.deadlines });
  else steps.push({ id: "deadline", label: "Find the application deadline", detail: "Not listed on the course page; check the university's how-to-apply page." });
  const fee = [f.feeDomestic && `Domestic: ${f.feeDomestic}`, f.feeInternational && `International: ${f.feeInternational}`].filter(Boolean).join(" · ");
  if (fee) steps.push({ id: "fees", label: "Plan for the fees", detail: fee });
  if (f.intakes) steps.push({ id: "start", label: "Pick your start date", detail: f.intakes });
  return steps;
}

export function saveRoadmap(c: Course, now = new Date()): SavedRoadmap {
  return { courseId: c.id, savedAt: now.toISOString(), snapshot: { ...c.facts }, status: c.status, steps: buildRoadmap(c) };
}

/** What changed since the roadmap was saved (only the facts a roadmap depends on, plus status). */
export function roadmapChanges(saved: SavedRoadmap, current: Course): RoadmapChange[] {
  const out: RoadmapChange[] = [];
  for (const field of CRITICAL_FIELDS) {
    const before = saved.snapshot[field] ?? "";
    const after = current.facts[field] ?? "";
    if (before.trim() !== after.trim()) out.push({ field, label: FIELD_LABELS[field], before: before || "—", after: after || "—" });
  }
  if (saved.status !== current.status && (current.status === "closed" || current.status === "pending_review"))
    out.push({ field: "status", label: "Status", before: saved.status, after: current.status });
  return out;
}
