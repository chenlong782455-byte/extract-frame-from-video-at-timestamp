"use client";

import { useId, useMemo, useState } from "react";

// Contract quotas for Workflow (pricing.md). Free includes none of these.
const WORKFLOW = {
  projects: 10,
  presets: 10,
  records: 200,
  exports: 20,
};

type Field = {
  id: keyof typeof WORKFLOW;
  label: string;
  hint: string;
  cap: number;
  unit: "a month" | "saved";
};

const FIELDS: Field[] = [
  { id: "records", label: "Delivery records", hint: "New stills you hand over", cap: WORKFLOW.records, unit: "a month" },
  { id: "exports", label: "Checklist exports", hint: "CSV handoff sheets", cap: WORKFLOW.exports, unit: "a month" },
  { id: "projects", label: "Projects you keep", hint: "Related deliveries grouped", cap: WORKFLOW.projects, unit: "saved" },
  { id: "presets", label: "Naming presets you keep", hint: "Reusable filename patterns", cap: WORKFLOW.presets, unit: "saved" },
];

function readCount(value: string): number {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export default function VolumeCheck() {
  const baseId = useId();
  const [values, setValues] = useState<Record<string, string>>({
    records: "",
    exports: "",
    projects: "",
    presets: "",
  });

  const counts = useMemo(
    () => ({
      records: readCount(values.records),
      exports: readCount(values.exports),
      projects: readCount(values.projects),
      presets: readCount(values.presets),
    }),
    [values],
  );

  const any = counts.records + counts.exports + counts.projects + counts.presets > 0;
  const over = FIELDS.filter((field) => counts[field.id] > field.cap);
  const verdict = !any
    ? "Enter your volume. Free already saves the still; this only checks the organizing caps."
    : over.length === 0
      ? "Workflow covers this volume. Free still saves every still; Workflow is only the organizing layer."
      : `This volume is over Workflow’s cap for ${over.map((field) => `${field.label.toLowerCase()} (${field.cap} ${field.unit})`).join(" and ")}. Workflow is $2.99 a month, or $29.90 a year. Purchase is Coming soon.`;

  return (
    <form
      className="volume-check"
      aria-labelledby={`${baseId}-title`}
      onSubmit={(event) => event.preventDefault()}
    >
      <div className="volume-check-copy">
        <h3 id={`${baseId}-title`}>Is this volume worth Workflow?</h3>
        <p>Count new records and exports for a month, plus the projects and presets you keep. Free includes none of these organizing tools. Workflow caps are 200 delivery records a month, 20 checklist exports a month, 10 saved projects, and 10 saved naming presets.</p>
      </div>
      <div className="volume-fields">
        {FIELDS.map((field) => (
          <label key={field.id} htmlFor={`${baseId}-${field.id}`}>
            <span>{field.label}</span>
            <input
              id={`${baseId}-${field.id}`}
              inputMode="numeric"
              min={0}
              pattern="[0-9]*"
              placeholder="0"
              type="text"
              value={values[field.id]}
              onChange={(event) => {
                const next = event.target.value.replace(/[^0-9]/g, "").slice(0, 5);
                setValues((current) => ({ ...current, [field.id]: next }));
              }}
            />
            <small>{field.hint}. Cap {field.cap} {field.unit}.</small>
          </label>
        ))}
      </div>
      <p className="volume-verdict" role="status" aria-live="polite">{verdict}</p>
    </form>
  );
}
