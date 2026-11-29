# Heat Studio

An isometric plant model and financial model for a bhujia fryer line. It compares three ways of holding the frying oil at 205°C:

1. the existing PNG-fired thermic fluid heater,
2. an electric thermic fluid heater,
3. an electric heater with a heat pump that recovers heat from the fryer vapour.

Every input can be changed in the left panel. The plant view shows the temperature at each point for the selected system, and the financial model runs PNG price scenarios month by month.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
npm run check    # print the model's numbers for the default inputs
```

The app is a static Next.js page with no backend, so it deploys to Vercel as is.

## How the model works

**Heat demand** is built from the product, not from the heater nameplate. For each kilogram of bhujia the model works out the water boiled out of the dough, the heat taken up by the solids, the heat needed to bring fresh make-up oil to tank temperature, and fryer and loop losses (`lib/model.ts`).

**PNG heater** efficiency follows the flue temperature: each degree above ambient costs 0.047% of the fuel energy, plus a casing loss.

**Electric heater** delivers 98% of its power to the thermic fluid. The model checks the element film temperature against the fluid's limit. The installed size and the billed demand carry a margin over the average duty.

**Heat pump.** A heat pump cannot heat oil that is already near 200°C, so it is not placed in the frying loop. It condenses fryer vapour and delivers heat at its delivery temperature to the streams that are below it: fresh oil preheating and other plant heat such as hot water. Its efficiency is a set share of the ideal (Carnot) figure for the temperature lift. With the default inputs it serves about 13% of the heat.

**Power cost** blends the solar-hour and other-hour rates by running hours, and adds the demand charge on the new load. When the new load exceeds the contract demand, the cost of a load enhancement is added to the capital cost.

**Financial model** (`lib/finance.ts`) starts in December 2026 and steps month by month. Six PNG price scenarios are built in. With "keep PNG as standby" on, the plant runs whichever fuel is cheaper each month. Outputs are first-year saving, payback, net present value and internal rate of return.

## What to replace with your own numbers

- Capital costs are budgetary figures, not quotations.
- The PNG price today is an estimate.
- Throughput, dough moisture, oil uptake and losses should come from the line itself.
- The scenario price paths are assumptions.

## Drone fly-by

The third view flies a camera through the plant along the thermic fluid loop. The pipes are drawn as glass
tubes with the fluid moving inside, coloured by its live temperature, and tagged with that temperature.

The cockpit under the view runs a transient model of the loop (`lib/dynamics.ts`), not the steady-state
balance used elsewhere:

- three thermal masses: thermic fluid hot leg, cold leg, and the frying oil in the tank
- an oil heat exchanger sized for the design duty with 25% spare surface
- the electric heater holding supply temperature (or on manual output), limited to its installed kW
- a three-way valve at the heat exchanger holding oil temperature (or on manual)
- heater trips on element film temperature and on low thermic fluid flow
- frying load that follows production rate and falls away as the oil cools

Controls: heater mode, supply setpoint or output, pump flow, valve, oil setpoint, production rate, time speed,
cold start. Two inputs under "Thermic fluid loop" set how fast the plant responds: thermic fluid volume
(default 6 m³) and oil held in the fryer and its loop (default 8,000 kg). Replace both with site values.

`npx tsx scripts/dyn.ts` prints the model's response to a set of test moves.

## Biomass heater

A fourth option: briquettes or pellets fired in a thermic fluid heater with a bag filter, carrying the full duty.

- Efficiency = 100% less stack loss (0.065% per K of flue gas above ambient) less a single figure for moisture,
  unburnt fuel and casing losses (default 17%), which gives about 73% on gross heat value.
- Running cost = fuel + fan, feeder and filter power + demand charge on that load + operators and fuel handling.
- Capital cost is per kW of heat and includes the bag filter, stack, feeding and fuel store.
- CO₂ counts processing and transport of the fuel and the fan power; burning crop residue is counted as zero.
- The financial model escalates the biomass price separately (default 3% a year).
- Stocking room: stock = rated burn (average × sizing margin) × hours a day × days of stock (default 10).
  Floor = stock ÷ bulk density (450 kg/m³) ÷ stack height (3 m) ÷ share of floor under fuel (60%).
  That floor is charged at a Noida factory floor rent (default ₹40 per sq ft a month) as an opportunity cost.

Defaults to replace with quotations: ₹9/kg delivered, 3,600 kcal/kg, ₹6,500 per kW of heat installed,
₹24 lakh a year for operators and fuel handling.

NCR rules: `lib/rules.ts` holds the rules on biomass fuel, stack emissions and ash that the app shows when the
biomass heater is selected, each with its source and the date it was checked. The dust limit used on the drawing
(50 mg/Nm³, CAQM Direction 98, in force from 1 October 2026) comes from there. Re-check the file before relying on it.

## Tests

- `npx tsx tests/model.test.ts` checks the heat, biomass, financial and dynamic models.
- `python3 tests/ui_test.py [url]` drives the built app in a browser (needs Playwright and Chrome).
