// Headline that comes in letter by letter; the accent word arrives as one piece in
// an animated gradient (React Bits GradientText). Screen readers get the full text
// from aria-label; the split letters are hidden from them. Plays once per page load.
import { useState, type CSSProperties } from "react";
import GradientText from "./rb/GradientText.tsx";

export interface Part {
  text: string;
  accent?: boolean;
}

export const STAGGER_MS = 30;
export const ACCENT_COLORS = ["#8f8cff", "#22d3ee", "#f472b6", "#8f8cff"];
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
      {parts.map((part, pi) => {
        if (part.accent) {
          const at = i;
          i += part.text.length;
          return (
            <span key={pi} aria-hidden="true" className="ch accent-word accent-reveal" style={{ "--i": at } as CSSProperties}>
              <GradientText colors={ACCENT_COLORS} animationSpeed={6} glow={0.35}>
                {part.text}
              </GradientText>
            </span>
          );
        }
        return (
          <span key={pi} aria-hidden="true">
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
        );
      })}
    </h1>
  );
}

export const letterCount = (parts: Part[]) => parts.map((p) => p.text.replace(/\s/g, "")).join("").length;
