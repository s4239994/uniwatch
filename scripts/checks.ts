// Visual checks + screenshots. Needs `npx vite preview --port 4317` running and Chrome installed.
//   npx tsx scripts/checks.ts
import fs from "node:fs";
import puppeteer, { type Page } from "puppeteer-core";
import { fade } from "../src/lib/scene.ts";

const BASE = process.env.BASE_URL ?? "http://localhost:4317/";
const OUT = "docs/screenshots";
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => fs.existsSync(p))!;
fs.mkdirSync(OUT, { recursive: true });
const report: string[] = [];
const log = (s = "") => (console.log(s), report.push(s));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- colour maths ----------
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = ([r, g, b]: number[]) => {
  const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v * (1 - t) + b[i] * t);

async function shot(page: Page, name: string, width: number, full = false) {
  await page.screenshot({ path: `${OUT}/${name}-${width}.png`, fullPage: full });
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--force-color-profile=srgb"] });
// tsx adds a __name() helper to functions passed into the page; give pages a no-op version.
browser.on("targetcreated", async (t) => {
  const p = await t.page();
  await p?.evaluateOnNewDocument("globalThis.__name = (f) => f");
});

// ================= Screenshots =================
for (const width of [1440, 390]) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: width === 1440 ? 900 : 844, deviceScaleFactor: 1 });
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await wait(2000);
  await shot(page, "home", width);
  // Blur test: 10px blur over the first screen.
  await page.addStyleTag({ content: "body{filter:blur(10px)}" });
  await shot(page, "home-blur", width);
  await page.addStyleTag({ content: "body{filter:none}" });
  // Mid-fade and pinned section
  const h = await page.evaluate(() => document.querySelector<HTMLElement>(".hero")!.offsetHeight);
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(h * 0.45));
  await wait(500);
  await shot(page, "home-midfade", width);
  await page.evaluate(() => window.scrollTo(0, document.querySelector<HTMLElement>(".how")!.offsetTop + window.innerHeight * 0.5));
  await wait(700);
  await shot(page, "home-pinned", width);
  for (const [name, hash] of [
    ["search", "#/search?q=melbourne"],
    ["course", "#/course/rmit-bachelor-of-computer-science-bp094"],
    ["university", "#/uni/Q492467"],
    ["admin", "#/admin"],
  ]) {
    await page.goto(BASE + hash, { waitUntil: "networkidle0" });
    await wait(900);
    await shot(page, name, width, true);
  }
  await page.close();
}
log("Screenshots written to docs/screenshots/");

// ================= Typography inventory (whole site sample + first screen) =================
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  const inventory = async (firstScreenOnly: boolean) =>
    page.evaluate((first) => {
      const out: Record<string, number> = {};
      for (const el of document.querySelectorAll<HTMLElement>("body *")) {
        const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
        if (!own) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || (first && (r.top > innerHeight || r.bottom < 0))) continue;
        const cs = getComputedStyle(el);
        const fam = cs.fontFamily.split(",")[0].replace(/"/g, "");
        for (const k of [`size ${cs.fontSize}`, `weight ${cs.fontWeight}`, `family ${fam}`]) out[k] = (out[k] ?? 0) + 1;
      }
      return out;
    }, firstScreenOnly);
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await wait(1500);
  const first = await inventory(true);
  const all: Record<string, number> = {};
  for (const hash of ["", "#/search?q=a", "#/course/anu-aacom", "#/uni/Q127990", "#/saved", "#/admin"]) {
    await page.goto(BASE + hash, { waitUntil: "networkidle0" });
    await wait(800);
    for (const [k, v] of Object.entries(await inventory(false))) all[k] = (all[k] ?? 0) + v;
  }
  log("\n## Typography after (first screen, 1440px)");
  for (const [k, v] of Object.entries(first).sort()) log(`  ${k}: ${v}`);
  log("## Typography after (all pages)");
  for (const [k, v] of Object.entries(all).sort()) log(`  ${k}: ${v}`);
  await page.close();
}

// ================= Grid check =================
for (const width of [1440, 390]) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 900 });
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await wait(1600);
  const res = await page.evaluate(() => {
    const g = document.querySelector<HTMLElement>(".hero-grid")!;
    const cs = getComputedStyle(g);
    const cols = cs.gridTemplateColumns.split(" ").map(parseFloat);
    const gap = parseFloat(cs.columnGap);
    const left0 = g.getBoundingClientRect().left + parseFloat(cs.paddingLeft);
    const lines: number[] = [];
    let x = left0;
    for (const w of cols) {
      lines.push(Math.round(x), Math.round(x + w));
      x += w + gap;
    }
    const near = (v: number) => lines.some((l) => Math.abs(l - v) <= 1);
    const items: [string, string][] = [
      ["logo", ".logo"],
      ["headline", ".hero-h"],
      ["sentence", ".hero-sentence"],
      ["button", ".hero-actions .btn"],
      ["card fan column", ".hero-fore"],
      ["section heading", "#cov-h"],
      ["coverage column 2", ".coverage > div:nth-child(2)"],
      ["footer text", ".footer-main"],
    ];
    const off: string[] = [];
    const on: string[] = [];
    for (const [name, sel] of items) {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      (near(r.left) ? on : off).push(`${name} @${Math.round(r.left)}px`);
    }
    // Characters per line for body paragraphs
    const ctx = document.createElement("canvas").getContext("2d")!;
    const widest: string[] = [];
    for (const p of document.querySelectorAll<HTMLElement>("p")) {
      if (!p.textContent || p.textContent.length < 80) continue;
      const s = getComputedStyle(p);
      ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const avg = ctx.measureText(p.textContent).width / p.textContent.length;
      widest.push(`${Math.round(p.clientWidth / avg)}`);
    }
    return { margin: Math.round(left0), gap, count: cols.length, on, off, cpl: widest };
  });
  log(`\n## Grid ${width}px: ${res.count} columns, ${res.gap}px gap, left margin ${res.margin}px`);
  log(`  on a column line: ${res.on.join(", ")}`);
  log(`  off the grid: ${res.off.length ? res.off.join(", ") : "none"}`);
  log(`  characters per line in long paragraphs: ${res.cpl.join(", ")} (limit 65)`);
  await page.close();
}

// ================= Colours =================
log("\n## Colours and contrast");
const C = { accent: "#5650e4", onAccent: "#ffffff", bg: "#f6f6fb", text: "#15162b", soft: "#555872", line: "#d9dae8", dark: "#0d0e1a", textDark: "#f1f2fa", softDark: "#a4a7c2", accentDark: "#8f8cff" };
const pairs: [string, string, string, number][] = [
  ["Text on background", C.text, C.bg, 4.5],
  ["Soft text on background", C.soft, C.bg, 4.5],
  ["Button text on accent", C.onAccent, C.accent, 4.5],
  ["Accent on background (active marks)", C.accent, C.bg, 3],
  ["Line on background (non-text)", C.line, C.bg, 1],
  ["Hero text on dark", C.textDark, C.dark, 4.5],
  ["Hero soft text on dark", C.softDark, C.dark, 4.5],
  ["Button on dark background", C.accent, C.dark, 3],
  ["Focus ring on dark", C.accentDark, C.dark, 3],
];
for (const [name, a, b, need] of pairs) {
  const r = contrast(hex(a), hex(b));
  log(`  ${name}: ${a} on ${b} = ${r.toFixed(2)}:1 ${r >= need ? "pass" : "FAIL"} (needs ${need}:1)`);
}

// ================= Contrast through the scroll fade =================
log("\n## Contrast during the dark-to-light scroll (text colour vs the background at that moment, whenever the text is visible)");
let minHero = 99;
let minNext = 99;
for (let p = 0; p <= 1.0001; p += 0.025) {
  const bg = mix(hex(C.bg), hex(C.dark), fade.darkLayer(p));
  const ha = fade.heroText(p);
  const na = fade.nextText(p);
  if (ha > 0.01) minHero = Math.min(minHero, contrast(hex(C.softDark), bg));
  if (na > 0.01) minNext = Math.min(minNext, contrast(hex(C.soft), bg));
}
log(`  hero text (softest colour) lowest: ${minHero.toFixed(2)}:1`);
log(`  next section text (softest colour) lowest: ${minNext.toFixed(2)}:1`);

// ================= Reveal timing, no-JS, interactions, frame rate =================
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".reveal");
  const end = await page.evaluate(() =>
    Math.max(...document.getAnimations().map((a) => {
      const t = a.effect!.getComputedTiming();
      return Number(t.delay) + Number(t.duration);
    })),
  );
  const aria = await page.$eval(".hero-h", (h) => [h.getAttribute("aria-label"), h.querySelectorAll('[aria-hidden="true"] .ch').length]);
  log(`\n## Headline reveal: everything finished by ${Math.round(end)}ms; aria-label "${aria[0]}", ${aria[1]} split letters hidden from screen readers`);

  // Keyboard focus ring and press state
  await wait(1500);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => ({ text: document.activeElement?.textContent?.trim(), ring: getComputedStyle(document.activeElement!).boxShadow }));
  log(`## Keyboard: focus on "${focused.text}", ring = ${focused.ring.slice(0, 60)}`);
  await page.screenshot({ path: `${OUT}/focus-ring-1440.png`, clip: { x: 0, y: 300, width: 900, height: 450 } });
  const btn = await page.$(".hero .btn");
  const box = (await btn!.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 10);
  await page.mouse.down();
  const pressed = await page.$eval(".hero .btn", (b) => getComputedStyle(b).transform);
  await page.mouse.up();
  log(`## Press: transform while held = ${pressed} (0.97 = matrix(0.97, 0, 0, 0.97, ...))`);

  // Frame rate while scrolling through the page
  const fps = await page.evaluate(async () => {
    window.scrollTo(0, 0);
    let frames = 0;
    let running = true;
    const count = () => {
      frames++;
      if (running) requestAnimationFrame(count);
    };
    requestAnimationFrame(count);
    const t0 = performance.now();
    for (let i = 0; i < 120; i++) {
      window.scrollBy(0, 25);
      await new Promise((r) => requestAnimationFrame(r));
    }
    running = false;
    return (frames / (performance.now() - t0)) * 1000;
  });
  log(`## Frame rate while scrolling (this laptop, headless Chrome): ${fps.toFixed(0)} fps`);
  await page.close();

  const nojs = await browser.newPage();
  await nojs.setJavaScriptEnabled(false);
  await nojs.setViewport({ width: 1440, height: 900 });
  await nojs.goto(BASE, { waitUntil: "networkidle0" });
  const h1 = await nojs.$eval("h1", (e) => e.textContent);
  await nojs.screenshot({ path: `${OUT}/home-nojs-1440.png` });
  log(`## JavaScript off: headline still shows "${h1}"`);
  await nojs.close();

  // Touch
  const touch = await browser.newPage();
  await touch.emulate({ viewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, userAgent: "Mozilla/5.0 (iPhone)" });
  await touch.goto(BASE, { waitUntil: "networkidle0" });
  await wait(1500);
  await touch.tap(".hero .btn");
  await wait(600);
  log(`## Touch: tapping the main button opened ${await touch.evaluate(() => location.hash)}`);
  await touch.close();
}

// Reduced motion: no transforms on scroll, pinned section becomes a list
{
  const page = await browser.newPage();
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await wait(300);
  const visible = await page.$eval(".hero-h", (h) => getComputedStyle(h.querySelector(".ch") ?? h).opacity);
  await page.evaluate(() => window.scrollTo(0, 600));
  await wait(300);
  const tf = await page.$eval(".hero-fore", (e) => getComputedStyle(e).transform);
  const list = await page.$$eval(".how-list li", (l) => l.length);
  log(`## Reduced motion: headline opacity at once = ${visible}, card layer transform after scroll = ${tf}, rules shown as a list of ${list}`);
  await page.close();
}

await browser.close();
fs.writeFileSync("docs/checks.md", "# Visual checks\n\n```\n" + report.join("\n") + "\n```\n");
