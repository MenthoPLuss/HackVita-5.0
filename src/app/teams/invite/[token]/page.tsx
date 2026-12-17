"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app/AppShell";
import { apiFetch } from "@/lib/client-api";

export default function TeamInviteAcceptPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const respond = async (decision: "accept" | "decline") => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/teams/invitations/${encodeURIComponent(token)}/respond`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      setResult(decision === "accept" ? "Invitation accepted! Redirecting to your team..." : "Invitation declined.");
      if (decision === "accept") {
        window.setTimeout(() => router.push("/dashboard/team"), 900);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in with the invited email to respond.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="panel panel--narrow">
        <div className="panel__head">
          <h1 className="panel__title">Team Invitation</h1>
        </div>
        <p className="muted" style={{ marginBottom: 18 }}>
          Sign in with the invited and verified participant email address, then accept or decline below.
        </p>

        {error && <div className="alert alert--error" style={{ marginBottom: 16 }}>{error}</div>}
        {result && <div className="alert alert--success" style={{ marginBottom: 16 }}>{result}</div>}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button type="button" className="btn" disabled={busy} onClick={() => respond("accept")}>
            Accept Invitation
          </button>
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => respond("decline")}>
            Decline
          </button>
          <Link href={`/login?next=${encodeURIComponent(`/teams/invite/${token}`)}`} className="btn btn--ghost">
            Sign In First
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
