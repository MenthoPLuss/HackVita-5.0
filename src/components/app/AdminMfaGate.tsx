"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch } from "@/lib/client-api";

export function AdminMfaGate({ mode }: { mode: "verify" | "enroll_required" }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [setupData, setSetupData] = useState<{ secret: string; otpAuthUri: string } | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const startSetup = async () => {
    setErr(null);
    setBusy(true);
    try {
      const data = await apiFetch<{ secret: string; otpAuthUri: string }>("/api/auth/mfa/setup", {
        method: "POST",
      });
      setSetupData(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not initialize MFA setup.");
    } finally {
      setBusy(false);
    }
  };

  const confirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const data = await apiFetch<{ recoveryCodes: string[] }>("/api/auth/mfa/confirm", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      setRecoveryCodes(data.recoveryCodes);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Invalid authenticator code.");
    } finally {
      setBusy(false);
    }
  };

  const verifyLoginMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await apiFetch("/api/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "MFA verification failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel panel--narrow">
      <div className="panel__head">
        <h1 className="panel__title">
          {mode === "verify" ? "Organizer MFA Verification Required" : "Organizer MFA Enrollment Required"}
        </h1>
      </div>

      {err && <div className="alert alert--error" style={{ marginBottom: 14 }}>{err}</div>}

      {mode === "verify" ? (
        <form onSubmit={verifyLoginMfa} className="form-stack">
          <p className="muted">Enter a 6-digit TOTP authenticator code or recovery code to unlock admin tools.</p>
          <label className="field">
            <span className="field__label">Code</span>
            <input className="input" required value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Verifying..." : "Verify & Continue"}
          </button>
        </form>
      ) : recoveryCodes ? (
        <div className="form-stack">
          <div className="alert alert--success">
            MFA enabled! Save these single-use recovery codes safely, then reload.
          </div>
          <pre className="panel" style={{ fontSize: 13 }}>{recoveryCodes.join("\n")}</pre>
          <button type="button" className="btn" onClick={() => router.refresh()}>
            Continue to Admin Console
          </button>
        </div>
      ) : !setupData ? (
        <div className="form-stack">
          <p className="muted">
            Your environment enforces MFA for organizer accounts. Set up an authenticator app now.
          </p>
          <button type="button" className="btn" disabled={busy} onClick={startSetup}>
            Begin MFA Setup
          </button>
        </div>
      ) : (
        <form onSubmit={confirmSetup} className="form-stack">
          <p className="muted">Add this secret to your authenticator app:</p>
          <code className="alert">{setupData.secret}</code>
          <label className="field">
            <span className="field__label">Confirm 6-digit Code</span>
            <input className="input" required value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button type="submit" className="btn" disabled={busy}>
            Confirm &amp; Enable MFA
          </button>
        </form>
      )}
    </div>
  );
}
