import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Course } from "../../updater/types.ts";
import { CardFan } from "../components/CardFan.tsx";
import { HowItWorks } from "../components/HowItWorks.tsx";
import { letterCount, RevealHeadline, STAGGER_MS, type Part } from "../components/RevealHeadline.tsx";
import { loadCourses, loadUniMeta } from "../lib/data.ts";
import { nf } from "../lib/format.ts";
import { href } from "../lib/router.ts";
import { fade, prefersReducedMotion, subscribe } from "../lib/scene.ts";

const HEADLINE: Part[] = [{ text: "Every course, " }, { text: "checked", accent: true }, { text: "." }];
const FAN_IDS = ["anu-aacom", "rmit-bachelor-of-computer-science-bp094", "auckland-bachelor-of-science-bsc"];

export function Home() {
  const [meta, setMeta] = useState<{ total: number; countries: number } | null>(null);
  const [fan, setFan] = useState<Course[]>([]);
  const heroRef = useRef<HTMLElement>(null);
  const darkRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const foreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadUniMeta().then(setMeta).catch(() => {});
    // The card fan loads after the text is on screen.
    const t = setTimeout(() => {
      loadCourses()
        .then((all) => {
          const picked = FAN_IDS.map((id) => all.find((c) => c.id === id)).filter((c): c is Course => !!c);
          setFan(picked.length === 3 ? picked : all.filter((c, i, a) => a.findIndex((x) => x.universityId === c.universityId) === i).slice(0, 3));
        })
        .catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, []);

  // Scroll-linked: dark -> light, plus two parallax layers. Transform and opacity only.
  useEffect(() => {
    const reduced = prefersReducedMotion();
    return subscribe((y) => {
      const hero = heroRef.current;
      if (!hero) return;
      const p = Math.min(1, Math.max(0, y / (hero.offsetHeight * 0.9)));
      if (darkRef.current) darkRef.current.style.opacity = String(fade.darkLayer(p));
      if (textRef.current) textRef.current.style.opacity = String(fade.heroText(p));
      document.documentElement.style.setProperty("--p", p.toFixed(3));
      if (reduced) return;
      const inView = y < hero.offsetHeight * 1.2;
      if (backRef.current && inView) backRef.current.style.transform = `translate3d(0, ${y * 0.35}px, 0)`;
      if (foreRef.current && inView) foreRef.current.style.transform = `translate3d(0, ${y * -0.18}px, 0)`;
    });
  }, []);

  const n = letterCount(HEADLINE);
  const afterHeadline = (offset: number) => ({ "--delay": `${Math.round(n * STAGGER_MS * 0.6 + offset)}ms` }) as CSSProperties;

  return (
    <>
      <div className="stage-dark" ref={darkRef} aria-hidden="true" />
      <section className="hero" ref={heroRef} aria-labelledby="hero-h">
        {/* Back layer: the page's own column lines, moving slower than the content. */}
        <div className="hero-back" ref={backRef} aria-hidden="true">
          <div className="grid">
            {Array.from({ length: 12 }, (_, i) => (
              <span key={i} />
            ))}
          </div>
        </div>
        <div className="grid hero-grid">
          <div className="hero-text" ref={textRef} id="hero-h">
            <RevealHeadline parts={HEADLINE} className="t-display hero-h" />
            <p className="t-body hero-sentence fade-in measure" style={afterHeadline(0)}>
              Search {meta ? nf.format(meta.total) : "24,904"} universities in {meta?.countries ?? 218} countries. Fees, entry scores and deadlines come from
              each university's official page, and every course shows when we last checked it.
            </p>
            <div className="hero-actions fade-in" style={afterHeadline(150)}>
              <a className="btn" href={href.search()}>
                Search universities <span className="arrow" aria-hidden="true">→</span>
              </a>
              <a className="link t-label" href="#how">
                How checking works
              </a>
            </div>
          </div>
          <div className="hero-fore" ref={foreRef}>
            <CardFan courses={fan} />
          </div>
        </div>
      </section>
      <HowItWorks />
      <Coverage total={meta?.total} countries={meta?.countries} />
    </>
  );
}

function Coverage({ total, countries }: { total?: number; countries?: number }) {
  return (
    <section className="grid section" aria-labelledby="cov-h">
      <h2 id="cov-h" className="t-title section-head">
        What's in here
      </h2>
      <dl className="coverage">
        <div>
          <dt className="t-label soft">Universities</dt>
          <dd className="t-title">{total ? nf.format(total) : "—"}</dd>
          <dd className="t-body soft measure">From the open Hipo domain list and Wikidata (Wikipedia's database), refreshed monthly.</dd>
        </div>
        <div>
          <dt className="t-label soft">Countries</dt>
          <dd className="t-title">{countries ?? "—"}</dd>
          <dd className="t-body soft measure">Every university links to its official website and, where one exists, its Wikipedia article.</dd>
        </div>
        <div>
          <dt className="t-label soft">Course details</dt>
          <dd className="t-title">3 universities</dd>
          <dd className="t-body soft measure">RMIT, ANU and the University of Auckland so far, read straight from their course pages. More are added one university at a time.</dd>
        </div>
      </dl>
      <p className="span-all coverage-cta">
        <a className="link" href={href.search()}>
          Find a university <span className="arrow" aria-hidden="true">→</span>
        </a>
      </p>
    </section>
  );
}
