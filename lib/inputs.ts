export type Inputs = {
  // Process
  productKgH: number;
  doughMoisturePct: number;
  productMoisturePct: number;
  oilUptakePct: number;
  ambientC: number;
  oilTankC: number;
  oilLoopDeltaK: number;
  fryerLossPct: number;
  exhaustC: number;
  hoursPerDay: number;
  daysPerYear: number;
  otherLowTempKw: number;
  otherLowTempC: number;
  // Thermic fluid loop
  tfSupplyC: number;
  tfDeltaK: number;
  loopLossPct: number;
  tfVolumeM3: number;
  oilHoldupKg: number;
  // PNG heater
  flueC: number;
  radiationLossPct: number;
  pngNcv: number;
  // Biomass heater
  bioGcv: number;
  bioFlueC: number;
  bioOtherLossPct: number;
  bioAshPct: number;
  bioAuxKwPerMw: number;
  bioLabourLakh: number;
  bioStockDays: number;
  bioBulkDensity: number;
  bioStackHeightM: number;
  bioStoreUsePct: number;
  // Electric heater
  elecEffPct: number;
  elecCapacityKw: number; // 0 = sized to the full duty
  sizingMarginPct: number;
  filmDeltaK: number;
  fluidMaxFilmC: number;
  // Heat pump
  hpSinkC: number;
  hpSourceC: number;
  hpCarnotPct: number;
  hpApproachK: number;
  // Energy prices and power connection
  pngPrice: number;
  bioPrice: number;
  storeRentSqft: number;
  powerSolar: number;
  powerOther: number;
  solarHoursPerDay: number;
  demandCharge: number;
  contractDemandKva: number;
  maxDemandKva: number;
  // Carbon
  gridEf: number;
  greenPowerPct: number;
  pngCo2: number;
  bioCo2: number;
  // Capital cost
  elecCapexPerKw: number;
  hpCapexPerKw: number;
  bioCapexPerKw: number;
  loadEnhancementPerKva: number;
  transformerLakh: number;
  // Finance
  scenario: ScenarioId;
  customPng: number;
  horizonYears: number;
  discountPct: number;
  pngEscPct: number;
  powerEscPct: number;
  bioEscPct: number;
  leadMonths: number;
  maintElecPct: number;
  maintHpPct: number;
  maintBioPct: number;
  keepPngStandby: number; // 1 = switch each month to the cheaper fuel
};

export type ScenarioId = "feb70" | "jun70" | "base" | "early" | "prolonged" | "custom";

export const DEFAULTS: Inputs = {
  productKgH: 6000,
  doughMoisturePct: 38,
  productMoisturePct: 2,
  oilUptakePct: 38,
  ambientC: 30,
  oilTankC: 205,
  oilLoopDeltaK: 12,
  fryerLossPct: 12,
  exhaustC: 130,
  hoursPerDay: 12,
  daysPerYear: 330,
  otherLowTempKw: 200,
  otherLowTempC: 90,
  tfSupplyC: 250,
  tfDeltaK: 20,
  loopLossPct: 3,
  tfVolumeM3: 6,
  oilHoldupKg: 8000,
  flueC: 290,
  radiationLossPct: 2,
  pngNcv: 8500,
  bioGcv: 3600,
  bioFlueC: 180,
  bioOtherLossPct: 17,
  bioAshPct: 8,
  bioAuxKwPerMw: 25,
  bioLabourLakh: 24,
  bioStockDays: 10,
  bioBulkDensity: 450,
  bioStackHeightM: 3,
  bioStoreUsePct: 60,
  elecEffPct: 98,
  elecCapacityKw: 0,
  sizingMarginPct: 25,
  filmDeltaK: 30,
  fluidMaxFilmC: 320,
  hpSinkC: 130,
  hpSourceC: 80,
  hpCarnotPct: 50,
  hpApproachK: 10,
  pngPrice: 115,
  bioPrice: 9,
  storeRentSqft: 40,
  powerSolar: 5.15,
  powerOther: 6.5,
  solarHoursPerDay: 8,
  demandCharge: 310,
  contractDemandKva: 5000,
  maxDemandKva: 3500,
  gridEf: 0.72,
  greenPowerPct: 60,
  pngCo2: 2.0,
  bioCo2: 0.05,
  elecCapexPerKw: 10000,
  hpCapexPerKw: 60000,
  bioCapexPerKw: 6500,
  loadEnhancementPerKva: 5000,
  transformerLakh: 25,
  scenario: "jun70",
  customPng: 70,
  horizonYears: 10,
  discountPct: 12,
  pngEscPct: 0,
  powerEscPct: 1,
  bioEscPct: 3,
  leadMonths: 6,
  maintElecPct: 1,
  maintHpPct: 3,
  maintBioPct: 4,
  keepPngStandby: 1,
};

export type Field = {
  key: keyof Inputs;
  label: string;
  unit: string;
  step?: number;
  min?: number;
  max?: number;
  help?: string;
  toggle?: boolean;
};

export type Group = { id: string; title: string; note?: string; fields: Field[] };

export const GROUPS: Group[] = [
  {
    id: "process",
    title: "Fryer line",
    fields: [
      { key: "productKgH", label: "Bhujia output", unit: "kg/h", step: 100, min: 0 },
      { key: "oilTankC", label: "Oil tank temperature", unit: "°C", step: 1, min: 120, max: 240 },
      { key: "doughMoisturePct", label: "Dough moisture", unit: "%", step: 1, min: 5, max: 60 },
      { key: "productMoisturePct", label: "Finished moisture", unit: "%", step: 0.5, min: 0, max: 10 },
      { key: "oilUptakePct", label: "Oil in finished bhujia", unit: "%", step: 1, min: 0, max: 50 },
      { key: "oilLoopDeltaK", label: "Oil temperature drop across fryer", unit: "K", step: 1, min: 2, max: 40 },
      { key: "fryerLossPct", label: "Fryer surface and hood losses", unit: "%", step: 1, min: 0, max: 40 },
      { key: "exhaustC", label: "Fryer exhaust vapour", unit: "°C", step: 5, min: 100, max: 200 },
      { key: "ambientC", label: "Ambient and fresh oil", unit: "°C", step: 1, min: 0, max: 50 },
      { key: "hoursPerDay", label: "Running hours", unit: "h/day", step: 1, min: 1, max: 24 },
      { key: "daysPerYear", label: "Running days", unit: "days/yr", step: 5, min: 1, max: 365 },
    ],
  },
  {
    id: "other",
    title: "Other plant heat",
    note: "Hot water, washing or cleaning heat that PNG supplies today and a heat pump could take over.",
    fields: [
      { key: "otherLowTempKw", label: "Heat needed", unit: "kW", step: 25, min: 0 },
      { key: "otherLowTempC", label: "At temperature", unit: "°C", step: 5, min: 40, max: 160 },
    ],
  },
  {
    id: "loop",
    title: "Thermic fluid loop",
    fields: [
      { key: "tfSupplyC", label: "Supply temperature", unit: "°C", step: 5, min: 150, max: 320 },
      { key: "tfDeltaK", label: "Supply minus return", unit: "K", step: 1, min: 5, max: 60 },
      { key: "loopLossPct", label: "Pipe and tank losses", unit: "%", step: 0.5, min: 0, max: 15 },
      { key: "tfVolumeM3", label: "Thermic fluid in the loop", unit: "m³", step: 0.5, min: 0.5, max: 60, help: "Sets how fast the loop heats and cools in the drone fly-by." },
      { key: "oilHoldupKg", label: "Frying oil held in the fryers", unit: "kg", step: 500, min: 200, max: 60000, help: "Sets how fast the oil temperature responds in the drone fly-by." },
    ],
  },
  {
    id: "png",
    title: "PNG heater",
    fields: [
      { key: "flueC", label: "Flue gas at stack", unit: "°C", step: 5, min: 120, max: 450 },
      { key: "radiationLossPct", label: "Casing loss", unit: "%", step: 0.5, min: 0, max: 8 },
      { key: "pngNcv", label: "Gas heat value (net)", unit: "kcal/SCM", step: 50, min: 7000, max: 10000 },
    ],
  },
  {
    id: "bio",
    title: "Biomass heater",
    note: "Briquettes or pellets fired in a thermic fluid heater with a bag filter. It carries the full heat duty.",
    fields: [
      { key: "bioGcv", label: "Fuel heat value (gross)", unit: "kcal/kg", step: 50, min: 2500, max: 5000 },
      { key: "bioFlueC", label: "Flue gas at stack", unit: "°C", step: 5, min: 120, max: 350 },
      { key: "bioOtherLossPct", label: "Moisture, unburnt fuel and casing losses", unit: "%", step: 0.5, min: 5, max: 35, help: "Efficiency is 100% less this and the stack loss." },
      { key: "bioAshPct", label: "Ash in fuel", unit: "%", step: 0.5, min: 0, max: 25 },
      { key: "bioAuxKwPerMw", label: "Fans, feeder and filter power", unit: "kW/MW heat", step: 1, min: 0, max: 80 },
      { key: "bioLabourLakh", label: "Operators and fuel handling", unit: "₹ lakh/yr", step: 1, min: 0 },
      { key: "bioStockDays", label: "Fuel kept in stock", unit: "days", step: 1, min: 1, max: 60, help: "At the heater's rated burn. The stocking room is sized from this." },
      { key: "bioBulkDensity", label: "Fuel bulk density", unit: "kg/m³", step: 25, min: 150, max: 900, help: "About 350 to 450 for briquettes, 650 to 750 for pellets." },
      { key: "bioStackHeightM", label: "Stack height in the store", unit: "m", step: 0.25, min: 1, max: 8 },
      { key: "bioStoreUsePct", label: "Floor under fuel", unit: "%", step: 5, min: 20, max: 95, help: "The rest is aisles, loader movement and fire gaps." },
    ],
  },
  {
    id: "elec",
    title: "Electric heater",
    note: "On Auto the studio sizes the heater for the full duty. Set a smaller size and the rest of the load stays on PNG.",
    fields: [
      { key: "elecCapacityKw", label: "Heater capacity", unit: "kW", step: 100, min: 0 },
      { key: "sizingMarginPct", label: "Margin over average duty", unit: "%", step: 5, min: 0, max: 100, help: "Installed capacity and billed demand allow for peaks above the average load." },
      { key: "elecEffPct", label: "Efficiency", unit: "%", step: 0.5, min: 80, max: 100 },
      { key: "filmDeltaK", label: "Element film above fluid", unit: "K", step: 5, min: 5, max: 120 },
      { key: "fluidMaxFilmC", label: "Fluid film limit", unit: "°C", step: 5, min: 200, max: 400 },
    ],
  },
  {
    id: "hp",
    title: "Heat pump",
    note: "Recovers heat from fryer vapour. It can only heat streams below its delivery temperature.",
    fields: [
      { key: "hpSinkC", label: "Delivery temperature", unit: "°C", step: 5, min: 60, max: 200 },
      { key: "hpSourceC", label: "Vapour condensing at", unit: "°C", step: 5, min: 20, max: 100 },
      { key: "hpCarnotPct", label: "Share of ideal efficiency", unit: "%", step: 1, min: 30, max: 65 },
      { key: "hpApproachK", label: "Oil preheater approach", unit: "K", step: 1, min: 3, max: 30 },
    ],
  },
  {
    id: "prices",
    title: "Energy prices and connection",
    fields: [
      { key: "pngPrice", label: "PNG today", unit: "₹/SCM", step: 1, min: 0 },
      { key: "bioPrice", label: "Biomass delivered", unit: "₹/kg", step: 0.25, min: 0 },
      { key: "storeRentSqft", label: "Factory floor space in Noida", unit: "₹/sq ft/mo", step: 1, min: 0, help: "What the stocking room's floor could earn or would cost to rent. Charged to biomass as an opportunity cost." },
      { key: "powerSolar", label: "Power, solar hours", unit: "₹/kWh", step: 0.05, min: 0 },
      { key: "powerOther", label: "Power, other hours", unit: "₹/kWh", step: 0.05, min: 0 },
      { key: "solarHoursPerDay", label: "Running hours at solar rate", unit: "h/day", step: 1, min: 0, max: 24 },
      { key: "demandCharge", label: "Demand charge", unit: "₹/kVA/month", step: 10, min: 0 },
      { key: "contractDemandKva", label: "Contract demand", unit: "kVA", step: 100, min: 0 },
      { key: "maxDemandKva", label: "Existing maximum demand", unit: "kVA", step: 100, min: 0 },
    ],
  },
  {
    id: "carbon",
    title: "Emissions",
    fields: [
      { key: "greenPowerPct", label: "Green share of power", unit: "%", step: 5, min: 0, max: 100 },
      { key: "gridEf", label: "Grid emission factor", unit: "kg/kWh", step: 0.01, min: 0, max: 1.2 },
      { key: "pngCo2", label: "PNG emission factor", unit: "kg/SCM", step: 0.05, min: 1, max: 3 },
      { key: "bioCo2", label: "Biomass emission factor", unit: "kg/kg", step: 0.01, min: 0, max: 2, help: "Processing and transport only. CO₂ from burning crop residue is counted as zero." },
    ],
  },
  {
    id: "capex",
    title: "Capital cost",
    note: "Budgetary figures. Replace them with vendor quotations.",
    fields: [
      { key: "elecCapexPerKw", label: "Electric heater, installed", unit: "₹/kW", step: 500, min: 0 },
      { key: "hpCapexPerKw", label: "Heat pump, installed", unit: "₹/kW heat", step: 2500, min: 0 },
      { key: "bioCapexPerKw", label: "Biomass heater, installed", unit: "₹/kW heat", step: 250, min: 0, help: "Includes bag filter, stack, fuel feeding and fuel store." },
      { key: "loadEnhancementPerKva", label: "Transformer and load enhancement", unit: "₹/kVA", step: 250, min: 0, help: "Charged on the load above today's contract demand." },
      { key: "transformerLakh", label: "Fixed electrical works", unit: "₹ lakh", step: 5, min: 0, help: "Added only when the new load exceeds the spare contract demand." },
    ],
  },
  {
    id: "finance",
    title: "Financial model",
    fields: [
      { key: "customPng", label: "Custom PNG price", unit: "₹/SCM", step: 1, min: 0, help: "Used by the Custom scenario." },
      { key: "leadMonths", label: "Months to commission", unit: "months", step: 1, min: 0, max: 36 },
      { key: "horizonYears", label: "Model horizon", unit: "years", step: 1, min: 2, max: 20 },
      { key: "discountPct", label: "Discount rate", unit: "%", step: 0.5, min: 0, max: 30 },
      { key: "pngEscPct", label: "PNG escalation after the path", unit: "%/yr", step: 0.5, min: -5, max: 15 },
      { key: "powerEscPct", label: "Power escalation", unit: "%/yr", step: 0.5, min: -5, max: 15 },
      { key: "bioEscPct", label: "Biomass price escalation", unit: "%/yr", step: 0.5, min: -5, max: 15 },
      { key: "maintElecPct", label: "Electric heater upkeep", unit: "% of cost/yr", step: 0.5, min: 0, max: 10 },
      { key: "maintHpPct", label: "Heat pump upkeep", unit: "% of cost/yr", step: 0.5, min: 0, max: 10 },
      { key: "maintBioPct", label: "Biomass heater upkeep", unit: "% of cost/yr", step: 0.5, min: 0, max: 15 },
      { key: "keepPngStandby", label: "Keep PNG as standby and run the cheaper fuel each month", unit: "", toggle: true, help: "Keeps the PNG heater as standby and runs it in months when it is cheaper." },
    ],
  },
];
