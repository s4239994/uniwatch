// The decision rules. Pure functions only, so every rule can be unit-tested.
import { CRITICAL_FIELDS, FACT_FIELDS, type CourseFacts, type FactField, type FieldChange } from "./types.ts";

const clean = (v: string | undefined | null) => (v ?? "").replace(/\s+/g, " ").trim();

/** Field-by-field difference. Whitespace-only differences are ignored. */
export function diffFacts(oldFacts: CourseFacts, newFacts: CourseFacts): FieldChange[] {
  const out: FieldChange[] = [];
  for (const field of FACT_FIELDS) {
    const a = clean(oldFacts[field]);
    const b = clean(newFacts[field]);
    // A field the extractor could not read this time is not a change: keep the old value.
    if (!b) continue;
    if (a !== b) out.push({ field, oldValue: a || null, newValue: b });
  }
  return out;
}

export const isCritical = (f: FactField) => CRITICAL_FIELDS.includes(f);

export function splitChanges(changes: FieldChange[]) {
  return {
    critical: changes.filter((c) => isCritical(c.field)),
    minor: changes.filter((c) => !isCritical(c.field)),
  };
}

/** Same set of critical changes in both reads of the official page. */
export function readsAgree(first: FieldChange[], second: FieldChange[]): boolean {
  const key = (cs: FieldChange[]) =>
    cs
      .map((c) => `${c.field}=${clean(c.newValue)}`)
      .sort()
      .join("|");
  return key(first) === key(second);
}

// ---------- "Is this change reasonable?" ----------

/** All money amounts in a string, e.g. "AU$45,120 (2027 annual)" -> [45120]. */
export function moneyAmounts(s: string): number[] {
  return [...s.matchAll(/(?:[A-Z]{2,3})?\$\s?([\d,]+(?:\.\d+)?)/g)]
    .map((m) => Number(m[1].replace(/,/g, "")))
    .filter((n) => n >= 100);
}

/** Entry scores such as "ATAR 75.10", "SELECTION RANK 85", "NCEA 165". */
export function scoreNumbers(s: string): number[] {
  return [...s.matchAll(/(\d{1,3}(?:\.\d{1,2})?)/g)].map((m) => Number(m[1]));
}

const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";

/** Dates such as "13 January 2027" or "8 December 2026". */
export function parseDates(s: string): Date[] {
  const re = new RegExp(`(\\d{1,2})\\s+(${MONTHS})\\s+(\\d{4})`, "gi");
  return [...s.matchAll(re)].map((m) => new Date(`${m[2]} ${m[1]}, ${m[3]} UTC`)).filter((d) => !isNaN(+d));
}

function wordSet(s: string) {
  return new Set(clean(s).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));
}

export function similarity(a: string, b: string): number {
  const A = wordSet(a);
  const B = wordSet(b);
  if (!A.size && !B.size) return 1;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

export interface Verdict {
  ok: boolean;
  why: string;
}

/**
 * Limits for an automatic publish. Anything outside them goes to the review page.
 * Fees: within -25% / +35% (normal annual rises are 3-10%).
 * Entry score: moves at most 10 points.
 * Deadlines: every date readable, none already passed, shift at most 120 days.
 * Requirement text: at least 50% of the words in common.
 */
export function isReasonable(change: FieldChange, now: Date): Verdict {
  const oldV = clean(change.oldValue);
  const newV = clean(change.newValue);
  if (!oldV) return { ok: false, why: "New value where there was none before" };

  switch (change.field) {
    case "feeDomestic":
    case "feeInternational": {
      const a = moneyAmounts(oldV);
      const b = moneyAmounts(newV);
      if (!a.length || !b.length) return { ok: false, why: "Fee is no longer a comparable amount" };
      // Compare amount by amount (fee ranges have two), and judge by the biggest move.
      const pairs = a.length === b.length ? a.map((x, i) => b[i] / x) : [Math.max(...b) / Math.max(...a)];
      const ratio = pairs.reduce((worst, r) => (Math.abs(r - 1) > Math.abs(worst - 1) ? r : worst), 1);
      if (ratio < 0.75 || ratio > 1.35)
        return { ok: false, why: `Fee moved ${Math.round((ratio - 1) * 100)}%, outside -25%..+35%` };
      return { ok: true, why: `Fee moved ${Math.round((ratio - 1) * 100)}%` };
    }
    case "entryScore": {
      const a = scoreNumbers(oldV);
      const b = scoreNumbers(newV);
      if (!a.length || !b.length) return { ok: false, why: "Entry score is no longer a number" };
      const delta = Math.abs(b[0] - a[0]);
      if (delta > 10) return { ok: false, why: `Entry score moved ${delta.toFixed(2)} points (limit 10)` };
      return { ok: true, why: `Entry score moved ${delta.toFixed(2)} points` };
    }
    case "deadlines": {
      const a = parseDates(oldV);
      const b = parseDates(newV);
      if (!b.length) return { ok: false, why: "Deadline is no longer a readable date" };
      if (b.some((d) => +d < +now - 864e5)) return { ok: false, why: "New deadline is already in the past" };
      if (a.length) {
        const shift = Math.max(...b.map((d, i) => Math.abs(+d - +(a[i] ?? a[a.length - 1])) / 864e5));
        if (shift > 120) return { ok: false, why: `Deadline moved ${Math.round(shift)} days (limit 120)` };
      }
      return { ok: true, why: "Deadline dates look normal" };
    }
    default: {
      const sim = similarity(oldV, newV);
      if (sim < 0.5) return { ok: false, why: `Requirement text changed a lot (${Math.round(sim * 100)}% similar)` };
      return { ok: true, why: `Requirement text ${Math.round(sim * 100)}% similar` };
    }
  }
}
