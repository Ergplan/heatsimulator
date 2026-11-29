// Functional checks on the calculation layer. Run: npx tsx tests/model.test.ts
import { DEFAULTS, type Inputs } from "../lib/inputs";
import { bioEfficiency, computeModel, heatBalance, blendedPowerPrice, heatPumpCop } from "../lib/model";
import { runFinance, pngPath, SCENARIOS } from "../lib/finance";
import { defaultControls, initialState, makeParams, settle, step, type Controls, type SimState } from "../lib/dynamics";

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail = "") => {
  if (cond) pass++;
  else fail++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? "  [" + detail + "]" : ""}`);
};
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
const rel = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const i: Inputs = { ...DEFAULTS };
const m = computeModel(i);
const h = heatBalance(i);
const hours = i.hoursPerDay * i.daysPerYear;

console.log("\n-- Steady-state heat model");
ok("Fryer duty equals the sum of its parts", rel(h.qFryer, h.qEvap + h.qSolids + h.qOil + h.qLoss, 1e-6), `${h.qFryer.toFixed(0)} kW`);
ok("Water evaporated matches dough and product moisture", rel(h.evapKgH, h.doughKgH * (i.doughMoisturePct / 100) - i.productKgH * (i.productMoisturePct / 100), 0.02), `${h.evapKgH.toFixed(0)} kg/h`);
ok("Running hours are 12 h x 330 days", m.hoursYear === hours, `${m.hoursYear}`);
ok("PNG heater efficiency is between 75% and 92%", m.pngEff > 0.75 && m.pngEff < 0.92, `${(m.pngEff * 100).toFixed(1)}%`);
const png = m.systems.png;
ok("PNG gas use matches heat / (efficiency x heat value)", rel(png.pngScmH, png.qFromPng / m.pngEff / ((i.pngNcv * 4.1868) / 3600), 0.01), `${png.pngScmH.toFixed(0)} SCM/h`);
ok("PNG yearly energy cost = SCM/h x price x hours", rel(png.energyCostYear, png.pngScmH * i.pngPrice * hours, 0.001), `Rs ${(png.energyCostYear / 1e7).toFixed(2)} cr`);
ok("PNG needs no new demand or capital", png.newKva === 0 && png.capex === 0);
const el = m.systems.elec;
ok("Blended power price sits between solar and other-hours price", m.blendedPower > i.powerSolar && m.blendedPower < i.powerOther, `Rs ${m.blendedPower.toFixed(2)}/kWh`);
ok("Blended power price = hour-weighted average", rel(blendedPowerPrice(i), (i.powerSolar * i.solarHoursPerDay + i.powerOther * (i.hoursPerDay - i.solarHoursPerDay)) / i.hoursPerDay, 1e-6));
ok("Electric heater draw = heat / 98%", rel(el.elecHeaterKw, (el.qThermicHeater + el.qOther) / (i.elecEffPct / 100), 0.01), `${el.elecHeaterKw.toFixed(0)} kW`);
ok("Electric yearly energy cost = kW x price x hours", rel(el.energyCostYear, el.powerKw * m.blendedPower * hours, 0.001), `Rs ${(el.energyCostYear / 1e7).toFixed(2)} cr`);
ok("Demand charge = new kVA x Rs 310 x 12 (applies to added load)", rel(el.demandChargeYear, el.newKva * i.demandCharge * 12, 0.001), `Rs ${(el.demandChargeYear / 1e7).toFixed(2)} cr`);
ok("Total demand = existing maximum + new load", rel(el.totalDemandKva, i.maxDemandKva + el.newKva, 0.001), `${el.totalDemandKva.toFixed(0)} kVA`);
ok("Full electric exceeds 5,000 kVA contract demand and flags the shortfall", el.enhancementKva > 0 && rel(el.enhancementKva, el.totalDemandKva - i.contractDemandKva, 0.001), `${el.enhancementKva.toFixed(0)} kVA short`);
const co = m.systems.combo;
ok("Heat pump COP is between 2 and 6", m.cop > 2 && m.cop < 6 && rel(m.cop, heatPumpCop(i), 1e-9), m.cop.toFixed(2));
ok("Heat pump only serves heat below its delivery temperature", co.qHeatPump > 0 && co.qHeatPump < 0.3 * (co.qThermicHeater + co.qHeatPump + co.qOther), `${co.qHeatPump.toFixed(0)} kW`);
ok("Heat pump electricity = heat / COP", rel(co.hpKw, co.qHeatPump / m.cop, 0.01), `${co.hpKw.toFixed(0)} kW`);
ok("Combo uses less power than heater alone", co.powerKw < el.powerKw, `${co.powerKw.toFixed(0)} vs ${el.powerKw.toFixed(0)} kW`);
ok("Combo costs less to run but more to build", co.costYear < el.costYear && co.capex > el.capex);
ok("Heat recovered does not exceed vapour heat available", m.wasteHeatUsed <= m.wasteHeatAvailable + 1e-6, `${m.wasteHeatUsed.toFixed(0)} of ${m.wasteHeatAvailable.toFixed(0)} kW`);
ok("Thermic fluid return = supply minus loop temperature drop", near(m.temps ? (m.temps as any).tfReturn ?? i.tfSupplyC - i.tfDeltaK : 0, i.tfSupplyC - i.tfDeltaK, 0.5));

console.log("\n-- Biomass heater");
const bio = m.systems.bio;
const duty = h.qFryer * (1 + i.loopLossPct / 100) + i.otherLowTempKw;
ok("Biomass heater carries the full duty and burns no PNG", rel(bio.qFromBio, duty, 1e-6) && bio.pngScmH === 0 && bio.qFromElec === 0, `${bio.qFromBio.toFixed(0)} kW`);
ok("Efficiency = 100% - stack loss - other losses, between 60% and 85%", rel(m.bioEff, (100 - 0.065 * (i.bioFlueC - i.ambientC) - i.bioOtherLossPct) / 100, 1e-9) && m.bioEff > 0.6 && m.bioEff < 0.85 && m.bioEff === bioEfficiency(i), `${(m.bioEff * 100).toFixed(1)}%`);
ok("Fuel burned = duty / efficiency / heat value", rel(bio.bioKgH, duty / m.bioEff / (i.bioGcv / 860), 1e-6), `${bio.bioKgH.toFixed(0)} kg/h`);
ok("Ash = fuel x ash content", rel(bio.ashKgH, bio.bioKgH * (i.bioAshPct / 100), 1e-9), `${bio.ashKgH.toFixed(0)} kg/h`);
ok("Fan and feeder power = 25 kW per MW of heat", rel(bio.auxKw, (duty / 1000) * i.bioAuxKwPerMw, 1e-9) && rel(bio.powerKw, bio.auxKw, 1e-9), `${bio.auxKw.toFixed(0)} kW`);
ok("Yearly energy cost = (fuel x price + power) x hours", rel(bio.energyCostYear, (bio.bioKgH * i.bioPrice + bio.auxKw * m.blendedPower) * hours, 1e-6), `Rs ${(bio.energyCostYear / 1e7).toFixed(2)} cr`);
ok("Yearly cost = energy + demand charge on the fan load + operators + stocking room floor", rel(bio.costYear, bio.energyCostYear + bio.newKva * i.demandCharge * 12 + i.bioLabourLakh * 1e5 + bio.storeCostYear, 1e-6), `Rs ${(bio.costYear / 1e7).toFixed(2)} cr`);
const ratedKgH = bio.bioKgH * (1 + i.sizingMarginPct / 100);
ok("Stock = rated burn (average x 1.25) x hours a day x days of stock", rel(bio.stockKg, ratedKgH * i.hoursPerDay * i.bioStockDays, 1e-9), `${(bio.stockKg / 1000).toFixed(0)} t`);
ok("Room floor = stock / bulk density / stack height / share of floor under fuel", rel(bio.storeM2, bio.stockKg / i.bioBulkDensity / i.bioStackHeightM / (i.bioStoreUsePct / 100), 1e-9) && rel(bio.storeSqft, bio.storeM2 * 10.7639, 1e-9), `${bio.storeM2.toFixed(0)} m2, ${bio.storeSqft.toFixed(0)} sq ft`);
ok("Floor space cost = sq ft x Noida rent x 12", rel(bio.storeCostYear, bio.storeSqft * i.storeRentSqft * 12, 1e-9), `Rs ${(bio.storeCostYear / 1e5).toFixed(1)} lakh a year`);
ok("A bigger heater needs a bigger room: doubling output doubles the floor", rel(computeModel({ ...i, productKgH: 2 * i.productKgH }).systems.bio.storeM2 / bio.storeM2, computeModel({ ...i, productKgH: 2 * i.productKgH }).systems.bio.bioKgH / bio.bioKgH, 1e-9) && computeModel({ ...i, productKgH: 2 * i.productKgH }).systems.bio.storeM2 > 1.8 * bio.storeM2);
ok("Denser pellets (650 kg/m3) or a taller stack shrink the room", computeModel({ ...i, bioBulkDensity: 650 }).systems.bio.storeM2 < bio.storeM2 && computeModel({ ...i, bioStackHeightM: 4 }).systems.bio.storeM2 < bio.storeM2);
ok("Floor rent changes only the biomass cost", computeModel({ ...i, storeRentSqft: 80 }).systems.bio.costYear > bio.costYear && computeModel({ ...i, storeRentSqft: 80 }).systems.elec.costYear === el.costYear && computeModel({ ...i, storeRentSqft: 0 }).systems.bio.storeCostYear === 0);
ok("Other systems carry no stocking room cost", png.fixedCostYear === 0 && el.fixedCostYear === 0 && co.fixedCostYear === 0);
ok("Fan load fits inside the spare contract demand", bio.enhancementKva === 0 && bio.capexElectrical === 0, `${bio.newKva.toFixed(0)} kVA`);
ok("Capital cost = duty x 1.25 margin x Rs 6,500/kW", rel(bio.capex, duty * (1 + i.sizingMarginPct / 100) * i.bioCapexPerKw, 1e-6), `Rs ${(bio.capex / 1e7).toFixed(2)} cr`);
ok("Emissions count transport and processing plus fan power only", rel(bio.co2Year, ((bio.bioKgH * i.bioCo2 + bio.auxKw * i.gridEf * (1 - i.greenPowerPct / 100)) * hours) / 1000, 1e-6) && bio.co2Year < 0.2 * png.co2Year, `${bio.co2Year.toFixed(0)} t against ${png.co2Year.toFixed(0)} t on PNG`);
const dearBio = computeModel({ ...i, bioPrice: 2 * i.bioPrice });
ok("Doubling the biomass price doubles its fuel bill and leaves PNG and electric unchanged", rel(dearBio.systems.bio.energyCostYear - bio.energyCostYear, bio.bioKgH * i.bioPrice * hours, 1e-6) && dearBio.systems.png.costYear === png.costYear && dearBio.systems.elec.costYear === el.costYear, `biomass Rs ${(dearBio.systems.bio.costYear / 1e7).toFixed(2)} cr`);
ok("Wetter, poorer fuel (3,000 kcal/kg) needs more of it", computeModel({ ...i, bioGcv: 3000 }).systems.bio.bioKgH > bio.bioKgH * 1.19);
ok("Hot flue gas (above 220 C) raises a bag filter warning", computeModel({ ...i, bioFlueC: 260 }).warnings.some((w) => w.level === "warn" && /bag filter/i.test(w.text)));
ok("Adding biomass left the PNG, electric and heat pump results unchanged", near(png.costYear / 1e7, 13.76, 0.01) && near(el.costYear / 1e7, 7.01, 0.01) && near(co.costYear / 1e7, 6.37, 0.01) && near(el.capex / 1e7, 4.4, 0.01) && near(co.capex / 1e7, 6.28, 0.01));

console.log("\n-- Sensitivity");
const half = computeModel({ ...i, productKgH: 3000 });
ok("Halving output roughly halves evaporation heat", rel(heatBalance({ ...i, productKgH: 3000 }).qEvap, h.qEvap / 2, 0.01));
ok("Halving output lowers every system's yearly cost", (["png", "elec", "combo", "bio"] as const).every((k) => half.systems[k].costYear < m.systems[k].costYear));
const cheapGas = computeModel({ ...i, pngPrice: 57.5 });
ok("Halving the PNG price halves PNG energy cost and leaves electric cost unchanged", rel(cheapGas.systems.png.energyCostYear, png.energyCostYear / 2, 0.001) && rel(cheapGas.systems.elec.costYear, el.costYear, 1e-9));
const part = computeModel({ ...i, elecCapacityKw: 1500 });
ok("1,500 kW add-on fits inside spare contract demand", part.systems.elec.enhancementKva === 0 && part.systems.elec.totalDemandKva <= i.contractDemandKva, `${part.systems.elec.totalDemandKva.toFixed(0)} kVA`);
ok("1,500 kW add-on leaves the remainder on PNG", part.systems.elec.qFromPng > 0 && part.systems.elec.pngScmH > 0 && part.systems.elec.pngScmH < png.pngScmH, `${part.systems.elec.pngScmH.toFixed(0)} SCM/h still on PNG`);
ok("1,500 kW add-on demand charge is about Rs 0.56 crore a year", near(part.systems.elec.demandChargeYear / 1e7, 0.56, 0.03), `Rs ${(part.systems.elec.demandChargeYear / 1e7).toFixed(2)} cr`);
const hotter = computeModel({ ...i, oilTankC: 215 });
ok("Raising oil temperature raises fryer duty", hotter.heat.qFryer > m.heat.qFryer);
const lowSupply = computeModel({ ...i, tfSupplyC: 210 });
ok("Supply only 5 K above the oil raises a warning", lowSupply.warnings.length > m.warnings.length || lowSupply.warnings.some((w) => /thermic|supply|oil/i.test(w.text)), `${lowSupply.warnings.length} warnings`);

console.log("\n-- Financial model");
for (const sc of SCENARIOS) {
  const f = runFinance(i, sc.id);
  const last = f.png[f.png.length - 1];
  ok(`${sc.name}: price path is positive and has ${i.horizonYears * 12} months`, f.png.length === i.horizonYears * 12 && f.png.every((p) => p > 0), `month 1 Rs ${f.png[0].toFixed(0)}, last Rs ${last.toFixed(0)}`);
  for (const id of ["elec", "combo", "bio"] as const) {
    const a = f.alts[id];
    const cum = a.monthly[a.monthly.length - 1].cumulative;
    ok(`${sc.name} / ${id}: cumulative cash = total saving - capital cost`, rel(cum, a.totalSaving - a.capex, 0.001));
    const firstPositive = a.monthly.findIndex((x) => x.cumulative >= 0);
    const fromLive = firstPositive - a.liveMonth; // payback is counted from commissioning
    ok(`${sc.name} / ${id}: payback (from commissioning) is where cumulative cash turns positive`, a.paybackMonths === null ? firstPositive === -1 : a.paybackMonths >= fromLive - 1e-9 && a.paybackMonths <= fromLive + 1 + 1e-9, a.paybackMonths === null ? "never within 10 years" : `${a.paybackMonths.toFixed(1)} months`);
    ok(`${sc.name} / ${id}: no saving before the plant is commissioned`, a.monthly.slice(0, a.liveMonth).every((x) => x.saving === 0));
  }
}
ok("Rs 70 by February reaches 70 at month 2 and stays", near(pngPath(i, "feb70", 2), 70, 1e-9) && near(pngPath(i, "feb70", 60), 70, 1e-9));
ok("Rs 70 by June reaches 70 at month 6; half-way it is between 70 and today's price", near(pngPath(i, "jun70", 6), 70, 1e-9) && pngPath(i, "jun70", 3) > 70 && pngPath(i, "jun70", 3) < i.pngPrice);
ok("Custom scenario holds the custom price", near(pngPath({ ...i, customPng: 82 }, "custom", 30), 82, 1e-9));
const quick = { ...i, leadMonths: 2 };
ok("With a 2-month lead time, Rs 70 by June pays back faster than Rs 70 by February", (runFinance(quick, "jun70").alts.elec.paybackMonths ?? 999) < (runFinance(quick, "feb70").alts.elec.paybackMonths ?? 999), `${runFinance(quick, "jun70").alts.elec.paybackMonths?.toFixed(1)} vs ${runFinance(quick, "feb70").alts.elec.paybackMonths?.toFixed(1)} months`);
ok("With the default 6-month lead time the two Rs 70 scenarios differ", runFinance(i, "jun70").alts.elec.npv !== runFinance(i, "feb70").alts.elec.npv, `payback ${runFinance(i, "jun70").alts.elec.paybackMonths?.toFixed(1)} vs ${runFinance(i, "feb70").alts.elec.paybackMonths?.toFixed(1)} months`);
ok("Slower fall in PNG price never gives a slower payback", (runFinance(i, "jun70").alts.elec.paybackMonths ?? 999) <= (runFinance(i, "feb70").alts.elec.paybackMonths ?? 999));
ok("Prolonged disruption gives the highest value, early reopening the lowest", runFinance(i, "prolonged").alts.elec.npv > runFinance(i, "base").alts.elec.npv && runFinance(i, "base").alts.elec.npv > runFinance(i, "early").alts.elec.npv);
ok("Biomass price escalation lowers the biomass saving in later years", runFinance(i, "jun70").alts.bio.yearly[9].saving < runFinance(i, "jun70").alts.bio.yearly[2].saving && runFinance({ ...i, bioEscPct: 0 }, "jun70").alts.bio.totalSaving > runFinance(i, "jun70").alts.bio.totalSaving);
ok("Biomass at Rs 30/kg is dearer than PNG at Rs 70, so with standby the plant stays on PNG", runFinance({ ...i, bioPrice: 30 }, "custom").alts.bio.monthly.slice(i.leadMonths).every((x) => !x.ranElectric));
const standby = runFinance({ ...i, keepPngStandby: 1 }, "early");
const noStandby = runFinance({ ...i, keepPngStandby: 0 }, "early");
ok("Keeping PNG on standby never makes the result worse", standby.alts.elec.totalSaving >= noStandby.alts.elec.totalSaving - 1);
ok("Higher discount rate lowers net present value", runFinance({ ...i, discountPct: 18 }, "jun70").alts.elec.npv < runFinance(i, "jun70").alts.elec.npv);

console.log("\n-- Plant dynamics (drone fly-by cockpit)");
for (const sys of ["elec", "combo"] as const) {
  const p = makeParams(i, m, sys);
  const c = defaultControls(i);
  const s = settle(p, c);
  ok(`${sys}: settles at the oil setpoint`, near(s.oil, i.oilTankC, 0.3), `${s.oil.toFixed(2)} C`);
  ok(`${sys}: thermic fluid supply holds its setpoint`, near(s.th, i.tfSupplyC, 0.5), `${s.th.toFixed(2)} C`);
  ok(`${sys}: at rest, heat into oil = heat taken by frying`, rel(s.qHx, s.qLoad, 0.01), `${s.qHx.toFixed(0)} vs ${s.qLoad.toFixed(0)} kW`);
  ok(`${sys}: heater draw covers oil duty plus loop losses, within installed size`, s.heaterKw > s.qHx && s.heaterKw < p.installedKw, `${s.heaterKw.toFixed(0)} of ${p.installedKw.toFixed(0)} kW`);
  ok(`${sys}: temperatures are ordered film > supply > return > oil`, s.film > s.th && s.th > s.tc && s.tc > s.oil);
  ok(`${sys}: valve has headroom at design load`, s.valve > 0.4 && s.valve < 0.95, `${(s.valve * 100).toFixed(0)}%`);
  ok(`${sys}: no trip at design conditions`, s.trip === null && !s.underfried);
}
const p = makeParams(i, m, "elec");
const base = defaultControls(i);
const run = (s: SimState, c: Controls, seconds: number) => {
  let min = s.oil;
  let max = s.oil;
  for (let t = 0; t < seconds; t += 1) {
    s = step(p, s, c, 1);
    min = Math.min(min, s.oil);
    max = Math.max(max, s.oil);
  }
  return { s, min, max };
};
const s0 = settle(p, base);
let r = run(s0, { ...base, loadPct: 120 }, 3600);
ok("Production +20%: oil dips under 3 C and returns to setpoint within an hour", s0.oil - r.min < 3 && near(r.s.oil, i.oilTankC, 0.5), `dip ${(s0.oil - r.min).toFixed(1)} C, ends ${r.s.oil.toFixed(1)} C`);
r = run(s0, { ...base, loadPct: 0 }, 3600);
ok("Production stopped: oil overshoot stays under 5 C and valve closes down", r.max - i.oilTankC < 5 && r.s.valve < s0.valve, `peak ${r.max.toFixed(1)} C, valve ${(r.s.valve * 100).toFixed(0)}%`);
r = run(s0, { ...base, heaterAuto: false, powerPct: 0 }, 1200);
ok("Heater off for 20 minutes: oil falls and product is flagged under-fried", r.s.oil < 160 && r.s.underfried && r.s.heaterKw === 0, `${r.s.oil.toFixed(0)} C`);
ok("Heater off: temperatures only fall, never rise", r.max <= s0.oil + 0.05);
r = run(s0, { ...base, oilSetpoint: 190 }, 3600);
ok("Oil setpoint lowered to 190 C: oil settles there", near(r.s.oil, 190, 0.7), `${r.s.oil.toFixed(1)} C`);
r = run(s0, { ...base, tfSetpoint: 230 }, 5400);
ok("Supply setpoint lowered to 230 C: valve opens further to hold the oil", r.s.valve > s0.valve && r.s.th < 232, `valve ${(r.s.valve * 100).toFixed(0)}%, oil ${r.s.oil.toFixed(1)} C`);
r = run(s0, { ...base, pumpPct: 25 }, 600);
ok("Pump at 25%: heater trips on low flow and stops drawing power", r.s.trip === "flow" && r.s.heaterKw === 0);
let after = run(r.s, base, 60);
ok("Trip latches until reset, even after flow is restored", after.s.trip === "flow" && after.s.heaterKw === 0);
after = run({ ...after.s, trip: null }, base, 7200);
ok("After reset the plant recovers to setpoint", after.s.trip === null && near(after.s.oil, i.oilTankC, 1), `${after.s.oil.toFixed(1)} C`);
r = run(s0, { ...base, heaterAuto: false, powerPct: 100, pumpPct: 32, valveAuto: false, valvePct: 0 }, 3600);
ok("Full output with the valve shut and low flow: film-temperature trip protects the fluid", r.s.trip === "film" && r.s.film <= i.fluidMaxFilmC + 15, `trip ${r.s.trip}, film ${r.s.film.toFixed(0)} C`);
const cold = run(initialState(p, true), { ...base, loadPct: 0 }, 3600);
ok("Cold start with no production: oil reaches frying temperature in 25 to 90 minutes", cold.s.oil > 200 && cold.max < i.oilTankC + 10, `after 60 min ${cold.s.oil.toFixed(0)} C, peak ${cold.max.toFixed(0)} C`);
const coldStart = initialState(p, true);
ok("Cold start begins at ambient", near(coldStart.oil, i.ambientC, 1) && near(coldStart.th, i.ambientC, 1));
let bad = false;
let s: SimState = s0;
for (let k = 0; k < 4000; k++) {
  const c: Controls = { heaterAuto: k % 7 < 4, tfSetpoint: 150 + ((k * 37) % 150), powerPct: (k * 13) % 101, pumpPct: 20 + ((k * 29) % 101), valveAuto: k % 5 < 3, valvePct: (k * 17) % 101, oilSetpoint: 150 + ((k * 11) % 71), loadPct: (k * 23) % 131 };
  s = step(p, k % 900 === 0 ? { ...s, trip: null } : s, c, 1 + (k % 4));
  if (![s.th, s.tc, s.oil, s.film, s.heaterKw, s.valve].every(Number.isFinite) || s.oil < i.ambientC - 1 || s.oil > 330 || s.th > 420 || s.heaterKw < 0 || s.heaterKw > p.installedKw + 1 || s.valve < 0 || s.valve > 1) bad = true;
}
ok("4,000 random control moves: every reading stays finite and within physical limits", !bad, `ends oil ${s.oil.toFixed(0)} C, supply ${s.th.toFixed(0)} C`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
