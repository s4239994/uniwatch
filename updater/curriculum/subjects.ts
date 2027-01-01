// Subject-level assessment (D05 coding intensity, D08 specialisation mapping).
// Both are estimated from the official subject title and flagged as estimates in the app:
// the framework requires academic validation before any enrolment decision.
import { codingFit, type PathwayScore } from "./mcda.ts";
import { PATHWAYS } from "./pathways.ts";
import type { Subject } from "./types.ts";

const HIGH = /programming|bootcamp|development|developing|algorithm|software engineering|full stack|iphone|ios app|mobile app|robot|games studio|deep learning|machine learning|compiler|data structures|advanced programming|web development|application development|blockchain applications/i;
const LOW = /governance|innovation|economy|legal|law|ethic|biology|biochem|genetic|cell|health|business|entrepreneur|future of work|fluency|professional|case studies|statistic|bayesian|multivariate|categorical|linear models|forecasting|design for|ui and ux|usability|mathematics|optimisation/i;
const MID = /data|database|cloud|security|network|operating|systems|artificial intelligence|analytics|visualisation|forensic|reality|testing|architecture|requirements|computing theory/i;

/** 0-10: how much coding a subject involves (estimate from its title). */
export function subjectCoding(s: Subject): number {
  if (HIGH.test(s.title)) return 9;
  if (MID.test(s.title)) return 5.5;
  if (LOW.test(s.title)) return 2.5;
  return 5;
}

/** 0, 0.5 or 1: how strongly a subject relates to a pathway. */
export function relevance(s: Subject, pathwayId: string): number {
  const p = PATHWAYS.find((x) => x.id === pathwayId)!;
  const hits = (s.title.match(new RegExp(p.keywords.source, "gi")) ?? []).length;
  return hits >= 2 ? 1 : hits === 1 ? 0.75 : 0;
}

export interface SubjectScore {
  subject: Subject;
  suitability: number;
  coding: number;
  /** The pathways this subject builds toward, strongest first. */
  pathways: { id: string; relevance: number }[];
}

/**
 * Subject suitability S_i (0-10): the best pathway score it contributes to, weighted by
 * relevance, blended with how well its coding load fits the student (15%).
 * Subjects that match no pathway get a neutral 4.
 */
export function scoreSubject(s: Subject, pathwayScores: PathwayScore[], codingPreference: number): SubjectScore {
  const rels = PATHWAYS.map((p) => ({ id: p.id, relevance: relevance(s, p.id) })).filter((r) => r.relevance > 0);
  const byId = new Map(pathwayScores.map((x) => [x.pathway.id, x.score]));
  const topic = rels.length ? Math.max(...rels.map((r) => (byId.get(r.id) ?? 0) * r.relevance)) : 4;
  const coding = subjectCoding(s);
  const suitability = Math.round((0.85 * topic + 0.15 * codingFit(codingPreference, coding)) * 100) / 100;
  return { subject: s, suitability, coding, pathways: rels.sort((a, b) => (byId.get(b.id) ?? 0) * b.relevance - (byId.get(a.id) ?? 0) * a.relevance) };
}
