import type { Inputs } from "@/lib/inputs";
import type { Model } from "@/lib/model";
import { RULE_GROUPS, RULES_CHECKED } from "@/lib/rules";
import { int, one } from "@/lib/format";

const STATUS_CLASS = { "In force": "st-force", Temporary: "st-temp", "Being drafted": "st-draft", "No specific rule": "st-practice", "Set by your consent": "st-temp", "Good practice": "st-practice" } as const;

export default function RulesCard({ inputs, model }: { inputs: Inputs; model: Model }) {
  const bio = model.systems.bio;
  const ashDay = (bio.ashKgH * inputs.hoursPerDay) / 1000;
  const ashYear = (bio.ashKgH * model.hoursYear) / 1000;
  return (
    <section className="rules" aria-label="NCR rules for the biomass heater">
      <header>
        <h2>NCR rules for the biomass heater</h2>
        <p>
          For a food processing unit in Noida. Checked on {RULES_CHECKED} against CAQM, CPCB and PIB pages and press reports of their orders. These orders change
          often, so confirm each point with UPPCB before ordering.
        </p>
      </header>
      <div className="rule-groups">
        {RULE_GROUPS.map((g) => (
          <div key={g.id} className="rule-group">
            <h3>{g.title}</h3>
            {g.id === "ash" ? (
              <p className="rule-fact">
                This heater leaves <b className="num">{int(bio.ashKgH)} kg</b> of ash an hour: <b className="num">{one(ashDay)} tonnes</b> a day and about{" "}
                <b className="num">{int(ashYear)} tonnes</b> a year.
              </p>
            ) : null}
            <ul>
              {g.rules.map((r) => (
                <li key={r.title}>
                  <span className={`rule-status ${STATUS_CLASS[r.status]}`}>{r.status}</span>
                  <h4>{r.title}</h4>
                  <p>{r.text}</p>
                  {r.sources.length ? (
                    <p className="rule-src">
                      Source:{" "}
                      {r.sources.map((s, k) => (
                        <span key={s.url}>
                          {k ? ", " : ""}
                          <a href={s.url} target="_blank" rel="noreferrer">
                            {s.label}
                          </a>
                        </span>
                      ))}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
