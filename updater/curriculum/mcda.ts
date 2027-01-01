// Multi-criteria decision analysis (section 5 of the framework):
//   S_j = Σ_i w_i · r_ij,  Σ_i w_i = 1,  ratings r on 0-10.
import { CRITERIA, DEFAULT_WEIGHTS, PATHWAYS, type CriterionId, type Pathway, type Weights } from "./pathways.ts";

export type Ratings = Record<CriterionId, number>;

export interface StudentInput {
  /** The student's own 0-10 ratings per pathway for passion, career aspiration and aptitude. */
  ratings: Record<string, Partial<Pick<Ratings, "passion" | "career" | "aptitude">>>;
  /** 0 = as little coding as possible, 10 = as much as possible. */
  codingPreference: number;
  /** Optional overrides of the illustrative employment / higher-study ratings. */
  employment?: Record<string, number>;
  higherStudy?: Record<string, number>;
  weights?: Weights;
}

export interface PathwayScore {
  pathway: Pathway;
  ratings: Ratings;
  contributions: Record<CriterionId, number>;
  score: number;
}

const clamp = (x: number) => Math.max(0, Math.min(10, x));

/** Weights normalised so they sum to 1, whatever the user typed. */
export function normaliseWeights(w: Weights): Weights {
  const total = Object.values(w).reduce((a, b) => a + Math.max(0, b), 0) || 1;
  return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Math.max(0, v) / total])) as Weights;
}

/** Coding fit: 10 when the pathway's coding intensity matches the student's preference. */
export const codingFit = (preference: number, intensity: number) => clamp(10 - Math.abs(preference - intensity));

export function weightedScore(ratings: Ratings, weights: Weights = DEFAULT_WEIGHTS): { score: number; contributions: Record<CriterionId, number> } {
  const w = normaliseWeights(weights);
  const contributions = Object.fromEntries(CRITERIA.map((c) => [c.id, w[c.id] * clamp(ratings[c.id])])) as Record<CriterionId, number>;
  const score = Object.values(contributions).reduce((a, b) => a + b, 0);
  return { score: Math.round(score * 100) / 100, contributions };
}

/** Score a set of pathways (by default every field); unrated pathways count as low interest. */
export function scorePathways(input: StudentInput, pathways: Pathway[] = PATHWAYS): PathwayScore[] {
  return pathways.map((p) => {
    const own = input.ratings[p.id] ?? {};
    const ratings: Ratings = {
      passion: own.passion ?? 0,
      career: own.career ?? 0,
      aptitude: own.aptitude ?? 0,
      employment: input.employment?.[p.id] ?? p.employment,
      coding: codingFit(input.codingPreference, p.intensity),
      higherStudy: input.higherStudy?.[p.id] ?? p.higherStudy,
    };
    const { score, contributions } = weightedScore(ratings, input.weights);
    return { pathway: p, ratings, contributions, score };
  }).sort((a, b) => b.score - a.score);
}
