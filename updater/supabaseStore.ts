// Store backed by Supabase (server only: uses the service-role key, never shipped to browsers).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Store } from "./store.ts";
import type { Alert, CheckLog, Course, HistoryEntry, ReviewItem } from "./types.ts";

const toCourse = (r: any): Course => ({
  id: r.id,
  universityId: r.university_id,
  universityName: r.university_name,
  url: r.url,
  studyArea: r.study_area,
  level: r.level,
  facts: r.facts,
  status: r.status,
  popular: r.popular,
  contentHash: r.content_hash,
  lastCheckedAt: r.last_checked_at,
  lastChangedAt: r.last_changed_at,
  failCount: r.fail_count,
  retryAt: r.retry_at,
  flagged: r.flagged,
  similar: r.similar ?? undefined,
  readBy: r.read_by ?? undefined,
});
export const fromCourse = (c: Course) => ({
  id: c.id,
  university_id: c.universityId,
  university_name: c.universityName,
  url: c.url,
  study_area: c.studyArea,
  level: c.level,
  facts: c.facts,
  status: c.status,
  popular: c.popular,
  content_hash: c.contentHash,
  last_checked_at: c.lastCheckedAt,
  last_changed_at: c.lastChangedAt,
  fail_count: c.failCount,
  retry_at: c.retryAt,
  flagged: c.flagged,
  similar: c.similar ?? null,
  read_by: c.readBy ?? null,
});
const toHistory = (r: any): HistoryEntry => ({ id: r.id, courseId: r.course_id, field: r.field, oldValue: r.old_value, newValue: r.new_value, at: r.at, source: r.source, method: r.method, undoneBy: r.undone_by });
const fromHistory = (h: HistoryEntry) => ({ id: h.id, course_id: h.courseId, field: h.field, old_value: h.oldValue, new_value: h.newValue, at: h.at, source: h.source, method: h.method, undone_by: h.undoneBy });
const toReview = (r: any): ReviewItem => ({ id: r.id, courseId: r.course_id, changes: r.changes, reason: r.reason, createdAt: r.created_at, resolvedAt: r.resolved_at, resolution: r.resolution });
const fromReview = (r: ReviewItem) => ({ id: r.id, course_id: r.courseId, changes: r.changes, reason: r.reason, created_at: r.createdAt, resolved_at: r.resolvedAt, resolution: r.resolution });

function ok<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

export class SupabaseStore implements Store {
  constructor(private db: SupabaseClient) {}
  async getCourse(id: string) {
    const r = ok(await this.db.from("courses").select("*").eq("id", id).maybeSingle());
    return r ? toCourse(r) : null;
  }
  async listCourses() {
    const out: Course[] = [];
    for (let from = 0; ; from += 1000) {
      const rows = ok(await this.db.from("courses").select("*").range(from, from + 999)) ?? [];
      out.push(...rows.map(toCourse));
      if (rows.length < 1000) return out;
    }
  }
  async saveCourse(c: Course) {
    ok(await this.db.from("courses").upsert(fromCourse(c)));
  }
  async addHistory(h: HistoryEntry) {
    ok(await this.db.from("history").insert(fromHistory(h)));
  }
  async getHistory(id: string) {
    const r = ok(await this.db.from("history").select("*").eq("id", id).maybeSingle());
    return r ? toHistory(r) : null;
  }
  async listHistory(courseId?: string) {
    let q = this.db.from("history").select("*").order("at");
    if (courseId) q = q.eq("course_id", courseId);
    return (ok(await q) ?? []).map(toHistory);
  }
  async saveHistory(h: HistoryEntry) {
    ok(await this.db.from("history").upsert(fromHistory(h)));
  }
  async addReview(r: ReviewItem) {
    ok(await this.db.from("reviews").insert(fromReview(r)));
  }
  async getReview(id: string) {
    const r = ok(await this.db.from("reviews").select("*").eq("id", id).maybeSingle());
    return r ? toReview(r) : null;
  }
  async listReviews(openOnly = false) {
    let q = this.db.from("reviews").select("*").order("created_at");
    if (openOnly) q = q.is("resolution", null);
    return (ok(await q) ?? []).map(toReview);
  }
  async saveReview(r: ReviewItem) {
    ok(await this.db.from("reviews").upsert(fromReview(r)));
  }
  async addLog(l: CheckLog) {
    ok(await this.db.from("check_logs").insert({ id: l.id, course_id: l.courseId, at: l.at, outcome: l.outcome, detail: l.detail, cost_usd: l.costUsd }));
  }
  async listLogs(sinceIso?: string) {
    let q = this.db.from("check_logs").select("*");
    if (sinceIso) q = q.gte("at", sinceIso);
    return (ok(await q) ?? []).map((r: any) => ({ id: r.id, courseId: r.course_id, at: r.at, outcome: r.outcome, detail: r.detail, costUsd: Number(r.cost_usd) }));
  }
  async addAlert(a: Alert) {
    ok(await this.db.from("alerts").insert(a));
  }
  async listAlerts() {
    return ok(await this.db.from("alerts").select("at, kind, message").order("at")) as Alert[];
  }
}
