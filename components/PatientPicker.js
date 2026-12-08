"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "./api";

export const label = (p) => `${p.first_name} ${p.last_name} · ${p.patient_code} · ${p.phone}`;

export default function PatientPicker({ patient, onPick, placeholder = "Type name, phone or patient ID…" }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);
  useEffect(() => {
    if (q.trim().length < 2) return setResults(null);
    const timer = setTimeout(() => api(`patients?q=${encodeURIComponent(q.trim())}`).then((d) => setResults(d.patients.slice(0, 10))), 200);
    return () => clearTimeout(timer);
  }, [q]);
  if (patient)
    return <div className="picked"><span>{label(patient)}</span><button type="button" className="btn sm" onClick={() => onPick(null)}>Change</button></div>;
  return (
    <div className="picker">
      <input type="search" aria-label="Find patient" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      {results && (
        <div className="picker-results">
          {results.map((p) => <button type="button" key={p.id} onClick={() => onPick(p)}>{label(p)}</button>)}
          {!results.length && <div className="empty" style={{ padding: ".55rem .75rem" }}>No match.</div>}
        </div>
      )}
      <div className="help">Not registered yet? <Link href="/patients/new">Register a new patient</Link> first.</div>
    </div>
  );
}

