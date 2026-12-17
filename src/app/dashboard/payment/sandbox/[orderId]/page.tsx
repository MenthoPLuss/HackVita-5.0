"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch } from "@/lib/client-api";

export default function SandboxCheckoutPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const simulate = async (outcome: "captured" | "failed" | "cancelled" | "duplicate_replay") => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const res = await apiFetch<{ simulated: string; webhookResult: { status: string } }>(
        "/api/payments/sandbox/simulate",
        {
          method: "POST",
          body: JSON.stringify({ orderId: decodeURIComponent(orderId), outcome }),
        },
      );
      setMsg(`Sandbox webhook '${res.simulated}' result: ${res.webhookResult.status}`);
      if (outcome === "captured") {
        window.setTimeout(() => router.push("/dashboard/payment"), 900);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Simulation failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel panel--narrow">
      <div className="panel__head">
        <h1 className="panel__title">Sandbox Payment Checkout</h1>
        <span className="status-badge">SANDBOX MODE</span>
      </div>
      <p className="muted" style={{ marginBottom: 16 }}>
        Order ID: <code>{decodeURIComponent(orderId)}</code>. No real charge occurs. Choose a signed webhook outcome to test server verification and idempotency.
      </p>

      {msg && <div className="alert alert--success" style={{ marginBottom: 14 }}>{msg}</div>}
      {err && <div className="alert alert--error" style={{ marginBottom: 14 }}>{err}</div>}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        <button type="button" className="btn" disabled={busy} onClick={() => simulate("captured")}>
          Simulate Paid (Capture)
        </button>
        <button type="button" className="btn btn--danger" disabled={busy} onClick={() => simulate("failed")}>
          Simulate Failure
        </button>
        <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => simulate("cancelled")}>
          Simulate Cancel
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          disabled={busy}
          onClick={() => simulate("duplicate_replay")}
        >
          Replay Captured Webhook
        </button>
      </div>

      <div style={{ marginTop: 20 }}>
        <Link href="/dashboard/payment" className="ulink">
          ← Back to Payments
        </Link>
      </div>
    </div>
  );
}
