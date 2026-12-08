"use client";
import Link from "next/link";
import Shell, { useUser } from "@/components/Shell";
import StatusButtons from "@/components/StatusButtons";
import { useApi } from "@/components/useApi";
import { Loading } from "@/components/ui";
import { fmtClock, fmtDay, fmtTime } from "@/lib/format";
import { inr } from "@/lib/rules";

function Today() {
  const user = useUser();
  const { data, error, reload } = useApi("dashboard");
  if (!data) return <Loading error={error} />;
  const count = (s) => data.appointments.filter((a) => a.status === s).length;
  const stats = [
    [data.appointments.length - count("cancelled"), "Patients today"], [count("checked_in"), "Waiting now"],
    [count("completed"), "Seen"], [data.newPatients, "New registrations"],
    ...(data.collected === null ? [] : [[inr(data.collected), "Collected today"]]),
  ];
  const queue = (doctorId, status, empty) => {
    const list = data.appointments.filter((a) => a.doctor_id === doctorId && a.status === status);
    return (
      <ul>
        {list.map((a) => (
          <li key={a.id}>
            <span><span className="token">#{a.token}</span> <Link href={`/patients/${a.patient_id}`}>{a.patient_name}</Link>{" "}
              <span className="muted small">{a.time ? fmtTime(a.time) : "walk-in"}</span></span>
            <StatusButtons a={a} onDone={reload} />
          </li>
        ))}
        {!list.length && <li className="empty">{empty}</li>}
      </ul>
    );
  };
  return (
    <>
      <div className="page-head">
        <div><h1>Today</h1><div className="muted">{fmtDay(data.today, { weekday: "long", month: "long" })}</div></div>
        <div className="actions">
          <Link className="btn" href="/patients/new">+ New patient</Link>
          <Link className="btn" href="/appointments/new?mode=walkin">+ Walk-in</Link>
          <Link className="btn primary" href="/appointments/new">+ Book appointment</Link>
        </div>
      </div>
      <div className={`grid grid-${stats.length}`}>
        {stats.map(([n, label]) => {
          const body = <><div className="num">{n}</div><div className="label">{label}</div></>;
          return label === "Collected today"
            ? <Link className="card stat" key={label} href="/collections" style={{ color: "inherit" }}>{body}</Link>
            : <div className="card stat" key={label}>{body}</div>;
        })}
      </div>
      {data.toBill.length > 0 && (
        <div className="card">
          <h2>Ready to bill ({data.toBill.length})</h2>
          <table className="compact"><tbody>
            {data.toBill.map((a) => (
              <tr key={a.id}>
                <td><span className="token">#{a.token}</span> <Link href={`/patients/${a.patient_id}`}>{a.patient_name}</Link></td>
                <td className="muted">{a.doctor_name}</td>
                <td className="muted small">Finished {a.completed_at && fmtClock(a.completed_at)}</td>
                <td className="num"><Link className="btn sm primary" href={`/billing/new?patient=${a.patient_id}&appointment=${a.id}`}>Create bill</Link></td>
              </tr>
            ))}
          </tbody></table>
        </div>
      )}
      <div className={`grid ${data.doctors.length > 2 ? "grid-3" : data.doctors.length > 1 ? "grid-2" : ""}`}>
        {data.doctors.map((d) => (
          <div className="card queue" key={d.id}>
            <h3><span>{d.name}</span><span className="muted small">{data.appointments.filter((a) => a.doctor_id === d.id && a.status === "completed").length} seen</span></h3>
            <div className="muted small">{d.specialization}</div>
            {d.on_leave && <div className="alert-box">On leave today</div>}
            <div className="group">With doctor</div>{queue(d.id, "in_consultation", "Nobody right now")}
            <div className="group">Waiting</div>{queue(d.id, "checked_in", "Queue is empty")}
            <div className="group">Booked, not arrived</div>{queue(d.id, "scheduled", "None")}
          </div>
        ))}
        {!data.doctors.length && (
          <div className="card"><h2>No doctors set up yet</h2>
            {user.role === "admin" && <Link className="btn primary" href="/staff/new">Add a doctor</Link>}</div>
        )}
      </div>
    </>
  );
}

export default function Home() {
  return <Shell><Today /></Shell>;
}
