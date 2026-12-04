"use client";

import { useState, type FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

export default function WaitOffer({ strings }: { strings: UiStrings }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done" | "error">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Workflow early access",
          email,
          message: "Please notify me when Workflow early access is available.",
        }),
      });
      setStatus(response.ok ? "done" : "error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <aside className="wait-offer" aria-label="Workflow early access">
      <h3>{strings.waitTitle}</h3>
      <p>{strings.waitDescription}</p>
      {status === "done" ? (
        <p role="status">{strings.waitSuccess}</p>
      ) : (
        <form className="wait-offer-form" onSubmit={submit}>
          <label>
            <span>{strings.waitEmail}</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <button className="button" type="submit" disabled={status === "sending"}>
            {status === "sending" ? strings.waitSubmitting : strings.waitSubmit}
          </button>
        </form>
      )}
      {status === "error" ? <p role="alert">{strings.waitError}</p> : null}
    </aside>
  );
}
