"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { apiFetch } from "@/lib/client-api";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [promotionalOptIn, setPromotionalOptIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({ name, email, password, promotionalOptIn }),
      });
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="panel panel--narrow">
        <div className="panel__head">
          <h1 className="panel__title">Create Participant Account</h1>
        </div>
        <p className="muted" style={{ marginBottom: 18 }}>
          Sign up to form a solo entry or squad (1–4 members) and complete HackVita 5.0 registration once open.
        </p>

        {error && (
          <div className="alert alert--error" role="alert" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} className="form-stack">
          <label className="field">
            <span className="field__label">Full Name</span>
            <input
              className="input"
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field__label">Email Address</span>
            <input
              className="input"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="field__label">Password (min 10 characters)</span>
            <input
              className="input"
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <label className="check-row">
            <input
              type="checkbox"
              checked={promotionalOptIn}
              onChange={(e) => setPromotionalOptIn(e.target.checked)}
            />
            <span>
              Opt in to optional event reminders and announcements. (Essential account, team, registration, and payment emails are always sent separately.)
            </span>
          </label>

          <button type="submit" className="btn" disabled={loading}>
            {loading ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <p className="muted" style={{ marginTop: 18, fontSize: 14 }}>
          Already have an account?{" "}
          <Link href="/login" className="ulink">
            Sign in
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
