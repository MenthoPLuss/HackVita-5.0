"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";

interface TeamItem {
  teamId: string;
  name: string;
  isSolo: boolean;
  leaderUserId: string;
  myRole: "leader" | "member";
  members: Array<{
    userId: string;
    name: string;
    email: string;
    emailVerifiedAt: string | null;
    role: "leader" | "member";
  }>;
  invitations: Array<{
    id: string;
    invitedEmail: string;
    status: string;
    expiresAt: string;
  }>;
}

interface PendingInvite {
  id: string;
  teamName: string;
  inviterName: string;
  expiresAt: string;
}

export default function TeamPage() {
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<PendingInvite[]>([]);
  const [teamName, setTeamName] = useState("");
  const [isSolo, setIsSolo] = useState(false);
  const [inviteEmails, setInviteEmails] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ teams: TeamItem[]; pendingInvitations: PendingInvite[] }>("/api/teams");
      setTeams(data.teams);
      setPendingInvitations(data.pendingInvitations);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load teams.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const createTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch("/api/teams", {
        method: "POST",
        body: JSON.stringify({ name: teamName, isSolo }),
      });
      setTeamName("");
      setMsg("Team created.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create team.");
    }
  };

  const sendInvite = async (teamId: string) => {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/teams/${teamId}/invitations`, {
        method: "POST",
        body: JSON.stringify({ email: inviteEmails[teamId] || "" }),
      });
      setInviteEmails((prev) => ({ ...prev, [teamId]: "" }));
      setMsg("Invitation queued.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not send invite.");
    }
  };

  const respondInvite = async (id: string, decision: "accept" | "decline") => {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/teams/invitations/${id}/respond`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      setMsg(`Invitation ${decision}ed.`);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not respond to invitation.");
    }
  };

  const revokeInvite = async (teamId: string, invitationId: string) => {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/teams/${teamId}/invitations/${invitationId}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not revoke invite.");
    }
  };

  const removeMember = async (teamId: string, userId: string) => {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/teams/${teamId}/members/${userId}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not remove member.");
    }
  };

  if (loading) return <div className="panel">Loading teams...</div>;

  return (
    <div className="form-stack">
      {msg && <div className="alert alert--success">{msg}</div>}
      {err && <div className="alert alert--error">{err}</div>}

      {pendingInvitations.length > 0 && (
        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Incoming Team Invitations</h2>
          </div>
          <div className="form-stack">
            {pendingInvitations.map((inv) => (
              <div key={inv.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                <div>
                  <strong>{inv.teamName}</strong> · Invited by {inv.inviterName}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn btn--sm" onClick={() => respondInvite(inv.id, "accept")}>
                    Accept
                  </button>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => respondInvite(inv.id, "decline")}>
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel__head">
          <h1 className="panel__title">Create a Solo Entry or Squad</h1>
        </div>
        <form onSubmit={createTeam} className="form-stack">
          <div className="app-grid app-grid--2">
            <label className="field">
              <span className="field__label">Team / Entry Name</span>
              <input
                className="input"
                required
                minLength={2}
                maxLength={64}
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="e.g. Null Pointers"
              />
            </label>
            <div className="field" style={{ justifyContent: "flex-end" }}>
              <label className="check-row">
                <input type="checkbox" checked={isSolo} onChange={(e) => setIsSolo(e.target.checked)} />
                <span>Registering solo (1 member)</span>
              </label>
            </div>
          </div>
          <div>
            <button type="submit" className="btn">Create Team</button>
          </div>
        </form>
      </div>

      {teams.map((t) => (
        <div key={t.teamId} className="panel">
          <div className="panel__head">
            <div>
              <h2 className="panel__title">{t.name}</h2>
              <span className="field__hint">
                {t.isSolo ? "Solo entry" : "Squad (1–4 members)"} · Your role: {t.myRole}
              </span>
            </div>
            <span className="status-badge">{t.members.length} member(s)</span>
          </div>

          <div className="table-wrap" style={{ marginBottom: 16 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Verified</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {t.members.map((m) => (
                  <tr key={m.userId}>
                    <td>{m.name}</td>
                    <td>{m.email}</td>
                    <td>{m.role}</td>
                    <td>{m.emailVerifiedAt ? "Yes" : "Pending"}</td>
                    <td>
                      {t.myRole === "leader" && m.role !== "leader" && (
                        <button
                          type="button"
                          className="btn btn--danger btn--sm"
                          onClick={() => removeMember(t.teamId, m.userId)}
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {t.myRole === "leader" && !t.isSolo && (
            <div className="form-stack">
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <input
                  className="input"
                  style={{ maxWidth: 320 }}
                  type="email"
                  placeholder="teammate@example.org"
                  value={inviteEmails[t.teamId] || ""}
                  onChange={(e) => setInviteEmails((prev) => ({ ...prev, [t.teamId]: e.target.value }))}
                />
                <button type="button" className="btn btn--sm" onClick={() => sendInvite(t.teamId)}>
                  Send Invitation
                </button>
              </div>
              {t.invitations.length > 0 && (
                <div className="field__hint">
                  Invitations:{" "}
                  {t.invitations.map((inv) => (
                    <span key={inv.id} style={{ marginRight: 12 }}>
                      {inv.invitedEmail} ({inv.status})
                      {inv.status === "pending" && (
                        <button
                          type="button"
                          className="ulink"
                          style={{ marginLeft: 6 }}
                          onClick={() => revokeInvite(t.teamId, inv.id)}
                        >
                          revoke
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
