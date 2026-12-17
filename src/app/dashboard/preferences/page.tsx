"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";

export default function EmailPreferencesPage() {
  const [optIn, setOptIn] = useState(false);
  const [suppressed, setSuppressed] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ promotionalOptIn: boolean; suppressedReason: string | null }>("/api/account/preferences")
      .then((d) => {
        setOptIn(d.promotionalOptIn);
        setSuppressed(d.suppressedReason);
      })
      .finally(() => setLoading(false));
  }, []);

  const toggle = async (next: boolean) => {
    setMsg(null);
    const res = await apiFetch<{ promotionalOptIn: boolean }>("/api/account/preferences", {
      method: "PATCH",
      body: JSON.stringify({ promotionalOptIn: next }),
    });
    setOptIn(res.promotionalOptIn);
    setMsg(res.promotionalOptIn ? "Opted in to optional reminders." : "Opted out of promotional emails.");
  };

  if (loading) return <div className="panel">Loading preferences...</div>;

  return (
    <div className="panel" style={{ maxWidth: 680 }}>
      <div className="panel__head">
        <h1 className="panel__title">Email Preferences</h1>
      </div>
      {msg && <div className="alert alert--success" style={{ marginBottom: 14 }}>{msg}</div>}
      {suppressed && (
        <div className="alert alert--warn" style={{ marginBottom: 14 }}>
          Delivery suppression active on this email address ({suppressed}). Contact organizers if this was resolved.
        </div>
      )}
      <div className="form-stack">
        <label className="check-row">
          <input type="checkbox" checked={optIn} onChange={(e) => toggle(e.target.checked)} />
          <span>
            Receive optional promotional announcements and event reminders.
          </span>
        </label>
        <p className="field__hint">
          Essential transactional emails (email verification, password resets, team invitations, registration status, payment receipts, and urgent schedule updates) are sent regardless of promotional preference.
        </p>
      </div>
    </div>
  );
}
