import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from "react";

// Below the fold, with the count-up animation library: loaded separately.
const Coverage = lazy(() => import("../components/Coverage.tsx"));
import type { Course } from "../../updater/types.ts";
import { CardFan } from "../components/CardFan.tsx";
import { CtaBand, PathwayGallery, PlannerSteps } from "../components/HomeSections.tsx";
import { HowItWorks } from "../components/HowItWorks.tsx";
import { letterCount, RevealHeadline, STAGGER_MS, type Part } from "../components/RevealHeadline.tsx";
import Aurora from "../components/rb/Aurora.tsx";
import ClickSpark from "../components/rb/ClickSpark.tsx";
import { loadCoursesByIds, loadUniMeta } from "../lib/data.ts";
import { nf } from "../lib/format.ts";
import { href } from "../lib/router.ts";
import { fade, prefersReducedMotion, subscribe } from "../lib/scene.ts";

const HEADLINE: Part[] = [{ text: "Plan your degree around what you " }, { text: "love", accent: true }, { text: "." }];
const FAN_IDS = ["anu-aacom", "rmit-bachelor-of-computer-science-bp094", "auckland-bachelor-of-science-bsc"];

export function Home() {
  const [meta, setMeta] = useState<{ total: number; countries: number } | null>(null);
  const [fan, setFan] = useState<Course[]>([]);
  const heroRef = useRef<HTMLElement>(null);
  const darkRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const foreRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadUniMeta().then(setMeta).catch(() => {});
    // The card fan loads after the text is on screen.
    const t = setTimeout(() => {
      loadCoursesByIds(FAN_IDS)
        .then((all) => setFan(FAN_IDS.map((id) => all.find((c) => c.id === id)).filter((c): c is Course => !!c)))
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
      // The first section after the hero only appears once the background is light.
      if (nextRef.current) nextRef.current.style.opacity = String(fade.nextText(p));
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
        {/* Moving colour: React Bits Aurora (WebGL, pauses off screen, still when motion is reduced). */}
        <div className="hero-aurora" aria-hidden="true">
          <Aurora colorStops={["#5650e4", "#22d3ee", "#ec4899"]} amplitude={1} blend={0.6} height={0.34} layers={2} glow={0.6} opacity={0.75} speed={0.6} />
        </div>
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
              Rate your passions, career goals and how much you enjoy coding. We score 12 career pathways and build a credit-checked, six-semester subject
              plan from the official curriculum, with {meta ? nf.format(meta.total) : "24,904"} universities to explore.
            </p>
            <div className="hero-actions fade-in" style={afterHeadline(150)}>
              <ClickSpark sparkColor={["#8f8cff", "#22d3ee", "#f472b6"]} sparkCount={10} sparkRadius={26} style={{ width: "auto", height: "auto", display: "inline-flex" }}>
                <a className="btn btn-glow" href={href.planner()}>
                  Build my pathway plan <span className="arrow" aria-hidden="true">→</span>
                </a>
              </ClickSpark>
              <a className="link t-label" href={href.search()}>
                Browse universities
              </a>
            </div>
          </div>
          <div className="hero-fore" ref={foreRef}>
            <CardFan courses={fan} />
          </div>
        </div>
      </section>
      <div ref={nextRef} className="after-hero">
        <PlannerSteps />
      </div>
      <PathwayGallery />
      <HowItWorks />
      <Suspense fallback={<section className="grid section" style={{ minHeight: 420 }} />}>
        <Coverage total={meta?.total} countries={meta?.countries} />
      </Suspense>
      <CtaBand />
    </>
  );
}

