const nf0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });

export const int = (v: number) => nf0.format(Math.round(v));
export const one = (v: number) => nf1.format(v);
export const two = (v: number) => nf2.format(v);
export const degC = (v: number) => `${Math.round(v)}°C`;

/** Rupees as crore or lakh, whichever reads better. */
export function rupees(v: number) {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (a >= 1e7) return `${sign}₹${nf2.format(a / 1e7)} crore`;
  if (a >= 1e5) return `${sign}₹${nf1.format(a / 1e5)} lakh`;
  return `${sign}₹${nf0.format(a)}`;
}

export const crore = (v: number) => `${v < 0 ? "−" : ""}${nf2.format(Math.abs(v) / 1e7)}`;

export function months(v: number | null) {
  if (v === null) return "No payback";
  if (v < 24) return `${Math.max(1, Math.round(v))} months`;
  return `${nf1.format(v / 12)} years`;
}

export const pct = (v: number | null) => (v === null ? "n/a" : `${nf0.format(v * 100)}%`);
