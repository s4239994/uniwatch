// Actions behind the admin page buttons: approve / reject a review item, and one-click undo.
import { newId } from "./ids.ts";
import type { Store } from "./store.ts";
import { setFact, type HistoryEntry } from "./types.ts";

export async function resolveReview(store: Store, reviewId: string, decision: "approved" | "rejected", now = new Date()) {
  const review = await store.getReview(reviewId);
  if (!review || review.resolution) throw new Error("Review item not found or already resolved");
  const course = await store.getCourse(review.courseId);
  if (!course) throw new Error("Course not found");
  const at = now.toISOString();
  if (decision === "approved") {
    for (const c of review.changes) {
      if (c.oldValue === c.newValue) continue;
      setFact(course.facts, c.field, c.newValue);
      await store.addHistory({ id: newId("h"), courseId: course.id, field: c.field, oldValue: c.oldValue, newValue: c.newValue, at, source: course.url, method: "admin_approved", undoneBy: null });
    }
    course.lastChangedAt = at;
  }
  // Either way the published data is now the confirmed version.
  if (course.status === "pending_review") {
    await store.addHistory({ id: newId("h"), courseId: course.id, field: "status", oldValue: "pending_review", newValue: "ok", at, source: course.url, method: "admin_approved", undoneBy: null });
    course.status = "ok";
  }
  await store.saveCourse(course);
  await store.saveReview({ ...review, resolution: decision, resolvedAt: at });
}

/** Put back the old value of one history entry. The undo itself is recorded too. */
export async function undoChange(store: Store, historyId: string, now = new Date()): Promise<HistoryEntry> {
  const entry = await store.getHistory(historyId);
  if (!entry) throw new Error("History entry not found");
  if (entry.undoneBy) throw new Error("Already undone");
  const course = await store.getCourse(entry.courseId);
  if (!course) throw new Error("Course not found");
  if (entry.field === "status") course.status = (entry.oldValue ?? "ok") as typeof course.status;
  else setFact(course.facts, entry.field, entry.oldValue);
  const undo: HistoryEntry = {
    id: newId("h"),
    courseId: course.id,
    field: entry.field,
    oldValue: entry.newValue,
    newValue: entry.oldValue,
    at: now.toISOString(),
    source: "admin undo",
    method: "undo",
    undoneBy: null,
  };
  await store.addHistory(undo);
  await store.saveHistory({ ...entry, undoneBy: undo.id });
  course.lastChangedAt = undo.at;
  await store.saveCourse(course);
  return undo;
}
