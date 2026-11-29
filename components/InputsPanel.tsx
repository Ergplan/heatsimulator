"use client";

import { GROUPS, type Inputs } from "@/lib/inputs";
import type { Model, SystemId } from "@/lib/model";
import { int } from "@/lib/format";

export default function InputsPanel({ inputs, set, reset, model, system }: { inputs: Inputs; set: (p: Partial<Inputs>) => void; reset: () => void; model: Model; system: SystemId }) {
  const spare = Math.max(0, inputs.contractDemandKva - inputs.maxDemandKva);
  // Heater capacity 0 is stored as "size it for the full duty"; show the size that gives, not the 0
  const autoCapacity = inputs.elecCapacityKw === 0;
  const sized = model.systems[system === "combo" ? "combo" : "elec"];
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
            const stored = inputs[f.key] as number;
            const auto = f.key === "elecCapacityKw" && autoCapacity;
            const v = auto ? Math.round(sized.installedHeaterKw) : stored;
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
                <label htmlFor={id}>
                  {f.label}
                  {f.key === "elecCapacityKw" ? <span className={`mode ${auto ? "mode-auto" : ""}`}>{auto ? "Auto" : "Set by you"}</span> : null}
                </label>
                <div className="control">
                  <input
                    id={id}
                    className={auto ? "is-auto" : undefined}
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
                {f.key === "elecCapacityKw" ? (
                  <p className="help">
                    {auto
                      ? `Sized by the studio for the full duty${system === "combo" ? " left after the heat pump" : ""}, with the ${inputs.sizingMarginPct}% margin. Type a size to cap it; the rest of the load then stays on PNG.`
                      : `Capped at ${int(stored)} kW. Any load beyond that stays on PNG. Clear the box or choose "Auto" to size it for the full duty.`}
                  </p>
                ) : f.help ? (
                  <p className="help">{f.help}</p>
                ) : null}
              </div>
            );
          })}
          {g.id === "elec" ? (
            <div className="presets">
              <button type="button" aria-pressed={inputs.elecCapacityKw === 0} onClick={() => set({ elecCapacityKw: 0 })}>
                Auto: full duty ({int(model.systems.elec.qThermicHeater + model.systems.elec.qOther)} kW heat)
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
