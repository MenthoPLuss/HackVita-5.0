"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { apiFetch } from "@/lib/client-api";

function VerifyEmailInner() {
  const params = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<"idle" | "verifying" | "verified" | "error">(
    token ? "verifying" : "idle",
  );
  const [message, setMessage] = useState<string>("");
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiFetch<{ verified: boolean }>("/api/auth/verify-email", {
      method: "POST",
      body: JSON.stringify({ token }),
    })
      .then(() => {
        if (!cancelled) {
          setStatus("verified");
          setMessage("Your email address is verified. You can now create teams and register.");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatus("error");
          setMessage(err instanceof Error ? err.message : "Verification failed.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleResend = async () => {
    setResending(true);
    setMessage("");
    try {
      const res = await apiFetch<{ alreadyVerified?: boolean }>("/api/auth/resend-verification", {
        method: "POST",
      });
      setMessage(
        res.alreadyVerified
          ? "Your email is already verified."
          : "A fresh verification email has been queued.",
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Sign in first to resend verification.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="panel panel--narrow">
      <div className="panel__head">
        <h1 className="panel__title">Email Verification</h1>
      </div>

      {status === "verifying" && <p className="muted">Verifying your token...</p>}
      {status === "verified" && <div className="alert alert--success">{message}</div>}
      {status === "error" && <div className="alert alert--error">{message}</div>}
      {status === "idle" && (
        <div className="form-stack">
          <p className="muted">
            Check your inbox for a verification link, or request a new verification email if you are signed in.
          </p>
          {message && <div className="alert">{message}</div>}
          <button type="button" className="btn" onClick={handleResend} disabled={resending}>
            {resending ? "Sending..." : "Resend Verification Email"}
          </button>
        </div>
      )}

      <div style={{ marginTop: 20 }}>
        <Link href="/dashboard" className="btn btn--ghost btn--sm">
          Go to Dashboard →
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="panel panel--narrow">Loading verification...</div>}>
        <VerifyEmailInner />
      </Suspense>
    </AppShell>
  );
}
