import { lazy, Suspense, useEffect, useState } from "react";
import { Footer, Nav } from "./components/Chrome.tsx";
import { GridOverlay } from "./components/GridOverlay.tsx";
import { loadCoursesByIds } from "./lib/data.ts";
import { getRoadmaps, roadmapsWithChanges } from "./lib/roadmaps.ts";
import { href, useRoute } from "./lib/router.ts";
import { Course } from "./pages/Course.tsx";
import { Home } from "./pages/Home.tsx";
import { Planner } from "./pages/Planner.tsx";
import { Saved } from "./pages/Saved.tsx";
import { Search } from "./pages/Search.tsx";
import { University } from "./pages/University.tsx";

// The admin page (and its review/undo code) loads only when opened.
const Admin = lazy(() => import("./pages/Admin.tsx").then((m) => ({ default: m.Admin })));

export function App() {
  const route = useRoute();
  const [changed, setChanged] = useState(0);

  // When a student comes back, tell them if a saved roadmap's course changed.
  useEffect(() => {
    loadCoursesByIds(getRoadmaps().map((r) => r.courseId))
      .then((cs) => setChanged(roadmapsWithChanges(cs).filter((r) => r.changes.length).length))
      .catch(() => {});
  }, [route.name]);

  return (
    <>
      <Nav route={route} dark={route.name === "home"} />
      {changed > 0 && route.name !== "saved" && (
        <p className="grid roadmap-banner t-label" role="status">
          <span className="span-all">
            {changed === 1 ? "A course in your roadmap changed." : `${changed} courses in your roadmaps changed.`}{" "}
            <a className="link" href={href.saved()}>
              See what changed <span className="arrow" aria-hidden="true">→</span>
            </a>
          </span>
        </p>
      )}
      {route.name === "home" && <Home />}
      {route.name === "search" && <Search q={route.q} cc={route.cc} />}
      {route.name === "uni" && <University id={route.id} />}
      {route.name === "course" && <Course id={route.id} />}
      {route.name === "saved" && <Saved />}
      {route.name === "planner" && <Planner key={route.plan + route.course + route.field} planCode={route.plan} courseId={route.course} field={route.field} />}
      {route.name === "admin" && (
        <Suspense fallback={<main className="grid page"><p className="span-all soft">Loading…</p></main>}>
          <Admin />
        </Suspense>
      )}
      <Footer />
      {import.meta.env.DEV && <GridOverlay />}
    </>
  );
}
