// The pathway planner, for any course at any university.
// Framework: JAE Strategic Academic Pathway Planning (passion + aptitude questionnaire ->
// MCDA pathway scores -> weighted subject selection with credit validation -> roadmap).
// Courses with an extracted study plan get the full credit-checked subject roadmap;
// every other course gets pathway scores, matching courses and a semester framework.
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { scorePathways, type StudentInput } from "../../updater/curriculum/mcda.ts";
import { planRoadmaps, type Category, type Roadmap } from "../../updater/curriculum/optimizer.ts";
import { axisFor, CRITERIA, DEFAULT_WEIGHTS, fieldColor, FIELDS, intensityLabel, pathwaysFor, type CriterionId, type Pathway, type Weights } from "../../updater/curriculum/pathways.ts";
import type { ProgramPlan } from "../../updater/curriculum/types.ts";
import type { Course } from "../../updater/types.ts";
import { AsyncButton } from "../components/AsyncButton.tsx";
import { loadCourse, matchCourses, searchCourses } from "../lib/data.ts";
import { fmtDate } from "../lib/format.ts";
import { loadPlan, planForCourseUrl } from "../lib/plans.ts";
import { href } from "../lib/router.ts";

const STORE = "uniwatch.planner.v2";
type Own = Record<string, { passion: number; career: number; aptitude: number }>;
interface State {
  fields: string[];
  picked: string[];
  own: Own;
  coding: number;
  weights: Weights;
}
const blank: State = { fields: [], picked: [], own: {}, coding: 5, weights: { ...DEFAULT_WEIGHTS } };
function loadState(): State {
  try {
    return { ...blank, ...(JSON.parse(localStorage.getItem(STORE) ?? "null") ?? {}) };
  } catch {
    return blank;
  }
}
const DEFAULT_OWN = { passion: 7, career: 6, aptitude: 5 };

// Chart colours: reference categorical palette, fixed order (validated for adjacent segments).
const CAT: Record<Category, { label: string; color: string }> = {
  core: { label: "Compulsory", color: "#257de0" },
  choice: { label: "Choice", color: "#f47230" },
  major: { label: "Major", color: "#00b894" },
  minor: { label: "Minor", color: "#f2a600" },
  option: { label: "Option", color: "#ee7fac" },
  elective: { label: "Elective", color: "#008a17" },
};
const SCORE_BLUE = "#257de0";

export function Planner({ planCode, courseId, field }: { planCode: string; courseId: string; field: string }) {
  const [state, setState] = useState<State>(loadState);
  const [course, setCourse] = useState<Course | null>(null);
  const [plan, setPlan] = useState<ProgramPlan | null | undefined>(planCode ? undefined : null);
  const [alt, setAlt] = useState(0);
  const [showWeights, setShowWeights] = useState(false);

  const set = (patch: Partial<State>) => setState((s) => ({ ...s, ...patch }));

  // What is being planned: a course (with or without a study plan) or a field.
  useEffect(() => {
    if (courseId) {
      loadCourse(courseId).then((c) => {
        setCourse(c);
        if (c && c.studyArea !== "Other") setState((s) => ({ ...s, fields: s.fields.includes(c.studyArea) ? s.fields : [c.studyArea, ...s.fields].slice(0, 3) }));
        if (c && !planCode) planForCourseUrl(c.url).then((p) => (p ? loadPlan(p.planCode).then(setPlan) : setPlan(null)));
      });
    }
    if (planCode) loadPlan(planCode).then((p) => {
      setPlan(p);
      if (p && !courseId) setState((s) => ({ ...s, fields: s.fields.length ? s.fields : ["Computing & IT"] }));
    });
    if (field && FIELDS.includes(field)) setState((s) => ({ ...s, fields: [field, ...s.fields.filter((f) => f !== field)].slice(0, 3) }));
  }, [courseId, planCode, field]);

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch {
      /* private mode */
    }
  }, [state]);

  const fields = state.fields.length ? state.fields : [];
  const candidates = useMemo(() => fields.flatMap((f) => pathwaysFor(f)), [fields.join("|")]);
  const picked = state.picked.filter((id) => candidates.some((p) => p.id === id));
  const axis = axisFor(fields[0] ?? "default");

  const input: StudentInput = useMemo(() => {
    const ratings: StudentInput["ratings"] = {};
    for (const p of candidates) ratings[p.id] = picked.includes(p.id) ? (state.own[p.id] ?? DEFAULT_OWN) : { passion: 2, career: 2, aptitude: 2 };
    return { ratings, codingPreference: state.coding, weights: state.weights };
  }, [candidates, picked.join("|"), state.own, state.coding, state.weights]);
  const scores = useMemo(() => scorePathways(input, candidates), [input, candidates]);
  const roadmaps = useMemo(() => (plan && picked.length ? planRoadmaps(plan, scores, state.coding, 3) : []), [plan, scores, state.coding, picked.length]);
  const road = roadmaps[Math.min(alt, roadmaps.length - 1)];

  const toggleField = (f: string) => set({ fields: fields.includes(f) ? fields.filter((x) => x !== f) : [...fields, f].slice(-3) });
  const toggle = (id: string) => set({ picked: state.picked.includes(id) ? state.picked.filter((x) => x !== id) : picked.length >= 5 ? state.picked : [...state.picked, id] });
  const rate = (id: string, k: "passion" | "career" | "aptitude", v: number) => set({ own: { ...state.own, [id]: { ...(state.own[id] ?? DEFAULT_OWN), [k]: v } } });

  return (
    <main className="planner">
      <header className="grid planner-head">
        <div className="page-band" aria-hidden="true" />
        <p className="t-label eyebrow span-all">Pathway planner</p>
        <h1 className="t-display planner-title">Plan your studies around what you love.</h1>
        <p className="t-body soft measure planner-lede">
          For any course at any university. Rate the career areas that excite you and the kind of work you enjoy. The planner scores career pathways
          with weighted criteria, matches real courses, and where the official study plan is available, picks your subjects semester by semester with every
          credit point checked.
        </p>
      </header>

      <section className="grid planner-step" aria-labelledby="s0">
        <div className="step-side">
          <span className="step-num-lg">1</span>
          <h2 id="s0" className="t-title">What are you planning?</h2>
          <p className="soft">Choose a course you're in or considering, or pick up to three fields to explore.</p>
        </div>
        <div className="target">
          <CoursePicker course={course} plan={plan ?? null} />
          <div className="field-chips" role="group" aria-label="Fields to explore">
            {FIELDS.map((f) => (
              <button key={f} type="button" className="chip t-label" aria-pressed={fields.includes(f)} style={{ "--fc": fieldColor(f) } as CSSProperties} onClick={() => toggleField(f)}>
                {f}
              </button>
            ))}
          </div>
        </div>
      </section>

      {!fields.length ? (
        <section className="grid planner-step">
          <p className="span-all note">Choose a course or at least one field above to see its career pathways.</p>
        </section>
      ) : (
        <>
          <section className="grid planner-step" aria-labelledby="s1">
            <div className="step-side">
              <span className="step-num-lg">2</span>
              <h2 id="s1" className="t-title">What excites you?</h2>
              <p className="soft">Pick up to five pathways and rate each one from 0 to 10. Everything else counts as low interest.</p>
            </div>
            <div className="path-groups">
              {fields.map((f) => (
                <div key={f} className="path-group">
                  <p className="t-label path-group-name" style={{ color: fieldColor(f) }}>
                    {f}
                  </p>
                  <ul className="path-grid">
                    {pathwaysFor(f).map((p) => (
                      <PathCard key={p.id} p={p} on={picked.includes(p.id)} own={state.own[p.id] ?? DEFAULT_OWN} toggle={toggle} rate={rate} term={axisFor(f).term} />
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          <section className="grid planner-step" aria-labelledby="s2">
            <div className="step-side">
              <span className="step-num-lg">3</span>
              <h2 id="s2" className="t-title">{axis.question}</h2>
              <p className="soft">Compulsory subjects stay in your plan either way; this only shapes which options suit you.</p>
            </div>
            <div className="coding-box">
              <input aria-label={axis.question} type="range" min={0} max={10} step={0.5} value={state.coding} onChange={(e) => set({ coding: Number(e.target.value) })} />
              <div className="coding-scale t-label soft">
                <span>{axis.low}</span>
                <strong className="coding-val">{state.coding}/10</strong>
                <span>{axis.high}</span>
              </div>
              <button type="button" className="link t-label" onClick={() => setShowWeights((v) => !v)} aria-expanded={showWeights}>
                {showWeights ? "Hide" : "Adjust"} criterion weights
              </button>
              {showWeights && (
                <div className="weights">
                  {CRITERIA.map((c) => (
                    <label key={c.id} className="rate t-label">
                      <span title={c.help}>{c.label}</span>
                      <input type="range" min={0} max={50} step={5} value={Math.round(state.weights[c.id] * 100)} onChange={(e) => set({ weights: { ...state.weights, [c.id]: Number(e.target.value) / 100 } })} />
                      <output>{Math.round((state.weights[c.id] / Object.values(state.weights).reduce((a, b) => a + b, 0)) * 100)}%</output>
                    </label>
                  ))}
                  <button type="button" className="link t-label" onClick={() => set({ weights: { ...DEFAULT_WEIGHTS } })}>
                    Reset to the framework's weights (30 / 25 / 15 / 15 / 10 / 5)
                  </button>
                </div>
              )}
            </div>
          </section>

          {!picked.length ? (
            <section className="grid planner-step">
              <p className="span-all note">Pick at least one pathway above to see your scores and plan.</p>
            </section>
          ) : (
            <>
              <Scores scores={scores} weights={state.weights} />
              <section className="grid planner-step" aria-labelledby="s4">
                <div className="step-side">
                  <span className="step-num-lg">5</span>
                  <h2 id="s4" className="t-title">{plan ? "Your subject roadmap" : "Your study plan"}</h2>
                  <p className="soft">
                    {plan
                      ? `The best valid combination maximises Z = Σ Sᵢ·xᵢ with exactly ${plan.totalCp} credit points. Compare the alternatives.`
                      : "Courses that fit your top pathways, and a semester framework to aim your choices."}
                  </p>
                </div>
                <div className="roadmap-area">
                  {plan === undefined && <p className="soft">Loading the official study plan…</p>}
                  {plan && !road && <p className="note">No valid combination found for this plan. The official rules may need a manual check.</p>}
                  {plan && road && <RoadmapView plan={plan} roadmaps={roadmaps} road={road} alt={alt} setAlt={setAlt} state={{ picked, coding: state.coding }} />}
                  {!plan && plan !== undefined && <Framework course={course} top={scores[0].pathway} />}
                  <CourseMatches scores={scores.slice(0, 3).map((s) => s.pathway)} exclude={course?.id} />
                </div>
              </section>
            </>
          )}
        </>
      )}
    </main>
  );
}

function PathCard({ p, on, own, toggle, rate, term }: { p: Pathway; on: boolean; own: { passion: number; career: number; aptitude: number }; toggle: (id: string) => void; rate: (id: string, k: "passion" | "career" | "aptitude", v: number) => void; term: string }) {
  return (
    <li className={`path-card ${on ? "is-on" : ""}`} style={{ "--pc": p.color } as CSSProperties}>
      <button type="button" className="path-toggle" aria-pressed={on} onClick={() => toggle(p.id)}>
        <span className="t-label path-id">{p.id}</span>
        <span className="path-name">{p.name}</span>
        <span className="t-label soft path-blurb">{p.blurb}</span>
        <span className="meter t-label" title={`${term} intensity: ${intensityLabel(p.intensity)}`}>
          <span className="meter-bar">
            <span style={{ width: `${p.intensity * 10}%` }} />
          </span>
          {term[0].toUpperCase() + term.slice(1)}: {intensityLabel(p.intensity).toLowerCase()}
        </span>
      </button>
      {on && (
        <div className="path-rate">
          {(["passion", "career", "aptitude"] as const).map((k) => (
            <label key={k} className="rate t-label">
              <span>{k === "passion" ? "Passion" : k === "career" ? "Career wish" : "Aptitude"}</span>
              <input type="range" min={0} max={10} step={1} value={own[k]} onChange={(e) => rate(p.id, k, Number(e.target.value))} />
              <output>{own[k]}</output>
            </label>
          ))}
        </div>
      )}
    </li>
  );
}

function CoursePicker({ course, plan }: { course: Course | null; plan: ProgramPlan | null }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Course[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) return setResults([]);
    const t = setTimeout(() => searchCourses(q, 12).then(setResults).catch(() => setResults([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="course-picker">
      {course && (
        <div className="picked-course">
          <span className="t-label soft">{course.universityName}</span>
          <span className="t-strong">{course.facts.title}</span>
          <span className="t-label">
            {plan ? `Full study plan available: ${plan.totalCp} credit points over ${plan.years} years` : "Study plan not extracted yet: you'll get matching courses and a semester framework"}
          </span>
        </div>
      )}
      <label className="field">
        <span className="t-label soft">{course ? "Choose a different course" : "Find a course (any university)"}</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. nursing, computer science, law, architecture" />
      </label>
      {results.length > 0 && (
        <ul className="picker-results">
          {results.map((c) => (
            <li key={c.id}>
              <a href={href.planner({ course: c.id })} className="picker-item">
                <span className="t-strong">{c.facts.title}</span>
                <span className="t-label soft">
                  {c.universityName} · {c.studyArea}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Scores({ scores, weights }: { scores: ReturnType<typeof scorePathways>; weights: Weights }) {
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  return (
    <section className="grid planner-step" aria-labelledby="s3">
      <div className="step-side">
        <span className="step-num-lg">4</span>
        <h2 id="s3" className="t-title">Your pathway scores</h2>
        <p className="soft">
          S<sub>j</sub> = Σ w<sub>i</sub>·r<sub>ij</sub>: each criterion rated 0-10 and weighted. Employment and higher-study ratings are illustrative defaults.
        </p>
      </div>
      <div className="scores">
        <ol className="bars" aria-label="Pathway scores out of 10">
          {scores.map((s, i) => (
            <li key={s.pathway.id} className="bar-row" title={`${s.pathway.name}: ${s.score.toFixed(2)} / 10`}>
              <span className="bar-label t-label">{s.pathway.name}</span>
              <span className="bar-track">
                <span className="bar-fill" style={{ width: `${s.score * 10}%`, background: SCORE_BLUE, opacity: i < 3 ? 1 : 0.45 }} />
              </span>
              <span className="bar-val t-label">{s.score.toFixed(2)}</span>
            </li>
          ))}
        </ol>
        <div className="table-wrap">
          <table className="mcda t-label">
            <caption className="visually-hidden">Weighted score breakdown for the top three pathways</caption>
            <thead>
              <tr>
                <th>Criterion</th>
                <th>Weight</th>
                {scores.slice(0, 3).map((s) => (
                  <th key={s.pathway.id}>{s.pathway.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CRITERIA.map((c) => (
                <tr key={c.id}>
                  <td>{c.label}</td>
                  <td>{Math.round((weights[c.id] / total) * 100)}%</td>
                  {scores.slice(0, 3).map((s) => (
                    <td key={s.pathway.id}>{s.ratings[c.id as CriterionId]}</td>
                  ))}
                </tr>
              ))}
              <tr className="mcda-total">
                <td>Weighted score</td>
                <td>100%</td>
                {scores.slice(0, 3).map((s) => (
                  <td key={s.pathway.id}>{s.score.toFixed(2)}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

/** Semester framework for courses without an extracted plan (framework TBL-09, generalised). */
function Framework({ course, top }: { course: Course | null; top: Pathway }) {
  const years = Math.min(6, Math.max(1, Number(course?.facts.duration?.match(/(\d+(?:\.\d+)?)\s*(?:year|yr)/i)?.[1] ?? 3)));
  const sems = Math.round(years * 2);
  const themes = [top.name.toLowerCase(), ...top.courseWords].filter((w, i, a) => a.indexOf(w) === i).slice(0, 4);
  const focus = (i: number) => {
    if (i === 0) return "Foundations and compulsory subjects";
    if (i === 1) return "Core foundations; try a first subject linked to your top pathway";
    if (i === sems - 1) return "Capstone, project or placement in your top pathway";
    if (i === sems - 2) return "Advanced study and project preparation";
    return i < sems / 2 ? "Core subjects and the start of a major or specialisation" : "Specialisation and electives aimed at your pathway";
  };
  return (
    <div className="framework">
      <p className="note note-inline t-label">
        {course ? (
          <>
            The official subject list for <strong>{course.facts.title}</strong> hasn't been extracted yet, so this is a framework rather than a subject-by-subject plan.
            Check exact subjects and credit points on the <a href={course.url} rel="noopener">official course page</a>.
          </>
        ) : (
          "Pick a course in step 1 for a plan tied to a real curriculum. Until then, this is the standard framework."
        )}
      </p>
      <ol className="fw-grid">
        {Array.from({ length: sems }, (_, i) => (
          <li key={i} className="fw-card">
            <span className="t-label soft">
              Year {Math.floor(i / 2) + 1} · Semester {i + 1}
            </span>
            <span className="t-strong">{focus(i)}</span>
            {i >= 1 && <span className="t-label soft">Look for subjects on: {themes.slice(0, i >= sems / 2 ? 4 : 2).join(", ")}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function CourseMatches({ scores, exclude }: { scores: Pathway[]; exclude?: string }) {
  const [rows, setRows] = useState<{ p: Pathway; courses: Course[] }[]>([]);
  useEffect(() => {
    Promise.all(scores.map((p) => matchCourses(p.courseWords, 6).then((courses) => ({ p, courses: courses.filter((c) => c.id !== exclude) })))).then(setRows).catch(() => {});
  }, [scores.map((s) => s.id).join("|")]);
  if (!rows.some((r) => r.courses.length)) return null;
  return (
    <section className="matches" aria-labelledby="m-h">
      <h3 id="m-h" className="t-strong">Courses that lead to your top pathways</h3>
      {rows.map(({ p, courses }) =>
        courses.length ? (
          <div key={p.id} className="match-row">
            <p className="t-label match-path" style={{ color: p.color }}>
              {p.name}
            </p>
            <ul className="match-list">
              {courses.map((c) => (
                <li key={c.id}>
                  <a className="card-link match-card" href={href.course(c.id)} style={{ "--area": p.color } as CSSProperties}>
                    <span className="t-label soft">{c.universityName}</span>
                    <span className="t-strong">{c.facts.title}</span>
                    <span className="t-label soft">{[c.level, c.facts.duration?.split(/[,;]/)[0], c.facts.entryScore?.split(",")[0]].filter(Boolean).join(" · ")}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
    </section>
  );
}

function RoadmapView({ plan, roadmaps, road, alt, setAlt, state }: { plan: ProgramPlan; roadmaps: Roadmap[]; road: Roadmap; alt: number; setAlt: (n: number) => void; state: { picked: string[]; coding: number } }) {
  const load = plan.totalCp / (plan.years * 2);
  let cum = 0;
  const cats = (Object.keys(CAT) as Category[]).filter((c) => road.selected.some((s) => s.category === c));
  return (
    <>
      <div className="alt-tabs" role="tablist" aria-label="Alternative roadmaps">
        {roadmaps.map((r, i) => (
          <button key={r.combination.id} role="tab" aria-selected={i === alt} className="alt-tab" onClick={() => setAlt(i)}>
            <span className="t-label soft">{i === 0 ? "Best match" : `Alternative ${i}`} · Z = {r.z.toFixed(1)}</span>
            <span className="t-strong">{r.combination.label}</span>
          </button>
        ))}
      </div>

      <figure className="credit-chart">
        <figcaption className="t-label soft">
          Credit points per semester by category · {load} CP standard load · {plan.totalCp} CP total
        </figcaption>
        <ul className="legend t-label">
          {cats.map((c) => (
            <li key={c}>
              <span className="swatch" style={{ background: CAT[c].color }} />
              {CAT[c].label}
            </li>
          ))}
        </ul>
        <div className="sem-bars">
          {road.semesters.map((s) => {
            cum += s.cp;
            return (
              <div key={s.semester} className="sem-bar">
                <div className="stack" aria-label={`Semester ${s.semester}: ${s.cp} credit points`}>
                  {cats.map((c) => {
                    const cp = s.subjects.filter((x) => x.category === c).reduce((n, x) => n + x.subject.cp, 0);
                    return cp ? <span key={c} className="seg" style={{ height: `${(cp / load) * 100}%`, background: CAT[c].color }} title={`${CAT[c].label}: ${cp} CP`} /> : null;
                  })}
                </div>
                <span className="t-label">S{s.semester}</span>
                <span className="t-label soft">{cum} CP</span>
              </div>
            );
          })}
        </div>
      </figure>

      <ol className="sem-grid">
        {road.semesters.map((s) => (
          <li key={s.semester} className="sem-card">
            <header className="sem-head">
              <span className="t-strong">
                Year {s.year} · Semester {s.semester}
              </span>
              <span className={`t-label ${s.cp === load ? "ok" : "bad"}`}>{s.cp} CP</span>
            </header>
            <ul className="subj-list">
              {s.subjects.map((x, i) => (
                <li key={x.subject.code + i} className="subj" style={{ "--cat": CAT[x.category].color } as CSSProperties}>
                  <span className="subj-top">
                    <span className="t-label subj-code">{x.subject.code === "ELECTIVE" ? "Elective" : x.subject.code}</span>
                    <span className="t-label soft">{x.subject.cp} CP</span>
                  </span>
                  {x.subject.url ? (
                    <a className="subj-title" href={x.subject.url} rel="noopener">
                      {x.subject.title}
                    </a>
                  ) : (
                    <span className="subj-title">{x.subject.title}</span>
                  )}
                  <span className="t-label soft subj-meta">
                    {CAT[x.category].label}
                    {x.stream && x.category !== "core" && x.category !== "choice" ? ` · ${x.stream}` : ""}
                    {x.category !== "core" && ` · fit ${x.score.suitability.toFixed(1)}`}
                    {` · coding ~${x.score.coding}/10`}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>

      <section className="gate" aria-labelledby="gate-h">
        <h3 id="gate-h" className="t-strong">Acceptance gate</h3>
        <ul>
          {road.checks.map((c) => (
            <li key={c.id} className={`check check-${c.status}`}>
              <span className="check-icon" aria-hidden="true">
                {c.status === "pass" ? "✓" : c.status === "fail" ? "✕" : "!"}
              </span>
              <span>
                <span className="t-strong">{c.label}</span>
                <span className="t-label soft check-detail">{c.detail}</span>
              </span>
              <span className="visually-hidden">{c.status === "pass" ? "passed" : c.status === "fail" ? "failed" : "to verify"}</span>
            </li>
          ))}
        </ul>
        <p className="t-label soft">
          Source: <a href={plan.url} rel="noopener">{plan.title} ({plan.planCode})</a> · retrieved {fmtDate(plan.retrievedAt)} · subject coding levels and
          pathway fit are estimated from subject titles. This is a planning aid, not enrolment advice: confirm with your program adviser.
        </p>
        <div className="gate-actions">
          <AsyncButton success="Saved to My roadmaps" onClick={async () => savePlan(plan, road, state)}>
            Save this roadmap <span className="arrow" aria-hidden="true">→</span>
          </AsyncButton>
          <button type="button" className="btn btn-quiet" onClick={() => downloadCsv(plan, road)}>
            Download planner (CSV)
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => window.print()}>
            Print
          </button>
        </div>
      </section>
    </>
  );
}

const SAVED = "uniwatch.pathways.v1";
async function savePlan(plan: ProgramPlan, road: Roadmap, state: { picked: string[]; coding: number }) {
  const list = JSON.parse(localStorage.getItem(SAVED) ?? "[]");
  list.unshift({ savedAt: new Date().toISOString(), plan: plan.planCode, title: plan.title, combination: road.combination.label, picked: state.picked, coding: state.coding, subjects: road.selected.map((s) => ({ code: s.subject.code, semester: s.semester })) });
  localStorage.setItem(SAVED, JSON.stringify(list.slice(0, 20)));
}

function downloadCsv(plan: ProgramPlan, road: Roadmap) {
  const rows = [["Year", "Semester", "Code", "Subject", "Credit points", "Category", "Stream", "Fit (0-10)", "Coding (0-10, est.)"]];
  for (const s of road.selected) rows.push([String(s.year), String(s.semester), s.subject.code, s.subject.title, String(s.subject.cp), CAT[s.category].label, s.stream ?? "", s.score.suitability.toFixed(2), String(s.score.coding)]);
  rows.push([], ["Total", "", "", "", String(road.totalCp)], ["Combination", road.combination.label], ["Source", plan.url], ["Retrieved", plan.retrievedAt]);
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `${plan.planCode}-roadmap.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
