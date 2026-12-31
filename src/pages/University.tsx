import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { areaColor } from "../lib/areas.ts";
import type { Course } from "../../updater/types.ts";
import { loadCoursesForUni, loadPendingCount, loadUniversity, type University as Uni } from "../lib/data.ts";
import { nf } from "../lib/format.ts";
import { href } from "../lib/router.ts";
import { AreaChip, StatusTag } from "./Course.tsx";

export function University({ id }: { id: string }) {
  const [uni, setUni] = useState<Uni | null | undefined>(undefined);
  const [courses, setCourses] = useState<Course[]>([]);
  const [pending, setPending] = useState(0);
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("");
  const levels = useMemo(() => [...new Set(courses.map((c) => c.level))].sort(), [courses]);
  const shown = useMemo(() => {
    const t = q.toLowerCase().trim();
    return courses.filter((c) => (!level || c.level === level) && (!t || `${c.facts.title} ${c.studyArea}`.toLowerCase().includes(t)));
  }, [courses, q, level]);
  useEffect(() => {
    loadUniversity(id).then(setUni).catch(() => setUni(null));
    loadCoursesForUni(id)
      .then(setCourses)
      .catch(() => {});
    loadPendingCount(id).then(setPending);
  }, [id]);

  if (uni === undefined) return <main className="grid page"><p className="span-all soft">Loading…</p></main>;
  if (uni === null)
    return (
      <main className="grid page">
        <h1 className="t-title page-head">University not found</h1>
        <p className="span-all"><a className="link" href={href.search()}>Back to search</a></p>
      </main>
    );

  const facts: [string, string | undefined][] = [
    ["Country", uni.country],
    ["City or region", uni.city],
    ["Founded", uni.founded ? String(uni.founded) : undefined],
    ["Students", uni.students ? nf.format(uni.students) : undefined],
  ];

  return (
    <main className="grid page">
      <p className="t-label soft crumbs span-all">
        <a href={href.search("", uni.cc)}>{uni.country}</a>
      </p>
      <div className="page-band" aria-hidden="true" />
      <h1 className="t-title page-head">{uni.name}</h1>
      {uni.aka && <p className="t-label soft span-all aka">Also listed as {uni.aka}</p>}
      <dl className="uni-facts">
        {facts.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}>
            <dt className="t-label soft">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="uni-links span-all">
        {uni.website && (
          <a className="link" href={uni.website} rel="noopener">
            Official website <span className="arrow" aria-hidden="true">↗</span>
          </a>
        )}
        {uni.wikipedia && (
          <a className="link" href={uni.wikipedia} rel="noopener">
            Wikipedia <span className="arrow" aria-hidden="true">↗</span>
          </a>
        )}
      </p>

      <section className="span-all uni-courses" aria-labelledby="courses-h">
        <h2 id="courses-h" className="t-title">
          Courses {courses.length > 0 && <span className="soft count">{courses.length}</span>}
        </h2>
        {pending > 0 && (
          <p className="note t-label" role="status">
            <span className="pulse-dot" aria-hidden="true" /> {pending} more {pending === 1 ? "page" : "pages"} from this university {pending === 1 ? "is" : "are"} being read. Each
            course appears here after two matching reads of its official page.
          </p>
        )}
        {courses.length > 8 && (
          <div className="course-filters">
            <label className="field">
              <span className="t-label soft">Find a course</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. nursing, computer, law" />
            </label>
            {levels.length > 1 && (
              <div className="level-tabs" role="group" aria-label="Level">
                {["", ...levels].map((l) => (
                  <button key={l || "all"} type="button" className="tab t-label" aria-pressed={level === l} onClick={() => setLevel(l)}>
                    {l || "All levels"}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {courses.length ? (
          <ul className="course-list">
            {shown.map((c, i) => (
              <li key={c.id} className="rise-in" style={{ "--area": areaColor(c.studyArea), "--d": `${Math.min(i, 12) * 30}ms` } as CSSProperties}>
                <a className="card-link course-row" href={href.course(c.id)}>
                  <span className="t-strong">{c.facts.title}</span>
                  <span className="t-label soft">
                    {[c.level, c.facts.entryScore?.split(",")[0], c.facts.duration?.split(",")[0]].filter(Boolean).join(" · ")}
                  </span>
                  <span className="chips">
                    <AreaChip area={c.studyArea} />
                    <StatusTag course={c} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : pending > 0 ? null : (
          <p className="soft measure">
            We don't collect this university's course details yet. Its official website has the current courses, fees and entry requirements.
          </p>
        )}
      </section>
      <p className="t-label soft span-all source">
        Source: {uni.sources.map((s) => (s === "hipo" ? "Hipo university-domains-list" : "Wikidata")).join(" and ")}.
      </p>
    </main>
  );
}
