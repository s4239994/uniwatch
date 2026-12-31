import type { Alert, CheckLog, Course, HistoryEntry, ReviewItem } from "./types.ts";

/** Storage used by the engine. MemoryStore for tests and the static site, SupabaseStore on the server. */
export interface Store {
  getCourse(id: string): Promise<Course | null>;
  listCourses(): Promise<Course[]>;
  saveCourse(c: Course): Promise<void>;

  addHistory(h: HistoryEntry): Promise<void>;
  getHistory(id: string): Promise<HistoryEntry | null>;
  listHistory(courseId?: string): Promise<HistoryEntry[]>;
  saveHistory(h: HistoryEntry): Promise<void>;

  addReview(r: ReviewItem): Promise<void>;
  getReview(id: string): Promise<ReviewItem | null>;
  listReviews(openOnly?: boolean): Promise<ReviewItem[]>;
  saveReview(r: ReviewItem): Promise<void>;

  addLog(l: CheckLog): Promise<void>;
  listLogs(sinceIso?: string): Promise<CheckLog[]>;

  addAlert(a: Alert): Promise<void>;
  listAlerts(): Promise<Alert[]>;
}

export const monthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();

export async function monthSpendUsd(store: Store, now: Date): Promise<number> {
  const logs = await store.listLogs(monthStart(now));
  return logs.reduce((s, l) => s + l.costUsd, 0);
}

const clone = <T>(x: T): T => structuredClone(x);

export class MemoryStore implements Store {
  courses = new Map<string, Course>();
  history: HistoryEntry[] = [];
  reviews: ReviewItem[] = [];
  logs: CheckLog[] = [];
  alerts: Alert[] = [];

  constructor(courses: Course[] = []) {
    for (const c of courses) this.courses.set(c.id, clone(c));
  }
  async getCourse(id: string) {
    const c = this.courses.get(id);
    return c ? clone(c) : null;
  }
  async listCourses() {
    return [...this.courses.values()].map(clone);
  }
  async saveCourse(c: Course) {
    this.courses.set(c.id, clone(c));
  }
  async addHistory(h: HistoryEntry) {
    this.history.push(clone(h));
  }
  async getHistory(id: string) {
    const h = this.history.find((x) => x.id === id);
    return h ? clone(h) : null;
  }
  async listHistory(courseId?: string) {
    return this.history.filter((h) => !courseId || h.courseId === courseId).map(clone);
  }
  async saveHistory(h: HistoryEntry) {
    const i = this.history.findIndex((x) => x.id === h.id);
    if (i >= 0) this.history[i] = clone(h);
  }
  async addReview(r: ReviewItem) {
    this.reviews.push(clone(r));
  }
  async getReview(id: string) {
    const r = this.reviews.find((x) => x.id === id);
    return r ? clone(r) : null;
  }
  async listReviews(openOnly = false) {
    return this.reviews.filter((r) => !openOnly || !r.resolution).map(clone);
  }
  async saveReview(r: ReviewItem) {
    const i = this.reviews.findIndex((x) => x.id === r.id);
    if (i >= 0) this.reviews[i] = clone(r);
  }
  async addLog(l: CheckLog) {
    this.logs.push(clone(l));
  }
  async listLogs(sinceIso?: string) {
    return this.logs.filter((l) => !sinceIso || l.at >= sinceIso).map(clone);
  }
  async addAlert(a: Alert) {
    this.alerts.push(clone(a));
  }
  async listAlerts() {
    return this.alerts.map(clone);
  }
}
