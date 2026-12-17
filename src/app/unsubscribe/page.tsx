"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { apiFetch } from "@/lib/client-api";

function UnsubscribeInner() {
  const params = useSearchParams();
  const token = params.get("token");
  const initialEmail = params.get("email") || "";
  const [email, setEmail] = useState(initialEmail);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    apiFetch("/api/email/unsubscribe", {
      method: "POST",
      body: JSON.stringify({ token }),
    })
      .then(() => setDone(true))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not unsubscribe."));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch("/api/email/unsubscribe", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unsubscribe.");
    }
  };

  return (
    <div className="panel panel--narrow">
      <div className="panel__head">
        <h1 className="panel__title">Email Unsubscribe</h1>
      </div>
      {error && <div className="alert alert--error" style={{ marginBottom: 16 }}>{error}</div>}
      {done ? (
        <div className="alert alert--success">
          You have been unsubscribed from optional promotional emails. Essential account, team, registration, and payment emails remain unaffected.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="form-stack">
          <p className="muted">Enter your email address to opt out of optional promotional reminders.</p>
          <label className="field">
            <span className="field__label">Email Address</span>
            <input
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button type="submit" className="btn">
            Unsubscribe
          </button>
        </form>
      )}
      <p style={{ marginTop: 18 }}>
        <Link href="/" className="ulink">
          ← Return to HackVita 5.0
        </Link>
      </p>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="panel panel--narrow">Loading...</div>}>
        <UnsubscribeInner />
      </Suspense>
    </AppShell>
  );
}
