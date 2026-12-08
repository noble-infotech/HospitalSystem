"use client";
import { useParams } from "next/navigation";
import Letterhead from "@/components/Letterhead";
import PrintPage from "@/components/PrintPage";
import { useApi } from "@/components/useApi";
import { Loading } from "@/components/ui";
import { age, fmtDay } from "@/lib/format";
import { GENDERS } from "@/lib/patientFields";

const describe = (t) => (t.teeth ? `${t.name} — tooth ${t.teeth}` : t.name);

export default function Prescription() {
  const { id } = useParams();
  const { data, error } = useApi(`visits/${id}/prescription`);
  if (!data) return <Loading error={error} />;
  const { clinic, appointment: a, record: r, patient: p, doctor: d, done, planned } = data;
  const lines = r.prescription.split("\n").filter((l) => l.trim());
  const vitals = [r.bp_systolic && `BP ${r.bp_systolic}/${r.bp_diastolic ?? "–"}`, r.pulse && `Pulse ${r.pulse}`, r.blood_sugar && `RBS ${r.blood_sugar} mg/dL`].filter(Boolean);
  const facts = [["Vitals", vitals.join(" · ")],
    ["Allergies", p.allergies], ["Complaint", r.complaints], ["Diagnosis", r.diagnosis], ["Treatment done", done.map(describe).join("; ")]];
  return (
    <PrintPage>
      <Letterhead clinic={clinic} sign={
        <>
          <div className="lh-doctor">{a.doctor_name} <span>{d.qualification}</span></div>
          <div><em>{d.specialization}</em></div>
          {d.registration_number && <div><em>REG NO : {d.registration_number}</em></div>}
        </>
      }>
      <div className="lh-patient">
        <div><span>Patient Name :</span> {p.first_name} {p.last_name} <small>({p.patient_code})</small></div>
        <div><span>Date :</span> {fmtDay(a.date)}</div>
      </div>
      <div className="lh-patient"><div><span>Age / Sex :</span> {age(p) ?? "–"} / {GENDERS.find(([v]) => v === p.gender)?.[1]}</div></div>
      <dl className="facts">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <div className="sym">℞</div>
      <ol>{lines.map((l, i) => <li key={i}>{l}</li>)}{!lines.length && <li className="muted">No medicines prescribed.</li>}</ol>
      {r.advice && <><h3>Advice</h3><p style={{ whiteSpace: "pre-line" }}>{r.advice}</p></>}
      {planned.length > 0 && <><h3>Next in your treatment plan</h3><ul>{planned.map((t) => <li key={t.id}>{describe(t)}</li>)}</ul></>}
      {r.follow_up_date && <p><strong>Next appointment:</strong> {fmtDay(r.follow_up_date, { weekday: "long" })}</p>}
      </Letterhead>
    </PrintPage>
  );
}
