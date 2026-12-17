"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";

export default function AdminSecurityPage() {
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [setupData, setSetupData] = useState<{ secret: string; otpAuthUri: string } | null>(null);
  const [code, setCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ user?: { mfaEnabled: boolean } }>("/api/auth/me").then((d) => {
      if (d.user) setMfaEnabled(d.user.mfaEnabled);
    });
  }, []);

  const beginSetup = async () => {
    setErr(null);
    setMsg(null);
    try {
      const data = await apiFetch<{ secret: string; otpAuthUri: string }>("/api/auth/mfa/setup", {
        method: "POST",
      });
      setSetupData(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not initialize MFA.");
    }
  };

  const confirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      const res = await apiFetch<{ recoveryCodes: string[] }>("/api/auth/mfa/confirm", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      setRecoveryCodes(res.recoveryCodes);
      setMfaEnabled(true);
      setSetupData(null);
      setMsg("TOTP MFA enabled.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Invalid code.");
    }
  };

  const disableMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      await apiFetch("/api/auth/mfa/disable", {
        method: "POST",
        body: JSON.stringify({ password: disablePassword }),
      });
      setMfaEnabled(false);
      setDisablePassword("");
      setMsg("MFA disabled.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not disable MFA.");
    }
  };

  return (
    <div className="panel" style={{ maxWidth: 680 }}>
      <div className="panel__head">
        <h1 className="panel__title">Organizer Account Security (TOTP MFA)</h1>
        <span className={`status-badge ${mfaEnabled ? "status-badge--confirmed" : "status-badge--awaiting_payment"}`}>
          {mfaEnabled ? "MFA Enabled" : "MFA Not Enabled"}
        </span>
      </div>

      {msg && <div className="alert alert--success" style={{ marginBottom: 14 }}>{msg}</div>}
      {err && <div className="alert alert--error" style={{ marginBottom: 14 }}>{err}</div>}

      {recoveryCodes && (
        <div className="alert alert--warn" style={{ marginBottom: 16 }}>
          <strong>Save your single-use recovery codes:</strong>
          <pre style={{ marginTop: 8 }}>{recoveryCodes.join("\n")}</pre>
        </div>
      )}

      {!mfaEnabled ? (
        !setupData ? (
          <div className="form-stack">
            <p className="muted">
              Protect organizer settings, CSV exports, and refund actions with an authenticator app (Google Authenticator, 1Password, Authy, etc.).
            </p>
            <div>
              <button type="button" className="btn" onClick={beginSetup}>
                Set Up Authenticator App
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={confirmSetup} className="form-stack">
            <p className="muted">Enter this secret in your authenticator app:</p>
            <code className="alert">{setupData.secret}</code>
            <p className="field__hint" style={{ overflowWrap: "anywhere" }}>
              otpauth URI: {setupData.otpAuthUri}
            </p>
            <label className="field">
              <span className="field__label">6-Digit Authenticator Code</span>
              <input className="input" required value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
            <button type="submit" className="btn">Verify &amp; Enable MFA</button>
          </form>
        )
      ) : (
        <form onSubmit={disableMfa} className="form-stack">
          <p className="muted">TOTP MFA is active on your organizer account.</p>
          <label className="field">
            <span className="field__label">Confirm Password to Disable MFA</span>
            <input
              className="input"
              type="password"
              required
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
            />
          </label>
          <div>
            <button type="submit" className="btn btn--danger btn--sm">Disable MFA</button>
          </div>
        </form>
      )}
    </div>
  );
}
