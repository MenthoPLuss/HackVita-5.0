import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentSession } from "@/server/auth/service";
import { getAuthorizedPaymentReceipt } from "@/server/payments/service";
import { formatInrFromPaise } from "@/lib/public-config";
import { PrintButton } from "@/components/app/PrintButton";

export const dynamic = "force-dynamic";

export default async function ReceiptPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const session = await getCurrentSession();
  if (!session) return null;

  const { paymentId } = await params;
  let data: Awaited<ReturnType<typeof getAuthorizedPaymentReceipt>>;
  try {
    data = await getAuthorizedPaymentReceipt({
      paymentId,
      requesterUserId: session.user.id,
      requesterRole: session.user.role,
    });
  } catch {
    notFound();
  }

  return (
    <div className="panel" style={{ maxWidth: 760, marginInline: "auto" }}>
      <div className="panel__head">
        <div>
          <h1 className="panel__title">HackVita 5.0 — Payment Receipt</h1>
          <p className="mono-s muted">Receipt #{data.payment.receiptNumber}</p>
        </div>
        <span className={`status-badge status-badge--${data.payment.status}`}>
          {data.payment.status}
        </span>
      </div>

      <div className="table-wrap" style={{ marginBottom: 20 }}>
        <table className="data-table">
          <tbody>
            <tr>
              <th>Registration Code</th>
              <td>{data.registration.registrationCode}</td>
            </tr>
            <tr>
              <th>Team</th>
              <td>{data.teamName}</td>
            </tr>
            <tr>
              <th>Participation Mode</th>
              <td>{data.registration.participationMode}</td>
            </tr>
            <tr>
              <th>Amount Paid</th>
              <td>{formatInrFromPaise(data.payment.amountPaise)} ({data.payment.currency})</td>
            </tr>
            <tr>
              <th>Provider / Mode</th>
              <td>{data.payment.provider} ({data.payment.providerMode})</td>
            </tr>
            <tr>
              <th>Provider Order ID</th>
              <td><code>{data.payment.providerOrderId}</code></td>
            </tr>
            <tr>
              <th>Provider Payment ID</th>
              <td><code>{data.payment.providerPaymentId || "—"}</code></td>
            </tr>
            <tr>
              <th>Captured At</th>
              <td>{data.payment.capturedAt ? data.payment.capturedAt.toISOString() : "—"}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {data.refunds.length > 0 && (
        <div className="alert alert--warn" style={{ marginBottom: 16 }}>
          <strong>Refund History:</strong>{" "}
          {data.refunds.map((rf) => `${formatInrFromPaise(rf.amountPaise)} (${rf.status}: ${rf.reason})`).join("; ")}
        </div>
      )}

      <div className="panel" style={{ background: "var(--ink-900)" }}>
        <h2 style={{ fontSize: 16, marginBottom: 8 }}>Approved Refund &amp; Cancellation Policy</h2>
        <div className="prose-block" style={{ fontSize: 13 }}>
          {data.refundPolicyMarkdown || "Pending organizer policy publication."}
        </div>
      </div>

      <div className="no-print" style={{ display: "flex", gap: 12, marginTop: 20 }}>
        <PrintButton />
        <Link href="/dashboard/payment" className="btn btn--ghost btn--sm">
          ← Back to Payments
        </Link>
      </div>
    </div>
  );
}
