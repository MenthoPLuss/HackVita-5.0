"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { PixelMark } from "@/components/chrome/PixelMark";
import { apiFetch } from "@/lib/client-api";

interface AppShellProps {
  user?: {
    name: string;
    email: string;
    role: "participant" | "organizer" | "super_admin";
    emailVerifiedAt: string | null;
  } | null;
  section?: "public" | "dashboard" | "admin";
  children: React.ReactNode;
}

export function AppShell({ user, section = "public", children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const isOrganizer = user?.role === "organizer" || user?.role === "super_admin";

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="wrap app-header__inner">
          <Link href="/" className="app-brand">
            <span className="app-brand__mark" aria-hidden="true">
              <PixelMark word="HV" />
            </span>
            <span>HackVita 5.0</span>
          </Link>

          <nav className="app-nav" aria-label="Portal navigation">
            <Link href="/" className={`app-nav__link ${pathname === "/" ? "is-active" : ""}`}>
              Event Home
            </Link>
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  className={`app-nav__link ${pathname.startsWith("/dashboard") ? "is-active" : ""}`}
                >
                  Dashboard
                </Link>
                {isOrganizer && (
                  <Link
                    href="/admin"
                    className={`app-nav__link ${pathname.startsWith("/admin") ? "is-active" : ""}`}
                  >
                    Organizer Admin
                  </Link>
                )}
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  {loggingOut ? "Signing out..." : "Sign out"}
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className={`app-nav__link ${pathname === "/login" ? "is-active" : ""}`}>
                  Sign in
                </Link>
                <Link href="/signup" className="btn btn--sm">
                  Create account
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main id="main" className="app-main" tabIndex={-1}>
        <div className="wrap">
          {user && !user.emailVerifiedAt && section === "dashboard" && (
            <div className="alert alert--warn" style={{ marginBottom: 20 }}>
              <strong>Email verification required:</strong> Verify your email address ({user.email}) before creating a team or submitting registration. Check your inbox or{" "}
              <Link href="/verify-email" className="ulink">
                resend verification
              </Link>
              .
            </div>
          )}
          {children}
        </div>
      </main>

      <footer className="app-footer">
        <div className="wrap app-footer__inner">
          <span>© {new Date().getFullYear()} HackVita · Technovus · Jorhat Engineering College</span>
          <div className="app-footer__links">
            <Link href="/privacy" className="ulink">
              Privacy
            </Link>
            <Link href="/terms" className="ulink">
              Terms
            </Link>
            <Link href="/refund-policy" className="ulink">
              Refund &amp; Cancellation Policy
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
