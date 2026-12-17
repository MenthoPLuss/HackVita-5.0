import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminMfaGate } from "@/components/app/AdminMfaGate";
import { AppShell } from "@/components/app/AppShell";
import { getCurrentSession } from "@/server/auth/service";
import { getServerEnv } from "@/server/env";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login?next=/admin");
  }
  if (session.user.role !== "organizer" && session.user.role !== "super_admin") {
    redirect("/dashboard");
  }

  const { REQUIRE_ADMIN_MFA } = getServerEnv();
  const needsVerify = session.user.mfaEnabled && !session.mfaVerifiedAt;
  const needsEnroll = REQUIRE_ADMIN_MFA && !session.user.mfaEnabled;

  return (
    <AppShell
      section="admin"
      user={{
        name: session.user.name,
        email: session.user.email,
        role: session.user.role,
        emailVerifiedAt: session.user.emailVerifiedAt?.toISOString() ?? null,
      }}
    >
      {needsVerify ? (
        <AdminMfaGate mode="verify" />
      ) : needsEnroll ? (
        <AdminMfaGate mode="enroll_required" />
      ) : (
        <>
          <nav className="subnav" aria-label="Organizer admin navigation">
            <Link href="/admin" className="app-nav__link">
              Overview
            </Link>
            <Link href="/admin/settings" className="app-nav__link">
              Event Settings
            </Link>
            <Link href="/admin/registrations" className="app-nav__link">
              Registrations
            </Link>
            <Link href="/admin/payments" className="app-nav__link">
              Payments &amp; Refunds
            </Link>
            <Link href="/admin/emails" className="app-nav__link">
              Emails &amp; Campaigns
            </Link>
            <Link href="/admin/winners" className="app-nav__link">
              Winners Archive
            </Link>
            <Link href="/admin/audit" className="app-nav__link">
              Audit Log
            </Link>
            <Link href="/admin/security" className="app-nav__link">
              Security / MFA
            </Link>
          </nav>
          {children}
        </>
      )}
    </AppShell>
  );
}
