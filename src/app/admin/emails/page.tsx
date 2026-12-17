"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";

interface EmailTpl {
  key: string;
  name: string;
  category: "transactional" | "promotional";
  subjectTemplate: string;
  htmlTemplate: string;
  textTemplate: string;
}

interface CampaignRow {
  id: string;
  title: string;
  templateKey: string;
  category: "transactional" | "promotional";
  status: string;
  recipientCount: number;
}

interface JobRow {
  id: string;
  templateKey: string;
  category: string;
  recipientEmail: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
}

export default function AdminEmailsPage() {
  const [templates, setTemplates] = useState<EmailTpl[]>([]);
  const [selectedKey, setSelectedKey] = useState("registration_confirmed");
  const [subjectTemplate, setSubjectTemplate] = useState("");
  const [htmlTemplate, setHtmlTemplate] = useState("");
  const [textTemplate, setTextTemplate] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");
  const [testEmail, setTestEmail] = useState("");

  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [campTitle, setCampTitle] = useState("");
  const [campCategory, setCampCategory] = useState<"transactional" | "promotional">("transactional");
  const [campBody, setCampBody] = useState("");
  const [campStatusFilter, setCampStatusFilter] = useState("all");

  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadTemplatePreview = useCallback(async (key: string) => {
    const res = await apiFetch<{
      template: EmailTpl | null;
      preview: { html: string; subject: string };
    }>(`/api/admin/email/templates/${encodeURIComponent(key)}`);
    if (res.template) {
      setSubjectTemplate(res.template.subjectTemplate);
      setHtmlTemplate(res.template.htmlTemplate);
      setTextTemplate(res.template.textTemplate);
    }
    setPreviewHtml(res.preview.html);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [tRes, cRes, jRes] = await Promise.all([
        apiFetch<{ templates: EmailTpl[] }>("/api/admin/email/templates"),
        apiFetch<{ campaigns: CampaignRow[] }>("/api/admin/email/campaigns"),
        apiFetch<{ jobs: JobRow[] }>("/api/admin/email/jobs"),
      ]);
      setTemplates(tRes.templates);
      setCampaigns(cRes.campaigns);
      setJobs(jRes.jobs);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load email console.");
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadAll]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadTemplatePreview(selectedKey);
    }, 0);
    return () => window.clearTimeout(id);
  }, [selectedKey, loadTemplatePreview]);

  const saveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{ preview: { html: string } }>(
        `/api/admin/email/templates/${encodeURIComponent(selectedKey)}`,
        {
          method: "PUT",
          body: JSON.stringify({ subjectTemplate, htmlTemplate, textTemplate }),
        },
      );
      setPreviewHtml(res.preview.html);
      setMsg("Template saved.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to save template.");
    }
  };

  const sendTest = async () => {
    setMsg(null);
    setErr(null);
    try {
      await apiFetch(`/api/admin/email/templates/${encodeURIComponent(selectedKey)}/test`, {
        method: "POST",
        body: JSON.stringify({ to: testEmail }),
      });
      setMsg(`Test email queued/processed for ${testEmail}.`);
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Test send failed.");
    }
  };

  const createCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch("/api/admin/email/campaigns", {
        method: "POST",
        body: JSON.stringify({
          title: campTitle,
          templateKey: campCategory === "promotional" ? "event_reminder" : "event_update",
          category: campCategory,
          bodyOverride: campBody,
          segmentFilterJson:
            campStatusFilter === "all" ? {} : { registrationStatuses: [campStatusFilter] },
        }),
      });
      setCampTitle("");
      setCampBody("");
      setMsg("Campaign draft created.");
      await loadAll();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create campaign.");
    }
  };

  const approveCampaign = async (id: string) => {
    await apiFetch(`/api/admin/email/campaigns/${id}/approve`, { method: "POST" });
    await loadAll();
  };

  const sendCampaign = async (id: string) => {
    const res = await apiFetch<{ dispatched: { recipientCount: number } }>(
      `/api/admin/email/campaigns/${id}/send`,
      { method: "POST" },
    );
    setMsg(`Campaign queued to ${res.dispatched.recipientCount} eligible recipient(s).`);
    await loadAll();
  };

  const processQueue = async () => {
    const res = await apiFetch<{ processed: number; sent: number; retried: number; failed: number }>(
      "/api/admin/email/jobs/process",
      { method: "POST" },
    );
    setMsg(`Queue processed: ${res.sent} sent, ${res.retried} retried, ${res.failed} failed.`);
    await loadAll();
  };

  return (
    <div className="form-stack">
      {msg && <div className="alert alert--success">{msg}</div>}
      {err && <div className="alert alert--error">{err}</div>}

      <div className="app-grid app-grid--2">
        <form onSubmit={saveTemplate} className="panel form-stack">
          <div className="panel__head">
            <h1 className="panel__title">Email Template Editor</h1>
          </div>
          <label className="field">
            <span className="field__label">Template</span>
            <select className="select" value={selectedKey} onChange={(e) => setSelectedKey(e.target.value)}>
              {templates.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.name} ({t.category})
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Subject</span>
            <input
              className="input"
              value={subjectTemplate}
              onChange={(e) => setSubjectTemplate(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">HTML Template</span>
            <textarea
              className="textarea"
              value={htmlTemplate}
              onChange={(e) => setHtmlTemplate(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field__label">Plain Text Template</span>
            <textarea
              className="textarea"
              value={textTemplate}
              onChange={(e) => setTextTemplate(e.target.value)}
            />
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button type="submit" className="btn btn--sm">Save Template</button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, paddingTop: 10, borderTop: "1px solid var(--ink-700)" }}>
            <input
              className="input"
              style={{ maxWidth: 260 }}
              type="email"
              placeholder="test-recipient@example.org"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
            />
            <button type="button" className="btn btn--ghost btn--sm" onClick={sendTest}>
              Send Test
            </button>
          </div>
        </form>

        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Rendered Preview</h2>
          </div>
          <iframe
            title="Email template preview"
            sandbox=""
            srcDoc={previewHtml}
            style={{ width: "100%", height: 460, border: "1px solid var(--ink-700)", borderRadius: 10, background: "#050006" }}
          />
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Segmented Campaigns (Draft → Approve → Dispatch)</h2>
        </div>
        <form onSubmit={createCampaign} className="form-stack" style={{ marginBottom: 20 }}>
          <div className="app-grid app-grid--3">
            <input
              className="input"
              required
              placeholder="Campaign headline"
              value={campTitle}
              onChange={(e) => setCampTitle(e.target.value)}
            />
            <select
              className="select"
              value={campCategory}
              onChange={(e) => setCampCategory(e.target.value as "transactional" | "promotional")}
            >
              <option value="transactional">Operational / Schedule Update</option>
              <option value="promotional">Promotional / Reminder (Opt-in only)</option>
            </select>
            <select
              className="select"
              value={campStatusFilter}
              onChange={(e) => setCampStatusFilter(e.target.value)}
            >
              <option value="all">All participants</option>
              <option value="confirmed">Confirmed registrations</option>
              <option value="awaiting_payment">Awaiting payment</option>
              <option value="waitlisted">Waitlisted</option>
            </select>
          </div>
          <textarea
            className="textarea"
            required
            placeholder="Campaign message body..."
            value={campBody}
            onChange={(e) => setCampBody(e.target.value)}
          />
          <div>
            <button type="submit" className="btn btn--sm">Save Campaign Draft</button>
          </div>
        </form>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Category</th>
                <th>Status</th>
                <th>Recipients</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.id}>
                  <td>{c.title}</td>
                  <td>{c.category}</td>
                  <td><span className="status-badge">{c.status}</span></td>
                  <td>{c.recipientCount}</td>
                  <td>
                    <div style={{ display: "flex", gap: 8 }}>
                      {c.status === "draft" && (
                        <button type="button" className="btn btn--ghost btn--sm" onClick={() => approveCampaign(c.id)}>
                          Approve
                        </button>
                      )}
                      {c.status === "approved" && (
                        <button type="button" className="btn btn--sm" onClick={() => sendCampaign(c.id)}>
                          Dispatch Now
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Durable Email Delivery Queue</h2>
          <button type="button" className="btn btn--sm" onClick={processQueue}>
            Process Due Jobs
          </button>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Recipient</th>
                <th>Template</th>
                <th>Category</th>
                <th>Status</th>
                <th>Attempts</th>
                <th>Last Error</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td>{j.recipientEmail}</td>
                  <td><code>{j.templateKey}</code></td>
                  <td>{j.category}</td>
                  <td><span className={`status-badge status-badge--${j.status}`}>{j.status}</span></td>
                  <td>{j.attempts} / {j.maxAttempts}</td>
                  <td className="muted">{j.lastError || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
