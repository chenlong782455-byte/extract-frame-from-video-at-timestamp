"use client";

import { useState } from "react";
import type { FormEvent } from "react";

export default function ContactForm({ strings }: { strings: Record<string, string> }) {
  const [status, setStatus] = useState<string>(strings.idle ?? "");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setStatus(strings.sending ?? "Sending…");
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") ?? ""),
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && body.ok) {
        setStatus(strings.stored ?? "Your message was stored. We will reply by email.");
        form.reset();
      } else {
        setStatus(body.error ?? strings.failed ?? "Something went wrong. Please try again.");
      }
    } catch {
      setStatus(strings.failed ?? "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form data-shipsite-contact className="contact-form" onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="cf-name">{strings.nameLabel}</label>
        <input id="cf-name" name="name" type="text" autoComplete="name" />
      </div>
      <div className="field">
        <label htmlFor="cf-email">{strings.emailLabel}</label>
        <input id="cf-email" name="email" type="email" required autoComplete="email" />
      </div>
      <div className="field">
        <label htmlFor="cf-message">{strings.messageLabel}</label>
        <textarea id="cf-message" name="message" rows={7} required />
      </div>
      <button type="submit" className="btn-primary" aria-busy={busy} disabled={busy}>
        {busy ? strings.sending ?? "Sending…" : strings.submitLabel}
      </button>
      <p data-shipsite-status role="status" aria-live="polite" className="form-status">
        {status}
      </p>
    </form>
  );
}
