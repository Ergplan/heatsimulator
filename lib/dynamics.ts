import type { Inputs } from "./inputs";
import { heatBalance, type Model, type SystemId } from "./model";

/**
 * Lumped dynamic model of the thermic fluid loop and the fryer oil.
 *
 * Three temperatures carry the plant's thermal inertia: the hot leg of the
 * thermic fluid loop (heater outlet and supply header), the cold leg (return
 * header) and the frying oil in the tank. The electric heater holds the supply
 * temperature; a three-way valve at the oil heat exchanger holds the oil
 * temperature, as on a real fryer.
 */

const CP_TF = 2.6; // kJ/kg.K
const RHO_TF = 850;
const CP_OIL = 2.2;
const STEEL_TF = 1.3; // pipework and heater steel add to the fluid's heat capacity
const STEEL_OIL = 1.2;
const HX_MARGIN = 1.25; // heat exchanger surface over the bare design duty

export type Controls = {
  heaterAuto: boolean;
  tfSetpoint: number; // °C, heater outlet
  powerPct: number; // manual heater output, % of installed
  pumpPct: number; // thermic fluid circulation, % of design flow
  valveAuto: boolean;
  valvePct: number; // manual three-way valve opening to the oil heat exchanger
  oilSetpoint: number; // °C
  loadPct: number; // production, % of design throughput
};

export type SimParams = {
  inputs: Inputs;
  preheat: boolean;
  installedKw: number; // electric
  eff: number;
  designHeaterKw: number; // electric draw at design
  cHot: number; // kJ/K
  cCold: number;
  cOil: number;
  mcpTf: number; // kW/K at 100% pump
  mcpOil: number; // kW/K oil circulation through the exchanger
  ua: number; // kW/K at 100% flow
  loopLossK: number; // kW per K above ambient
  fryerLossK: number;
  designProductKgH: number;
};

export type SimState = {
  t: number; // seconds of plant time
  th: number; // thermic fluid supply
  tc: number; // thermic fluid return
  tx: number; // thermic fluid leaving the oil heat exchanger
  oil: number; // oil in the tank
  oilIn: number; // oil back to fryer
  oilOut: number; // oil leaving fryer
  film: number;
  heaterKw: number; // electric draw
  qHx: number;
  qLoad: number;
  valve: number; // 0..1
  flowM3H: number;
  trip: null | "film" | "flow";
  underfried: boolean;
  iHeater: number;
  iValve: number;
};

function effectiveness(ntu: number, cr: number) {
  if (cr > 0.999) return ntu / (1 + ntu);
  const e = Math.exp(-ntu * (1 - cr));
  return (1 - e) / (1 - cr * e);
}

function hxDuty(p: SimParams, flowFrac: number, valve: number, th: number, oilInlet: number) {
  const mcp = p.mcpTf * flowFrac * valve;
  if (mcp < 1e-6) return 0;
  const cMin = Math.min(mcp, p.mcpOil);
  const cMax = Math.max(mcp, p.mcpOil);
  const ua = p.ua * Math.pow(Math.max(0.05, flowFrac * valve), 0.4);
  return effectiveness(ua / cMin, cMin / cMax) * cMin * (th - oilInlet);
}

export function makeParams(inputs: Inputs, model: Model, system: SystemId): SimParams {
  const id = system === "combo" ? "combo" : "elec";
  const sys = model.systems[id];
  const qFryer = sys.qFryerHx;
  const mcpTf = (qFryer * (1 + inputs.loopLossPct / 100)) / Math.max(1, inputs.tfDeltaK);
  const mcpOil = model.heat.qFryer / Math.max(1, inputs.oilLoopDeltaK);
  // Size the exchanger so the design duty is met at design temperatures, then add margin.
  const oilInlet = inputs.oilTankC - inputs.oilLoopDeltaK / 2;
  const cMin = Math.min(mcpTf, mcpOil);
  const cr = cMin / Math.max(mcpTf, mcpOil);
  const target = Math.min(0.97, qFryer / (cMin * Math.max(1, inputs.tfSupplyC - oilInlet)));
  let lo = 0.01;
  let hi = 30;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (effectiveness(mid, cr) < target) lo = mid;
    else hi = mid;
  }
  const ua = ((lo + hi) / 2) * cMin * HX_MARGIN;
  const cTf = inputs.tfVolumeM3 * RHO_TF * CP_TF * STEEL_TF;
  const meanTf = inputs.tfSupplyC - inputs.tfDeltaK / 2;
  return {
    inputs,
    preheat: system === "combo",
    installedKw: Math.max(1, sys.installedHeaterKw),
    eff: inputs.elecEffPct / 100,
    designHeaterKw: Math.max(1, (qFryer * (1 + inputs.loopLossPct / 100)) / (inputs.elecEffPct / 100)),
    cHot: cTf / 2,
    cCold: cTf / 2,
    cOil: inputs.oilHoldupKg * CP_OIL * STEEL_OIL,
    mcpTf,
    mcpOil,
    ua,
    loopLossK: (qFryer * (inputs.loopLossPct / 100)) / Math.max(1, meanTf - inputs.ambientC),
    fryerLossK: model.heat.qLoss / Math.max(1, inputs.oilTankC - inputs.ambientC),
    designProductKgH: inputs.productKgH,
  };
}

/** Heat the fryer takes out of the oil at a given oil temperature and production rate. */
function fryerLoad(p: SimParams, oil: number, loadFrac: number) {
  const i = p.inputs;
  // Below about 150°C the dough no longer dries properly: boiling slows down.
  const boil = Math.max(0, Math.min(1, (oil - 105) / 45));
  const hb = heatBalance({ ...i, oilTankC: oil, productKgH: i.productKgH * loadFrac, fryerLossPct: 0 });
  let qOil = hb.qOil;
  if (p.preheat) {
    const pre = Math.min(oil, Math.max(i.ambientC, i.hpSinkC - i.hpApproachK));
    qOil -= (hb.oilMakeupKgH / 3600) * CP_OIL * (pre - i.ambientC);
  }
  return { q: hb.qEvap * boil + hb.qSolids + Math.max(0, qOil) + p.fryerLossK * Math.max(0, oil - i.ambientC), underfried: loadFrac > 0.05 && boil < 0.98 };
}

export function defaultControls(inputs: Inputs): Controls {
  return { heaterAuto: true, tfSetpoint: inputs.tfSupplyC, powerPct: 75, pumpPct: 100, valveAuto: true, valvePct: 80, oilSetpoint: inputs.oilTankC, loadPct: 100 };
}

export function initialState(p: SimParams, cold = false): SimState {
  const i = p.inputs;
  const t0 = cold ? i.ambientC : i.tfSupplyC;
  return {
    t: 0,
    th: t0,
    tc: cold ? i.ambientC : i.tfSupplyC - i.tfDeltaK,
    tx: cold ? i.ambientC : i.tfSupplyC - i.tfDeltaK,
    oil: cold ? i.ambientC : i.oilTankC,
    oilIn: cold ? i.ambientC : i.oilTankC,
    oilOut: cold ? i.ambientC : i.oilTankC,
    film: t0,
    heaterKw: 0,
    qHx: 0,
    qLoad: 0,
    valve: cold ? 1 : 0.8,
    flowM3H: 0,
    trip: null,
    underfried: false,
    iHeater: cold ? 0 : p.designHeaterKw * p.eff,
    iValve: cold ? 1 : 0.8,
  };
}

export function step(p: SimParams, s: SimState, c: Controls, dt: number): SimState {
  const i = p.inputs;
  const flowFrac = Math.max(0, c.pumpPct / 100);
  const loadFrac = Math.max(0, c.loadPct / 100);
  const mcp = p.mcpTf * flowFrac;
  const maxTh = p.installedKw * p.eff;

  // Heater: PI on supply temperature, or manual output
  let trip = s.trip;
  if (flowFrac < 0.3) trip = "flow";
  let iHeater = s.iHeater;
  let qHeater: number;
  if (c.heaterAuto) {
    const err = c.tfSetpoint - s.th;
    const kp = maxTh / 12;
    const raw = kp * err + iHeater;
    qHeater = Math.max(0, Math.min(maxTh, raw));
    if (raw === qHeater || (raw > maxTh && err < 0) || (raw < 0 && err > 0)) iHeater += (kp / 150) * err * dt;
    iHeater = Math.max(0, Math.min(maxTh, iHeater));
  } else {
    qHeater = (maxTh * Math.max(0, Math.min(100, c.powerPct))) / 100;
    iHeater = qHeater;
  }
  let film = s.th + i.filmDeltaK * (qHeater / p.eff / p.designHeaterKw) / Math.pow(Math.max(0.1, flowFrac), 0.8);
  if (film > i.fluidMaxFilmC + 0.5) trip = trip ?? "film";
  if (trip) {
    qHeater = 0;
    iHeater = 0;
    film = s.th;
  }

  // Three-way valve: PI on oil temperature, or manual opening
  let iValve = s.iValve;
  let valve: number;
  if (c.valveAuto) {
    const err = c.oilSetpoint - s.oil;
    const raw = 0.12 * err + iValve;
    valve = Math.max(0, Math.min(1, raw));
    if (raw === valve || (raw > 1 && err < 0) || (raw < 0 && err > 0)) iValve += (0.12 / 240) * err * dt;
    iValve = Math.max(0, Math.min(1, iValve));
  } else {
    valve = Math.max(0, Math.min(1, c.valvePct / 100));
    iValve = valve;
  }

  // Oil heat exchanger
  const oilInlet = s.oil - (p.mcpOil > 0 ? s.qHx / p.mcpOil / 2 : 0);
  const qHx = Math.max(0, hxDuty(p, flowFrac, valve, s.th, oilInlet));
  const mcpHx = mcp * valve;
  const tx = mcpHx > 1e-6 ? s.th - qHx / mcpHx : s.th;
  const tMix = valve * tx + (1 - valve) * s.th;

  // Losses and fryer load
  const lossHot = (p.loopLossK / 2) * Math.max(0, s.th - i.ambientC);
  const lossCold = (p.loopLossK / 2) * Math.max(0, s.tc - i.ambientC);
  const load = fryerLoad(p, s.oil, loadFrac);

  const th = s.th + ((qHeater + mcp * (s.tc - s.th) - lossHot) / p.cHot) * dt;
  const tc = s.tc + ((mcp * (tMix - s.tc) - lossCold) / p.cCold) * dt;
  const oil = s.oil + ((qHx - load.q) / p.cOil) * dt;
  const half = p.mcpOil > 0 ? qHx / p.mcpOil / 2 : 0;

  return {
    t: s.t + dt,
    th,
    tc,
    tx,
    oil,
    oilIn: oil + half,
    oilOut: oil - half,
    film,
    heaterKw: qHeater / p.eff,
    qHx,
    qLoad: load.q,
    valve,
    flowM3H: ((mcp / CP_TF / RHO_TF) * 3600),
    trip,
    underfried: load.underfried,
    iHeater,
    iValve,
  };
}

/** Run the plant to rest with the given controls. Used as the starting point of the fly-by. */
export function settle(p: SimParams, c: Controls): SimState {
  let s = initialState(p);
  for (let k = 0; k < 6000; k++) s = step(p, s, c, 4);
  return { ...s, t: 0 };
}
