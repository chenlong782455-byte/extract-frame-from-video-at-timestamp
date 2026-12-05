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
};

const FIELDS: Field[] = [
  { id: "records", label: "Delivery records", hint: "New stills you hand over", cap: WORKFLOW.records },
  { id: "exports", label: "Checklist exports", hint: "CSV handoff sheets", cap: WORKFLOW.exports },
  { id: "projects", label: "Projects you keep", hint: "Related deliveries grouped", cap: WORKFLOW.projects },
  { id: "presets", label: "Naming presets you keep", hint: "Reusable filename patterns", cap: WORKFLOW.presets },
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
    ? "Enter a typical month. Free already saves the still; this only checks the organizing caps."
    : over.length === 0
      ? "This month fits Free. You can save the still now. Workflow is optional organizing, and purchase is Coming soon."
      : `This month is over Workflow’s cap for ${over.map((field) => `${field.label.toLowerCase()} (${field.cap} a month)`).join(" and ")}. Workflow is $2.99 a month, or $29.90 a year. Purchase is Coming soon.`;

  return (
    <form
      className="volume-check"
      aria-labelledby={`${baseId}-title`}
      onSubmit={(event) => event.preventDefault()}
    >
      <div className="volume-check-copy">
        <h3 id={`${baseId}-title`}>Is this volume worth Workflow?</h3>
        <p>Count a typical month. Free includes none of these organizing tools. Workflow caps are 200 delivery records, 20 checklist exports, 10 projects, and 10 naming presets.</p>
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
            <small>{field.hint}. Cap {field.cap} a month.</small>
          </label>
        ))}
      </div>
      <p className="volume-verdict" role="status" aria-live="polite">{verdict}</p>
    </form>
  );
}
