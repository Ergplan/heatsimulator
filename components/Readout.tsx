"use client";

import type { Inputs } from "@/lib/inputs";
import { SYSTEM_NAME, type Model, type SystemId } from "@/lib/model";
import { degC, int, one, two } from "@/lib/format";

export default function Readout({ inputs, model, system }: { inputs: Inputs; model: Model; system: SystemId }) {
  const h = model.heat;
  const s = model.systems[system];
  const loopLoss = h.qFryer * (inputs.loopLossPct / 100);
  const parts = [
    { name: "Boiling water out of the dough", kw: h.qEvap, c: "#C8502F" },
    { name: "Heating the dough solids", kw: h.qSolids, c: "#E08A3C" },
    { name: "Heating fresh oil", kw: h.qOil, c: "#EDBF57" },
    { name: "Fryer and hood losses", kw: h.qLoss, c: "#9AA5AE" },
    { name: "Thermic loop losses", kw: loopLoss, c: "#C3CECB" },
    { name: "Other plant heat", kw: inputs.otherLowTempKw, c: "#7EAAD6" },
  ];
  const total = parts.reduce((a, p) => a + p.kw, 0);
  const demandPct = Math.min(100, (s.totalDemandKva / Math.max(1, inputs.contractDemandKva)) * 100);
  const basePct = Math.min(100, (inputs.maxDemandKva / Math.max(1, inputs.contractDemandKva)) * 100);
  const t = model.temps;

  return (
    <aside className="readout" aria-label="Results for the selected system">
      <section>
        <h2>Where the heat goes</h2>
        <p className="lead">
          <b className="num">{int(total)} kW</b> of heat while running
        </p>
        <div className="stack" role="img" aria-label="Heat demand by use">
          {parts.map((p) => (
            <span key={p.name} style={{ width: `${(p.kw / total) * 100}%`, background: p.c }} title={`${p.name}: ${int(p.kw)} kW`} />
          ))}
        </div>
        <ul className="legend">
          {parts.map((p) => (
            <li key={p.name}>
              <i style={{ background: p.c }} />
              <span>{p.name}</span>
              <b className="num">{int(p.kw)} kW</b>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>{SYSTEM_NAME[system]}</h2>
        <table className="kv">
          <tbody>
            {s.pngScmH > 0.5 ? (
              <tr>
                <th>PNG burned</th>
                <td className="num">{int(s.pngScmH)} SCM/h</td>
              </tr>
            ) : null}
            {s.pngScmH > 0.5 ? (
              <tr>
                <th>PNG heater efficiency</th>
                <td className="num">{int(model.pngEff * 100)}%</td>
              </tr>
            ) : null}
            {system === "bio" ? (
              <>
                <tr>
                  <th>Biomass burned</th>
                  <td className="num">{int(s.bioKgH)} kg/h</td>
                </tr>
                <tr>
                  <th>Fuel per day</th>
                  <td className="num">{one((s.bioKgH * inputs.hoursPerDay) / 1000)} tonnes</td>
                </tr>
                <tr>
                  <th>Biomass heater efficiency</th>
                  <td className="num">{int(model.bioEff * 100)}%</td>
                </tr>
                <tr>
                  <th>Heater size to install</th>
                  <td className="num">{int(s.qFromBio * (1 + inputs.sizingMarginPct / 100))} kW heat</td>
                </tr>
                <tr>
                  <th>Ash to remove</th>
                  <td className="num">{int(s.ashKgH)} kg/h</td>
                </tr>
                <tr>
                  <th>Fans, feeder and filter draw</th>
                  <td className="num">{int(s.auxKw)} kW</td>
                </tr>
                <tr>
                  <th>Operators and fuel handling per year</th>
                  <td className="num">₹{two((inputs.bioLabourLakh * 1e5) / 1e7)} crore</td>
                </tr>
                <tr>
                  <th>Fuel held in stock, {inputs.bioStockDays} days at rated burn</th>
                  <td className="num">{int(s.stockKg / 1000)} tonnes</td>
                </tr>
                <tr>
                  <th>Stocking room floor</th>
                  <td className="num">
                    {int(s.storeM2)} m² ({int(s.storeSqft)} sq ft)
                  </td>
                </tr>
                <tr>
                  <th>Floor space cost per year at ₹{inputs.storeRentSqft}/sq ft a month</th>
                  <td className="num">₹{one(s.storeCostYear / 1e5)} lakh</td>
                </tr>
              </>
            ) : null}
            {s.elecHeaterKw > 0.5 ? (
              <tr>
                <th>Electric heater draw</th>
                <td className="num">{int(s.elecHeaterKw)} kW</td>
              </tr>
            ) : null}
            {s.installedHeaterKw > 0.5 ? (
              <tr>
                <th>Heater size to install</th>
                <td className="num">{int(s.installedHeaterKw)} kW</td>
              </tr>
            ) : null}
            {system === "combo" ? (
              <>
                <tr>
                  <th>Heat pump delivers</th>
                  <td className="num">{int(s.qHeatPump)} kW</td>
                </tr>
                <tr>
                  <th>Heat pump draws</th>
                  <td className="num">{int(s.hpKw)} kW</td>
                </tr>
                <tr>
                  <th>Heat out per unit of power</th>
                  <td className="num">{one(model.cop)}</td>
                </tr>
                <tr>
                  <th>Share of all heat</th>
                  <td className="num">{int(model.hpShare * 100)}%</td>
                </tr>
                <tr>
                  <th>Fryer vapour heat used</th>
                  <td className="num">
                    {int(model.wasteHeatUsed)} of {int(model.wasteHeatAvailable)} kW
                  </td>
                </tr>
              </>
            ) : null}
            <tr>
              <th>Energy cost per hour</th>
              <td className="num">₹{int(s.costPerHour)}</td>
            </tr>
            <tr>
              <th>Demand charge per year</th>
              <td className="num">₹{two(s.demandChargeYear / 1e7)} crore</td>
            </tr>
            <tr>
              <th>Average power price</th>
              <td className="num">₹{two(model.blendedPower)}/kWh</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>Power connection</h2>
        <div className="demand" role="img" aria-label={`Demand ${int(s.totalDemandKva)} kVA against contract demand ${int(inputs.contractDemandKva)} kVA`}>
          <span className="base" style={{ width: `${basePct}%` }} />
          <span className={`add ${s.enhancementKva > 0 ? "over" : ""}`} style={{ left: `${basePct}%`, width: `${Math.max(0, demandPct - basePct)}%` }} />
        </div>
        <table className="kv">
          <tbody>
            <tr>
              <th>Existing maximum demand</th>
              <td className="num">{int(inputs.maxDemandKva)} kVA</td>
            </tr>
            <tr>
              <th>{system === "bio" ? "New fan and feeder load" : "New heating load"}</th>
              <td className="num">{int(s.newKva)} kVA</td>
            </tr>
            <tr>
              <th>Contract demand</th>
              <td className="num">{int(inputs.contractDemandKva)} kVA</td>
            </tr>
            <tr className={s.enhancementKva > 0 ? "flag" : ""}>
              <th>{s.enhancementKva > 0 ? "Load enhancement needed" : "Spare after the change"}</th>
              <td className="num">{int(s.enhancementKva > 0 ? s.enhancementKva : inputs.contractDemandKva - s.totalDemandKva)} kVA</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>Flows</h2>
        <table className="kv">
          <tbody>
            <tr>
              <th>Thermic fluid, {degC(t.tfSupply)} out and {degC(t.tfReturn)} back</th>
              <td className="num">{int(model.tfFlowM3H)} m³/h</td>
            </tr>
            <tr>
              <th>Frying oil through the heat exchanger</th>
              <td className="num">{int(model.oilFlowM3H)} m³/h</td>
            </tr>
            <tr>
              <th>Water boiled off</th>
              <td className="num">{int(h.evapKgH)} kg/h</td>
            </tr>
            <tr>
              <th>Fresh oil added</th>
              <td className="num">{int(h.oilMakeupKgH)} kg/h</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>Checks</h2>
        <ul className="checks">
          {model.warnings.map((w, k) => (
            <li key={k} className={w.level}>
              {w.text}
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
