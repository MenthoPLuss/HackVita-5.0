"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/client-api";

interface ProfileData {
  user: { name: string; email: string };
  profile: {
    phone: string | null;
    institution: string | null;
    city: string | null;
    state: string | null;
    graduationYear: number | null;
    tshirtSize: string | null;
    dietaryNotes: string | null;
    githubUrl: string | null;
    linkedinUrl: string | null;
  } | null;
}

export default function ProfilePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [institution, setInstitution] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [graduationYear, setGraduationYear] = useState("");
  const [tshirtSize, setTshirtSize] = useState("");
  const [dietaryNotes, setDietaryNotes] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<ProfileData>("/api/account/profile")
      .then((data) => {
        setName(data.user.name || "");
        setPhone(data.profile?.phone || "");
        setInstitution(data.profile?.institution || "");
        setCity(data.profile?.city || "");
        setStateName(data.profile?.state || "");
        setGraduationYear(data.profile?.graduationYear ? String(data.profile.graduationYear) : "");
        setTshirtSize(data.profile?.tshirtSize || "");
        setDietaryNotes(data.profile?.dietaryNotes || "");
        setGithubUrl(data.profile?.githubUrl || "");
        setLinkedinUrl(data.profile?.linkedinUrl || "");
      })
      .catch((e) => setErr(e instanceof Error ? e.message : "Failed to load profile."))
      .finally(() => setLoading(false));
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch("/api/account/profile", {
        method: "PATCH",
        body: JSON.stringify({
          name,
          phone: phone || null,
          institution: institution || null,
          city: city || null,
          state: stateName || null,
          graduationYear: graduationYear ? Number(graduationYear) : null,
          tshirtSize: tshirtSize || null,
          dietaryNotes: dietaryNotes || null,
          githubUrl: githubUrl || null,
          linkedinUrl: linkedinUrl || null,
        }),
      });
      setMsg("Profile saved.");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save profile.");
    }
  };

  const exportData = async () => {
    setErr(null);
    try {
      const data = await apiFetch<Record<string, unknown>>("/api/account/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `hackvita-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Export failed.");
    }
  };

  const deleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      await apiFetch("/api/account/delete", {
        method: "POST",
        body: JSON.stringify({ password: deletePassword }),
      });
      router.push("/");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Account deletion failed.");
    }
  };

  if (loading) return <div className="panel">Loading profile...</div>;

  return (
    <div className="app-grid app-grid--2">
      <div className="panel">
        <div className="panel__head">
          <h1 className="panel__title">Participant Profile</h1>
        </div>
        {msg && <div className="alert alert--success" style={{ marginBottom: 14 }}>{msg}</div>}
        {err && <div className="alert alert--error" style={{ marginBottom: 14 }}>{err}</div>}
        <form onSubmit={saveProfile} className="form-stack">
          <label className="field">
            <span className="field__label">Full Name</span>
            <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span className="field__label">Phone Number</span>
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 ..." />
          </label>
          <label className="field">
            <span className="field__label">Institution / Organization</span>
            <input className="input" value={institution} onChange={(e) => setInstitution(e.target.value)} />
          </label>
          <div className="app-grid app-grid--2">
            <label className="field">
              <span className="field__label">City</span>
              <input className="input" value={city} onChange={(e) => setCity(e.target.value)} />
            </label>
            <label className="field">
              <span className="field__label">State</span>
              <input className="input" value={stateName} onChange={(e) => setStateName(e.target.value)} />
            </label>
          </div>
          <div className="app-grid app-grid--2">
            <label className="field">
              <span className="field__label">Graduation Year</span>
              <input
                className="input"
                type="number"
                min={1980}
                max={2040}
                value={graduationYear}
                onChange={(e) => setGraduationYear(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field__label">T-Shirt Size (optional)</span>
              <select className="select" value={tshirtSize} onChange={(e) => setTshirtSize(e.target.value)}>
                <option value="">Not specified</option>
                {["XS", "S", "M", "L", "XL", "XXL"].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            <span className="field__label">Dietary / Accessibility Notes</span>
            <input className="input" value={dietaryNotes} onChange={(e) => setDietaryNotes(e.target.value)} />
          </label>
          <label className="field">
            <span className="field__label">GitHub URL</span>
            <input className="input" type="url" value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} />
          </label>
          <label className="field">
            <span className="field__label">LinkedIn URL</span>
            <input className="input" type="url" value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} />
          </label>
          <button type="submit" className="btn">Save Profile</button>
        </form>
      </div>

      <div className="form-stack">
        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Export Personal Data</h2>
          </div>
          <p className="muted" style={{ marginBottom: 14 }}>
            Download a JSON copy of your account, profile, team memberships, registration records, and email preferences.
          </p>
          <button type="button" className="btn btn--ghost" onClick={exportData}>
            Download My Data (JSON)
          </button>
        </div>

        <div className="panel">
          <div className="panel__head">
            <h2 className="panel__title">Delete Account</h2>
          </div>
          <p className="muted" style={{ marginBottom: 14 }}>
            Permanently anonymizes your account and deletes your profile. Cancel any active or awaiting-payment registration first.
          </p>
          <form onSubmit={deleteAccount} className="form-stack">
            <label className="field">
              <span className="field__label">Confirm Password</span>
              <input
                className="input"
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
              />
            </label>
            <button type="submit" className="btn btn--danger">
              Delete My Account
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
