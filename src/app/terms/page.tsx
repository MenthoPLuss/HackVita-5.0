import Link from "next/link";
import { AppShell } from "@/components/app/AppShell";
import { getCurrentSession } from "@/server/auth/service";
import { getPublicPolicies } from "@/server/domain/public-config";

export const dynamic = "force-dynamic";

export default async function TermsPage() {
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
          <h1 className="panel__title">Terms &amp; Conditions</h1>
          <span className="status-badge">
            {policies.termsMarkdown ? "Organizer Approved" : "Pending Organizer Approval"}
          </span>
        </div>

        {policies.termsMarkdown ? (
          <div className="prose-block">{policies.termsMarkdown}</div>
        ) : (
          <div className="form-stack">
            <div className="alert alert--warn">
              <strong>Pending organizer approval:</strong> Official HackVita 5.0 Terms &amp; Conditions and competition rules have not yet been finalized by the organizers. Historical HackVita 4.0 rules shown on the homepage are archival context only.
            </div>
            <p className="muted">
              Registration cannot be opened until organizers publish approved eligibility rules, participation terms, code of conduct, and intellectual property terms.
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
