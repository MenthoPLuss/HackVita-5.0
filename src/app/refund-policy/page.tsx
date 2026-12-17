import Link from "next/link";
import { AppShell } from "@/components/app/AppShell";
import { getCurrentSession } from "@/server/auth/service";
import { getPublicPolicies } from "@/server/domain/public-config";

export const dynamic = "force-dynamic";

export default async function RefundPolicyPage() {
  const [session, policies] = await Promise.all([getCurrentSession(), getPublicPolicies()]);

  return (
    <AppShell
      user={
        session
          ? {
              name: session.user.name,
              email: session.user.email,
              role: session.user.role,
              emailVerifiedAt: session.user.emailVerifiedAt?.toISOString() ?? null,
            }
          : null
      }
    >
      <div className="panel" style={{ maxWidth: 820, marginInline: "auto" }}>
        <div className="panel__head">
          <h1 className="panel__title">Refund &amp; Cancellation Policy</h1>
          <span className="status-badge">
            {policies.refundPolicyMarkdown ? "Organizer Approved" : "Pending Organizer Approval"}
          </span>
        </div>

        {policies.refundPolicyMarkdown ? (
          <div className="prose-block">{policies.refundPolicyMarkdown}</div>
        ) : (
          <div className="form-stack">
            <div className="alert alert--warn">
              <strong>Pending organizer approval:</strong> No registration fee has been confirmed yet, and the official Refund &amp; Cancellation Policy is pending organizer approval. Live paid checkouts remain blocked until an INR fee and approved refund policy are published.
            </div>
            <p className="muted">
              Before enabling paid registrations in India, organizers must supply explicit cancellation cutoffs, refund eligibility windows, and payment gateway settlement timelines.
            </p>
          </div>
        )}

        <div style={{ marginTop: 24 }}>
          <Link href="/" className="btn btn--ghost btn--sm">
            ← Back to HackVita 5.0
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
