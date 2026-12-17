"use client";

import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { apiFetch } from "@/lib/client-api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <div className="panel panel--narrow">
        <div className="panel__head">
          <h1 className="panel__title">Reset Password</h1>
        </div>
        {error && <div className="alert alert--error" style={{ marginBottom: 16 }}>{error}</div>}
        {submitted ? (
          <div className="alert alert--success">
            If an account exists for that email address, a password reset link has been queued.
          </div>
        ) : (
          <form onSubmit={onSubmit} className="form-stack">
            <label className="field">
              <span className="field__label">Account Email</span>
              <input
                className="input"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <button type="submit" className="btn" disabled={loading}>
              {loading ? "Sending..." : "Send Reset Link"}
            </button>
          </form>
        )}
        <p style={{ marginTop: 18 }}>
          <Link href="/login" className="ulink">
            ← Back to Sign In
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
