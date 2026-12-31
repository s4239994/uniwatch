// Finds degree pages on a university website, politely (robots.txt, 5 s per site,
// capped requests). Two ways, combined:
//  1. sitemaps: URLs whose path looks like one degree
//  2. the site's own menus: homepage -> "study / courses / undergraduate" pages ->
//     links whose text reads like a degree name ("Bachelor of ...", "BSc ...")
import { parseHtml, squash } from "./content.ts";
import type { PoliteFetcher } from "./fetcher.ts";

const COURSE_PATH = /\/(courses?|programmes?|programs?|degrees?|study-options|qualifications?|majors?|undergraduate|bachelors?|studies|study|find-a-course|course-finder|estudios|grados?|formations?|studiengaenge|studium|licenciaturas?|carreras?|cursos?|graduacao)\//i;
const DEGREE_SLUG = /(bachelor|bsc|b-sc|beng|bcom|llb|licenciatura|grado|laurea|licence|honours|hons|master|msc|mba|meng|llm|degree|bachelier|bacharelado|undergraduate-degree)/i;
/** Link text that names one degree. */
export const DEGREE_TITLE = /^(bachelor|master|doctor of|b\.?\s?(sc|a|eng|com|ed|bus|des|arch|tech|n)\b|m\.?\s?(sc|a|eng|ba)\b|bsc|ba\b|beng|bcom|llb|llm|mba|licenciatura|grado en|laurea|licence|bacharelado|undergraduate degree in|diploma in|associate (degree|of))/i;
const NOT_COURSE = /(news|event|blog|staff|people|profile|story|stories|alumni|research|apply|fees|scholarship|login|search|tag|category|compare|comparison|interview|\.pdf$|\.jpg$|\.png$|module|unit-|subject-|\/units?\/|aktuelles)/i;
const MENU_HINT = /(courses|programmes|programs|degrees|study|undergraduate|bachelor|find a course|course finder|what can i study|academics|admissions|estudios|grados|carreras|studium|formations)/i;

export interface DiscoverOptions {
  maxSitemaps?: number;
  maxMenuPages?: number;
  maxUrls?: number;
}

const locs = (xml: string) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
const sameSite = (u: URL, origin: URL) => u.host.replace(/^www\./, "").endsWith(origin.host.replace(/^www\./, ""));

export function looksLikeDegreePage(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const path = u.pathname.replace(/\/$/, "");
  const last = path.split("/").pop() ?? "";
  return COURSE_PATH.test(path + "/") && DEGREE_SLUG.test(last) && !NOT_COURSE.test(path) && path.split("/").length <= 8;
}

function links(html: string, base: string): { url: string; text: string }[] {
  const root = parseHtml(html);
  const out: { url: string; text: string }[] = [];
  for (const a of root.querySelectorAll("a[href]")) {
    try {
      const u = new URL(a.getAttribute("href")!, base);
      if (!/^https?:$/.test(u.protocol)) continue;
      u.hash = "";
      out.push({ url: u.toString(), text: squash(a.text) });
    } catch {
      /* bad href */
    }
  }
  return out;
}

export async function discoverCourseUrls(website: string, fetcher: PoliteFetcher, opts: DiscoverOptions = {}): Promise<string[]> {
  const maxUrls = opts.maxUrls ?? 400;
  const origin = new URL(website.startsWith("http") ? website : `https://${website}`);
  const found = new Set<string>();
  const add = (u: string) => {
    if (found.size < maxUrls && !NOT_COURSE.test(new URL(u).pathname)) found.add(u);
  };

  // 1. Sitemaps
  const queue: string[] = [];
  const robots = await fetcher.fetchText(`${origin.origin}/robots.txt`);
  if (robots) for (const m of robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)) queue.push(m[1]);
  if (!queue.length) queue.push(`${origin.origin}/sitemap.xml`);
  const seen = new Set<string>();
  let fetched = 0;
  while (queue.length && fetched < (opts.maxSitemaps ?? 12) && found.size < maxUrls) {
    const sm = queue.shift()!;
    if (seen.has(sm)) continue;
    seen.add(sm);
    const xml = await fetcher.fetchText(sm);
    fetched++;
    if (!xml) continue;
    const urls = locs(xml);
    if (/<sitemapindex/i.test(xml)) {
      const hint = /course|program|study|degree|undergrad/i;
      queue.unshift(...urls.filter((s) => hint.test(s)));
      queue.push(...urls.filter((s) => !hint.test(s)));
      continue;
    }
    for (const u of urls) {
      try {
        if (looksLikeDegreePage(u) && sameSite(new URL(u), origin)) add(u);
      } catch {
        /* bad url */
      }
    }
  }

  // 2. The site's own menus (two hops from the homepage)
  if (found.size < maxUrls) {
    const home = await fetcher.fetchPage(origin.toString());
    if (home.ok) {
      const menu = links(home.html, home.finalUrl)
        .filter((l) => sameSite(new URL(l.url), origin) && (MENU_HINT.test(l.text) || MENU_HINT.test(new URL(l.url).pathname)) && !NOT_COURSE.test(l.url))
        .map((l) => l.url);
      const pages = [...new Set(menu)].slice(0, opts.maxMenuPages ?? 8);
      for (const p of pages) {
        if (found.size >= maxUrls || !(await fetcher.allowed(p))) continue;
        const r = await fetcher.fetchPage(p);
        if (!r.ok) continue;
        for (const l of links(r.html, r.finalUrl)) {
          try {
            const u = new URL(l.url);
            if (sameSite(u, origin) && (DEGREE_TITLE.test(l.text) || looksLikeDegreePage(l.url)) && l.text.length < 140) add(l.url);
          } catch {
            /* bad url */
          }
        }
      }
    }
  }

  const allowed: string[] = [];
  for (const u of found) if (await fetcher.allowed(u)) allowed.push(u);
  return allowed;
}
