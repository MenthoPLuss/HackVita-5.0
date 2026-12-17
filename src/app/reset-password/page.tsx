"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { apiFetch } from "@/lib/client-api";

function ResetPasswordInner() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Password reset failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="panel panel--narrow">
      <div className="panel__head">
        <h1 className="panel__title">Choose a New Password</h1>
      </div>
      {error && <div className="alert alert--error" style={{ marginBottom: 16 }}>{error}</div>}
      {done ? (
        <div className="form-stack">
          <div className="alert alert--success">
            Password updated. All previous sessions were signed out.
          </div>
          <Link href="/login" className="btn">
            Sign In with New Password
          </Link>
        </div>
      ) : !token ? (
        <div className="alert alert--error">Missing password reset token.</div>
      ) : (
        <form onSubmit={onSubmit} className="form-stack">
          <label className="field">
            <span className="field__label">New Password (min 10 characters)</span>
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
          <button type="submit" className="btn" disabled={loading}>
            {loading ? "Updating..." : "Update Password"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="panel panel--narrow">Loading...</div>}>
        <ResetPasswordInner />
      </Suspense>
    </AppShell>
  );
}
