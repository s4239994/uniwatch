// Pinned for one screen of scrolling while the five update rules step through.
// With reduced motion it is a plain list.
import { useEffect, useRef, useState } from "react";
import { fade, prefersReducedMotion, subscribe } from "../lib/scene.ts";

const STEPS = [
  { k: "Nothing changed", t: "We compare the page first", d: "If the official page is the same as last time, only the last-checked date moves. Nothing else runs." },
  { k: "Small change", t: "Published straight away", d: "A new description or careers list goes live automatically, with the old version kept in the history." },
  { k: "Fees, scores, subjects, deadlines", t: "Read twice before it goes live", d: "We read the official page a second time. If both reads match and the change looks normal, it goes live. If not, you see “This may have changed, check the official page” until a person confirms it." },
  { k: "Page missing or failing", t: "We keep the last good version", d: "The course is marked “couldn't verify” and retried three times over a week. One failed check never removes a course." },
  { k: "Course closed", t: "Marked closed, with alternatives", d: "Only when the university's page says so, twice. We suggest similar courses instead." },
];

export function HowItWorks() {
  const outer = useRef<HTMLElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [reduced] = useState(prefersReducedMotion);

  useEffect(() => {
    if (reduced) return;
    return subscribe((y, vh) => {
      const el = outer.current;
      if (!el) return;
      const top = el.offsetTop;
      // Fade the content in as the background finishes turning light.
      const hero = document.querySelector<HTMLElement>(".hero");
      if (hero && inner.current) {
        const p = Math.min(1, Math.max(0, y / (hero.offsetHeight * 0.9)));
        inner.current.style.opacity = String(fade.nextText(p));
      }
      const q = (y - top) / Math.max(1, el.offsetHeight - vh);
      const s = Math.min(STEPS.length - 1, Math.max(0, Math.floor(q * STEPS.length)));
      setStep((prev) => (prev === s ? prev : s));
    });
  }, [reduced]);

  if (reduced)
    return (
      <section className="grid section" id="how" aria-labelledby="how-h">
        <h2 id="how-h" className="t-title section-head">
          How checking works
        </h2>
        <ol className="how-list span-all">
          {STEPS.map((s) => (
            <li key={s.k}>
              <p className="t-label soft">{s.k}</p>
              <p className="t-strong">{s.t}</p>
              <p className="soft measure">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>
    );

  return (
    <section className="how" id="how" ref={outer} aria-labelledby="how-h">
      <div className="how-pin">
        <div className="grid how-grid" ref={inner}>
          <div className="how-side">
            <h2 id="how-h" className="t-title">
              How checking works
            </h2>
            <ol className="how-steps t-label" aria-label="Rules">
              {STEPS.map((s, i) => (
                <li key={s.k} aria-current={i === step ? "step" : undefined}>
                  <span className="how-num">{i + 1}</span>
                  {s.k}
                </li>
              ))}
            </ol>
          </div>
          <div className="how-stage" aria-live="polite">
            {STEPS.map((s, i) => (
              <article key={s.k} className="how-card" data-state={i === step ? "on" : i < step ? "past" : "next"} aria-hidden={i !== step}>
                <p className="t-label soft">{s.k}</p>
                <h3 className="t-title">{s.t}</h3>
                <p className="t-body soft measure">{s.d}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
