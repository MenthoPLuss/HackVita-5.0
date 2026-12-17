"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";

interface AuditRow {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  actorEmail: string | null;
  metadataJson: Record<string, unknown>;
  createdAt: string;
}

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [filter, setFilter] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ logs: AuditRow[] }>("/api/admin/audit")
      .then((d) => setLogs(d.logs))
      .catch((e) => setErr(e instanceof Error ? e.message : "Failed to load audit logs."));
  }, []);

  const filtered = logs.filter((l) => {
    if (!filter.trim()) return true;
    const q = filter.toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      (l.actorEmail || "").toLowerCase().includes(q) ||
      l.targetType.toLowerCase().includes(q)
    );
  });

  return (
    <div className="panel">
      <div className="panel__head">
        <h1 className="panel__title">Admin Audit Log</h1>
        <input
          className="input"
          style={{ maxWidth: 280 }}
          placeholder="Filter by action or actor..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      {err && <div className="alert alert--error" style={{ marginBottom: 14 }}>{err}</div>}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Actor</th>
              <th>Action</th>
              <th>Target</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((l) => (
              <tr key={l.id}>
                <td>{new Date(l.createdAt).toLocaleString()}</td>
                <td>{l.actorEmail || "System / CLI"}</td>
                <td><code>{l.action}</code></td>
                <td>{l.targetType} {l.targetId ? `(${l.targetId})` : ""}</td>
                <td><code style={{ fontSize: 11 }}>{JSON.stringify(l.metadataJson)}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
