"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { apiFetch } from "@/lib/client-api";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = params.get("next");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [targetRole, setTargetRole] = useState<"participant" | "organizer" | "super_admin">("participant");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const navigateAfterAuth = (role: "participant" | "organizer" | "super_admin") => {
    const fallback = role === "organizer" || role === "super_admin" ? "/admin" : "/dashboard";
    const safeNext = nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : fallback;
    router.push(safeNext);
    router.refresh();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch<{
        user: { role: "participant" | "organizer" | "super_admin" };
        mfaRequired: boolean;
      }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setTargetRole(data.user.role);
      if (data.mfaRequired) {
        setMfaStep(true);
      } else {
        navigateAfterAuth(data.user.role);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch("/api/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ code: mfaCode }),
      });
      navigateAfterAuth(targetRole);
    } catch (err) {
      setError(err instanceof Error ? err.message : "MFA verification failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="panel panel--narrow">
      <div className="panel__head">
        <h1 className="panel__title">{mfaStep ? "Two-Factor Verification" : "Sign In"}</h1>
      </div>

      {error && (
        <div className="alert alert--error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {!mfaStep ? (
        <form onSubmit={handleLogin} className="form-stack">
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
            <span className="field__label">Password</span>
            <input
              className="input"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button type="submit" className="btn" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleMfa} className="form-stack">
          <p className="muted">Enter the 6-digit code from your authenticator app or a recovery code.</p>
          <label className="field">
            <span className="field__label">Authenticator / Recovery Code</span>
            <input
              className="input"
              type="text"
              required
              autoComplete="one-time-code"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
            />
          </label>
          <button type="submit" className="btn" disabled={loading}>
            {loading ? "Verifying..." : "Verify Code"}
          </button>
        </form>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginTop: 18, fontSize: 14 }}>
        <Link href="/forgot-password" className="ulink">
          Forgot password?
        </Link>
        <Link href="/signup" className="ulink">
          Create participant account
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="panel panel--narrow">Loading sign-in form...</div>}>
        <LoginForm />
      </Suspense>
    </AppShell>
  );
}
