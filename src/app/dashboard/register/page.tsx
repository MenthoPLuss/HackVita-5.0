"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import type { PublicEventConfig } from "@/lib/public-config";

interface TeamOption {
  teamId: string;
  name: string;
  isSolo: boolean;
  myRole: "leader" | "member";
  members: Array<{ userId: string; name: string; emailVerifiedAt: string | null }>;
}

interface RegistrationItem {
  id: string;
  registrationCode: string;
  teamId: string;
  participationMode: "in_person" | "remote";
  status: string;
  projectTrack: string | null;
  ideaSummary: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  feeSnapshotPaise: number | null;
  team?: { name: string };
}

export default function RegisterPage() {
  const [config, setConfig] = useState<PublicEventConfig | null>(null);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [teamId, setTeamId] = useState("");
  const [mode, setMode] = useState<"in_person" | "remote">("in_person");
  const [projectTrack, setProjectTrack] = useState("");
  const [ideaSummary, setIdeaSummary] = useState("");
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [pub, teamData, regData] = await Promise.all([
        apiFetch<{ config: PublicEventConfig }>("/api/public/config"),
        apiFetch<{ teams: TeamOption[] }>("/api/teams"),
        apiFetch<{ registrations: RegistrationItem[] }>("/api/registrations"),
      ]);
      setConfig(pub.config);
      setTeams(teamData.teams);
      setRegistrations(regData.registrations);
      const leaderTeam = teamData.teams.find((t) => t.myRole === "leader");
      if (leaderTeam && !teamId) setTeamId(leaderTeam.teamId);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load registration workspace.");
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const createDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await apiFetch("/api/registrations", {
        method: "POST",
        body: JSON.stringify({
          teamId,
          participationMode: mode,
          projectTrack: projectTrack || undefined,
          ideaSummary: ideaSummary || undefined,
          emergencyContactName: emergencyContactName || undefined,
          emergencyContactPhone: emergencyContactPhone || undefined,
        }),
      });
      setMsg("Draft registration saved.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save draft.");
    }
  };

  const submitReg = async (regId: string) => {
    setErr(null);
    setMsg(null);
    try {
      const res = await apiFetch<{ registration: RegistrationItem }>(`/api/registrations/${regId}/submit`, {
        method: "POST",
        body: JSON.stringify({ acceptTerms, acceptPrivacy }),
      });
      setMsg(`Registration submitted! Status: ${res.registration.status}`);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not submit registration.");
    }
  };

  const cancelReg = async (regId: string) => {
    setErr(null);
    setMsg(null);
    try {
      await apiFetch(`/api/registrations/${regId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Cancelled by participant" }),
      });
      setMsg("Registration cancelled.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not cancel registration.");
    }
  };

  if (loading) return <div className="panel">Loading registration portal...</div>;

  const leaderTeams = teams.filter((t) => t.myRole === "leader");

  return (
    <div className="form-stack">
      {config && !config.registrationOpen && (
        <div className="alert alert--warn">
          <strong>Registration is not open yet.</strong> Organizers must confirm required dates, venue/remote details, eligibility, and policies before submissions open. You can still form your team and save a draft.
        </div>
      )}

      {msg && <div className="alert alert--success">{msg}</div>}
      {err && <div className="alert alert--error">{err}</div>}

      <div className="panel">
        <div className="panel__head">
          <h1 className="panel__title">Start Registration Draft</h1>
          {config?.registrationFeeDisplay && (
            <span className="status-badge">Fee: {config.registrationFeeDisplay}</span>
          )}
        </div>

        {leaderTeams.length === 0 ? (
          <p className="muted">
            Create a solo entry or team as leader first on the{" "}
            <Link href="/dashboard/team" className="ulink">
              Team page
            </Link>
            .
          </p>
        ) : (
          <form onSubmit={createDraft} className="form-stack">
            <div className="app-grid app-grid--2">
              <label className="field">
                <span className="field__label">Team</span>
                <select className="select" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
                  {leaderTeams.map((t) => (
                    <option key={t.teamId} value={t.teamId}>
                      {t.name} ({t.members.length} member{t.members.length === 1 ? "" : "s"})
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="field__label">Participation Mode</span>
                <select
                  className="select"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as "in_person" | "remote")}
                >
                  <option value="in_person" disabled={config ? !config.inPersonEnabled : false}>
                    In Person (Jorhat Engineering College)
                  </option>
                  <option value="remote" disabled={config ? !config.remoteEnabled : false}>
                    Remote
                  </option>
                </select>
              </label>
            </div>

            <label className="field">
              <span className="field__label">Focus Area / Track (optional)</span>
              <input
                className="input"
                value={projectTrack}
                onChange={(e) => setProjectTrack(e.target.value)}
                placeholder="Will follow organizer-published tracks"
              />
            </label>

            <label className="field">
              <span className="field__label">Project Idea Summary (optional)</span>
              <textarea
                className="textarea"
                value={ideaSummary}
                onChange={(e) => setIdeaSummary(e.target.value)}
                placeholder="Brief outline of what your team plans to build..."
              />
            </label>

            <div className="app-grid app-grid--2">
              <label className="field">
                <span className="field__label">Emergency Contact Name</span>
                <input
                  className="input"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field__label">Emergency Contact Phone</span>
                <input
                  className="input"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                />
              </label>
            </div>

            <div>
              <button type="submit" className="btn">
                Save Draft Registration
              </button>
            </div>
          </form>
        )}
      </div>

      {registrations.map((r) => (
        <div key={r.id} className="panel">
          <div className="panel__head">
            <div>
              <h2 className="panel__title">
                {r.registrationCode} · {r.team?.name || "Team"}
              </h2>
              <p className="field__hint">Mode: {r.participationMode}</p>
            </div>
            <span className={`status-badge status-badge--${r.status}`}>{r.status}</span>
          </div>

          {r.status === "draft" && (
            <div className="form-stack">
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => setAcceptTerms(e.target.checked)}
                />
                <span>
                  I accept the{" "}
                  <Link href="/terms" className="ulink">
                    Terms &amp; Conditions
                  </Link>
                  .
                </span>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={acceptPrivacy}
                  onChange={(e) => setAcceptPrivacy(e.target.checked)}
                />
                <span>
                  I acknowledge the{" "}
                  <Link href="/privacy" className="ulink">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <button
                  type="button"
                  className="btn"
                  disabled={!config?.registrationOpen}
                  onClick={() => submitReg(r.id)}
                >
                  Submit Registration
                </button>
                <button type="button" className="btn btn--danger btn--sm" onClick={() => cancelReg(r.id)}>
                  Cancel Draft
                </button>
              </div>
            </div>
          )}

          {r.status === "awaiting_payment" && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <Link href="/dashboard/payment" className="btn btn--sm">
                Proceed to Payment →
              </Link>
              <button type="button" className="btn btn--danger btn--sm" onClick={() => cancelReg(r.id)}>
                Cancel Registration
              </button>
            </div>
          )}

          {(r.status === "confirmed" || r.status === "waitlisted") && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <button type="button" className="btn btn--danger btn--sm" onClick={() => cancelReg(r.id)}>
                Cancel Registration
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
