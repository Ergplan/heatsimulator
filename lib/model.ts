import type { Inputs } from "./inputs";
import { PM_LIMIT_MG } from "./rules";

export type SystemId = "png" | "elec" | "combo" | "bio";
export type AltId = Exclude<SystemId, "png">;
export const ALT_IDS: AltId[] = ["elec", "combo", "bio"];

export const SYSTEM_NAME: Record<SystemId, string> = {
  png: "PNG heater",
  elec: "Electric heater",
  combo: "Electric heater + heat pump",
  bio: "Biomass heater",
};

// Physical constants
const CP_WATER = 4.18; // kJ/kg.K
const H_FG = 2257; // kJ/kg
const CP_VAPOUR = 2.0;
const CP_SOLIDS = 1.7;
const CP_OIL = 2.2;
const CP_TF = 2.6;
const RHO_TF = 850; // kg/m3 at loop temperature
const RHO_OIL = 800;
const STACK_K = 0.047; // % of fuel energy lost per K of flue temperature above ambient
const HP_PF = 0.9;
const BIO_STACK_K = 0.065; // biomass fires with more excess air than gas
const TRUCK_T = 15;
const SQFT_PER_M2 = 10.7639;
const RECOVERABLE = 0.6; // share of fryer vapour heat a condenser can capture

export type HeatBalance = {
  evapKgH: number;
  doughKgH: number;
  oilMakeupKgH: number;
  qEvap: number;
  qSolids: number;
  qOil: number;
  qLoss: number;
  qFryer: number; // kW delivered by the oil heat exchanger
};

export type SystemResult = {
  id: SystemId;
  // heat, kW
  qFryerHx: number;
  qThermicHeater: number;
  qOther: number;
  qHeatPump: number;
  qOilPreheat: number;
  qFromPng: number; // thermic duty left on PNG
  qFromElec: number;
  qFromBio: number;
  // energy inputs
  bioKgH: number;
  bioKw: number; // fuel energy, gross
  ashKgH: number;
  auxKw: number; // fans, feeder, filter
  // biomass stocking room, sized on the heater's rated burn
  stockKg: number;
  storeM2: number;
  storeSqft: number;
  storeCostYear: number; // ₹, floor space at the Noida rent
  pngScmH: number;
  pngKw: number;
  elecHeaterKw: number;
  hpKw: number;
  powerKw: number;
  installedHeaterKw: number;
  newKva: number;
  // rates
  costPerHour: number;
  energyCostYear: number; // ₹
  demandChargeYear: number; // ₹
  fixedCostYear: number; // ₹, operators, fuel handling and stocking room floor space
  costYear: number; // ₹
  costPerKg: number;
  co2Year: number; // tonnes
  // electrical
  totalDemandKva: number;
  enhancementKva: number;
  // capital, ₹
  capexHeater: number;
  capexHp: number;
  capexElectrical: number;
  capex: number;
};

export type Temps = {
  ambient: number;
  oilTank: number;
  oilToFryer: number;
  oilFromFryer: number;
  tfSupply: number;
  tfReturn: number;
  flue: number;
  bioFlue: number;
  film: number;
  exhaust: number;
  hpEvap: number;
  hpCond: number;
  hpSink: number;
  hpSinkReturn: number;
  oilPreheated: number;
  otherLoad: number;
  productOut: number;
  condensate: number;
  expansion: number;
};

export type Model = {
  heat: HeatBalance;
  temps: Temps;
  pngEff: number;
  bioEff: number;
  cop: number;
  hpShare: number; // share of total heat the heat pump can serve
  wasteHeatAvailable: number;
  wasteHeatUsed: number;
  tfFlowM3H: number;
  oilFlowM3H: number;
  blendedPower: number;
  hoursYear: number;
  systems: Record<SystemId, SystemResult>;
  warnings: { level: "warn" | "note"; text: string }[];
};

export function blendedPowerPrice(i: Inputs, solar = i.powerSolar, other = i.powerOther) {
  const share = i.hoursPerDay > 0 ? Math.min(i.solarHoursPerDay, i.hoursPerDay) / i.hoursPerDay : 0;
  return solar * share + other * (1 - share);
}

export function pngEfficiency(i: Inputs) {
  const e = 100 - STACK_K * (i.flueC - i.ambientC) - i.radiationLossPct;
  return Math.max(40, Math.min(96, e)) / 100;
}

export function bioEfficiency(i: Inputs) {
  const e = 100 - BIO_STACK_K * (i.bioFlueC - i.ambientC) - i.bioOtherLossPct;
  return Math.max(40, Math.min(90, e)) / 100;
}

export function heatPumpCop(i: Inputs) {
  const tCond = i.hpSinkC + 5;
  const tEvap = i.hpSourceC - 5;
  const lift = Math.max(10, tCond - tEvap);
  const cop = (i.hpCarnotPct / 100) * ((tCond + 273.15) / lift);
  return Math.max(1.2, Math.min(7, cop));
}

export function heatBalance(i: Inputs): HeatBalance {
  const oil = i.oilUptakePct / 100;
  const mOut = i.productMoisturePct / 100;
  const solids = Math.max(0, 1 - oil - mOut);
  const dough = solids / Math.max(0.05, 1 - i.doughMoisturePct / 100);
  const evap = Math.max(0, dough - solids - mOut);
  const tOut = i.oilTankC - 10;
  const perKgEvap = evap * (CP_WATER * (100 - i.ambientC) + H_FG + CP_VAPOUR * Math.max(0, i.exhaustC - 100));
  const perKgSolids = solids * CP_SOLIDS * (tOut - i.ambientC) + mOut * CP_WATER * (100 - i.ambientC);
  const perKgOil = oil * CP_OIL * (i.oilTankC - i.ambientC);
  const f = i.productKgH / 3600;
  const qEvap = perKgEvap * f;
  const qSolids = perKgSolids * f;
  const qOil = perKgOil * f;
  const qLoss = (qEvap + qSolids + qOil) * (i.fryerLossPct / 100);
  return {
    evapKgH: evap * i.productKgH,
    doughKgH: dough * i.productKgH,
    oilMakeupKgH: oil * i.productKgH,
    qEvap,
    qSolids,
    qOil,
    qLoss,
    qFryer: qEvap + qSolids + qOil + qLoss,
  };
}

export function computeModel(i: Inputs, prices?: { png: number; solar: number; other: number; bio?: number }): Model {
  const png = prices?.png ?? i.pngPrice;
  const bioPrice = prices?.bio ?? i.bioPrice;
  const bioEff = bioEfficiency(i);
  const kwhPerKgBio = i.bioGcv / 860;
  const power = blendedPowerPrice(i, prices?.solar, prices?.other);
  const heat = heatBalance(i);
  const hoursYear = i.hoursPerDay * i.daysPerYear;
  const pngEff = pngEfficiency(i);
  const elecEff = i.elecEffPct / 100;
  const cop = heatPumpCop(i);
  const loop = 1 + i.loopLossPct / 100;
  const kwPerScm = (i.pngNcv / 860) * 1; // kWh of fuel energy per SCM

  // What the heat pump can reach
  const oilPreheated = Math.min(i.oilTankC, Math.max(i.ambientC, i.hpSinkC - i.hpApproachK));
  const qOilPreheat = (heat.oilMakeupKgH / 3600) * CP_OIL * (oilPreheated - i.ambientC);
  const otherOnHp = i.otherLowTempC <= i.hpSinkC - 5;
  const qHpOther = otherOnHp ? i.otherLowTempKw : 0;
  const qHeatPump = qOilPreheat + qHpOther;
  const wasteHeatAvailable = (heat.evapKgH / 3600) * H_FG * RECOVERABLE;
  const wasteHeatUsed = qHeatPump * (1 - 1 / cop);

  const greenless = i.gridEf * (1 - i.greenPowerPct / 100);

  const build = (id: SystemId): SystemResult => {
    const useHp = id === "combo";
    const qFryerHx = heat.qFryer - (useHp ? qOilPreheat : 0);
    const qThermic = qFryerHx * loop;
    const qOtherDirect = useHp ? i.otherLowTempKw - qHpOther : i.otherLowTempKw;
    const duty = qThermic + qOtherDirect; // heat the main heater has to deliver
    const margin = 1 + i.sizingMarginPct / 100;
    let qFromElec = 0;
    let qFromPng = duty;
    let installedHeaterKw = 0;
    let qFromBio = 0;
    if (id === "bio") {
      qFromBio = duty;
      qFromPng = 0;
    } else if (id !== "png") {
      const fullKw = (duty / elecEff) * margin;
      installedHeaterKw = i.elecCapacityKw > 0 ? Math.min(i.elecCapacityKw, fullKw) : fullKw;
      qFromElec = Math.min(duty, installedHeaterKw * elecEff);
      qFromPng = duty - qFromElec;
    }
    const pngKw = qFromPng / pngEff;
    const pngScmH = pngKw / kwPerScm;
    const elecHeaterKw = qFromElec / elecEff;
    const hpKw = useHp ? qHeatPump / cop : 0;
    const bioKw = qFromBio / bioEff;
    const bioKgH = bioKw / kwhPerKgBio;
    const auxKw = (qFromBio / 1000) * i.bioAuxKwPerMw;
    const powerKw = elecHeaterKw + hpKw + auxKw;
    const newKva = installedHeaterKw + ((hpKw + auxKw) * margin) / HP_PF;
    const costPerHour = pngScmH * png + powerKw * power + bioKgH * bioPrice;
    const stockKg = bioKgH * margin * i.hoursPerDay * i.bioStockDays;
    const storeM2 = stockKg / Math.max(1, i.bioBulkDensity) / Math.max(0.1, i.bioStackHeightM) / (Math.max(5, i.bioStoreUsePct) / 100);
    const storeSqft = storeM2 * SQFT_PER_M2;
    const storeCostYear = storeSqft * i.storeRentSqft * 12;
    const fixedCostYear = id === "bio" ? i.bioLabourLakh * 1e5 + storeCostYear : 0;
    const energyCostYear = costPerHour * hoursYear;
    const demandChargeYear = newKva * i.demandCharge * 12;
    const totalDemandKva = i.maxDemandKva + newKva;
    const enhancementKva = Math.max(0, totalDemandKva - i.contractDemandKva);
    const capexHeater = id === "bio" ? qFromBio * margin * i.bioCapexPerKw : installedHeaterKw * i.elecCapexPerKw;
    const capexHp = useHp ? qHeatPump * margin * i.hpCapexPerKw : 0;
    const capexElectrical = enhancementKva > 0 ? enhancementKva * i.loadEnhancementPerKva + i.transformerLakh * 1e5 : 0;
    const costYear = energyCostYear + demandChargeYear + fixedCostYear;
    return {
      id,
      qFryerHx,
      qThermicHeater: qThermic,
      qOther: i.otherLowTempKw,
      qHeatPump: useHp ? qHeatPump : 0,
      qOilPreheat: useHp ? qOilPreheat : 0,
      qFromPng,
      qFromElec,
      qFromBio,
      bioKgH,
      bioKw,
      ashKgH: bioKgH * (i.bioAshPct / 100),
      auxKw,
      stockKg,
      storeM2,
      storeSqft,
      storeCostYear,
      pngScmH,
      pngKw,
      elecHeaterKw,
      hpKw,
      powerKw,
      installedHeaterKw,
      newKva,
      costPerHour,
      energyCostYear,
      demandChargeYear,
      fixedCostYear,
      costYear,
      costPerKg: i.productKgH > 0 ? (costYear / hoursYear) / i.productKgH : 0,
      co2Year: ((pngScmH * i.pngCo2 + powerKw * greenless + bioKgH * i.bioCo2) * hoursYear) / 1000,
      totalDemandKva,
      enhancementKva,
      capexHeater,
      capexHp,
      capexElectrical,
      capex: capexHeater + capexHp + capexElectrical,
    };
  };

  const systems = { png: build("png"), elec: build("elec"), combo: build("combo"), bio: build("bio") };

  const temps: Temps = {
    ambient: i.ambientC,
    oilTank: i.oilTankC,
    oilToFryer: i.oilTankC + i.oilLoopDeltaK / 2,
    oilFromFryer: i.oilTankC - i.oilLoopDeltaK / 2,
    tfSupply: i.tfSupplyC,
    tfReturn: i.tfSupplyC - i.tfDeltaK,
    flue: i.flueC,
    bioFlue: i.bioFlueC,
    film: i.tfSupplyC + i.filmDeltaK,
    exhaust: i.exhaustC,
    hpEvap: i.hpSourceC - 5,
    hpCond: i.hpSinkC + 5,
    hpSink: i.hpSinkC,
    hpSinkReturn: Math.max(i.ambientC + 10, i.hpSinkC - 20),
    oilPreheated,
    otherLoad: i.otherLowTempC,
    productOut: i.oilTankC - 10,
    condensate: Math.max(i.ambientC + 5, i.hpSourceC - 25),
    expansion: Math.min(i.tfSupplyC - i.tfDeltaK, i.ambientC + 60),
  };

  const tfFlowM3H = (systems.png.qThermicHeater / (CP_TF * i.tfDeltaK) / RHO_TF) * 3600;
  const oilFlowM3H = (heat.qFryer / (CP_OIL * i.oilLoopDeltaK) / RHO_OIL) * 3600;

  const totalHeat = heat.qFryer * loop + i.otherLowTempKw;
  const warnings: Model["warnings"] = [];
  if (temps.tfReturn < temps.oilToFryer + 8) {
    warnings.push({ level: "warn", text: `Thermic fluid returns at ${Math.round(temps.tfReturn)}°C, too close to the ${Math.round(temps.oilToFryer)}°C oil it has to heat. Raise the supply temperature or narrow the supply-return gap.` });
  }
  if (temps.film > i.fluidMaxFilmC) {
    warnings.push({ level: "warn", text: `Electric element film reaches ${Math.round(temps.film)}°C, above the fluid limit of ${i.fluidMaxFilmC}°C. Use lower watt density or more flow.` });
  }
  if (i.hpSinkC > 160) {
    warnings.push({ level: "warn", text: `A ${i.hpSinkC}°C delivery temperature is beyond most heat pumps sold today. Treat the result as indicative.` });
  }
  if (!otherOnHp && i.otherLowTempKw > 0) {
    warnings.push({ level: "note", text: `Other plant heat needs ${i.otherLowTempC}°C, which the heat pump cannot reach at ${i.hpSinkC}°C delivery. It stays on the main heater.` });
  }
  if (wasteHeatUsed > wasteHeatAvailable) {
    warnings.push({ level: "warn", text: `The heat pump needs ${Math.round(wasteHeatUsed)} kW of source heat but the fryer vapour offers about ${Math.round(wasteHeatAvailable)} kW.` });
  }
  (["elec", "combo"] as SystemId[]).forEach((id) => {
    const s = systems[id];
    if (s.enhancementKva > 0) {
      warnings.push({ level: "note", text: `${SYSTEM_NAME[id]}: demand reaches ${Math.round(s.totalDemandKva).toLocaleString("en-IN")} kVA, ${Math.round(s.enhancementKva).toLocaleString("en-IN")} kVA above the contract demand. A load enhancement is included in the cost.` });
    }
  });
  const bio = systems.bio;
  if (i.bioFlueC > 220) {
    warnings.push({ level: "warn", text: `Biomass flue gas at ${i.bioFlueC}°C is too hot for most bag filter cloth. Add an air preheater or allow for a costlier filter.` });
  }
  warnings.push({
    level: "note",
    text: `Biomass heater: about ${(Math.round(((bio.bioKgH * i.hoursPerDay) / 1000) * 10) / 10).toLocaleString("en-IN")} tonnes of fuel a day, roughly ${Math.max(1, Math.round((bio.bioKgH * hoursYear) / 1000 / 52 / TRUCK_T))} truckloads of ${TRUCK_T} tonnes a week, and ${Math.round(bio.ashKgH)} kg of ash an hour to remove. The stocking room for ${i.bioStockDays} days of fuel takes ${Math.round(bio.storeM2).toLocaleString("en-IN")} m² (${Math.round(bio.storeSqft).toLocaleString("en-IN")} sq ft) of floor.`,
  });
  warnings.push({
    level: "note",
    text: `Biomass heater: pellets and briquettes are an approved fuel for industrial boilers in NCR outside Delhi. Since 1 October 2026 a food processing unit with a boiler or thermic fluid heater must hold particulate emissions to ${PM_LIMIT_MG} mg/Nm³ (CAQM Direction 98), and the consent to operate has to be revised first. Select the biomass heater to see the full NCR rules.`,
  });
  warnings.push({
    level: "note",
    text: `A heat pump cannot heat oil that is already at ${Math.round(temps.oilFromFryer)}°C or more. It serves ${Math.round((qHeatPump / totalHeat) * 100)}% of the heat here: fresh oil preheating${qHpOther > 0 ? " and other plant heat" : ""}.`,
  });

  return {
    heat,
    temps,
    pngEff,
    bioEff,
    cop,
    hpShare: totalHeat > 0 ? qHeatPump / totalHeat : 0,
    wasteHeatAvailable,
    wasteHeatUsed,
    tfFlowM3H,
    oilFlowM3H,
    blendedPower: power,
    hoursYear,
    systems,
    warnings,
  };
}

// Temperature colour ramp shared by the plant view and the legend
const RAMP: [number, [number, number, number]][] = [
  [20, [45, 108, 180]],
  [100, [126, 170, 214]],
  [150, [236, 196, 70]],
  [205, [236, 138, 43]],
  [320, [190, 38, 28]],
];

export function tempColor(t: number) {
  if (t <= RAMP[0][0]) return rgb(RAMP[0][1]);
  for (let k = 1; k < RAMP.length; k++) {
    if (t <= RAMP[k][0]) {
      const [t0, c0] = RAMP[k - 1];
      const [t1, c1] = RAMP[k];
      const f = (t - t0) / (t1 - t0);
      return rgb([0, 1, 2].map((j) => c0[j] + (c1[j] - c0[j]) * f) as [number, number, number]);
    }
  }
  return rgb(RAMP[RAMP.length - 1][1]);
}

function rgb(c: [number, number, number]) {
  return `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;
}
