"use client";

import type { Inputs, ScenarioId } from "@/lib/inputs";
import { ALT_IDS, SYSTEM_NAME, type AltId, type Model } from "@/lib/model";
import { monthLabel, SCENARIOS, type Finance } from "@/lib/finance";
import { crore, int, months, pct, two } from "@/lib/format";

const COLOR = { elec: "#14804A", combo: "#6B3FA0", bio: "#8A5A00", png: "#4F5B66" };
const ALTS = ALT_IDS;
const SHORT: Record<AltId, string> = { elec: "Electric", combo: "With heat pump", bio: "Biomass" };

/** Push label positions apart so none overlap, keeping them inside [top, bottom]. */
function spread<T extends { yy: number }>(labels: T[], gap: number, top: number, bottom: number) {
  labels.sort((a, b) => a.yy - b.yy);
  for (let k = 1; k < labels.length; k++) if (labels[k].yy - labels[k - 1].yy < gap) labels[k].yy = labels[k - 1].yy + gap;
  const over = labels.length ? labels[labels.length - 1].yy - bottom : 0;
  if (over > 0) for (const l of labels) l.yy -= over;
  for (let k = labels.length - 2; k >= 0; k--) if (labels[k + 1].yy - labels[k].yy < gap) labels[k].yy = labels[k + 1].yy - gap;
  if (labels.length && labels[0].yy < top) {
    const d = top - labels[0].yy;
    for (const l of labels) l.yy += d;
  }
  return labels;
}

function niceTicks(min: number, max: number, count = 5) {
  const span = max - min || 1;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

function CashChart({ finance, lead }: { finance: Finance; lead: number }) {
  const W = 900;
  const H = 320;
  const L = 58;
  const R = 196;
  const T = 18;
  const B = 36;
  const n = finance.months;
  const series = ALTS.map((id) => ({ id, pts: [-finance.alts[id].capex, ...finance.alts[id].monthly.map((m) => m.cumulative)].map((v) => v / 1e7) }));
  const all = series.flatMap((s) => s.pts);
  const lo = Math.min(0, ...all);
  const hi = Math.max(0, ...all);
  const pad = (hi - lo) * 0.08 || 1;
  const y = (v: number) => T + (1 - (v - (lo - pad)) / (hi - lo + 2 * pad)) * (H - T - B);
  const x = (m: number) => L + (m / n) * (W - L - R);
  const ticks = niceTicks(lo, hi);
  const ends = spread(
    series.map((s) => ({ id: s.id, v: s.pts[s.pts.length - 1], yy: y(s.pts[s.pts.length - 1]) })),
    34,
    T + 8,
    H - B - 16,
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cumulative cash position of each electric option against staying on PNG">
      {ticks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#10262E" : "#D6DEDC"} strokeWidth={v === 0 ? 1.2 : 1} />
          <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize={11.5} fill="#4A5F66" className="num">
            {v}
          </text>
        </g>
      ))}
      {Array.from({ length: Math.floor(n / 12) + 1 }, (_, k) => k).map((k) => (
        <g key={k}>
          <line x1={x(k * 12)} x2={x(k * 12)} y1={H - B} y2={H - B + 5} stroke="#4A5F66" />
          <text x={x(k * 12)} y={H - B + 19} textAnchor="middle" fontSize={11.5} fill="#4A5F66" className="num">
            {k === 0 ? "Dec 2026" : `Year ${k}`}
          </text>
        </g>
      ))}
      <line x1={x(lead)} x2={x(lead)} y1={T} y2={H - B} stroke="#4A5F66" strokeDasharray="3 4" />
      <text x={x(lead) + 6} y={T + 10} fontSize={11.5} fill="#4A5F66">
        Running from {monthLabel(lead)}
      </text>
      {series.map((s) => (
        <polyline key={s.id} points={s.pts.map((v, m) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} fill="none" stroke={COLOR[s.id]} strokeWidth={2.4} strokeLinejoin="round" />
      ))}
      {ALTS.map((id) => {
        const pb = finance.alts[id].paybackMonths;
        if (pb === null) return null;
        return <circle key={id} cx={x(lead + pb)} cy={y(0)} r={4.5} fill="#fff" stroke={COLOR[id]} strokeWidth={2.2} />;
      })}
      {ends.map((e) => (
        <g key={e.id}>
          <text x={W - R + 10} y={e.yy - 2} fontSize={12.5} fontWeight={600} fill={COLOR[e.id]}>
            {SYSTEM_NAME[e.id]}
          </text>
          <text x={W - R + 10} y={e.yy + 13} fontSize={12} fill="#4A5F66" className="num">
            {e.v >= 0 ? "+" : "−"}₹{two(Math.abs(e.v))} crore at the end
          </text>
        </g>
      ))}
      <text x={L} y={12} fontSize={11.5} fill="#4A5F66">
        ₹ crore, cumulative
      </text>
    </svg>
  );
}

function PriceChart({ finance, breakEven }: { finance: Finance; breakEven: Record<AltId, number> }) {
  const W = 900;
  const H = 190;
  const L = 58;
  const R = 196;
  const T = 18;
  const B = 30;
  const n = finance.months;
  const hi = Math.max(...finance.png, ...ALTS.map((id) => breakEven[id])) * 1.08;
  const lo = Math.min(...finance.png, ...ALTS.map((id) => breakEven[id])) * 0.85;
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const x = (m: number) => L + (m / n) * (W - L - R);
  const last = finance.png[finance.png.length - 1];
  const labels = spread(
    [
      { id: "png" as "png" | AltId, text: `PNG ends at ₹${int(last)}/SCM`, yy: y(last) },
      { id: "elec" as "png" | AltId, text: `Electric cheaper above ₹${int(breakEven.elec)}`, yy: y(breakEven.elec) },
      { id: "combo" as "png" | AltId, text: `With heat pump, above ₹${int(breakEven.combo)}`, yy: y(breakEven.combo) },
      { id: "bio" as "png" | AltId, text: `Biomass cheaper above ₹${int(breakEven.bio)}`, yy: y(breakEven.bio) },
    ],
    15,
    T + 4,
    H - B - 4,
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="PNG price path in this scenario with the prices above which each option is cheaper">
      {niceTicks(lo, hi, 4).map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#D6DEDC" />
          <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize={11.5} fill="#4A5F66" className="num">
            {v}
          </text>
        </g>
      ))}
      {ALTS.map((id) => (
        <line key={id} x1={L} x2={W - R} y1={y(breakEven[id])} y2={y(breakEven[id])} stroke={COLOR[id]} strokeWidth={1.4} strokeDasharray="6 4" />
      ))}
      <polyline points={finance.png.map((v, m) => `${x(m + 0.5).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} fill="none" stroke={COLOR.png} strokeWidth={2.4} strokeLinejoin="round" />
      {labels.map((l) => (
        <text key={l.id} x={W - R + 10} y={l.yy + 4} fontSize={12} fontWeight={l.id === "png" ? 600 : 400} fill={COLOR[l.id]} className="num">
          {l.text}
        </text>
      ))}
      {Array.from({ length: Math.floor(n / 12) + 1 }, (_, k) => k).map((k) => (
        <text key={k} x={x(k * 12)} y={H - B + 18} textAnchor="middle" fontSize={11.5} fill="#4A5F66" className="num">
          {k === 0 ? "Dec 2026" : `Year ${k}`}
        </text>
      ))}
      <text x={L} y={12} fontSize={11.5} fill="#4A5F66">
        PNG price, ₹ per SCM
      </text>
    </svg>
  );
}

export default function FinanceView({ inputs, set, model, finance, all }: { inputs: Inputs; set: (p: Partial<Inputs>) => void; model: Model; finance: Finance; all: Record<ScenarioId, Finance> }) {
  const scenario = SCENARIOS.find((s) => s.id === inputs.scenario)!;
  const png = model.systems.png;
  const breakEven = Object.fromEntries(
    ALTS.map((id) => {
      const s = model.systems[id];
      const displaced = Math.max(1e-6, png.pngScmH - s.pngScmH);
      const otherFuel = s.costPerHour - s.pngScmH * inputs.pngPrice; // power and biomass, without any PNG still burned
      return [id, (otherFuel + (s.demandChargeYear + s.fixedCostYear) / model.hoursYear) / displaced];
    }),
  ) as Record<AltId, number>;
  const best = ALTS.reduce((a, b) => (finance.alts[a].npv >= finance.alts[b].npv ? a : b));
  const bestAlt = finance.alts[best];
  const verdict =
    bestAlt.npv > 0
      ? `${SYSTEM_NAME[best]} is the better investment in this scenario: it pays back in ${months(bestAlt.paybackMonths).toLowerCase()} and is worth ₹${crore(bestAlt.npv)} crore over ${inputs.horizonYears} years at a ${inputs.discountPct}% discount rate.`
      : `No option earns back its cost in this scenario. The best of them, ${SYSTEM_NAME[best].toLowerCase()}, loses ₹${crore(-bestAlt.npv)} crore of value over ${inputs.horizonYears} years.`;

  return (
    <main className="finance">
      <section className="scenario-pick" aria-label="PNG price scenario">
        <h2>PNG price scenario</h2>
        <div className="chips">
          {SCENARIOS.map((sc) => (
            <button key={sc.id} type="button" aria-pressed={inputs.scenario === sc.id} onClick={() => set({ scenario: sc.id })}>
              {sc.name}
            </button>
          ))}
        </div>
        <p className="scenario-detail">{scenario.detail}</p>
        <p className="verdict">{verdict}</p>
      </section>

      <section className="panel">
        <h2>What each option returns</h2>
        <div className="scroll">
          <table className="grid">
            <thead>
              <tr>
                <th />
                {ALTS.map((id) => (
                  <th key={id} style={{ color: COLOR[id] }}>
                    {SYSTEM_NAME[id]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Capital cost</th>
                {ALTS.map((id) => (
                  <td key={id} className="num">₹{crore(finance.alts[id].capex)} crore</td>
                ))}
              </tr>
              <tr>
                <th>of which heater, heat pump, electrical works</th>
                {ALTS.map((id) => (
                  <td key={id} className="num">
                    {crore(model.systems[id].capexHeater)} + {crore(model.systems[id].capexHp)} + {crore(model.systems[id].capexElectrical)}
                  </td>
                ))}
              </tr>
              <tr>
                <th>Saving in the first 12 months of running</th>
                {ALTS.map((id) => (
                  <td key={id} className="num">₹{crore(finance.alts[id].firstYearSaving)} crore</td>
                ))}
              </tr>
              <tr>
                <th>Saving over {inputs.horizonYears} years</th>
                {ALTS.map((id) => (
                  <td key={id} className="num">₹{crore(finance.alts[id].totalSaving)} crore</td>
                ))}
              </tr>
              <tr className="strong">
                <th>Payback after start-up</th>
                {ALTS.map((id) => (
                  <td key={id} className="num">{months(finance.alts[id].paybackMonths)}</td>
                ))}
              </tr>
              <tr>
                <th>Net present value at {inputs.discountPct}%</th>
                {ALTS.map((id) => (
                  <td key={id} className="num">₹{crore(finance.alts[id].npv)} crore</td>
                ))}
              </tr>
              <tr>
                <th>Internal rate of return</th>
                {ALTS.map((id) => (
                  <td key={id} className="num">{pct(finance.alts[id].irr)}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2>Cash position against staying on PNG</h2>
        <CashChart finance={finance} lead={inputs.leadMonths} />
        <PriceChart finance={finance} breakEven={breakEven} />
        <p className="foot">
          Circles mark payback. Dashed lines show the PNG price above which each option is cheaper to run, with its demand charge and operators included.
          {inputs.keepPngStandby >= 1 ? " In months when PNG is cheaper the plant runs PNG and pays no demand charge for the heater." : ""}
          {` Biomass is priced at ₹${two(inputs.bioPrice)}/kg today, rising ${inputs.bioEscPct}% a year.`}
        </p>
      </section>

      <section className="panel">
        <h2>Every scenario side by side</h2>
        <div className="scroll">
          <table className="grid">
            <thead>
              <tr>
                <th>Scenario</th>
                <th>PNG, first year</th>
                <th>PNG, settled</th>
                {ALTS.flatMap((id) => [
                  <th key={`${id}-p`} style={{ color: COLOR[id] }}>{SHORT[id]}: payback</th>,
                  <th key={`${id}-v`} style={{ color: COLOR[id] }}>{SHORT[id]}: value</th>,
                ])}
              </tr>
            </thead>
            <tbody>
              {SCENARIOS.map((sc) => {
                const f = all[sc.id];
                const y1 = f.png.slice(0, 12).reduce((a, b) => a + b, 0) / 12;
                return (
                  <tr key={sc.id} className={sc.id === inputs.scenario ? "current" : ""}>
                    <th>
                      <button type="button" className="link" onClick={() => set({ scenario: sc.id })}>
                        {sc.name}
                      </button>
                    </th>
                    <td className="num">₹{int(y1)}</td>
                    <td className="num">₹{int(f.png[f.png.length - 1])}</td>
                    {ALTS.flatMap((id) => [
                      <td key={`${id}-p`} className="num">{months(f.alts[id].paybackMonths)}</td>,
                      <td key={`${id}-v`} className={`num ${f.alts[id].npv < 0 ? "neg" : ""}`}>₹{crore(f.alts[id].npv)} cr</td>,
                    ])}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="foot">Value is net present value over {inputs.horizonYears} years at {inputs.discountPct}%. PNG prices are ₹ per SCM.</p>
      </section>

      <section className="panel">
        <h2>Year by year, ₹ crore</h2>
        <div className="scroll">
          <table className="grid">
            <thead>
              <tr>
                <th>Year</th>
                <th>PNG price</th>
                <th>Cost on PNG</th>
                <th style={{ color: COLOR.elec }}>Electric: cost</th>
                <th style={{ color: COLOR.elec }}>Saving</th>
                <th style={{ color: COLOR.elec }}>Months on electric</th>
                <th style={{ color: COLOR.combo }}>With heat pump: cost</th>
                <th style={{ color: COLOR.combo }}>Saving</th>
                <th style={{ color: COLOR.bio }}>Biomass: cost</th>
                <th style={{ color: COLOR.bio }}>Saving</th>
              </tr>
            </thead>
            <tbody>
              {finance.alts.elec.yearly.map((row, k) => {
                const c = finance.alts.combo.yearly[k];
                const b = finance.alts.bio.yearly[k];
                return (
                  <tr key={row.year}>
                    <th>{row.year}</th>
                    <td className="num">₹{int(row.pngPrice)}</td>
                    <td className="num">{crore(row.pngCost)}</td>
                    <td className="num">{crore(row.altCost)}</td>
                    <td className={`num ${row.saving < 0 ? "neg" : ""}`}>{crore(row.saving)}</td>
                    <td className="num">{row.monthsOnElectric}</td>
                    <td className="num">{crore(c.altCost)}</td>
                    <td className={`num ${c.saving < 0 ? "neg" : ""}`}>{crore(c.saving)}</td>
                    <td className="num">{crore(b.altCost)}</td>
                    <td className={`num ${b.saving < 0 ? "neg" : ""}`}>{crore(b.saving)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="foot">Costs include energy, the demand charge, operators, stocking room floor space and upkeep. Year 1 starts in December 2026. Capital cost is not in this table.</p>
      </section>
    </main>
  );
}
