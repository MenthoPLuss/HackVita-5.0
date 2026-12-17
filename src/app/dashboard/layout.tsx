import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app/AppShell";
import { getCurrentSession } from "@/server/auth/service";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login?next=/dashboard");
  }

  return (
    <AppShell
      section="dashboard"
      user={{
        name: session.user.name,
        email: session.user.email,
        role: session.user.role,
        emailVerifiedAt: session.user.emailVerifiedAt?.toISOString() ?? null,
      }}
    >
      <nav className="subnav" aria-label="Participant dashboard navigation">
        <Link href="/dashboard" className="app-nav__link">
          Overview
        </Link>
        <Link href="/dashboard/profile" className="app-nav__link">
          Profile &amp; Data
        </Link>
        <Link href="/dashboard/team" className="app-nav__link">
          Team &amp; Invites
        </Link>
        <Link href="/dashboard/register" className="app-nav__link">
          Registration
        </Link>
        <Link href="/dashboard/payment" className="app-nav__link">
          Payments
        </Link>
        <Link href="/dashboard/preferences" className="app-nav__link">
          Email Preferences
        </Link>
      </nav>
      {children}
    </AppShell>
  );
}
