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
