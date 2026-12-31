import { useEffect, useState } from "react";
import { loadCoverage, loadUniIdsWithCourses, MODE } from "../lib/data.ts";
import { href } from "../lib/router.ts";
import CountUp from "./rb/CountUp.tsx";
import SpotlightCard from "./rb/SpotlightCard.tsx";

export default function Coverage({ total, countries }: { total?: number; countries?: number }) {
  const [courses, setCourses] = useState<{ courses: number; unis: number } | null>(null);
  useEffect(() => {
    if (MODE === "live") loadCoverage().then((c) => c && setCourses({ courses: c.courses, unis: c.universities_with_courses }));
    else loadUniIdsWithCourses().then((ids) => setCourses({ courses: 0, unis: ids.size }));
  }, []);
  const cards = [
    { label: "Universities", value: total ?? 24904, color: "rgba(86, 80, 228, 0.28)", note: "From the open Hipo domain list and Wikidata (Wikipedia's database), refreshed monthly." },
    { label: "Countries", value: countries ?? 218, color: "rgba(6, 182, 212, 0.28)", note: "Every university links to its official website and, where one exists, its Wikipedia article." },
    {
      label: "Courses with details",
      value: courses?.courses || 0,
      color: "rgba(236, 72, 153, 0.26)",
      note: courses ? `Read from the official pages of ${courses.unis} universities so far. New ones are added every hour, checked twice before they appear.` : "Read straight from official course pages, checked twice before they appear.",
    },
  ];
  return (
    <section className="grid section" aria-labelledby="cov-h">
      <h2 id="cov-h" className="t-title section-head">
        What's in here
      </h2>
      <ul className="coverage">
        {cards.map((c) => (
          <li key={c.label}>
            <SpotlightCard theme="light" spotlightColor={c.color} className="cov-card">
              <p className="t-label soft">{c.label}</p>
              <p className="t-title cov-num">{c.value ? <CountUp to={c.value} separator="," duration={1.6} /> : "—"}</p>
              <p className="t-body soft">{c.note}</p>
            </SpotlightCard>
          </li>
        ))}
      </ul>
      <p className="span-all coverage-cta">
        <a className="link" href={href.search()}>
          Find a university <span className="arrow" aria-hidden="true">→</span>
        </a>
      </p>
    </section>
  );
}
