// Headline that comes in letter by letter. Screen readers get the full text from
// aria-label; the split letters are hidden from them. Plays once per page load.
import { useState, type CSSProperties } from "react";

export interface Part {
  text: string;
  accent?: boolean;
}

export const STAGGER_MS = 30;
let played = false;

export function RevealHeadline({ parts, className = "" }: { parts: Part[]; className?: string }) {
  const full = parts.map((p) => p.text).join("");
  // Decided once per mount, so later re-renders do not cut the animation short.
  const [animate] = useState(() => {
    const first = !played;
    played = true;
    return first;
  });
  let i = 0;
  return (
    <h1 className={`${className} ${animate ? "reveal" : ""}`} aria-label={full}>
      {parts.map((part, pi) => (
        <span key={pi} className={part.accent ? "accent-word" : undefined} aria-hidden="true">
          {part.text.split(/(\s+)/).map((word, wi) =>
            /^\s+$/.test(word) ? (
              " "
            ) : (
              <span key={wi} className="word">
                {[...word].map((ch, ci) => (
                  <span key={ci} className="ch" style={{ "--i": i++ } as CSSProperties}>
                    {ch}
                  </span>
                ))}
              </span>
            ),
          )}
        </span>
      ))}
    </h1>
  );
}

export const letterCount = (parts: Part[]) => parts.map((p) => p.text.replace(/\s/g, "")).join("").length;
