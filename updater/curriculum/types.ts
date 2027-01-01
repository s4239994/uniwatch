// Curriculum data model (D01 "curriculum master database" in the pathway planning framework).

export interface Subject {
  code: string;
  title: string;
  cp: number;
  campus?: string;
  /** Official page for the subject (course guide), when known. */
  url?: string;
}

/**
 * One rule inside a section, e.g. "Complete 60 credit points from the following".
 * subjects = null means "from your selected combination" (filled by majors/minors).
 */
export interface RuleBlock {
  cp: number;
  subjects: Subject[] | null;
  text: string;
}

export type SectionKind = "year" | "major" | "minor" | "other";

export interface PlanSection {
  name: string;
  kind: SectionKind;
  year?: number;
  /** For minors: "discipline" (e.g. Computer Science minors) or "cross" (cross-disciplinary). */
  group?: "discipline" | "cross";
  blocks: RuleBlock[];
}

export interface ProgramPlan {
  university: string;
  universityId: string;
  programCode: string;
  planCode: string;
  title: string;
  url: string;
  /** Source traceability required by the acceptance gate. */
  retrievedAt: string;
  intake: string;
  totalCp: number;
  years: number;
  sections: PlanSection[];
  /** The official wording of the option/combination rules, kept verbatim. */
  rulesText: string;
  /** Where enforced prerequisites and offerings are published (not machine-readable for us). */
  handbookUrl?: string;
}
