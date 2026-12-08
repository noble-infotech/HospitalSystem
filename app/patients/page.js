"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { api } from "@/components/api";
import { age, fmtDate } from "@/lib/format";

export default function Patients() {
  const [search, setSearch] = useState({ q: "", page: 1 });
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    api(`patients?q=${encodeURIComponent(search.q)}&page=${search.page}`)
      .then((d) => current && setData(d))
      .catch((e) => current && setError(e.message));
    return () => { current = false; };
  }, [search]);

  return (
    <Shell>
      <div className="page-head"><h1>Patients</h1><Link className="btn primary" href="/patients/new">+ New patient</Link></div>
      <div className="card">
        {error && <ul className="errorlist"><li>{error}</li></ul>}
        <form className="actions" style={{ marginBottom: ".75rem" }}
          onSubmit={(e) => { e.preventDefault(); setSearch({ q: new FormData(e.target).get("q").trim(), page: 1 }); }}>
          <input type="search" name="q" placeholder="Search by name, phone or patient ID" style={{ maxWidth: 420 }} autoFocus />
          <button className="btn" type="submit">Search</button>
          {search.q && <button type="reset" className="btn sm" onClick={() => setSearch({ q: "", page: 1 })}>Clear</button>}
        </form>
        <table>
          <thead><tr><th>ID</th><th>Name</th><th>Age / Sex</th><th>Phone</th><th>Registered</th><th></th></tr></thead>
          <tbody>
            {data?.patients.map((p) => (
              <tr key={p.id}>
                <td className="muted">{p.patient_code}</td>
                <td><Link href={`/patients/${p.id}`}><strong>{p.first_name} {p.last_name}</strong></Link></td>
                <td>{age(p) ?? "–"} / {p.gender}</td>
                <td>{p.phone}</td>
                <td className="muted">{fmtDate(p.created_at)}</td>
                <td className="num"><Link className="btn sm" href={`/appointments/new?patient=${p.id}`}>Book</Link></td>
              </tr>
            ))}
            {data && !data.patients.length && <tr><td colSpan={6} className="empty">
              {search.q ? <>No patient matches “{search.q}”. <Link href="/patients/new">Register a new patient</Link>.</> : "No patients registered yet."}
            </td></tr>}
          </tbody>
        </table>
        {data?.pages > 1 && (
          <div className="pager">
            {data.page > 1 && <button className="btn sm" onClick={() => setSearch({ ...search, page: data.page - 1 })}>← Prev</button>}
            <span className="muted small">Page {data.page} of {data.pages}</span>
            {data.page < data.pages && <button className="btn sm" onClick={() => setSearch({ ...search, page: data.page + 1 })}>Next →</button>}
          </div>
        )}
      </div>
    </Shell>
  );
}
