"use client";

import { useState, type FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

export default function ContactForm({ strings }: { strings: UiStrings }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 10) {
      setStatus(strings.contactInvalid);
      return;
    }
    setBusy(true);
    setStatus(strings.contactSending);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message, path: "/contact/" }),
      });
      setStatus(response.ok ? strings.contactSuccess : strings.contactError);
      if (response.ok) form.reset();
    } catch {
      setStatus(strings.contactError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={onSubmit}>
      <label>
        {strings.contactName}
        <input name="name" type="text" autoComplete="name" maxLength={80} />
      </label>
      <label>
        {strings.contactEmail}
        <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        {strings.contactMessage}
        <textarea name="message" required minLength={10} rows={6} />
      </label>
      <button className="primary" type="submit" aria-busy={busy}>{busy ? strings.contactSending : strings.contactSubmit}</button>
      <p data-shipsite-status role="status" aria-live="polite">{status}</p>
    </form>
  );
}
