import { looksClosed, parseHtml, squash } from "../content.ts";
import type { CourseFacts } from "../types.ts";
import { adapterFor } from "./adapters.ts";

export interface Extraction {
  facts: CourseFacts | null;
  closed: boolean;
  method: "adapter" | "ai" | "none";
  costUsd: number;
}

export type AiExtractor = (text: string, url: string) => Promise<{ facts: CourseFacts | null; closed: boolean; costUsd: number }>;

/**
 * Read course facts from a page. Site adapters are tried first (free);
 * the AI extractor is only used for pages without an adapter.
 */
export async function extractFacts(html: string, url: string, finalUrl: string, ai?: AiExtractor): Promise<Extraction> {
  const root = parseHtml(html);
  root.querySelectorAll("script,style,noscript,svg").forEach((n) => n.remove());
  const text = squash(root.text);
  const closed = looksClosed(text, finalUrl);
  const adapter = adapterFor(url);
  if (adapter) {
    const facts = adapter.extract(root, text);
    return { facts, closed, method: "adapter", costUsd: 0 };
  }
  if (!ai) return { facts: null, closed, method: "none", costUsd: 0 };
  const r = await ai(text, url);
  return { facts: r.facts, closed: closed || r.closed, method: "ai", costUsd: r.costUsd };
}
