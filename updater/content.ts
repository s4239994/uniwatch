// Turning a page into comparable text. The hash of this text decides whether
// a page changed at all, before any parsing or AI runs.
import { parse, type HTMLElement } from "node-html-parser";

const NOISE = "script,style,noscript,svg,iframe,template,nav,header,footer,form,button,[aria-hidden=true]";

export function parseHtml(html: string): HTMLElement {
  return parse(html, { comment: false });
}

export function decode(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

export const squash = (s: string) => decode(s).replace(/\s+/g, " ").trim();

/** Visible text of the page body, without navigation, scripts and other noise. */
export function mainText(html: string): string {
  const root = parseHtml(html);
  root.querySelectorAll(NOISE).forEach((n) => n.remove());
  const main = root.querySelector("main") ?? root.querySelector("body") ?? root;
  return squash(main.text);
}

export async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Named <meta> values (some sites keep fees and descriptions only there), minus per-request tokens. */
export function metaText(html: string): string {
  const root = parseHtml(html);
  return root
    .querySelectorAll("meta[name],meta[property]")
    .map((m) => [m.getAttribute("name") ?? m.getAttribute("property") ?? "", m.getAttribute("content") ?? ""] as const)
    .filter(([k]) => k && !/ref|token|csrf|nonce|verification|validation|viewport|breakpoint/i.test(k))
    .map(([k, v]) => `${k}=${squash(v)}`)
    .sort()
    .join("\n");
}

export async function contentHash(html: string): Promise<string> {
  return sha256(mainText(html) + "\n" + metaText(html));
}

export function meta(root: HTMLElement, name: string): string | undefined {
  const el = root.querySelector(`meta[name="${name}"]`) ?? root.querySelector(`meta[property="${name}"]`);
  const v = el?.getAttribute("content");
  return v ? squash(v) : undefined;
}

/** Phrases universities use when a course has been withdrawn. */
export const CLOSED_PATTERNS = [
  /no longer (?:being )?offered/i,
  /no longer accepting (?:new )?applications/i,
  /not (?:currently )?accepting (?:new )?(?:applications|enrolments)/i,
  /has been discontinued/i,
  /(?:program|programme|course|degree) (?:has been |is )?(?:closed|withdrawn|suspended)/i,
];

export function looksClosed(text: string, finalUrl: string): boolean {
  if (/\/archived\//i.test(finalUrl)) return true;
  return CLOSED_PATTERNS.some((re) => re.test(text));
}
