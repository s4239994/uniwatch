// Shared types for the course updater. Used by the browser, Node scripts and
// the server job, so this file has no runtime dependencies.

export const FACT_FIELDS = [
  "title",
  "description",
  "duration",
  "intakes",
  "location",
  "studyMode",
  "entryScore",
  "requiredSubjects",
  "entryRequirements",
  "feeDomestic",
  "feeInternational",
  "deadlines",
  "careers",
] as const;

export type FactField = (typeof FACT_FIELDS)[number];

/** Fields that need a second read before publishing (the "important" rule). */
export const CRITICAL_FIELDS: readonly FactField[] = [
  "entryScore",
  "requiredSubjects",
  "entryRequirements",
  "feeDomestic",
  "feeInternational",
  "deadlines",
];

export const FIELD_LABELS: Record<FactField, string> = {
  title: "Course name",
  description: "Description",
  duration: "Duration",
  intakes: "Intakes",
  location: "Location",
  studyMode: "Study mode",
  entryScore: "Entry score",
  requiredSubjects: "Required subjects",
  entryRequirements: "Entry requirements",
  feeDomestic: "Fees (domestic)",
  feeInternational: "Fees (international)",
  deadlines: "Application deadlines",
  careers: "Careers",
};

export type CourseFacts = Partial<Record<FactField, string>> & { title: string };

/**
 * ok              – published data matches the official page as of lastCheckedAt
 * pending_review  – an important change was seen but not confirmed; students see a warning
 * unverified      – the last check failed; old data is kept
 * closed          – the university confirmed the course is no longer offered
 */
export type CourseStatus = "ok" | "pending_review" | "unverified" | "closed";

export interface Course {
  id: string;
  universityId: string;
  universityName: string;
  url: string;
  studyArea: string;
  level: string;
  facts: CourseFacts;
  status: CourseStatus;
  popular: boolean;
  contentHash: string | null;
  lastCheckedAt: string | null;
  lastChangedAt: string | null;
  /** Consecutive failed checks. Reset on a good read. */
  failCount: number;
  /** When a retry is due after a failure (overrides the normal schedule). */
  retryAt: string | null;
  /** True once a course has failed 3 retries in a row; shown on the admin page. */
  flagged: boolean;
  similar?: string[];
  /** How the facts were read: site adapter, page's structured data, or AI. */
  readBy?: "adapter" | "jsonld" | "ai";
}

export interface FieldChange {
  field: FactField;
  oldValue: string | null;
  newValue: string | null;
}

export type ChangeMethod = "auto" | "second_read" | "admin_approved" | "undo";

export interface HistoryEntry {
  id: string;
  courseId: string;
  field: FactField | "status";
  oldValue: string | null;
  newValue: string | null;
  at: string;
  source: string;
  method: ChangeMethod;
  undoneBy: string | null;
}

export interface ReviewItem {
  id: string;
  courseId: string;
  changes: FieldChange[];
  reason: string;
  createdAt: string;
  resolvedAt: string | null;
  resolution: "approved" | "rejected" | null;
}

export type CheckOutcome =
  | "unchanged"
  | "cosmetic"
  | "auto_published"
  | "verified_published"
  | "sent_to_review"
  | "failed"
  | "flagged"
  | "closed"
  | "skipped_budget"
  | "skipped_robots";

export interface CheckLog {
  id: string;
  courseId: string;
  at: string;
  outcome: CheckOutcome;
  detail: string;
  costUsd: number;
}

export interface Alert {
  at: string;
  kind: "budget" | "flagged" | "review";
  message: string;
}

/** Set one fact; an empty value removes it (the title is never removed). */
export function setFact(facts: CourseFacts, field: FactField, value: string | null | undefined) {
  if (value) facts[field] = value;
  else if (field !== "title") delete facts[field];
}
