import { useEffect, useState } from "react";
import { buildRoadmap } from "../../updater/roadmap.ts";
import type { Course } from "../../updater/types.ts";
import { AsyncButton } from "../components/AsyncButton.tsx";
import { loadCoursesByIds } from "../lib/data.ts";
import { fmtDate } from "../lib/format.ts";
import { getRoadmaps, removeRoadmap, roadmapsWithChanges, storeRoadmap, type RoadmapWithChanges } from "../lib/roadmaps.ts";
import { href } from "../lib/router.ts";

export function Saved() {
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [items, setItems] = useState<RoadmapWithChanges[]>([]);
  const refresh = (cs: Course[]) => setItems(roadmapsWithChanges(cs));
  useEffect(() => {
    loadCoursesByIds(getRoadmaps().map((r) => r.courseId))
      .then((cs) => {
        setCourses(cs);
        refresh(cs);
      })
      .catch(() => setCourses([]));
  }, []);

  return (
    <main className="grid page">
      <h1 className="t-title page-head">My roadmaps</h1>
      {!courses ? (
        <p className="span-all soft">Loading…</p>
      ) : !items.length ? (
        <p className="span-all soft measure">
          Nothing saved yet. Open a course and choose "Save as my roadmap". It stays in this browser, and we'll tell you here if the course
          changes. <a className="link" href={href.search()}>Find a course</a>
        </p>
      ) : (
        <ul className="roadmaps span-all">
          {items.map(({ saved, course, changes }) => {
            const steps = saved.steps;
            const fresh = course ? buildRoadmap(course) : [];
            return (
              <li key={saved.courseId} className="roadmap">
                <div className="roadmap-head">
                  <div>
                    <p className="t-label soft">{course?.universityName ?? "Course no longer listed"}</p>
                    <h2 className="t-title">
                      {course ? <a href={href.course(course.id)}>{course.facts.title}</a> : saved.snapshot.title}
                    </h2>
                    <p className="t-label soft">
                      Saved {fmtDate(saved.savedAt)}
                      {course && <> · last checked {fmtDate(course.lastCheckedAt)}</>}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="link t-label remove"
                    onClick={() => {
                      removeRoadmap(saved.courseId);
                      if (courses) refresh(courses);
                    }}
                  >
                    Remove
                  </button>
                </div>

                {changes.length > 0 && course && (
                  <div className="note note-warn" role="status">
                    <strong>This course changed since you saved it.</strong>
                    <ul className="changes">
                      {changes.map((c) => (
                        <li key={c.field}>
                          <span className="t-label soft">{c.label}</span>
                          <span>
                            <s className="soft">{c.before}</s> → {c.after === "pending_review" ? "may have changed, check the official page" : c.after}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <AsyncButton
                      success="Roadmap updated"
                      onClick={async () => {
                        storeRoadmap(course);
                        refresh(courses!);
                      }}
                    >
                      Use the updated roadmap <span className="arrow" aria-hidden="true">→</span>
                    </AsyncButton>
                  </div>
                )}

                <ol className="steps">
                  {(changes.length ? steps : fresh.length ? fresh : steps).map((s, i) => (
                    <li key={s.id}>
                      <span className="step-num t-label">{i + 1}</span>
                      <div>
                        <p className="t-strong">{s.label}</p>
                        <p className="soft measure">{s.detail}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
