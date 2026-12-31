export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function daysSince(iso: string | null | undefined, now = new Date()): number {
  if (!iso) return Infinity;
  return Math.floor((+now - +new Date(iso)) / 864e5);
}

export const nf = new Intl.NumberFormat("en");

export function flag(cc: string): string {
  return cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "";
}

export const usd = (n: number) => `$${n.toFixed(2)}`;
