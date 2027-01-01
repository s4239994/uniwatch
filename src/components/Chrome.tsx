import type { Route } from "../lib/router.ts";
import { href } from "../lib/router.ts";

export function Nav({ route, dark }: { route: Route; dark: boolean }) {
  const cur = (name: Route["name"]) => (route.name === name ? "page" : undefined);
  return (
    <header className={`grid nav ${dark ? "on-dark" : ""}`}>
      <a className="logo t-strong" href={href.home()} aria-label="Uniwatch home">
        Uniwatch
      </a>
      <nav className="nav-links t-label" aria-label="Main">
        <a href={href.planner()} aria-current={cur("planner")}>
          Pathway planner
        </a>
        <a href={href.search()} aria-current={cur("search")}>
          Universities
        </a>
        <a href={href.saved()} aria-current={cur("saved")}>
          My roadmaps
        </a>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="grid footer t-label soft">
      <p className="footer-main">
        University list: <a href="https://github.com/Hipo/university-domains-list">Hipo university-domains-list</a> (MIT) and{" "}
        <a href="https://www.wikidata.org/">Wikidata</a> (CC0). Course details: each university's official course page. Always confirm with the
        university before you apply.
      </p>
      <p className="footer-side">
        <a href={href.admin()}>Admin</a> · <a href="https://github.com/s4239994/uniwatch">Source</a>
      </p>
    </footer>
  );
}
