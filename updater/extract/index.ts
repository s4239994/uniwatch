import { looksClosed, parseHtml, squash } from "../content.ts";
import type { CourseFacts } from "../types.ts";
import { adapterFor } from "./adapters.ts";
import { extractJsonLd, usefulFacts } from "./jsonld.ts";

export interface Extraction {
  facts: CourseFacts | null;
  closed: boolean;
  method: "adapter" | "jsonld" | "ai" | "none";
  /** Is this page about one specific degree? null = the reader could not tell. */
  isCourse: boolean | null;
  costUsd: number;
}

export type AiExtractor = (text: string, url: string) => Promise<{ facts: CourseFacts | null; closed: boolean; costUsd: number; isCourse?: boolean | null }>;

/**
 * Read course facts from a page, cheapest first:
 * 1. a site adapter (exact, free), 2. schema.org JSON-LD on the page (exact, free),
 * 3. the AI extractor (OpenCode free models by default).
 */
export async function extractFacts(html: string, url: string, finalUrl: string, ai?: AiExtractor): Promise<Extraction> {
  const root = parseHtml(html);
  const jsonld = adapterFor(url) ? null : extractJsonLd(root);
  root.querySelectorAll("script,style,noscript,svg").forEach((n) => n.remove());
  const text = squash(root.text);
  const closed = looksClosed(text, finalUrl);
  const adapter = adapterFor(url);
  if (adapter) return { facts: adapter.extract(root, text), closed, method: "adapter", isCourse: true, costUsd: 0 };
  if (usefulFacts(jsonld)) return { facts: jsonld, closed, method: "jsonld", isCourse: true, costUsd: 0 };
  if (!ai) return { facts: jsonld, closed, method: jsonld ? "jsonld" : "none", isCourse: null, costUsd: 0 };
  const r = await ai(text, url);
  return { facts: r.facts, closed: closed || r.closed, method: "ai", isCourse: r.isCourse ?? null, costUsd: r.costUsd };
}
