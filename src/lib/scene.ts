// One requestAnimationFrame loop for all scroll-linked motion. It only runs
// after a scroll or resize, reads scroll position once per frame, and hands it
// to subscribers that write transform/opacity. It never blocks or replaces scrolling.
type Sub = (scrollY: number, vh: number) => void;
const subs = new Set<Sub>();
let queued = false;

function frame() {
  queued = false;
  const y = window.scrollY;
  const vh = window.innerHeight;
  for (const s of subs) s(y, vh);
}
function request() {
  if (!queued) {
    queued = true;
    requestAnimationFrame(frame);
  }
}

export function subscribe(s: Sub): () => void {
  if (!subs.size) {
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
  }
  subs.add(s);
  request();
  return () => {
    subs.delete(s);
    if (!subs.size) {
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
    }
  };
}

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Opacity curves for the dark -> light fade, shared with the contrast check script.
 * p = how far the visitor has scrolled out of the first screen (0..1).
 */
export const fade = {
  // Text and the colour change never overlap: hero text leaves first, the
  // background changes, then the next section arrives on the light background.
  darkLayer: (p: number) => 1 - smooth(0.3, 0.7, p),
  heroText: (p: number) => 1 - smooth(0, 0.2, p),
  nextText: (p: number) => smooth(0.72, 0.9, p),
};
