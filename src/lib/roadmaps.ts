// Saved roadmaps live in the student's browser (no account needed).
import { roadmapChanges, saveRoadmap, type RoadmapChange, type SavedRoadmap } from "../../updater/roadmap.ts";
import type { Course } from "../../updater/types.ts";

const KEY = "uniwatch.roadmaps.v1";

export function getRoadmaps(): SavedRoadmap[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function put(list: SavedRoadmap[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* private mode: roadmap just won't persist */
  }
}

export function storeRoadmap(c: Course) {
  put([saveRoadmap(c), ...getRoadmaps().filter((r) => r.courseId !== c.id)]);
}

export function removeRoadmap(courseId: string) {
  put(getRoadmaps().filter((r) => r.courseId !== courseId));
}

export function isSaved(courseId: string) {
  return getRoadmaps().some((r) => r.courseId === courseId);
}

export interface RoadmapWithChanges {
  saved: SavedRoadmap;
  course: Course | undefined;
  changes: RoadmapChange[];
}

export function roadmapsWithChanges(courses: Course[]): RoadmapWithChanges[] {
  return getRoadmaps().map((saved) => {
    const course = courses.find((c) => c.id === saved.courseId);
    return { saved, course, changes: course ? roadmapChanges(saved, course) : [] };
  });
}
