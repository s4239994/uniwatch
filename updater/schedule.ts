// Which courses are due for a check. Runs on the server once an hour.
import type { Course } from "./types.ts";

const DAY = 864e5;
export const POPULAR_EVERY_DAYS = 7;
export const OTHER_EVERY_DAYS = 30;
/** A student opening a course older than this triggers a background recheck. */
export const STALE_AFTER_DAYS = 30;

export function intervalDays(c: Course) {
  return c.popular ? POPULAR_EVERY_DAYS : OTHER_EVERY_DAYS;
}

export function isDue(c: Course, now: Date): boolean {
  if (c.status === "closed") return false;
  if (c.retryAt) return +new Date(c.retryAt) <= +now;
  if (!c.lastCheckedAt) return true;
  return +now - +new Date(c.lastCheckedAt) >= intervalDays(c) * DAY;
}

export function isStale(c: Course, now: Date): boolean {
  return !c.lastCheckedAt || +now - +new Date(c.lastCheckedAt) > STALE_AFTER_DAYS * DAY;
}

/**
 * Due courses in priority order: retries first, then courses students asked about
 * (stale on open), then popular, then the rest by oldest check.
 */
export function dueCourses(all: Course[], now: Date, requested: Set<string> = new Set(), limit = 200): Course[] {
  const rank = (c: Course) => (c.retryAt ? 0 : requested.has(c.id) ? 1 : c.popular ? 2 : 3);
  return all
    .filter((c) => isDue(c, now) || (requested.has(c.id) && isStale(c, now) && c.status !== "closed"))
    .sort((a, b) => rank(a) - rank(b) || (a.lastCheckedAt ?? "").localeCompare(b.lastCheckedAt ?? ""))
    .slice(0, limit);
}
