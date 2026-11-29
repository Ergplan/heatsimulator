import { DEFAULTS } from "../lib/inputs";
import { computeModel } from "../lib/model";
import { runFinance, SCENARIOS } from "../lib/finance";

const m = computeModel(DEFAULTS);
const r = (v: number) => Math.round(v * 100) / 100;
console.log("heat kW", { evap: r(m.heat.qEvap), solids: r(m.heat.qSolids), oil: r(m.heat.qOil), loss: r(m.heat.qLoss), fryer: r(m.heat.qFryer) });
console.log("pngEff", r(m.pngEff), "cop", r(m.cop), "hpShare", r(m.hpShare), "waste avail/used", r(m.wasteHeatAvailable), r(m.wasteHeatUsed));
console.log("flows m3/h tf, oil", r(m.tfFlowM3H), r(m.oilFlowM3H), "blended power", r(m.blendedPower));
for (const s of Object.values(m.systems)) {
  console.log(s.id, { scmH: r(s.pngScmH), kW: r(s.powerKw), newKva: r(s.newKva), perHour: r(s.costPerHour), yearCr: r(s.costYear / 1e7), demandCr: r(s.demandChargeYear / 1e7), perKg: r(s.costPerKg), co2: r(s.co2Year), capexCr: r(s.capex / 1e7), enh: r(s.enhancementKva), qHp: r(s.qHeatPump) });
}
console.log("scm/yr", Math.round(m.systems.png.pngScmH * m.hoursYear));
for (const sc of SCENARIOS) {
  const f = runFinance(DEFAULTS, sc.id);
  console.log(sc.id, (["elec", "combo"] as const).map((id) => ({ id, pay: f.alts[id].paybackMonths && r(f.alts[id].paybackMonths!), npvCr: r(f.alts[id].npv / 1e7), irr: f.alts[id].irr && r(f.alts[id].irr!), y1Cr: r(f.alts[id].firstYearSaving / 1e7) })));
}
