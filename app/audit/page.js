"use client";
import { isAdmin as isAdminRule } from "@/lib/rules";
import Link from "next/link";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { api } from "@/components/api";
import { fmtStamp } from "@/lib/format";

const ACTIONS = {
  view: "Viewed", create: "Created", update: "Updated", status: "Status change",
  login: "Logged in", logout: "Logged out", login_failed: "Failed login",
};

export default function Audit() {
  const [page, setPage] = useState(1);
  const [patient, setPatient] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api(`audit?page=${page}&patient=${encodeURIComponent(patient)}`).then(setData).catch((e) => setError(e.message)); }, [page, patient]);
  return (
    <Shell allow={isAdminRule}>
      <div className="page-head">
        <div>
          <h1>Access log</h1>
          <div className="muted">Every login, and every time someone viewed or changed a patient record. This log can&apos;t be edited.</div>
        </div>
      </div>
      <div className="card">
        {error && <ul className="errorlist"><li>{error}</li></ul>}
        <form className="actions" style={{ marginBottom: ".75rem" }}
          onSubmit={(e) => { e.preventDefault(); setPage(1); setPatient(new FormData(e.target).get("patient").trim()); }}>
          <input name="patient" type="search" placeholder="Filter by patient ID, e.g. P000012" style={{ maxWidth: 260 }} />
          <button className="btn">Filter</button>
        </form>
        <table>
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Patient</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>
            {data?.rows.map((r) => (
              <tr key={r.id}><td>{fmtStamp(r.timestamp)}</td><td>{r.username || "–"}</td><td>{ACTIONS[r.action] || r.action}</td><td>{r.patient_code ? <Link href={`/patients/${r.patient_id}`}>{r.patient_code}</Link> : "–"}</td><td>{r.description}</td><td className="muted">{r.ip_address}</td></tr>
            ))}
            {data && !data.rows.length && <tr><td colSpan={6} className="empty">Nothing logged yet.</td></tr>}
          </tbody>
        </table>
        {data && (
          <div className="pager">
            {data.page > 1 && <button className="btn sm" onClick={() => setPage(page - 1)}>← Newer</button>}
            <span className="muted small">Page {data.page} of {data.pages}</span>
            {data.more && <button className="btn sm" onClick={() => setPage(page + 1)}>Older →</button>}
          </div>
        )}
      </div>
    </Shell>
  );
}
