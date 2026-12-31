// A fan of glass cards showing real courses from the data (no stock images).
// Pure CSS 3D: no WebGL, nothing extra to download, and it is just a still
// picture when motion is reduced.
import type { Course } from "../../updater/types.ts";
import { fmtDate } from "../lib/format.ts";
import { href } from "../lib/router.ts";

export function CardFan({ courses }: { courses: Course[] }) {
  if (!courses.length) return <div className="fan" aria-hidden="true" />;
  return (
    <ul className="fan" aria-label="Example courses">
      {courses.slice(0, 3).map((c, i) => (
        <li key={c.id} className="fan-card" style={{ ["--n" as string]: i - 1 }}>
          <a href={href.course(c.id)} className="fan-inner" tabIndex={-1}>
            <span className="t-label fan-uni">{c.universityName}</span>
            <span className="fan-title">{c.facts.title}</span>
            <dl className="t-label fan-facts">
              {c.facts.entryScore && (
                <div>
                  <dt>Entry</dt>
                  <dd>{c.facts.entryScore.split(",")[0]}</dd>
                </div>
              )}
              {c.facts.feeInternational && (
                <div>
                  <dt>Intl fee</dt>
                  <dd>{c.facts.feeInternational.replace(/\s*\(.*\)/, "")}</dd>
                </div>
              )}
            </dl>
            <span className="t-label fan-checked">
              {i === 1 && <span className="dot" aria-hidden="true" />}Checked {fmtDate(c.lastCheckedAt)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
