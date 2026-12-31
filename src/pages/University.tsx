import { useEffect, useState } from "react";
import type { Course } from "../../updater/types.ts";
import { loadCourses, loadUniversity, type University as Uni } from "../lib/data.ts";
import { nf } from "../lib/format.ts";
import { href } from "../lib/router.ts";
import { StatusTag } from "./Course.tsx";

export function University({ id }: { id: string }) {
  const [uni, setUni] = useState<Uni | null | undefined>(undefined);
  const [courses, setCourses] = useState<Course[]>([]);
  useEffect(() => {
    loadUniversity(id).then(setUni).catch(() => setUni(null));
    loadCourses()
      .then((cs) => setCourses(cs.filter((c) => c.universityId === id)))
      .catch(() => {});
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
        <h2 id="courses-h" className="t-title">Courses</h2>
        {courses.length ? (
          <ul className="course-list">
            {courses.map((c) => (
              <li key={c.id}>
                <a className="card-link course-row" href={href.course(c.id)}>
                  <span className="t-strong">{c.facts.title}</span>
                  <span className="t-label soft">
                    {[c.facts.entryScore?.split(",")[0], c.facts.duration?.split(",")[0]].filter(Boolean).join(" · ")}
                  </span>
                  <StatusTag course={c} />
                </a>
              </li>
            ))}
          </ul>
        ) : (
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
