// Button for actions that take time: shows loading, then success or an error,
// inside the button itself. Announced to screen readers through aria-live.
import { useEffect, useRef, useState, type ReactNode } from "react";

type State = "idle" | "loading" | "success" | "error";

export function AsyncButton({
  onClick,
  children,
  success = "Done",
  quiet = false,
  className = "",
}: {
  onClick: () => Promise<unknown>;
  children: ReactNode;
  success?: string;
  quiet?: boolean;
  className?: string;
}) {
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function run() {
    if (state === "loading") return;
    setState("loading");
    try {
      await onClick();
      setState("success");
      timer.current = setTimeout(() => setState("idle"), 2200);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setState("error");
      timer.current = setTimeout(() => setState("idle"), 4000);
    }
  }

  return (
    <button
      type="button"
      className={`btn ${quiet ? "btn-quiet" : ""} ${className}`}
      onClick={run}
      aria-disabled={state === "loading"}
      data-state={state}
    >
      <span className="btn-state" aria-live="polite">
        {state === "idle" && children}
        {state === "loading" && (
          <>
            <span className="spinner" aria-hidden="true" /> Working…
          </>
        )}
        {state === "success" && <>✓ {success}</>}
        {state === "error" && <>Couldn't do that: {error}</>}
      </span>
    </button>
  );
}
