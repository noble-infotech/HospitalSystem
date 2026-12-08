"use client";
import { isAdmin as isAdminRule } from "@/lib/rules";
import Link from "next/link";
import Shell from "@/components/Shell";
import { useApi } from "@/components/useApi";
import { Loading } from "@/components/ui";

const ROLES = { admin: "Admin / Owner", doctor: "Doctor", receptionist: "Receptionist", nurse: "Nurse / Assistant" };

function List() {
  const { data, error } = useApi("staff");
  if (!data) return <Loading error={error} />;
  return (
    <>
      <div className="page-head">
        <div><h1>Doctors &amp; staff</h1><div className="muted">Everyone who logs in. Doctors also get working hours and leave days.</div></div>
        <Link className="btn primary" href="/staff/new">+ Add staff member</Link>
      </div>
      <div className="card">
        <table>
          <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Details</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data.staff.map((s) => (
              <tr key={s.id}>
                <td><strong>{`${s.first_name} ${s.last_name}`.trim() || s.username}</strong>{s.phone && <div className="muted small">{s.phone}</div>}</td>
                <td className="muted">{s.username}</td>
                <td>{ROLES[s.role]}</td>
                <td className="small">{s.role === "doctor" && s.specialization ? `${s.specialization} · ₹${Math.round(s.consultation_fee)} · ${s.slot_minutes}-min slots` : "–"}</td>
                <td>{s.is_active ? <span className="badge completed">Active</span> : <span className="badge cancelled">Disabled</span>}</td>
                <td className="num"><Link className="btn sm" href={`/staff/${s.id}`}>Edit</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function Staff() {
  return <Shell allow={isAdminRule}><List /></Shell>;
}
