import Link from "next/link";
import { formatInrFromPaise } from "@/lib/public-config";
import { getAdminOverview } from "@/server/admin/service";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const data = await getAdminOverview();

  return (
    <div className="form-stack">
      <div className="alert alert--warn">
        <strong>Active Gateways:</strong> Payment provider = <code>{data.paymentEnv.provider}</code> (
        <code>{data.paymentEnv.mode}</code>, live switch={String(data.paymentEnv.liveModeEnabled)}) · Email provider ={" "}
        <code>{data.emailEnv.provider}</code> (<code>{data.emailEnv.fromAddress}</code>)
      </div>

      <div className="app-grid app-grid--3">
        <div className="metric-card">
          <div className="mono-s muted">Verified / Total Users</div>
          <div className="metric-card__value">{data.counts.users}</div>
          <div className="field__hint">{data.counts.teams} team(s) created</div>
        </div>
        <div className="metric-card">
          <div className="mono-s muted">Confirmed Registrations</div>
          <div className="metric-card__value">{data.counts.registrationsConfirmed}</div>
          <div className="field__hint">
            {data.counts.registrationsTotal} total · {data.counts.registrationsAwaitingPayment} awaiting payment ·{" "}
            {data.counts.registrationsWaitlisted} waitlisted
          </div>
        </div>
        <div className="metric-card">
          <div className="mono-s muted">Captured Payments</div>
          <div className="metric-card__value">{formatInrFromPaise(data.counts.paymentsCapturedPaise)}</div>
          <div className="field__hint">
            {data.counts.paymentsCapturedCount} captured · Email queue: {data.counts.emailQueued} queued /{" "}
            {data.counts.emailFailed} failed
          </div>
        </div>
      </div>

      <div className="app-grid app-grid--2">
        <div className="panel">
          <div className="panel__head">
            <h1 className="panel__title">Registration Readiness Gate</h1>
            <span
              className={`status-badge ${
                data.registrationReadiness.ready ? "status-badge--confirmed" : "status-badge--awaiting_payment"
              }`}
            >
              {data.registrationReadiness.ready ? "Ready to Open" : "Incomplete"}
            </span>
          </div>
          {data.registrationReadiness.ready ? (
            <p className="muted">All required event details and policies are populated.</p>
          ) : (
            <ul className="form-stack" style={{ paddingLeft: 18 }}>
              {data.registrationReadiness.missing.map((m) => (
                <li key={m} className="muted">{m}</li>
              ))}
            </ul>
          )}
          <div style={{ marginTop: 16 }}>
            <Link href="/admin/settings" className="btn btn--sm">
              Edit Event Settings →
            </Link>
          </div>
        </div>

        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Live Payment Readiness Gate</h2>
            <span
              className={`status-badge ${
                data.livePaymentReadiness.ready ? "status-badge--confirmed" : "status-badge--cancelled"
              }`}
            >
              {data.livePaymentReadiness.ready ? "Live Ready" : "Sandbox Only"}
            </span>
          </div>
          {data.livePaymentReadiness.ready ? (
            <p className="muted">Live INR payment configuration is complete.</p>
          ) : (
            <ul className="form-stack" style={{ paddingLeft: 18 }}>
              {data.livePaymentReadiness.missing.map((m) => (
                <li key={m} className="muted">{m}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
