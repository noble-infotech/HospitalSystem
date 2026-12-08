"use client";
import Link from "next/link";
import { useState } from "react";
import Shell from "@/components/Shell";
import StatusButtons from "@/components/StatusButtons";
import { useApi, useQueryString } from "@/components/useApi";
import { Loading } from "@/components/ui";
import { addDays, fmtDay, fmtTime } from "@/lib/format";
import { STATUS } from "@/lib/rules";

function List({ initial }) {
  const [filter, setFilter] = useState(initial);
  const { data, error, reload } = useApi(`appointments?${new URLSearchParams(filter)}`);
  if (!data) return <Loading error={error} />;
  const set = (change) => setFilter({ date: data.day, doctor: data.doctor, ...change });
  return (
    <>
      <div className="page-head">
        <div><h1>Appointments</h1><div className="muted">{fmtDay(data.day, { weekday: "long" })}</div></div>
        <div className="actions">
          <Link className="btn" href="/appointments/new?mode=walkin">+ Walk-in</Link>
          <Link className="btn primary" href="/appointments/new">+ Book appointment</Link>
        </div>
      </div>
      <div className="card">
        <div className="actions" style={{ marginBottom: ".75rem" }}>
          <button className="btn sm" onClick={() => set({ date: addDays(data.day, -1) })}>← Previous</button>
          <input type="date" value={data.day} onChange={(e) => e.target.value && set({ date: e.target.value })} style={{ width: 180 }} />
          <button className="btn sm" onClick={() => set({ date: addDays(data.day, 1) })}>Next →</button>
          <select value={data.doctor} onChange={(e) => set({ doctor: e.target.value })} style={{ width: 220 }}>
            <option value={0}>All doctors</option>
            {data.doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <table>
          <thead><tr><th>Token</th><th>Time</th><th>Patient</th><th>Doctor</th><th>Reason</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data.appointments.map((a) => (
              <tr key={a.id}>
                <td><span className="token">#{a.token}</span></td>
                <td>{a.time ? fmtTime(a.time) : <span className="muted">Walk-in</span>}</td>
                <td><Link href={`/patients/${a.patient_id}`}>{a.patient_name}</Link><div className="muted small">{a.phone}</div></td>
                <td>{a.doctor_name}</td>
                <td>{a.reason || "–"}{a.notes && <div className="muted small">{a.notes}</div>}</td>
                <td><span className={`badge ${a.status}`}>{STATUS[a.status]}</span></td>
                <td className="num"><StatusButtons a={a} onDone={reload} /></td>
              </tr>
            ))}
            {!data.appointments.length && <tr><td colSpan={7} className="empty">No appointments on this day.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function Appointments() {
  const query = useQueryString();
  return <Shell>{query && <List initial={query.date ? { date: query.date } : {}} />}</Shell>;
}
