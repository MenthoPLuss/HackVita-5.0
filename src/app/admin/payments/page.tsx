"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import { formatInrFromPaise } from "@/lib/public-config";

interface PayRow {
  id: string;
  registrationCode: string;
  provider: string;
  providerMode: string;
  providerOrderId: string;
  providerPaymentId: string | null;
  amountPaise: number;
  status: string;
  receiptNumber: string;
  capturedAt: string | null;
}

interface WebhookRow {
  id: string;
  provider: string;
  providerEventId: string;
  eventType: string;
  signatureValid: boolean;
  processed: boolean;
  receivedAt: string;
}

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<PayRow[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ payments: PayRow[]; webhooks: WebhookRow[] }>("/api/admin/payments");
      setPayments(data.payments);
      setWebhooks(data.webhooks);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load payments.");
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const initiateRefund = async (paymentId: string) => {
    const reason = window.prompt("Refund reason (logged and sent to participant):");
    if (!reason || reason.trim().length < 3) return;
    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/api/admin/payments/${paymentId}/refund`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      setMsg("Refund initiated through payment provider.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Refund failed.");
    }
  };

  return (
    <div className="form-stack">
      {msg && <div className="alert alert--success">{msg}</div>}
      {err && <div className="alert alert--error">{err}</div>}

      <div className="panel">
        <div className="panel__head">
          <h1 className="panel__title">Payment Reconciliation</h1>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Receipt</th>
                <th>Registration</th>
                <th>Provider / Mode</th>
                <th>Order / Payment ID</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td>{p.receiptNumber}</td>
                  <td><code>{p.registrationCode}</code></td>
                  <td>{p.provider} ({p.providerMode})</td>
                  <td>
                    <div style={{ fontSize: 12 }}>Order: {p.providerOrderId}</div>
                    <div style={{ fontSize: 12 }} className="muted">Pay: {p.providerPaymentId || "—"}</div>
                  </td>
                  <td>{formatInrFromPaise(p.amountPaise)}</td>
                  <td><span className={`status-badge status-badge--${p.status}`}>{p.status}</span></td>
                  <td>
                    {p.status === "captured" && (
                      <button
                        type="button"
                        className="btn btn--danger btn--sm"
                        onClick={() => initiateRefund(p.id)}
                      >
                        Issue Refund
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {payments.length === 0 && (
                <tr><td colSpan={7} className="muted">No payment records yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Webhook Events</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Event ID</th>
                <th>Provider</th>
                <th>Type</th>
                <th>Signature</th>
                <th>Processed</th>
                <th>Received</th>
              </tr>
            </thead>
            <tbody>
              {webhooks.map((w) => (
                <tr key={w.id}>
                  <td><code>{w.providerEventId}</code></td>
                  <td>{w.provider}</td>
                  <td>{w.eventType}</td>
                  <td>{w.signatureValid ? "Valid" : "Invalid"}</td>
                  <td>{w.processed ? "Yes" : "Pending"}</td>
                  <td>{new Date(w.receivedAt).toLocaleString()}</td>
                </tr>
              ))}
              {webhooks.length === 0 && (
                <tr><td colSpan={6} className="muted">No webhook events recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
