"use client";

import { GROUPS, type Inputs } from "@/lib/inputs";
import type { Model } from "@/lib/model";
import { int } from "@/lib/format";

export default function InputsPanel({ inputs, set, reset, model }: { inputs: Inputs; set: (p: Partial<Inputs>) => void; reset: () => void; model: Model }) {
  const spare = Math.max(0, inputs.contractDemandKva - inputs.maxDemandKva);
  return (
    <aside className="inputs" aria-label="Inputs">
      <div className="inputs-head">
        <h2>Inputs</h2>
        <button type="button" className="link" onClick={reset}>
          Reset to defaults
        </button>
      </div>
      {GROUPS.map((g, gi) => (
        <details key={g.id} open={gi < 1 || g.id === "elec" || g.id === "hp" || g.id === "prices"}>
          <summary>{g.title}</summary>
          {g.note ? <p className="note">{g.note}</p> : null}
          {g.fields.map((f) => {
            const id = `in-${f.key}`;
            const v = inputs[f.key] as number;
            if (f.toggle) {
              return (
                <label key={f.key} className="toggle" htmlFor={id}>
                  <input id={id} type="checkbox" checked={v >= 1} onChange={(e) => set({ [f.key]: e.target.checked ? 1 : 0 } as Partial<Inputs>)} />
                  <span>{f.label}</span>
                </label>
              );
            }
            return (
              <div key={f.key} className="field">
                <label htmlFor={id}>{f.label}</label>
                <div className="control">
                  <input
                    id={id}
                    type="number"
                    inputMode="decimal"
                    value={Number.isFinite(v) ? v : 0}
                    step={f.step ?? 1}
                    min={f.min}
                    max={f.max}
                    onChange={(e) => {
                      const n = e.target.value === "" ? 0 : Number(e.target.value);
                      if (Number.isFinite(n)) set({ [f.key]: n } as Partial<Inputs>);
                    }}
                  />
                  <span className="unit">{f.unit}</span>
                </div>
                {f.help ? <p className="help">{f.help}</p> : null}
              </div>
            );
          })}
          {g.id === "elec" ? (
            <div className="presets">
              <button type="button" aria-pressed={inputs.elecCapacityKw === 0} onClick={() => set({ elecCapacityKw: 0 })}>
                Full duty ({int(model.systems.elec.qThermicHeater + model.systems.elec.qOther)} kW heat)
              </button>
              <button type="button" aria-pressed={inputs.elecCapacityKw === spare && spare > 0} onClick={() => set({ elecCapacityKw: spare })} disabled={spare <= 0}>
                Fit spare demand ({int(spare)} kW)
              </button>
            </div>
          ) : null}
        </details>
      ))}
    </aside>
  );
}
