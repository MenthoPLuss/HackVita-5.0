"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";

interface EditionItem {
  id: string;
  version: string;
  year: string;
}

interface WinnerRow {
  id: string;
  editionId: string;
  award: string;
  teamName: string;
  institutionsJson: string[];
  projectName: string;
  projectSummary: string;
  membersJson: string[];
  photosJson: Array<{ src: string; alt: string; caption?: string }>;
  linksJson: Array<{ label: string; href: string }>;
}

export default function AdminWinnersPage() {
  const [editions, setEditions] = useState<EditionItem[]>([]);
  const [winners, setWinners] = useState<WinnerRow[]>([]);
  const [editionId, setEditionId] = useState("4-0");
  const [award, setAward] = useState("");
  const [teamName, setTeamName] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectSummary, setProjectSummary] = useState("");
  const [institutionsText, setInstitutionsText] = useState("");
  const [membersText, setMembersText] = useState("");
  const [photosText, setPhotosText] = useState("");
  const [linksText, setLinksText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ editions: EditionItem[]; winners: WinnerRow[] }>("/api/admin/winners");
      setEditions(data.editions);
      setWinners(data.winners);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load winners.");
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const addWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const photos = photosText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [src, alt] = line.split("|").map((s) => s.trim());
          return { src, alt: alt || `${teamName} project photo` };
        });
      const links = linksText
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [label, href] = line.split("|").map((s) => s.trim());
          return { label: label || "Link", href };
        });

      await apiFetch("/api/admin/winners", {
        method: "POST",
        body: JSON.stringify({
          editionId,
          award,
          teamName,
          projectName,
          projectSummary,
          institutions: institutionsText.split(",").map((s) => s.trim()).filter(Boolean),
          members: membersText.split(",").map((s) => s.trim()).filter(Boolean),
          photos,
          links,
        }),
      });
      setAward("");
      setTeamName("");
      setProjectName("");
      setProjectSummary("");
      setInstitutionsText("");
      setMembersText("");
      setPhotosText("");
      setLinksText("");
      setMsg("Winner record added.");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not add winner.");
    }
  };

  const deleteWinner = async (id: string) => {
    await apiFetch(`/api/admin/winners/${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="form-stack">
      {msg && <div className="alert alert--success">{msg}</div>}
      {err && <div className="alert alert--error">{err}</div>}

      <div className="panel">
        <div className="panel__head">
          <h1 className="panel__title">Add Confirmed Historical Winner Record</h1>
        </div>
        <form onSubmit={addWinner} className="form-stack">
          <div className="app-grid app-grid--3">
            <label className="field">
              <span className="field__label">Edition</span>
              <select className="select" value={editionId} onChange={(e) => setEditionId(e.target.value)}>
                {editions.map((ed) => (
                  <option key={ed.id} value={ed.id}>
                    HackVita {ed.version} ({ed.year})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field__label">Award / Rank</span>
              <input className="input" required value={award} onChange={(e) => setAward(e.target.value)} />
            </label>
            <label className="field">
              <span className="field__label">Team Name</span>
              <input className="input" required value={teamName} onChange={(e) => setTeamName(e.target.value)} />
            </label>
          </div>
          <label className="field">
            <span className="field__label">Project Name</span>
            <input className="input" required value={projectName} onChange={(e) => setProjectName(e.target.value)} />
          </label>
          <label className="field">
            <span className="field__label">Project Summary</span>
            <textarea
              className="textarea"
              required
              value={projectSummary}
              onChange={(e) => setProjectSummary(e.target.value)}
            />
          </label>
          <div className="app-grid app-grid--2">
            <label className="field">
              <span className="field__label">Institutions (comma-separated)</span>
              <input
                className="input"
                value={institutionsText}
                onChange={(e) => setInstitutionsText(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field__label">Members (comma-separated)</span>
              <input className="input" value={membersText} onChange={(e) => setMembersText(e.target.value)} />
            </label>
          </div>
          <div className="app-grid app-grid--2">
            <label className="field">
              <span className="field__label">Photos (one per line: /winners/file.webp | alt text)</span>
              <textarea className="textarea" value={photosText} onChange={(e) => setPhotosText(e.target.value)} />
            </label>
            <label className="field">
              <span className="field__label">Links (one per line: Repository | https://...)</span>
              <textarea className="textarea" value={linksText} onChange={(e) => setLinksText(e.target.value)} />
            </label>
          </div>
          <div>
            <button type="submit" className="btn btn--sm">Save Winner Record</button>
          </div>
        </form>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Published Winner Records</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Edition</th>
                <th>Award</th>
                <th>Team</th>
                <th>Project</th>
                <th>Photos</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {winners.map((w) => (
                <tr key={w.id}>
                  <td>{w.editionId}</td>
                  <td>{w.award}</td>
                  <td>{w.teamName}</td>
                  <td>{w.projectName}</td>
                  <td>{w.photosJson.length}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      onClick={() => deleteWinner(w.id)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {winners.length === 0 && (
                <tr><td colSpan={6} className="muted">No winner records published yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
