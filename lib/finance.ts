import type { Inputs, ScenarioId } from "./inputs";
import { ALT_IDS, computeModel, type AltId } from "./model";

export const SCENARIOS: { id: ScenarioId; name: string; detail: string }[] = [
  { id: "feb70", name: "₹70 by February 2027", detail: "Straight fall from today's price to ₹70 in February 2027, then flat." },
  { id: "jun70", name: "₹70 by June 2027", detail: "Straight fall from today's price to ₹70 in June 2027, then flat." },
  { id: "base", name: "Base forecast", detail: "Gulf LNG returns in stages from spring 2027; PNG settles near ₹64." },
  { id: "early", name: "Early reopening", detail: "Hormuz reopens in early 2027; PNG settles near ₹58." },
  { id: "prolonged", name: "Prolonged disruption", detail: "Restrictions last through 2027; PNG stays above ₹110 for 18 months, then ₹75." },
  { id: "custom", name: "Custom flat price", detail: "PNG held at the custom price you enter." },
];

export const START = { year: 2026, month: 11 }; // December 2026, month index 0

export function monthLabel(m: number) {
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const idx = START.month + m;
  return `${names[idx % 12]} ${START.year + Math.floor(idx / 12)}`;
}

/** PNG price in ₹/SCM for month m (0 = December 2026). */
export function pngPath(i: Inputs, scenario: ScenarioId, m: number): number {
  const now = i.pngPrice;
  const settle = (value: number, fromMonth: number) => value * Math.pow(1 + i.pngEscPct / 100, Math.max(0, (m - fromMonth) / 12));
  const glide = (target: number, months: number) => (m < months ? now + ((target - now) * m) / months : settle(target, months));
  const steps = (quarters: number[], finalValue: number) => {
    const q = Math.floor(m / 3);
    return q < quarters.length ? quarters[q] : settle(finalValue, quarters.length * 3);
  };
  switch (scenario) {
    case "feb70":
      return glide(70, 2);
    case "jun70":
      return glide(70, 6);
    case "base":
      return steps([115, 94, 74, 66], 64);
    case "early":
      return steps([101, 68, 57, 53, 56, 56], 58);
    case "prolonged":
      return steps([126, 130, 123, 127, 123, 127, 110, 90], 75);
    case "custom":
      return settle(i.customPng, 0);
  }
}

export type AltResult = {
  id: AltId;
  capex: number;
  liveMonth: number;
  monthly: { saving: number; cumulative: number; ranElectric: boolean }[];
  yearly: { year: number; pngPrice: number; pngCost: number; altCost: number; saving: number; monthsOnElectric: number }[];
  firstYearSaving: number;
  paybackMonths: number | null;
  npv: number;
  irr: number | null;
  totalSaving: number;
};

export type Finance = {
  months: number;
  png: number[]; // price path
  alts: Record<AltId, AltResult>;
};

export function runFinance(i: Inputs, scenario: ScenarioId = i.scenario): Finance {
  const months = Math.round(i.horizonYears * 12);
  const hoursMonth = (i.hoursPerDay * i.daysPerYear) / 12;
  const path: number[] = [];
  const ids = ALT_IDS;
  const base = computeModel(i);
  const state = ids.map((id) => ({
    id,
    capex: base.systems[id].capex,
    upkeep: (base.systems[id].capexHeater * (id === "bio" ? i.maintBioPct : i.maintElecPct) + base.systems[id].capexHp * i.maintHpPct) / 100 / 12,
    cum: -base.systems[id].capex,
    monthly: [] as AltResult["monthly"],
    flows: [-base.systems[id].capex] as number[],
    yearly: [] as AltResult["yearly"],
    payback: null as number | null,
    first: 0,
  }));

  for (let m = 0; m < months; m++) {
    const png = pngPath(i, scenario, m);
    path.push(png);
    const esc = Math.pow(1 + i.powerEscPct / 100, m / 12);
    const bio = i.bioPrice * Math.pow(1 + i.bioEscPct / 100, m / 12);
    const model = computeModel(i, { png, solar: i.powerSolar * esc, other: i.powerOther * esc, bio });
    const pngCost = model.systems.png.costPerHour * hoursMonth;
    const y = Math.floor(m / 12);
    for (const s of state) {
      const sys = model.systems[s.id];
      const live = m >= i.leadMonths;
      let altCost = pngCost;
      let ran = false;
      if (live) {
        const electric = sys.costPerHour * hoursMonth + (sys.demandChargeYear + sys.fixedCostYear) / 12;
        if (i.keepPngStandby >= 1 && electric > pngCost) {
          altCost = pngCost; // stay on PNG this month; no demand charge or operators incurred
        } else {
          altCost = electric;
          ran = true;
        }
        altCost += s.upkeep;
      }
      const saving = pngCost - altCost;
      s.cum += saving;
      s.flows.push(saving);
      s.monthly.push({ saving, cumulative: s.cum, ranElectric: ran });
      if (live && m < i.leadMonths + 12) s.first += saving;
      if (s.payback === null && live && s.cum >= 0) {
        const prev = s.cum - saving;
        s.payback = m - i.leadMonths + (saving > 0 ? -prev / saving : 0);
      }
      if (!s.yearly[y]) s.yearly[y] = { year: y + 1, pngPrice: 0, pngCost: 0, altCost: 0, saving: 0, monthsOnElectric: 0 };
      const row = s.yearly[y];
      row.pngPrice += png / 12;
      row.pngCost += pngCost;
      row.altCost += altCost;
      row.saving += saving;
      row.monthsOnElectric += ran ? 1 : 0;
    }
  }

  const r = Math.pow(1 + i.discountPct / 100, 1 / 12) - 1;
  const out = {} as Finance["alts"];
  for (const s of state) {
    const npv = s.flows.reduce((a, f, k) => a + f / Math.pow(1 + r, k), 0);
    out[s.id] = {
      id: s.id,
      capex: s.capex,
      liveMonth: i.leadMonths,
      monthly: s.monthly,
      yearly: s.yearly,
      firstYearSaving: s.first,
      paybackMonths: s.payback,
      npv,
      irr: irrAnnual(s.flows),
      totalSaving: s.cum + s.capex,
    };
  }
  return { months, png: path, alts: out };
}

function irrAnnual(flows: number[]): number | null {
  const npv = (rate: number) => flows.reduce((a, f, k) => a + f / Math.pow(1 + rate, k), 0);
  let lo = -0.02;
  let hi = 0.5; // monthly
  if (npv(lo) < 0) return null;
  if (npv(hi) > 0) return Math.pow(1 + hi, 12) - 1;
  for (let k = 0; k < 80; k++) {
    const mid = (lo + hi) / 2;
    if (npv(mid) > 0) lo = mid;
    else hi = mid;
  }
  return Math.pow(1 + (lo + hi) / 2, 12) - 1;
}
