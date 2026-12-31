import { useEffect, useMemo, useState } from "react";
import { resolveReview, undoChange } from "../../updater/admin.ts";
import { MemoryStore } from "../../updater/store.ts";
import { FIELD_LABELS, type FactField } from "../../updater/types.ts";
import { AsyncButton } from "../components/AsyncButton.tsx";
import { db, loadAdminSnapshot, loadCoverage, MODE, type AdminSnapshot, type Coverage } from "../lib/data.ts";
import { fmtDate, usd } from "../lib/format.ts";
import { href } from "../lib/router.ts";

const label = (f: string) => (f === "status" ? "Status" : (FIELD_LABELS[f as FactField] ?? f));
const STATUS: Record<string, string> = { ok: "OK", pending_review: "May have changed", unverified: "Couldn't verify", closed: "Closed" };
const short = (s: string | null, n = 90) => (!s ? "—" : STATUS[s] ?? (s.length > n ? s.slice(0, n) + "…" : s));

/** Static mode: actions run on an in-browser copy of the test run (nothing is saved). */
function useActions(snap: AdminSnapshot | null, setSnap: (s: AdminSnapshot) => void) {
  return useMemo(() => {
    if (!snap) return null;
    if (MODE === "live") {
      const reload = async () => setSnap(await loadAdminSnapshot());
      return {
        resolve: async (id: string, d: "approved" | "rejected") => {
          const { error } = await (await db())!.rpc("admin_resolve_review", { p_review_id: id, p_decision: d });
          if (error) throw new Error(error.message);
          await reload();
        },
        undo: async (id: string) => {
          const { error } = await (await db())!.rpc("admin_undo", { p_history_id: id });
          if (error) throw new Error(error.message);
          await reload();
        },
      };
    }
    const store = new MemoryStore(snap.courses);
    store.reviews = structuredClone(snap.reviews);
    store.history = structuredClone(snap.history);
    const sync = async () => setSnap({ ...snap, courses: await store.listCourses(), reviews: await store.listReviews(), history: await store.listHistory() });
    return {
      resolve: async (id: string, d: "approved" | "rejected") => {
        await resolveReview(store, id, d);
        await sync();
      },
      undo: async (id: string) => {
        await undoChange(store, id);
        await sync();
      },
    };
  }, [snap === null]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function Admin() {
  const [snap, setSnap] = useState<AdminSnapshot | null>(null);
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [error, setError] = useState("");
  const [authed, setAuthed] = useState(MODE === "static");
  const actions = useActions(snap, setSnap);

  useEffect(() => {
    if (MODE === "live") {
      let unsubscribe = () => {};
      db()!.then((supabase) => {
        supabase.auth.getSession().then(({ data }) => setAuthed(!!data.session));
        const { data } = supabase.auth.onAuthStateChange((_e, s) => setAuthed(!!s));
        unsubscribe = () => data.subscription.unsubscribe();
      });
      return () => unsubscribe();
    }
  }, []);
  useEffect(() => {
    if (authed) {
      loadAdminSnapshot().then(setSnap).catch((e) => setError(e.message ?? String(e)));
      loadCoverage().then(setCoverage);
    }
  }, [authed]);

  if (!authed) return <SignIn />;
  if (error) return <main className="grid page"><p className="span-all">Couldn't load: {error}</p></main>;
  if (!snap || !actions) return <main className="grid page"><p className="span-all soft">Loading…</p></main>;

  const title = (id: string) => snap.courses.find((c) => c.id === id);
  const open = snap.reviews.filter((r) => !r.resolution);
  const failing = snap.courses.filter((c) => c.status === "unverified" || c.flagged);
  const spent = snap.logs.reduce((s, l) => s + l.costUsd, 0);
  const free = snap.monthlyLimitUsd === 0;
  const stopped = !free && spent >= snap.monthlyLimitUsd;
  const recent = [...snap.history].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);

  return (
    <main className="grid page admin">
      <h1 className="t-title page-head">Updates</h1>
      {MODE === "static" && (
        <p className="note span-all t-label" role="status">
          <strong>{snap.label}</strong>
          This page is showing the test run on RMIT, ANU and Auckland with fake changes (see the README). Buttons work on a copy in this tab only. Live
          data appears here once the database and scheduler are online.
        </p>
      )}

      <dl className="admin-stats span-all">
        <div>
          <dt className="t-label soft">Awaiting review</dt>
          <dd className="t-title">{open.length}</dd>
        </div>
        <div>
          <dt className="t-label soft">Failed checks</dt>
          <dd className="t-title">{failing.length}</dd>
        </div>
        <div>
          <dt className="t-label soft">Cost this month</dt>
          <dd className="t-title">
            {usd(spent)} <span className="t-label soft">of {usd(snap.monthlyLimitUsd)}</span>
          </dd>
          <dd className="t-label">{free ? "Free mode: automatic checks running, paid reads off" : stopped ? "Automatic checks stopped at the limit" : "Automatic checks running"}</dd>
        </div>
      </dl>

      {coverage && (
        <section className="span-all admin-sec" aria-labelledby="cv-h">
          <h2 id="cv-h" className="t-title">Worldwide coverage</h2>
          <p className="soft">
            {coverage.universities_checked.toLocaleString("en")} universities visited · {coverage.universities_with_courses.toLocaleString("en")} with course
            details · {coverage.courses.toLocaleString("en")} courses · {coverage.pending.toLocaleString("en")} pages waiting to be read ·{" "}
            {coverage.rejected.toLocaleString("en")} pages rejected (not a degree page, or too few facts)
          </p>
        </section>
      )}

      {snap.alerts.length > 0 && (
        <section className="span-all admin-sec" aria-labelledby="al-h">
          <h2 id="al-h" className="t-label soft">Alerts</h2>
          <ul className="admin-list">
            {snap.alerts.slice(0, 8).map((a, i) => (
              <li key={i}>
                <span className="t-label soft">{fmtDate(a.at)}</span> {a.message}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="span-all admin-sec" aria-labelledby="rv-h">
        <h2 id="rv-h" className="t-title">Awaiting review</h2>
        {!open.length && <p className="soft">Nothing to review.</p>}
        <ul className="admin-cards">
          {open.map((r) => {
            const c = title(r.courseId);
            return (
              <li key={r.id} className="admin-card">
                <p className="t-label soft">
                  {c?.universityName} · seen {fmtDate(r.createdAt)}
                </p>
                <p className="t-strong">{c ? <a href={href.course(c.id)}>{c.facts.title}</a> : r.courseId}</p>
                <p className="t-label">{r.reason}</p>
                <ul className="diff">
                  {r.changes.map((ch) => (
                    <li key={ch.field}>
                      <span className="t-label soft">{label(ch.field)}</span>
                      <span>
                        <s className="soft">{short(ch.oldValue, 400)}</s> → {short(ch.newValue, 400)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="admin-actions">
                  <AsyncButton success="Published" onClick={() => actions.resolve(r.id, "approved")}>Publish change</AsyncButton>
                  <AsyncButton quiet success="Kept old version" onClick={() => actions.resolve(r.id, "rejected")}>Keep old version</AsyncButton>
                  {c && <a className="link t-label" href={c.url} rel="noopener">Official page <span className="arrow" aria-hidden="true">↗</span></a>}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="span-all admin-sec" aria-labelledby="fl-h">
        <h2 id="fl-h" className="t-title">Failed checks</h2>
        {!failing.length && <p className="soft">No failing pages.</p>}
        <ul className="admin-list">
          {failing.map((c) => (
            <li key={c.id}>
              <span className="t-strong">{c.facts.title}</span> <span className="soft">· {c.universityName}</span>
              <br />
              <span className="t-label soft">
                {c.failCount} failed {c.failCount === 1 ? "check" : "checks"} · {c.flagged ? "flagged after 3 retries" : `next retry ${fmtDate(c.retryAt)}`} ·{" "}
                <a href={c.url} rel="noopener">official page</a>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="span-all admin-sec" aria-labelledby="hi-h">
        <h2 id="hi-h" className="t-title">Change history</h2>
        <div className="table-wrap">
          <table className="history t-label">
            <thead>
              <tr>
                <th>Date</th>
                <th>Course</th>
                <th>Field</th>
                <th>Old</th>
                <th>New</th>
                <th>How</th>
                <th>Source</th>
                <th><span className="visually-hidden">Undo</span></th>
              </tr>
            </thead>
            <tbody>
              {recent.map((h) => (
                <tr key={h.id} className={h.undoneBy ? "undone" : undefined}>
                  <td>{fmtDate(h.at)}</td>
                  <td>{title(h.courseId)?.facts.title ?? h.courseId}</td>
                  <td>{label(h.field)}</td>
                  <td>{short(h.oldValue, 60)}</td>
                  <td>{short(h.newValue, 60)}</td>
                  <td>{h.method.replace("_", " ")}</td>
                  <td>{h.source.startsWith("http") ? <a href={h.source} rel="noopener">page</a> : h.source}</td>
                  <td>
                    {h.method !== "undo" && !h.undoneBy && (
                      <AsyncButton quiet className="btn-small" success="Undone" onClick={() => actions.undo(h.id)}>
                        Undo
                      </AsyncButton>
                    )}
                    {h.undoneBy && <span className="soft">undone</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="span-all admin-sec" aria-labelledby="lg-h">
        <h2 id="lg-h" className="t-title">Check log</h2>
        <ul className="admin-list t-label">
          {[...snap.logs].reverse().slice(0, 30).map((l) => (
            <li key={l.id}>
              <span className="soft">{fmtDate(l.at)}</span> · <strong>{l.outcome.replace(/_/g, " ")}</strong> · {title(l.courseId)?.facts.title ?? l.courseId}
              <br />
              <span className="soft">{l.detail}</span>
              {l.costUsd > 0 && <span className="soft"> · {usd(l.costUsd)}</span>}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function SignIn() {
  const [email, setEmail] = useState("");
  return (
    <main className="grid page">
      <h1 className="t-title page-head">Admin sign-in</h1>
      <form
        className="span-all signin"
        onSubmit={(e) => e.preventDefault()}
      >
        <label className="field">
          <span className="t-label soft">Email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <AsyncButton
          success="Check your email for the link"
          onClick={async () => {
            const { error } = await (await db())!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href } });
            if (error) throw new Error(error.message);
          }}
        >
          Email me a sign-in link
        </AsyncButton>
      </form>
    </main>
  );
}
