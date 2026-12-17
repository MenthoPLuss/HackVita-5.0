"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";

interface SettingsPayload {
  statusLabel: string;
  expectedTiming: string;
  exactDatesDisplay: string | null;
  eventStartAt: string | null;
  eventEndAt: string | null;
  registrationOpen: boolean;
  registrationOpenAt: string | null;
  registrationCloseAt: string | null;
  allowRegistrationEdits: boolean;
  editDeadlineAt: string | null;
  maxRegistrations: number | null;
  waitlistEnabled: boolean;
  minTeamSize: number;
  maxTeamSize: number;
  soloAllowed: boolean;
  inPersonEnabled: boolean;
  remoteEnabled: boolean;
  venue: string | null;
  reportingTime: string | null;
  onCampusArrangements: string | null;
  remotePlatform: string | null;
  submissionProcess: string | null;
  remoteJudging: string | null;
  eligibility: string | null;
  rulesMarkdown: string | null;
  prizesMarkdown: string | null;
  rulebookUrl: string | null;
  feeRequired: boolean;
  feeAmountPaise: number | null;
  feeBasis: "per_team" | "per_participant";
  livePaymentsApproved: boolean;
  merchantAccountConfirmed: boolean;
  privacyPolicyMarkdown: string | null;
  termsMarkdown: string | null;
  refundPolicyMarkdown: string | null;
  siteUrl: string | null;
  contactsJson: Array<{ name: string; role: string; phoneDisplay: string | null; phoneE164: string | null }>;
  socialsJson: Array<{ id: string; label: string; href: string | null }>;
}

const toLocalInput = (iso: string | null) => (iso ? iso.slice(0, 16) : "");

export default function AdminSettingsPage() {
  const [form, setForm] = useState<SettingsPayload | null>(null);
  const [regGate, setRegGate] = useState<{ ready: boolean; missing: string[] } | null>(null);
  const [payGate, setPayGate] = useState<{ ready: boolean; missing: string[] } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<{
      settings: SettingsPayload;
      registrationReadiness: { ready: boolean; missing: string[] };
      livePaymentReadiness: { ready: boolean; missing: string[] };
    }>("/api/admin/settings")
      .then((d) => {
        setForm(d.settings);
        setRegGate(d.registrationReadiness);
        setPayGate(d.livePaymentReadiness);
      })
      .catch((e) => setErr(e instanceof Error ? e.message : "Failed to load settings."));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await apiFetch<{
        settings: SettingsPayload;
        registrationReadiness: { ready: boolean; missing: string[] };
        livePaymentReadiness: { ready: boolean; missing: string[] };
      }>("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({
          ...form,
          eventStartAt: form.eventStartAt ? new Date(form.eventStartAt).toISOString() : null,
          eventEndAt: form.eventEndAt ? new Date(form.eventEndAt).toISOString() : null,
          registrationOpenAt: form.registrationOpenAt ? new Date(form.registrationOpenAt).toISOString() : null,
          registrationCloseAt: form.registrationCloseAt ? new Date(form.registrationCloseAt).toISOString() : null,
          editDeadlineAt: form.editDeadlineAt ? new Date(form.editDeadlineAt).toISOString() : null,
        }),
      });
      setForm(res.settings);
      setRegGate(res.registrationReadiness);
      setPayGate(res.livePaymentReadiness);
      setMsg("Settings saved.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  if (!form) return <div className="panel">{err || "Loading settings..."}</div>;

  return (
    <form onSubmit={save} className="form-stack">
      {msg && <div className="alert alert--success">{msg}</div>}
      {err && <div className="alert alert--error">{err}</div>}

      <div className="panel">
        <div className="panel__head">
          <h1 className="panel__title">Schedule, Capacity &amp; Team Rules</h1>
        </div>
        <div className="app-grid app-grid--2">
          <label className="field">
            <span className="field__label">Status Label</span>
            <input
              className="input"
              value={form.statusLabel}
              onChange={(e) => setForm({ ...form, statusLabel: e.target.value })}
            />
          </label>
          <label className="field">
            <span className="field__label">Expected Timing</span>
            <input
              className="input"
              value={form.expectedTiming}
              onChange={(e) => setForm({ ...form, expectedTiming: e.target.value })}
            />
          </label>
          <label className="field">
            <span className="field__label">Exact Dates Display (nullable)</span>
            <input
              className="input"
              value={form.exactDatesDisplay ?? ""}
              onChange={(e) => setForm({ ...form, exactDatesDisplay: e.target.value || null })}
              placeholder="Leave empty until confirmed"
            />
          </label>
          <label className="field">
            <span className="field__label">Canonical Site URL</span>
            <input
              className="input"
              type="url"
              value={form.siteUrl ?? ""}
              onChange={(e) => setForm({ ...form, siteUrl: e.target.value || null })}
              placeholder="https://hackvita.example.org"
            />
          </label>
          <label className="field">
            <span className="field__label">Event Start (UTC/Local)</span>
            <input
              className="input"
              type="datetime-local"
              value={toLocalInput(form.eventStartAt)}
              onChange={(e) => setForm({ ...form, eventStartAt: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Event End</span>
            <input
              className="input"
              type="datetime-local"
              value={toLocalInput(form.eventEndAt)}
              onChange={(e) => setForm({ ...form, eventEndAt: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Registration Open At</span>
            <input
              className="input"
              type="datetime-local"
              value={toLocalInput(form.registrationOpenAt)}
              onChange={(e) => setForm({ ...form, registrationOpenAt: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Registration Close At</span>
            <input
              className="input"
              type="datetime-local"
              value={toLocalInput(form.registrationCloseAt)}
              onChange={(e) => setForm({ ...form, registrationCloseAt: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Max Registrations (blank = unlimited)</span>
            <input
              className="input"
              type="number"
              min={1}
              value={form.maxRegistrations ?? ""}
              onChange={(e) =>
                setForm({ ...form, maxRegistrations: e.target.value ? Number(e.target.value) : null })
              }
            />
          </label>
          <label className="field">
            <span className="field__label">Registration Edit Deadline</span>
            <input
              className="input"
              type="datetime-local"
              value={toLocalInput(form.editDeadlineAt)}
              onChange={(e) => setForm({ ...form, editDeadlineAt: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Min Team Size</span>
            <input
              className="input"
              type="number"
              min={1}
              max={10}
              value={form.minTeamSize}
              onChange={(e) => setForm({ ...form, minTeamSize: Number(e.target.value) })}
            />
          </label>
          <label className="field">
            <span className="field__label">Max Team Size</span>
            <input
              className="input"
              type="number"
              min={1}
              max={10}
              value={form.maxTeamSize}
              onChange={(e) => setForm({ ...form, maxTeamSize: Number(e.target.value) })}
            />
          </label>
        </div>
        <div className="form-stack" style={{ marginTop: 16 }}>
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.soloAllowed}
              onChange={(e) => setForm({ ...form, soloAllowed: e.target.checked })}
            />
            <span>Allow solo participation</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.inPersonEnabled}
              onChange={(e) => setForm({ ...form, inPersonEnabled: e.target.checked })}
            />
            <span>Enable in-person participation</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.remoteEnabled}
              onChange={(e) => setForm({ ...form, remoteEnabled: e.target.checked })}
            />
            <span>Enable remote participation</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.waitlistEnabled}
              onChange={(e) => setForm({ ...form, waitlistEnabled: e.target.checked })}
            />
            <span>Enable waitlist when capacity is full</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.allowRegistrationEdits}
              onChange={(e) => setForm({ ...form, allowRegistrationEdits: e.target.checked })}
            />
            <span>Allow participants to edit submitted details until edit deadline</span>
          </label>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Venue, Remote Logistics, Rules &amp; Eligibility</h2>
        </div>
        <div className="app-grid app-grid--2">
          <label className="field">
            <span className="field__label">In-Person Venue (JEC)</span>
            <input
              className="input"
              value={form.venue ?? ""}
              onChange={(e) => setForm({ ...form, venue: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Reporting Time</span>
            <input
              className="input"
              value={form.reportingTime ?? ""}
              onChange={(e) => setForm({ ...form, reportingTime: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">On-Campus Arrangements</span>
            <input
              className="input"
              value={form.onCampusArrangements ?? ""}
              onChange={(e) => setForm({ ...form, onCampusArrangements: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Remote Platform</span>
            <input
              className="input"
              value={form.remotePlatform ?? ""}
              onChange={(e) => setForm({ ...form, remotePlatform: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Submission Process</span>
            <input
              className="input"
              value={form.submissionProcess ?? ""}
              onChange={(e) => setForm({ ...form, submissionProcess: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Remote Judging</span>
            <input
              className="input"
              value={form.remoteJudging ?? ""}
              onChange={(e) => setForm({ ...form, remoteJudging: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Eligibility</span>
            <input
              className="input"
              value={form.eligibility ?? ""}
              onChange={(e) => setForm({ ...form, eligibility: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Official Rulebook URL</span>
            <input
              className="input"
              type="url"
              value={form.rulebookUrl ?? ""}
              onChange={(e) => setForm({ ...form, rulebookUrl: e.target.value || null })}
            />
          </label>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Fees, Policies &amp; Readiness Gates</h2>
        </div>
        <div className="app-grid app-grid--2" style={{ marginBottom: 16 }}>
          <label className="field">
            <span className="field__label">Fee Amount in Paise (INR, e.g. 20000 = ₹200)</span>
            <input
              className="input"
              type="number"
              min={0}
              value={form.feeAmountPaise ?? ""}
              onChange={(e) =>
                setForm({ ...form, feeAmountPaise: e.target.value ? Number(e.target.value) : null })
              }
            />
          </label>
          <label className="field">
            <span className="field__label">Fee Basis</span>
            <select
              className="select"
              value={form.feeBasis}
              onChange={(e) => setForm({ ...form, feeBasis: e.target.value as "per_team" | "per_participant" })}
            >
              <option value="per_team">Per team</option>
              <option value="per_participant">Per participant</option>
            </select>
          </label>
        </div>

        <div className="form-stack" style={{ marginBottom: 16 }}>
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.feeRequired}
              onChange={(e) => setForm({ ...form, feeRequired: e.target.checked })}
            />
            <span>Require registration fee (INR). When unchecked, confirmed registrations are free.</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.merchantAccountConfirmed}
              onChange={(e) => setForm({ ...form, merchantAccountConfirmed: e.target.checked })}
            />
            <span>Organizer merchant account verified for HackVita 5.0</span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.livePaymentsApproved}
              onChange={(e) => setForm({ ...form, livePaymentsApproved: e.target.checked })}
            />
            <span>
              Approve live payments (blocked unless live Razorpay env + fee + refund policy pass: {payGate?.ready ? "READY" : "NOT READY"})
            </span>
          </label>
          <label className="check-row">
            <input
              type="checkbox"
              checked={form.registrationOpen}
              onChange={(e) => setForm({ ...form, registrationOpen: e.target.checked })}
            />
            <span>
              Open registration publicly (readiness check: {regGate?.ready ? "READY" : `Missing: ${regGate?.missing.join(", ")}`})
            </span>
          </label>
        </div>

        <div className="form-stack">
          <label className="field">
            <span className="field__label">Privacy Policy (Organizer-approved text)</span>
            <textarea
              className="textarea"
              value={form.privacyPolicyMarkdown ?? ""}
              onChange={(e) => setForm({ ...form, privacyPolicyMarkdown: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Terms &amp; Conditions (Organizer-approved text)</span>
            <textarea
              className="textarea"
              value={form.termsMarkdown ?? ""}
              onChange={(e) => setForm({ ...form, termsMarkdown: e.target.value || null })}
            />
          </label>
          <label className="field">
            <span className="field__label">Refund &amp; Cancellation Policy (Organizer-approved text)</span>
            <textarea
              className="textarea"
              value={form.refundPolicyMarkdown ?? ""}
              onChange={(e) => setForm({ ...form, refundPolicyMarkdown: e.target.value || null })}
            />
          </label>
        </div>
      </div>

      <div className="panel">
        <div className="panel__head">
          <h2 className="panel__title">Contacts &amp; Official Social Channels</h2>
        </div>
        <div className="form-stack">
          {form.contactsJson.map((c, idx) => (
            <div key={c.name} className="app-grid app-grid--3">
              <label className="field">
                <span className="field__label">Contact Name</span>
                <input
                  className="input"
                  value={c.name}
                  onChange={(e) => {
                    const next = [...form.contactsJson];
                    next[idx] = { ...c, name: e.target.value };
                    setForm({ ...form, contactsJson: next });
                  }}
                />
              </label>
              <label className="field">
                <span className="field__label">Display Phone (null if pending)</span>
                <input
                  className="input"
                  value={c.phoneDisplay ?? ""}
                  onChange={(e) => {
                    const next = [...form.contactsJson];
                    next[idx] = { ...c, phoneDisplay: e.target.value || null };
                    setForm({ ...form, contactsJson: next });
                  }}
                />
              </label>
              <label className="field">
                <span className="field__label">E.164 Phone (+91...)</span>
                <input
                  className="input"
                  value={c.phoneE164 ?? ""}
                  onChange={(e) => {
                    const next = [...form.contactsJson];
                    next[idx] = { ...c, phoneE164: e.target.value || null };
                    setForm({ ...form, contactsJson: next });
                  }}
                />
              </label>
            </div>
          ))}

          {form.socialsJson.map((s, idx) => (
            <label key={s.id} className="field">
              <span className="field__label">{s.label} Official URL</span>
              <input
                className="input"
                type="url"
                value={s.href ?? ""}
                onChange={(e) => {
                  const next = [...form.socialsJson];
                  next[idx] = { ...s, href: e.target.value || null };
                  setForm({ ...form, socialsJson: next });
                }}
              />
            </label>
          ))}
        </div>
      </div>

      <div>
        <button type="submit" className="btn" disabled={saving}>
          {saving ? "Saving Settings..." : "Save Event Settings"}
        </button>
      </div>
    </form>
  );
}
