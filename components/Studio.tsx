"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { DEFAULTS, type Inputs, type ScenarioId } from "@/lib/inputs";
import { computeModel, type SystemId } from "@/lib/model";
import { runFinance, SCENARIOS, type Finance } from "@/lib/finance";
import IsoPlant from "./IsoPlant";
import InputsPanel from "./InputsPanel";
import CompareStrip from "./CompareStrip";
import RulesCard from "./RulesCard";
import Readout from "./Readout";
import FinanceView from "./FinanceView";

const DroneView = dynamic(() => import("./DroneView"), { ssr: false, loading: () => <main className="drone"><p className="drone-note">Starting the drone…</p></main> });

const STORE = "heat-studio-inputs-v1";

export default function Studio() {
  const [inputs, setInputs] = useState<Inputs>(DEFAULTS);
  const [system, setSystem] = useState<SystemId>("combo");
  const [view, setView] = useState<"plant" | "drone" | "finance">("plant");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORE);
      if (raw) setInputs({ ...DEFAULTS, ...JSON.parse(raw) });
    } catch {
      /* storage unavailable: keep defaults */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORE, JSON.stringify(inputs));
    } catch {
      /* ignore */
    }
  }, [inputs, loaded]);

  const model = useMemo(() => computeModel(inputs), [inputs]);
  const finance = useMemo(() => runFinance(inputs), [inputs]);
  const allScenarios = useMemo(() => {
    const out = {} as Record<ScenarioId, Finance>;
    for (const sc of SCENARIOS) out[sc.id] = sc.id === inputs.scenario ? finance : runFinance(inputs, sc.id);
    return out;
  }, [inputs, finance]);

  const set = (patch: Partial<Inputs>) => setInputs((prev) => ({ ...prev, ...patch }));

  return (
    <div className="studio">
      <header className="bar">
        <div className="brand">
          <span className="mark" aria-hidden="true" />
          <div>
            <h1>Heat Studio</h1>
            <p>Bhujia fryer line: PNG against electric heat, a heat pump and biomass</p>
          </div>
        </div>
        <nav className="views" aria-label="View">
          <button type="button" aria-pressed={view === "plant"} onClick={() => setView("plant")}>
            Plant
          </button>
          <button type="button" aria-pressed={view === "drone"} onClick={() => setView("drone")}>
            Drone fly-by
          </button>
          <button type="button" aria-pressed={view === "finance"} onClick={() => setView("finance")}>
            Financial model
          </button>
        </nav>
      </header>

      <div className={`work ${view}`}>
        <InputsPanel inputs={inputs} set={set} reset={() => setInputs(DEFAULTS)} model={model} system={system} />
        {view === "plant" ? (
          <>
            <main className="stage">
              <div className="canvas">
                <IsoPlant inputs={inputs} model={model} system={system} />
              </div>
              <CompareStrip model={model} finance={finance} system={system} setSystem={setSystem} scenario={inputs.scenario} />
              {system === "bio" ? <RulesCard inputs={inputs} model={model} /> : null}
            </main>
            <Readout inputs={inputs} model={model} system={system} />
          </>
        ) : view === "drone" ? (
          <DroneView inputs={inputs} model={model} system={system} />
        ) : (
          <FinanceView inputs={inputs} set={set} model={model} finance={finance} all={allScenarios} />
        )}
      </div>
    </div>
  );
}
