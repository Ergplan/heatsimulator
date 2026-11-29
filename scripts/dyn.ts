import { DEFAULTS } from "../lib/inputs";
import { computeModel } from "../lib/model";
import { makeParams, defaultControls, settle, step, initialState } from "../lib/dynamics";
const m = computeModel(DEFAULTS);
const p = makeParams(DEFAULTS, m, "elec");
const c = defaultControls(DEFAULTS);
const r = (v: number) => Math.round(v * 10) / 10;
let s = settle(p, c);
console.log("params", { installed: r(p.installedKw), mcpTf: r(p.mcpTf), mcpOil: r(p.mcpOil), ua: r(p.ua), cHot: r(p.cHot), cOil: r(p.cOil) });
const show = (tag: string) => console.log(tag, { t: Math.round(s.t / 60) + "min", th: r(s.th), tc: r(s.tc), oil: r(s.oil), kW: r(s.heaterKw), valve: r(s.valve * 100), qHx: r(s.qHx), qLoad: r(s.qLoad), film: r(s.film), trip: s.trip, under: s.underfried });
show("steady");
// step: production to 120%
let c2 = { ...c, loadPct: 120 };
for (let k = 0; k < 1800; k++) { s = step(p, s, c2, 1); if (k % 300 === 299) show("load120"); }
// heater off (manual 0)
c2 = { ...c, heaterAuto: false, powerPct: 0 };
for (let k = 0; k < 1800; k++) { s = step(p, s, c2, 1); if (k % 300 === 299) show("heaterOff"); }
// cold start no production
s = initialState(p, true); c2 = { ...c, loadPct: 0 };
for (let k = 0; k < 5400; k++) { s = step(p, s, c2, 1); if (k % 600 === 599) show("coldstart"); }
// pump 50% -> film
s = settle(p, c); c2 = { ...c, pumpPct: 45 };
for (let k = 0; k < 900; k++) { s = step(p, s, c2, 1); if (k % 300 === 299) show("pump45"); }
