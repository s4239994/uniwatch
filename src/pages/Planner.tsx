// The pathway planner: JAE Strategic Academic Pathway Planning framework.
// Passion & aptitude questionnaire (D06) -> MCDA pathway scores (section 5) ->
// weighted subject selection with credit and rule validation (section 6) ->
// alternative six-semester roadmaps (D09) with the acceptance gate (section 10).
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { scorePathways, type StudentInput } from "../../updater/curriculum/mcda.ts";
import { planRoadmaps, type Category, type Roadmap } from "../../updater/curriculum/optimizer.ts";
import { CRITERIA, DEFAULT_WEIGHTS, PATHWAYS, type CriterionId, type Weights } from "../../updater/curriculum/pathways.ts";
import type { ProgramPlan } from "../../updater/curriculum/types.ts";
import { AsyncButton } from "../components/AsyncButton.tsx";
import { fmtDate } from "../lib/format.ts";
import { DEFAULT_PLAN, loadPlan, loadPlanIndex, type PlanSummary } from "../lib/plans.ts";

const STORE = "uniwatch.planner.v1";
type Own = Record<string, { passion: number; career: number; aptitude: number }>;
interface State {
  plan: string;
  picked: string[];
  own: Own;
  coding: number;
  weights: Weights;
}
const initial = (plan: string): State => ({ plan, picked: [], own: {}, coding: 5, weights: { ...DEFAULT_WEIGHTS } });
function load(plan: string): State {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? "null") as State | null;
    return s ? { ...initial(plan), ...s, plan: plan || s.plan } : initial(plan);
  } catch {
    return initial(plan);
  }
}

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

export function Planner({ planCode }: { planCode: string }) {
  const [state, setState] = useState<State>(() => load(planCode || DEFAULT_PLAN));
  const [plan, setPlan] = useState<ProgramPlan | null | undefined>(undefined);
  const [index, setIndex] = useState<PlanSummary[]>([]);
  const [alt, setAlt] = useState(0);
  const [showWeights, setShowWeights] = useState(false);

  useEffect(() => {
    loadPlanIndex().then(setIndex);
  }, []);
  useEffect(() => {
    setPlan(undefined);
    loadPlan(state.plan).then(setPlan);
  }, [state.plan]);
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch {
      /* private mode */
    }
  }, [state]);

  const input: StudentInput = useMemo(() => {
    const ratings: StudentInput["ratings"] = {};
    for (const p of PATHWAYS) ratings[p.id] = state.picked.includes(p.id) ? (state.own[p.id] ?? { passion: 7, career: 6, aptitude: 5 }) : { passion: 2, career: 2, aptitude: 2 };
    return { ratings, codingPreference: state.coding, weights: state.weights };
  }, [state]);
  const scores = useMemo(() => scorePathways(input), [input]);
  const roadmaps = useMemo(() => (plan && state.picked.length ? planRoadmaps(plan, scores, state.coding, 3) : []), [plan, scores, state.coding, state.picked.length]);
  const road = roadmaps[Math.min(alt, roadmaps.length - 1)];

  const set = (patch: Partial<State>) => setState((s) => ({ ...s, ...patch }));
  const toggle = (id: string) =>
    set({ picked: state.picked.includes(id) ? state.picked.filter((x) => x !== id) : state.picked.length >= 5 ? state.picked : [...state.picked, id] });
  const rate = (id: string, k: "passion" | "career" | "aptitude", v: number) =>
    set({ own: { ...state.own, [id]: { ...(state.own[id] ?? { passion: 7, career: 6, aptitude: 5 }), [k]: v } } });

  return (
    <main className="planner">
      <header className="grid planner-head">
        <div className="page-band" aria-hidden="true" />
        <p className="t-label eyebrow span-all">Pathway planner</p>
        <h1 className="t-display planner-title">Plan subjects around what you love.</h1>
        <p className="t-body soft measure planner-lede">
          Rate the career areas that excite you and how much you enjoy coding. The planner scores 12 pathways with weighted criteria, then picks the
          best valid set of subjects from the official study plan: every credit point counted, compulsory subjects kept, six semesters laid out.
        </p>
        <label className="field plan-select">
          <span className="t-label soft">Program and study plan</span>
          <select value={state.plan} onChange={(e) => set({ plan: e.target.value })}>
            {!index.some((p) => p.planCode === state.plan) && (
              <option value={state.plan}>{plan ? `${plan.title} · ${plan.planCode} · ${plan.totalCp} CP` : state.plan}</option>
            )}
            {[...index]
              .sort((a, b) => a.title.localeCompare(b.title))
              .map((p) => (
                <option key={p.planCode} value={p.planCode}>
                  {p.title} · {p.planCode} · {p.totalCp} CP
                </option>
              ))}
          </select>
        </label>
      </header>

      <section className="grid planner-step" aria-labelledby="s1">
        <div className="step-side">
          <span className="step-num-lg">1</span>
          <h2 id="s1" className="t-title">What excites you?</h2>
          <p className="soft">Pick up to five career areas, then rate each one. Everything else counts as low interest.</p>
        </div>
        <ul className="path-grid">
          {PATHWAYS.map((p) => {
            const on = state.picked.includes(p.id);
            const own = state.own[p.id] ?? { passion: 7, career: 6, aptitude: 5 };
            return (
              <li key={p.id} className={`path-card ${on ? "is-on" : ""}`} style={{ "--pc": p.color } as CSSProperties}>
                <button type="button" className="path-toggle" aria-pressed={on} onClick={() => toggle(p.id)}>
                  <span className="t-label path-id">{p.id}</span>
                  <span className="path-name">{p.name}</span>
                  <span className="t-label soft path-blurb">{p.blurb}</span>
                  <span className="meter t-label" title={`Coding intensity: ${p.intensityLabel}`}>
                    <span className="meter-bar">
                      <span style={{ width: `${p.intensity * 10}%` }} />
                    </span>
                    Coding: {p.intensityLabel.toLowerCase()}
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
          })}
        </ul>
      </section>

      <section className="grid planner-step" aria-labelledby="s2">
        <div className="step-side">
          <span className="step-num-lg">2</span>
          <h2 id="s2" className="t-title">How much do you enjoy coding?</h2>
          <p className="soft">Compulsory programming stays in your plan either way; this only shapes which options suit you.</p>
        </div>
        <div className="coding-box">
          <input aria-label="Coding preference" type="range" min={0} max={10} step={0.5} value={state.coding} onChange={(e) => set({ coding: Number(e.target.value) })} />
          <div className="coding-scale t-label soft">
            <span>As little as possible</span>
            <strong className="coding-val">{state.coding}/10</strong>
            <span>All day, every day</span>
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

      {!state.picked.length ? (
        <section className="grid planner-step">
          <p className="span-all note">Pick at least one career area above to see your pathway scores and roadmap.</p>
        </section>
      ) : (
        <>
          <section className="grid planner-step" aria-labelledby="s3">
            <div className="step-side">
              <span className="step-num-lg">3</span>
              <h2 id="s3" className="t-title">Your pathway scores</h2>
              <p className="soft">
                S<sub>j</sub> = Σ w<sub>i</sub>·r<sub>ij</sub>: each criterion rated 0-10 and weighted. Employment and higher-study ratings are
                illustrative defaults.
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
                    {CRITERIA.map((c) => {
                      const total = Object.values(state.weights).reduce((a, b) => a + b, 0);
                      return (
                        <tr key={c.id}>
                          <td>{c.label}</td>
                          <td>{Math.round((state.weights[c.id] / total) * 100)}%</td>
                          {scores.slice(0, 3).map((s) => (
                            <td key={s.pathway.id}>{s.ratings[c.id as CriterionId]}</td>
                          ))}
                        </tr>
                      );
                    })}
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

          <section className="grid planner-step" aria-labelledby="s4">
            <div className="step-side">
              <span className="step-num-lg">4</span>
              <h2 id="s4" className="t-title">Your six-semester roadmap</h2>
              <p className="soft">
                The best valid combination maximises Z = Σ S<sub>i</sub>·x<sub>i</sub> with Σ C<sub>i</sub>·x<sub>i</sub> = {plan?.totalCp ?? 288} CP. Compare
                alternatives below.
              </p>
            </div>
            <div className="roadmap-area">
              {plan === undefined && <p className="soft">Loading the official study plan…</p>}
              {plan === null && <p className="note">This study plan could not be loaded.</p>}
              {plan && !road && <p className="note">No valid combination found for this plan. The official rules may need a manual check.</p>}
              {plan && road && <RoadmapView plan={plan} roadmaps={roadmaps} road={road} alt={alt} setAlt={setAlt} state={state} />}
            </div>
          </section>
        </>
      )}
    </main>
  );
}

function RoadmapView({ plan, roadmaps, road, alt, setAlt, state }: { plan: ProgramPlan; roadmaps: Roadmap[]; road: Roadmap; alt: number; setAlt: (n: number) => void; state: State }) {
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
async function savePlan(plan: ProgramPlan, road: Roadmap, state: State) {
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
