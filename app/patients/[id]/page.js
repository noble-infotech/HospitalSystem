"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import Alerts, { alertLabels } from "@/components/Alerts";
import BillTable from "@/components/BillTable";
import Odontogram from "@/components/Odontogram";
import Shell, { useUser } from "@/components/Shell";
import StatusButtons from "@/components/StatusButtons";
import Treatments from "@/components/Treatments";
import { useApi } from "@/components/useApi";
import { Loading } from "@/components/ui";
import { GENDERS, TOBACCO } from "@/lib/patientFields";
import { age, fmtDate, fmtDay, fmtTime } from "@/lib/format";
import { inr, isOwnDoctor, paise, rupees, STATUS } from "@/lib/rules";

function Facts({ rows }) {
  return (
    <dl className="facts">
      {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}

function Detail({ data, reload }) {
  const user = useUser();
  const p = data.patient;
  const { clinical } = data;
  const alerts = alertLabels(p);
  const years = age(p);
  const label = (list, v) => list.find(([k]) => k === v)?.[1];
  const due = data.invoices.reduce((sum, i) => sum + paise(i.balance), 0);
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{p.first_name} {p.last_name}</h1>
          <div className="muted">{[p.patient_code, years == null ? "age unknown" : `${years} yrs`, label(GENDERS, p.gender), p.blood_group].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="actions">
          <Link className="btn" href={`/patients/${p.id}/edit`}>Edit details</Link>
          <Link className="btn" href={`/billing/new?patient=${p.id}`}>+ New bill</Link>
          <Link className="btn" href={`/appointments/new?mode=walkin&patient=${p.id}`}>+ Walk-in</Link>
          <Link className="btn primary" href={`/appointments/new?patient=${p.id}`}>+ Book appointment</Link>
        </div>
      </div>
      <Alerts p={p} />
      <div className="grid grid-2">
        <div className="card">
          <h2>Contact</h2>
          <Facts rows={[["Phone", p.phone], ["Email", p.email], ["Address", p.address],
            ["Emergency", `${p.emergency_contact_name} ${p.emergency_contact_phone}`.trim()],
            ["ABHA", p.abha_number], ["Referred by", p.referred_by], ["Registered", fmtDate(p.created_at)]]} />
        </div>
        <div className="card">
          <h2>Medical &amp; dental history</h2>
          <Facts rows={[["Conditions", alerts.join(", ") || "None ticked"], ["Medicines", p.current_medications],
            ["Other", p.medical_history], ["Tobacco", p.tobacco_use && label(TOBACCO, p.tobacco_use)],
            ["Past dental", p.dental_history || "Nothing recorded."]]} />
        </div>
      </div>
      {clinical && (
        <>
          <div className="card"><h2>Dental chart <span className="muted small">· as of last visit</span></h2><Odontogram chart={clinical.chart} /></div>
          <div className="card"><h2>Treatment plan</h2><Treatments items={clinical.treatments} show="plan" /></div>
          <div className="card"><h2>Treatment undergone</h2><Treatments items={clinical.treatments} show="done" /></div>
        </>
      )}
      <div className="card">
        <div className="actions" style={{ justifyContent: "space-between" }}>
          <h2>Bills</h2>
          <span>
            {due > 0 && <span className="badge unpaid">Due {inr(rupees(due))}</span>}{" "}
            {data.unbilledCount > 0 && <Link className="btn sm primary" href={`/billing/new?patient=${p.id}`}>Bill {data.unbilledCount} unbilled procedure(s)</Link>}
          </span>
        </div>
        <BillTable bills={data.invoices} />
      </div>
      <div className="card">
        <h2>Appointments</h2>
        <table>
          <thead><tr><th>Date</th><th>Time</th><th>Doctor</th><th>Reason</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {data.appointments.map((a) => (
              <tr key={a.id}>
                <td>{fmtDay(a.date)}</td>
                <td>{a.time ? fmtTime(a.time) : <span className="muted">Walk-in</span>}</td>
                <td>{a.doctor_name}</td><td>{a.reason || "–"}</td>
                <td><span className={`badge ${a.status}`}>{STATUS[a.status]}</span></td>
                <td className="num"><StatusButtons a={a} onDone={reload} /></td>
              </tr>
            ))}
            {!data.appointments.length && <tr><td colSpan={6} className="empty">No appointments yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {clinical && (
        <div className="card">
          <h2>Visit history</h2>
          {clinical.visits.map((c) => (
            <div key={c.id} style={{ padding: ".75rem 0", borderBottom: "1px solid var(--line)" }}>
              <div className="actions" style={{ justifyContent: "space-between" }}>
                <strong>{fmtDay(c.date)} · {c.doctor_name}</strong>
                {(user.role !== "doctor" || isOwnDoctor(user, c.doctor_id)) && <Link className="btn sm" href={`/visits/${c.appointment_id}`}>Open</Link>}
              </div>
              {c.diagnosis && <div><span className="muted">Diagnosis:</span> {c.diagnosis}</div>}
              {c.complaints && <div className="muted small">{c.complaints.slice(0, 160)}</div>}
            </div>
          ))}
          {!clinical.visits.length && <p className="empty">No consultations recorded yet.</p>}
        </div>
      )}
    </>
  );
}

function Load() {
  const { id } = useParams();
  const { data, error, reload } = useApi(`patients/${id}`);
  return data ? <Detail data={data} reload={reload} /> : <Loading error={error} />;
}

export default function PatientPage() {
  return <Shell><Load /></Shell>;
}
