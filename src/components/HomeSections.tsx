// Home page sections that explain the planner (framework EX-02) and show every field's pathways.
import type { CSSProperties } from "react";
import { FIELDS, fieldColor, PATHWAYS, pathwaysFor } from "../../updater/curriculum/pathways.ts";
import { href } from "../lib/router.ts";

const STEPS = [
  { n: "01", t: "Tell us what drives you", d: "Pick the career areas you love in any field, rate your passion, career wish and aptitude, and the kind of work you enjoy.", c: "#5650e4" },
  { n: "02", t: "We read the official curriculum", d: "Compulsory subjects, majors, minors, electives and credit rules, straight from the university's published study plan.", c: "#06b6d4" },
  { n: "03", t: "Weighted scoring picks your path", d: "Six weighted criteria score every pathway. We match real courses and choose the best valid subject combination for the exact credit total.", c: "#d946ef" },
  { n: "04", t: "A validated semester roadmap", d: "Every semester at the standard load, compulsory subjects kept, every rule checked, with alternatives to compare and take to your adviser.", c: "#f59e0b" },
];

export function PlannerSteps() {
  return (
    <section className="grid section steps-sec" aria-labelledby="steps-h">
      <p className="t-label eyebrow span-all">How the planner works</p>
      <h2 id="steps-h" className="t-title section-head steps-title">
        From passion to a credit-checked plan in four steps
      </h2>
      <ol className="steps-grid">
        {STEPS.map((s, i) => (
          <li key={s.n} className="step-card rise-in" style={{ "--sc": s.c, "--d": `${i * 80}ms` } as CSSProperties}>
            <span className="step-n">{s.n}</span>
            <h3 className="t-strong">{s.t}</h3>
            <p className="soft">{s.d}</p>
          </li>
        ))}
      </ol>
      <p className="span-all formula t-label soft">
        Pathway score S<sub>j</sub> = Σ w<sub>i</sub>·r<sub>ij</sub> · passion 30% · career 25% · aptitude 15% · employment 15% · work-style fit 10% · higher study 5% ·
        subjects chosen to maximise Σ S<sub>i</sub>·x<sub>i</sub> with exactly the required credit points.
      </p>
    </section>
  );
}

export function PathwayGallery() {
  return (
    <section className="grid section" aria-labelledby="pw-h">
      <p className="t-label eyebrow span-all">
        {FIELDS.length} fields · {PATHWAYS.length} career pathways
      </p>
      <h2 id="pw-h" className="t-title section-head">
        Whatever you want to study, start with what you love
      </h2>
      <ul className="pw-grid">
        {FIELDS.map((f) => (
          <li key={f} style={{ "--pc": fieldColor(f) } as CSSProperties}>
            <a className="pw-card" href={href.planner({ field: f })}>
              <span className="pw-dot" aria-hidden="true" />
              <span className="t-strong">{f}</span>
              <span className="pw-paths t-label soft">
                {pathwaysFor(f)
                  .map((p) => p.name)
                  .join(" · ")}
              </span>
              <span className="t-label pw-go">
                Plan in {f} <span className="arrow" aria-hidden="true">→</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CtaBand() {
  return (
    <section className="grid section cta-sec" aria-labelledby="cta-h">
      <div className="cta-band span-all">
        <h2 id="cta-h" className="t-title">Your degree, planned around you.</h2>
        <p className="measure">Ten minutes of honest answers gives you a semester-by-semester plan you can take to your adviser.</p>
        <a className="btn btn-light" href={href.planner()}>
          Build my pathway plan <span className="arrow" aria-hidden="true">→</span>
        </a>
      </div>
    </section>
  );
}
