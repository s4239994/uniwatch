import { useEffect, useMemo, useState } from "react";
import { loadCountries, loadCourses, loadIndex, type IndexRow } from "../lib/data.ts";
import { nf } from "../lib/format.ts";
import { href } from "../lib/router.ts";

const PAGE = 60;
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function Search({ q: q0, cc: cc0 }: { q: string; cc: string }) {
  const [rows, setRows] = useState<IndexRow[] | null>(null);
  const [countries, setCountries] = useState<Record<string, { name: string; count: number }>>({});
  const [withCourses, setWithCourses] = useState<Set<string>>(new Set());
  const [q, setQ] = useState(q0);
  const [cc, setCc] = useState(cc0);
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState("");

  useEffect(() => {
    loadIndex().then(setRows).catch((e) => setError(String(e.message ?? e)));
    loadCountries().then(setCountries).catch(() => {});
    loadCourses()
      .then((cs) => setWithCourses(new Set(cs.map((c) => c.universityId))))
      .catch(() => {});
  }, []);

  // Keep the URL in step so results can be shared.
  useEffect(() => {
    const t = setTimeout(() => history.replaceState(null, "", href.search(q, cc)), 250);
    setShown(PAGE);
    return () => clearTimeout(t);
  }, [q, cc]);

  const results = useMemo(() => {
    if (!rows) return [];
    const terms = norm(q).split(/\s+/).filter(Boolean);
    const list = rows.filter(([, name, c, city, aka]) => {
      if (cc && c !== cc) return false;
      const hay = norm(`${name} ${city} ${aka}`);
      return terms.every((t) => hay.includes(t));
    });
    // Universities with course details first, then by name.
    return list.sort((a, b) => Number(withCourses.has(b[0])) - Number(withCourses.has(a[0])));
  }, [rows, q, cc, withCourses]);

  const sortedCountries = useMemo(() => Object.entries(countries).sort((a, b) => a[1].name.localeCompare(b[1].name)), [countries]);

  return (
    <main className="grid page">
      <h1 className="t-title page-head">Find a university</h1>
      <div className="search-bar">
        <label className="field field-q">
          <span className="t-label soft">Name or city</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Melbourne, Tokyo, Sorbonne" autoFocus />
        </label>
        <label className="field field-cc">
          <span className="t-label soft">Country</span>
          <select value={cc} onChange={(e) => setCc(e.target.value)}>
            <option value="">All countries</option>
            {sortedCountries.map(([code, c]) => (
              <option key={code} value={code}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="t-label soft results-count" aria-live="polite">
        {error ? `Couldn't load the list: ${error}` : rows ? `${nf.format(results.length)} universities` : "Loading the list…"}
      </p>
      <ul className="results">
        {results.slice(0, shown).map(([id, name, c, city]) => (
          <li key={id}>
            <a className="result" href={href.uni(id)}>
              <span className="result-name">{name}</span>
              <span className="t-label soft">
                {[city, countries[c]?.name ?? c].filter(Boolean).join(", ")}
                {withCourses.has(id) && <span className="result-tag"> · Course details</span>}
              </span>
              <span className="arrow soft" aria-hidden="true">
                →
              </span>
            </a>
          </li>
        ))}
      </ul>
      {results.length > shown && (
        <p className="more">
          <button type="button" className="btn btn-quiet" onClick={() => setShown((s) => s + PAGE)}>
            Show more
          </button>
        </p>
      )}
    </main>
  );
}
