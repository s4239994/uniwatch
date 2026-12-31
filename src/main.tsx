import "@fontsource-variable/inter";
import "@fontsource/instrument-serif/400-italic.css";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles/global.css";
import "./styles/pages.css";

// index.html already contains the first screen as plain HTML, so the headline
// is readable even if this script never runs. React replaces it here.
createRoot(document.getElementById("root")!).render(<App />);
