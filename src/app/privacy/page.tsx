import Link from "next/link";
import { AppShell } from "@/components/app/AppShell";
import { getCurrentSession } from "@/server/auth/service";
import { getPublicPolicies } from "@/server/domain/public-config";

export const dynamic = "force-dynamic";

export default async function PrivacyPolicyPage() {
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
          <h1 className="panel__title">Privacy Policy</h1>
          <span className="status-badge">
            {policies.privacyPolicyMarkdown ? "Organizer Approved" : "Pending Organizer Approval"}
          </span>
        </div>

        {policies.privacyPolicyMarkdown ? (
          <div className="prose-block">{policies.privacyPolicyMarkdown}</div>
        ) : (
          <div className="form-stack">
            <div className="alert alert--warn">
              <strong>Pending organizer approval:</strong> The official HackVita 5.0 Privacy Policy has not yet been finalized and published by the organizers. Registration remains closed until approved privacy and terms policies are supplied.
            </div>
            <p className="muted">
              Once published, this page will detail what participant data is collected, the legal basis and consent notice under applicable Indian law (including the Digital Personal Data Protection Act, 2023), data retention periods, and how to exercise access, export, and deletion rights.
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
