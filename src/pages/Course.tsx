import { useEffect, useState } from "react";
import { isStale } from "../../updater/schedule.ts";
import { areaColor } from "../lib/areas.ts";
import type { CSSProperties } from "react";
import { CRITICAL_FIELDS, FACT_FIELDS, FIELD_LABELS, type Course as C } from "../../updater/types.ts";
import { AsyncButton } from "../components/AsyncButton.tsx";
import { courseOpened, loadCourse, loadCoursesByIds, MODE } from "../lib/data.ts";
import { fmtDate } from "../lib/format.ts";
import { planForCourseUrl, type PlanSummary } from "../lib/plans.ts";
import { isSaved, storeRoadmap } from "../lib/roadmaps.ts";
import { href } from "../lib/router.ts";

export function AreaChip({ area }: { area: string }) {
  return (
    <span className="area-chip t-label" style={{ "--area": areaColor(area) } as CSSProperties}>
      {area}
    </span>
  );
}

export function StatusTag({ course }: { course: C }) {
  const label = { ok: "", pending_review: "May have changed", unverified: "Couldn't verify", closed: "Closed" }[course.status];
  return label ? <span className={`tag tag-${course.status} t-label`}>{label}</span> : null;
}

export function StatusNote({ course }: { course: C }) {
  const official = (
    <a className="link" href={course.url} rel="noopener">
      check the official page <span className="arrow" aria-hidden="true">↗</span>
    </a>
  );
  if (course.status === "pending_review")
    return (
      <div className="note note-warn span-all" role="status">
        <strong>This may have changed, {official}.</strong>
        <span className="soft">The university's page shows a change to fees, entry requirements or deadlines that we haven't confirmed yet. Below is the last confirmed version.</span>
      </div>
    );
  if (course.status === "unverified")
    return (
      <div className="note span-all" role="status">
        <strong>Couldn't verify on our last check.</strong>
        <span className="soft">The official page didn't load, so this is the last version we confirmed ({fmtDate(course.lastCheckedAt)}). Please {official}.</span>
      </div>
    );
  if (course.status === "closed")
    return (
      <div className="note span-all" role="status">
        <strong>This course is no longer offered.</strong>
        <span className="soft">The university's page says it has closed. Similar courses are listed below.</span>
      </div>
    );
  return null;
}

export function Course({ id }: { id: string }) {
  const [course, setCourse] = useState<C | null | undefined>(undefined);
  const [similar, setSimilar] = useState<C[]>([]);
  const [recheck, setRecheck] = useState<"queued" | "not-connected" | "none">("none");
  const [studyPlan, setStudyPlan] = useState<PlanSummary | null>(null);

  useEffect(() => {
    setCourse(undefined);
    loadCourse(id)
      .then((c) => {
        setCourse(c);
        if (c?.similar?.length) loadCoursesByIds(c.similar).then(setSimilar).catch(() => {});
        if (c) planForCourseUrl(c.url).then(setStudyPlan);
      })
      .catch(() => setCourse(null));
  }, [id]);
  useEffect(() => {
    if (course) courseOpened(course.id, isStale(course, new Date())).then(setRecheck);
  }, [course?.id]);

  if (course === undefined) return <main className="grid page"><p className="span-all soft">Loading…</p></main>;
  if (!course)
    return (
      <main className="grid page">
        <h1 className="t-title page-head">Course not found</h1>
        <p className="span-all"><a className="link" href={href.search()}>Back to search</a></p>
      </main>
    );

  const rows = FACT_FIELDS.filter((f) => f !== "title" && f !== "description" && course.facts[f]);

  return (
    <main className="grid page">
      <p className="t-label soft crumbs span-all">
        <a href={href.uni(course.universityId)}>{course.universityName}</a>
      </p>
      <div className="page-band" aria-hidden="true" style={{ "--area": areaColor(course.studyArea) } as CSSProperties} />
      <h1 className="t-title page-head">{course.facts.title}</h1>
      <p className="span-all chips">
        <AreaChip area={course.studyArea} />
        <span className="level-chip t-label">{course.level}</span>
        <StatusTag course={course} />
      </p>

      {/* Always visible: when we last checked, and the official page. */}
      <p className="checked t-label span-all">
        <span>
          Last checked <strong>{fmtDate(course.lastCheckedAt)}</strong>
          {course.lastChangedAt && <> · changed {fmtDate(course.lastChangedAt)}</>}
        </span>
        <a className="link" href={course.url} rel="noopener">
          Official course page <span className="arrow" aria-hidden="true">↗</span>
        </a>
      </p>
      {isStale(course, new Date()) && course.status !== "closed" && (
        <p className="note span-all t-label" role="status">
          Showing the saved version from {fmtDate(course.lastCheckedAt)}.{" "}
          {recheck === "queued" ? "We're rechecking it in the background." : "A recheck runs once the site's updater is online."}
        </p>
      )}
      <StatusNote course={course} />
      {course.readBy === "ai" && (
        <p className="note span-all t-label">
          These details were read automatically by AI from the official page. Please confirm them there before you apply.
        </p>
      )}

      {studyPlan && (
        <div className="plan-callout span-all">
          <div>
            <p className="t-strong">Full study plan available: {studyPlan.totalCp} credit points over {studyPlan.years} years</p>
            <p className="t-label soft">Rate your passions and coding preference, and get a credit-checked, semester-by-semester subject plan from the official curriculum.</p>
          </div>
          <a className="btn btn-glow" href={href.planner({ plan: studyPlan.planCode, course: course.id })}>
            Plan my subjects <span className="arrow" aria-hidden="true">→</span>
          </a>
        </div>
      )}
      {course.facts.description && <p className="t-body measure course-desc">{course.facts.description}</p>}

      <dl className="course-facts span-all">
        {rows.map((f) => (
          <div key={f} className={CRITICAL_FIELDS.includes(f) && course.status === "pending_review" ? "is-pending" : undefined}>
            <dt className="t-label soft">{FIELD_LABELS[f]}</dt>
            <dd className="measure">{course.facts[f]}</dd>
          </div>
        ))}
      </dl>

      {course.status !== "closed" && (
        <div className="course-actions span-all">
          <AsyncButton
            success="Saved to My roadmaps"
            onClick={async () => {
              storeRoadmap(course);
              if (!isSaved(course.id)) throw new Error("your browser blocked saving");
            }}
          >
            {isSaved(course.id) ? "Update my roadmap" : "Save as my roadmap"} <span className="arrow" aria-hidden="true">→</span>
          </AsyncButton>
          <a className="link t-label" href={href.saved()}>
            See my roadmaps
          </a>
        </div>
      )}

      {course.status === "closed" && similar.length > 0 && (
        <section className="span-all" aria-labelledby="sim-h">
          <h2 id="sim-h" className="t-title">Similar courses</h2>
          <ul className="course-list">
            {similar.map((c) => (
              <li key={c.id}>
                <a className="card-link course-row" href={href.course(c.id)}>
                  <span className="t-strong">{c.facts.title}</span>
                  <span className="t-label soft">{c.universityName}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {MODE === "static" && (
        <p className="t-label soft span-all source">
          Read from the official page on {fmtDate(course.lastCheckedAt)}. Automatic rechecks start once the site is hosted.
        </p>
      )}
    </main>
  );
}
