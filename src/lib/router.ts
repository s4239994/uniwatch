import { useEffect, useState } from "react";

export type Route =
  | { name: "home" }
  | { name: "search"; q: string; cc: string }
  | { name: "uni"; id: string }
  | { name: "course"; id: string }
  | { name: "saved" }
  | { name: "planner"; plan: string }
  | { name: "admin" };

export function parseHash(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const params = new URLSearchParams(query);
  const [a, b] = path.split("/").map(decodeURIComponent);
  if (a === "search") return { name: "search", q: params.get("q") ?? "", cc: params.get("cc") ?? "" };
  if (a === "uni" && b) return { name: "uni", id: b };
  if (a === "course" && b) return { name: "course", id: b };
  if (a === "saved") return { name: "saved" };
  if (a === "planner") return { name: "planner", plan: params.get("plan") ?? "" };
  if (a === "admin") return { name: "admin" };
  return { name: "home" };
}

export const href = {
  home: () => "#/",
  search: (q = "", cc = "") => `#/search${q || cc ? "?" + new URLSearchParams({ ...(q && { q }), ...(cc && { cc }) }) : ""}`,
  uni: (id: string) => `#/uni/${encodeURIComponent(id)}`,
  course: (id: string) => `#/course/${encodeURIComponent(id)}`,
  saved: () => "#/saved",
  planner: (plan = "") => `#/planner${plan ? "?plan=" + encodeURIComponent(plan) : ""}`,
  admin: () => "#/admin",
};

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => {
      const next = parseHash(location.hash);
      setRoute(next);
      if (!location.hash.includes("#how")) window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
