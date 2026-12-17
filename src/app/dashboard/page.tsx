import Link from "next/link";
import { getCurrentSession } from "@/server/auth/service";
import { getPublicEventConfig } from "@/server/domain/public-config";
import { getPendingInvitationsForEmail, getUserTeams } from "@/server/teams/service";
import { getUserRegistrations } from "@/server/registrations/service";
import { formatInrFromPaise } from "@/lib/public-config";

export const dynamic = "force-dynamic";

export default async function DashboardOverviewPage() {
  const session = await getCurrentSession();
  if (!session) return null;

  const [config, teams, invites, registrations] = await Promise.all([
    getPublicEventConfig(),
    session.user.emailVerifiedAt ? getUserTeams(session.user.id) : Promise.resolve([]),
    session.user.emailVerifiedAt ? getPendingInvitationsForEmail(session.user.email) : Promise.resolve([]),
    session.user.emailVerifiedAt ? getUserRegistrations(session.user.id) : Promise.resolve([]),
  ]);

  const activeReg = registrations.find((r) => r.status !== "cancelled") ?? registrations[0];

  return (
    <div className="form-stack">
      <div className="panel">
        <div className="panel__head">
          <div>
            <h1 className="panel__title">Welcome, {session.user.name}</h1>
            <p className="muted">{session.user.email}</p>
          </div>
          <span className={`status-badge ${session.user.emailVerifiedAt ? "status-badge--confirmed" : "status-badge--awaiting_payment"}`}>
            {session.user.emailVerifiedAt ? "Email Verified" : "Verification Pending"}
          </span>
        </div>

        <div className="app-grid app-grid--3">
          <div className="metric-card">
            <div className="mono-s muted">Registration Window</div>
            <div style={{ marginTop: 8, fontSize: 18, fontWeight: 500 }}>
              {config.registrationOpen ? "Open" : "Not Yet Open"}
            </div>
            <div className="field__hint" style={{ marginTop: 4 }}>
              {config.exactDatesDisplay || config.expectedTiming}
            </div>
          </div>

          <div className="metric-card">
            <div className="mono-s muted">Teams</div>
            <div className="metric-card__value">{teams.length}</div>
            <div className="field__hint" style={{ marginTop: 4 }}>
              {invites.length} pending invitation(s)
            </div>
          </div>

          <div className="metric-card">
            <div className="mono-s muted">Registration Status</div>
            <div style={{ marginTop: 8 }}>
              <span className={`status-badge ${activeReg ? `status-badge--${activeReg.status}` : ""}`}>
                {activeReg ? activeReg.status : "Not Started"}
              </span>
            </div>
            {activeReg?.feeSnapshotPaise !== null && activeReg?.feeSnapshotPaise !== undefined && (
              <div className="field__hint" style={{ marginTop: 6 }}>
                Fee: {activeReg.feeSnapshotPaise === 0 ? "Free" : formatInrFromPaise(activeReg.feeSnapshotPaise)}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 20 }}>
          <Link href="/dashboard/team" className="btn btn--sm">
            Manage Team
          </Link>
          <Link href="/dashboard/register" className="btn btn--ghost btn--sm">
            Registration Form
          </Link>
          <Link href="/dashboard/payment" className="btn btn--ghost btn--sm">
            Payments &amp; Receipts
          </Link>
          <Link href="/dashboard/profile" className="btn btn--ghost btn--sm">
            Profile &amp; Data Export
          </Link>
        </div>
      </div>

      {activeReg && (
        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Current Registration ({activeReg.registrationCode})</h2>
            <span className={`status-badge status-badge--${activeReg.status}`}>{activeReg.status}</span>
          </div>
          <p className="muted">
            Team: <strong>{activeReg.team?.name}</strong> · Mode: <strong>{activeReg.participationMode}</strong> · Members: <strong>{activeReg.members.length}</strong>
          </p>
          {activeReg.status === "awaiting_payment" && (
            <div style={{ marginTop: 14 }}>
              <Link href="/dashboard/payment" className="btn btn--sm">
                Complete Payment →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
