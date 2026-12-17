"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import { formatInrFromPaise } from "@/lib/public-config";

interface PaymentItem {
  id: string;
  provider: string;
  providerMode: string;
  providerOrderId: string;
  providerPaymentId: string | null;
  amountPaise: number;
  currency: string;
  status: string;
  receiptNumber: string;
  failureDescription: string | null;
  capturedAt: string | null;
}

interface RegWithPayments {
  id: string;
  registrationCode: string;
  status: string;
  feeSnapshotPaise: number | null;
  team?: { name: string };
  payments: PaymentItem[];
}

export default function PaymentPage() {
  const router = useRouter();
  const [regs, setRegs] = useState<RegWithPayments[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ registrations: RegWithPayments[] }>("/api/registrations");
      setRegs(data.registrations);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load payment status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const startCheckout = async (registrationId: string) => {
    setBusyId(registrationId);
    setErr(null);
    try {
      const res = await apiFetch<{
        checkout: {
          provider: string;
          mode: string;
          orderId: string;
          amountPaise: number;
          currency: string;
          publicKeyId?: string;
          sandboxCheckoutUrl?: string;
        };
      }>("/api/payments/orders", {
        method: "POST",
        body: JSON.stringify({ registrationId }),
      });

      if (res.checkout.provider === "sandbox" && res.checkout.sandboxCheckoutUrl) {
        router.push(res.checkout.sandboxCheckoutUrl);
        return;
      }
      setErr(
        `Order ${res.checkout.orderId} created (${res.checkout.provider} / ${res.checkout.mode}). Complete checkout via the configured provider script or webhook.`,
      );
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create payment order.");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <div className="panel">Loading payments...</div>;

  return (
    <div className="form-stack">
      {err && <div className="alert alert--error">{err}</div>}

      <div className="panel">
        <div className="panel__head">
          <h1 className="panel__title">Payments &amp; Receipts</h1>
        </div>

        {regs.length === 0 ? (
          <p className="muted">No registrations yet.</p>
        ) : (
          <div className="form-stack">
            {regs.map((r) => (
              <div key={r.id} className="metric-card">
                <div className="panel__head">
                  <div>
                    <strong>{r.registrationCode}</strong> · {r.team?.name}
                  </div>
                  <span className={`status-badge status-badge--${r.status}`}>{r.status}</span>
                </div>

                {r.status === "awaiting_payment" && (
                  <div style={{ marginBottom: 14 }}>
                    <button
                      type="button"
                      className="btn btn--sm"
                      disabled={busyId === r.id}
                      onClick={() => startCheckout(r.id)}
                    >
                      {busyId === r.id ? "Creating Server Order..." : "Pay Registration Fee"}
                    </button>
                  </div>
                )}

                {r.payments.length > 0 && (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Receipt #</th>
                          <th>Order ID</th>
                          <th>Amount</th>
                          <th>Mode</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {r.payments.map((p) => (
                          <tr key={p.id}>
                            <td>{p.receiptNumber}</td>
                            <td>{p.providerOrderId}</td>
                            <td>{formatInrFromPaise(p.amountPaise)}</td>
                            <td>{p.provider} ({p.providerMode})</td>
                            <td>
                              <span className={`status-badge status-badge--${p.status}`}>{p.status}</span>
                            </td>
                            <td>
                              {p.status === "captured" || p.status === "refunded" ? (
                                <Link href={`/dashboard/receipt/${p.id}`} className="ulink">
                                  Receipt
                                </Link>
                              ) : p.provider === "sandbox" && p.status === "created" ? (
                                <Link
                                  href={`/dashboard/payment/sandbox/${encodeURIComponent(p.providerOrderId)}`}
                                  className="ulink"
                                >
                                  Resume Sandbox
                                </Link>
                              ) : (
                                <span className="muted">{p.failureDescription || "—"}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
