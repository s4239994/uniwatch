// Data access. Two modes:
//  - static: JSON files built by the scripts (what runs before hosting is set up)
//  - live:   Supabase (when VITE_SUPABASE_URL is set), filled by the server updater
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Alert, CheckLog, Course, HistoryEntry, ReviewItem } from "../../updater/types.ts";

export type IndexRow = [id: string, name: string, cc: string, city: string, aka: string];

export interface University {
  id: string;
  name: string;
  aka?: string;
  cc: string;
  country: string;
  city?: string;
  website?: string;
  domains: string[];
  wikipedia?: string;
  wikidata?: string;
  founded?: number;
  students?: number;
  sources: string[];
}

export interface AdminSnapshot {
  label: string;
  courses: Course[];
  reviews: ReviewItem[];
  history: HistoryEntry[];
  logs: CheckLog[];
  alerts: Alert[];
  monthlyLimitUsd: number;
}

const BASE = import.meta.env.BASE_URL;
const url = (p: string) => `${BASE}data/${p}`;
const cache = new Map<string, Promise<unknown>>();
function getJson<T>(p: string): Promise<T> {
  if (!cache.has(p))
    cache.set(
      p,
      fetch(url(p)).then((r) => {
        if (!r.ok) throw new Error(`Could not load ${p} (${r.status})`);
        return r.json();
      }),
    );
  return cache.get(p) as Promise<T>;
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const MODE: "live" | "static" = SUPABASE_URL && SUPABASE_KEY ? "live" : "static";
let client: Promise<SupabaseClient> | null = null;
/** The database client, loaded on first use so the first screen does not wait for it. null in static mode. */
export function db(): Promise<SupabaseClient> | null {
  if (MODE !== "live") return null;
  client ??= import("@supabase/supabase-js").then((m) => m.createClient(SUPABASE_URL!, SUPABASE_KEY!));
  return client;
}

// ---------- Universities (always static files, rebuilt monthly) ----------
export const loadIndex = () => getJson<IndexRow[]>("universities/index.json");
export const loadCountries = () => getJson<Record<string, { name: string; count: number }>>("universities/countries.json");
export const loadUniMeta = () => getJson<{ total: number; countries: number; builtAt: string }>("universities/meta.json");

export async function loadUniversity(id: string): Promise<University | null> {
  const row = (await loadIndex()).find((r) => r[0] === id);
  if (!row) return null;
  const list = await getJson<University[]>(`universities/by-country/${row[2]}.json`);
  return list.find((u) => u.id === id) ?? null;
}

// ---------- Courses ----------
function rowToCourse(r: Record<string, unknown>): Course {
  return {
    id: r.id as string,
    universityId: r.university_id as string,
    universityName: r.university_name as string,
    url: r.url as string,
    studyArea: r.study_area as string,
    level: r.level as string,
    facts: r.facts as Course["facts"],
    status: r.status as Course["status"],
    popular: r.popular as boolean,
    contentHash: null,
    lastCheckedAt: r.last_checked_at as string | null,
    lastChangedAt: r.last_changed_at as string | null,
    failCount: r.fail_count as number,
    retryAt: r.retry_at as string | null,
    flagged: r.flagged as boolean,
    similar: (r.similar as string[] | null) ?? undefined,
    readBy: (r.read_by as Course["readBy"]) ?? undefined,
  };
}

/** Static mode only: the seed file. Live mode never loads every course. */
const staticCourses = () => getJson<Course[]>("courses.json");

export async function loadCoursesByIds(ids: string[]): Promise<Course[]> {
  const supabase = await db();
  const want = [...new Set(ids.filter(Boolean))];
  if (!want.length) return [];
  if (supabase) {
    const out: Course[] = [];
    for (let i = 0; i < want.length; i += 100) {
      const { data, error } = await supabase.from("courses_public").select("*").in("id", want.slice(i, i + 100));
      if (error) throw error;
      out.push(...(data ?? []).map(rowToCourse));
    }
    return out;
  }
  return (await staticCourses()).filter((c) => want.includes(c.id));
}

export async function loadCourse(id: string): Promise<Course | null> {
  return (await loadCoursesByIds([id]))[0] ?? null;
}

/** Courses whose title contains the search words (any university). */
export async function searchCourses(q: string, limit = 20): Promise<Course[]> {
  const supabase = await db();
  const term = q.trim();
  if (term.length < 2) return [];
  if (supabase) {
    const { data, error } = await supabase.from("courses_public").select("*").ilike("facts->>title", `%${term}%`).limit(limit);
    if (error) throw error;
    return (data ?? []).map(rowToCourse);
  }
  const t = term.toLowerCase();
  return (await staticCourses()).filter((c) => `${c.facts.title} ${c.universityName}`.toLowerCase().includes(t)).slice(0, limit);
}

/** Real courses whose titles match any of the given words, for pathway course matches. */
export async function matchCourses(words: string[], limit = 8): Promise<Course[]> {
  const supabase = await db();
  if (!words.length) return [];
  if (supabase) {
    const filter = words.map((w) => `facts->>title.ilike.*${w.replace(/[,()*]/g, " ")}*`).join(",");
    const { data, error } = await supabase.from("courses_public").select("*").or(filter).neq("status", "closed").limit(limit * 3);
    if (error) throw error;
    const rows = (data ?? []).map(rowToCourse);
    // One course per university first, so the list shows a spread of places.
    const seen = new Set<string>();
    const spread = rows.filter((c) => (seen.has(c.universityId) ? false : (seen.add(c.universityId), true)));
    return [...spread, ...rows.filter((c) => !spread.includes(c))].slice(0, limit);
  }
  const res = words.map((w) => new RegExp(w, "i"));
  return (await staticCourses()).filter((c) => res.some((r) => r.test(c.facts.title))).slice(0, limit);
}

export async function loadCoursesForUni(universityId: string): Promise<Course[]> {
  const supabase = await db();
  if (supabase) {
    const { data, error } = await supabase.from("courses_public").select("*").eq("university_id", universityId).order("facts->>title").limit(1000);
    if (error) throw error;
    return (data ?? []).map(rowToCourse);
  }
  return (await staticCourses()).filter((c) => c.universityId === universityId);
}

/** University ids that have course details, for search badges. */
export async function loadUniIdsWithCourses(): Promise<Set<string>> {
  const supabase = await db();
  if (supabase) {
    const ids = new Set<string>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("universities_with_courses").select("university_id").range(from, from + 999);
      if (error) throw error;
      (data ?? []).forEach((r) => ids.add(r.university_id as string));
      if ((data ?? []).length < 1000) return ids;
    }
  }
  return new Set((await staticCourses()).map((c) => c.universityId));
}

/** Pages from this university still waiting to be read (live mode only). */
export async function loadPendingCount(universityId: string): Promise<number> {
  const supabase = await db();
  if (!supabase) return 0;
  const { data, error } = await supabase.rpc("pending_courses", { p_university_id: universityId });
  return error ? 0 : Number(data ?? 0);
}

export interface Coverage {
  universities_checked: number;
  universities_with_courses: number;
  courses: number;
  pending: number;
  rejected: number;
}
export async function loadCoverage(): Promise<Coverage | null> {
  const supabase = await db();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("coverage");
  return error ? null : (data as Coverage);
}

/**
 * A student opened a course. Counts the view (popularity drives the weekly schedule)
 * and asks for a background recheck when the saved version is older than 30 days.
 */
export async function courseOpened(id: string, stale: boolean): Promise<"queued" | "not-connected" | "none"> {
  const supabase = await db();
  if (!supabase) return stale ? "not-connected" : "none";
  const { error } = await supabase.rpc("course_opened", { p_course_id: id, p_stale: stale });
  if (error) console.warn(error.message);
  return stale ? "queued" : "none";
}

// ---------- Admin ----------
export async function loadAdminSnapshot(): Promise<AdminSnapshot> {
  const supabase = await db();
  if (supabase) {
    const [failing, reviews, history, logs, alerts, settings] = await Promise.all([
      supabase.from("courses_public").select("*").or("status.eq.unverified,flagged.eq.true").limit(500),
      supabase.from("reviews").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("history").select("*").order("at", { ascending: false }).limit(300),
      supabase.from("check_logs").select("*").gte("at", new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString()),
      supabase.from("alerts").select("*").order("at", { ascending: false }).limit(50),
      supabase.from("settings").select("*").eq("key", "monthly_limit_usd").maybeSingle(),
    ]);
    for (const r of [failing, reviews, history, logs, alerts]) if (r.error) throw r.error;
    const referenced = [...(reviews.data ?? []).map((r) => r.course_id), ...(history.data ?? []).map((h) => h.course_id), ...(logs.data ?? []).slice(-60).map((l) => l.course_id)];
    const courses = [...(failing.data ?? []).map(rowToCourse), ...(await loadCoursesByIds(referenced))];
    return {
      label: "Live data",
      courses,
      reviews: (reviews.data ?? []).map((r) => ({ id: r.id, courseId: r.course_id, changes: r.changes, reason: r.reason, createdAt: r.created_at, resolvedAt: r.resolved_at, resolution: r.resolution })),
      history: (history.data ?? []).map((h) => ({ id: h.id, courseId: h.course_id, field: h.field, oldValue: h.old_value, newValue: h.new_value, at: h.at, source: h.source, method: h.method, undoneBy: h.undone_by })),
      logs: (logs.data ?? []).map((l) => ({ id: l.id, courseId: l.course_id, at: l.at, outcome: l.outcome, detail: l.detail, costUsd: Number(l.cost_usd) })),
      alerts: alerts.data ?? [],
      monthlyLimitUsd: Number(settings.data?.value ?? 0),
    };
  }
  return getJson<AdminSnapshot>("test-run.json");
}
