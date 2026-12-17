"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import { formatInrFromPaise } from "@/lib/public-config";

interface AdminReg {
  id: string;
  registrationCode: string;
  teamName: string;
  isSolo: boolean;
  participationMode: string;
  status: string;
  feeSnapshotPaise: number | null;
  members: Array<{ name: string; email: string; role: string }>;
  latestPayment: { status: string; amountPaise: number } | null;
}

export default function AdminRegistrationsPage() {
  const [rows, setRows] = useState<AdminReg[]>([]);
  const [status, setStatus] = useState("all");
  const [mode, setMode] = useState("all");
  const [query, setQuery] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ status, mode, q: query });
      const data = await apiFetch<{ registrations: AdminReg[] }>(`/api/admin/registrations?${qs.toString()}`);
      setRows(data.registrations);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load registrations.");
    }
  }, [status, mode, query]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const updateStatus = async (id: string, nextStatus: string) => {
    const reason = window.prompt(`Reason for changing status to '${nextStatus}' (recorded in audit log):`);
    if (!reason || reason.trim().length < 3) return;
    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/api/admin/registrations/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus, reason }),
      });
      setMsg("Registration status updated.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Update failed.");
    }
  };

  return (
    <div className="form-stack">
      <div className="panel">
        <div className="panel__head">
          <h1 className="panel__title">Participant &amp; Team Registrations</h1>
          <a
            href={`/api/admin/registrations/export?status=${encodeURIComponent(status)}&mode=${encodeURIComponent(mode)}`}
            className="btn btn--sm"
          >
            Export Audited CSV
          </a>
        </div>

        <div className="app-grid app-grid--3" style={{ marginBottom: 16 }}>
          <input
            className="input"
            placeholder="Search team, code, email..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            {["draft", "submitted", "awaiting_payment", "confirmed", "waitlisted", "cancelled"].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="all">All modes</option>
            <option value="in_person">In person</option>
            <option value="remote">Remote</option>
          </select>
        </div>

        {msg && <div className="alert alert--success" style={{ marginBottom: 12 }}>{msg}</div>}
        {err && <div className="alert alert--error" style={{ marginBottom: 12 }}>{err}</div>}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Team</th>
                <th>Members</th>
                <th>Mode</th>
                <th>Status</th>
                <th>Payment</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><code>{r.registrationCode}</code></td>
                  <td>{r.teamName}</td>
                  <td>
                    {r.members.map((m) => (
                      <div key={m.email} style={{ fontSize: 12 }}>
                        {m.name} ({m.email})
                      </div>
                    ))}
                  </td>
                  <td>{r.participationMode}</td>
                  <td><span className={`status-badge status-badge--${r.status}`}>{r.status}</span></td>
                  <td>
                    {r.latestPayment
                      ? `${r.latestPayment.status} (${formatInrFromPaise(r.latestPayment.amountPaise)})`
                      : r.feeSnapshotPaise === 0
                        ? "Free"
                        : "—"}
                  </td>
                  <td>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {r.status !== "confirmed" && (
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => updateStatus(r.id, "confirmed")}
                        >
                          Confirm
                        </button>
                      )}
                      {r.status !== "cancelled" && (
                        <button
                          type="button"
                          className="btn btn--danger btn--sm"
                          onClick={() => updateStatus(r.id, "cancelled")}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">No matching registrations.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
