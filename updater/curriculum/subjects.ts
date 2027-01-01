// Subject-level assessment (D05 coding intensity, D08 specialisation mapping).
// Both are estimated from the official subject title and flagged as estimates in the app:
// the framework requires academic validation before any enrolment decision.
import { codingFit, type PathwayScore } from "./mcda.ts";
import type { Pathway } from "./pathways.ts";
import type { Subject } from "./types.ts";

// "Intensity" = coding for computing subjects, technical/quantitative load elsewhere.
const HIGH = /programming|bootcamp|development|developing|algorithm|software engineering|full stack|iphone|ios app|mobile app|robot|games studio|deep learning|machine learning|compiler|data structures|advanced programming|web development|application development|blockchain applications|calculus|engineering mathematics|physics|thermodynamic|fluid|circuit|signal|quantum|econometric|quantitative|statistics|mathematic|chemistry|structural analysis|pharmacology/i;
const LOW = /governance|innovation|economy|legal|law|ethic|history|culture|philosoph|literature|writing|communication|professional practice|case studies|management|leadership|marketing|human resource|organisation|organization|sociolog|social|community|indigenous|language|creative|drawing|studio|performance|care|wellbeing|placement|fluency|future of work|entrepreneur/i;
const MID = /data|database|cloud|security|network|operating|systems|artificial intelligence|analytics|visualisation|forensic|reality|testing|architecture|requirements|computing theory|biology|anatomy|physiology|accounting|finance|economics|design|laboratory|research methods|clinical|science/i;

/** 0-10: how much coding a subject involves (estimate from its title). */
export function subjectCoding(s: Subject): number {
  if (HIGH.test(s.title)) return 9;
  if (MID.test(s.title)) return 5.5;
  if (LOW.test(s.title)) return 2.5;
  return 5;
}

/** 0, 0.75 or 1: how strongly a subject relates to a pathway. */
export function relevance(s: Subject, p: Pathway): number {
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
  const rels = pathwayScores.map(({ pathway: p }) => ({ id: p.id, relevance: relevance(s, p) })).filter((r) => r.relevance > 0);
  const byId = new Map(pathwayScores.map((x) => [x.pathway.id, x.score]));
  const topic = rels.length ? Math.max(...rels.map((r) => (byId.get(r.id) ?? 0) * r.relevance)) : 4;
  const coding = subjectCoding(s);
  const suitability = Math.round((0.85 * topic + 0.15 * codingFit(codingPreference, coding)) * 100) / 100;
  return { subject: s, suitability, coding, pathways: rels.sort((a, b) => (byId.get(b.id) ?? 0) * b.relevance - (byId.get(a.id) ?? 0) * a.relevance) };
}
