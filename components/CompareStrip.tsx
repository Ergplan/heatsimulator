"use client";

import type { ScenarioId } from "@/lib/inputs";
import { SYSTEM_NAME, type Model, type SystemId } from "@/lib/model";
import { SCENARIOS, type Finance } from "@/lib/finance";
import { crore, int, months, two } from "@/lib/format";

const ORDER: SystemId[] = ["png", "elec", "combo", "bio"];

export default function CompareStrip({ model, finance, system, setSystem, scenario }: { model: Model; finance: Finance; system: SystemId; setSystem: (s: SystemId) => void; scenario: ScenarioId }) {
  const png = model.systems.png;
  const scenarioName = SCENARIOS.find((s) => s.id === scenario)?.name ?? "";
  return (
    <section className="compare" aria-label="Compare the four heating systems">
      {ORDER.map((id) => {
        const s = model.systems[id];
        const alt = id === "png" ? null : finance.alts[id];
        const delta = png.costYear - s.costYear;
        return (
          <button key={id} type="button" className={`sys sys-${id}`} aria-pressed={system === id} onClick={() => setSystem(id)}>
            <span className="sys-name">{SYSTEM_NAME[id]}</span>
            <span className="sys-cost">
              <b className="num">₹{crore(s.costYear)}</b> crore a year
            </span>
            <span className="sys-sub">
              {id === "png" ? `at ₹${int(model.systems.png.costPerHour / Math.max(1, model.systems.png.pngScmH))}/SCM today` : delta >= 0 ? `₹${crore(delta)} crore less than PNG at today's price` : `₹${crore(-delta)} crore more than PNG at today's price`}
            </span>
            <span className="rows">
              <span className="row">
                <span className="k">Energy in</span>
                <span className="v num">
                  {[s.pngScmH > 0.5 ? `${int(s.pngScmH)} SCM/h` : "", s.bioKgH > 0.5 ? `${int(s.bioKgH)} kg/h` : "", s.powerKw > 0.5 ? `${int(s.powerKw)} kW` : ""].filter(Boolean).join(" + ")}
                </span>
              </span>
              <span className="row">
                <span className="k">Heat cost per kg of bhujia</span>
                <span className="v num">₹{two(s.costPerKg)}</span>
              </span>
              <span className="row">
                <span className="k">CO₂ a year</span>
                <span className="v num">{int(s.co2Year)} t</span>
              </span>
              <span className="row">
                <span className="k">Capital cost</span>
                <span className="v num">{id === "png" ? "In place" : `₹${crore(s.capex)} crore`}</span>
              </span>
              <span className="row">
                <span className="k">Payback</span>
                <span className="v num">{alt ? months(alt.paybackMonths) : "Baseline"}</span>
              </span>
            </span>
          </button>
        );
      })}
      <p className="compare-foot">
        Yearly cost uses today's prices and includes the demand charge and, for biomass, operators, fuel handling and stocking room floor space. Payback uses the “{scenarioName}” scenario from the financial model.
      </p>
    </section>
  );
}
