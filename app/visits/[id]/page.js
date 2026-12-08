"use client";
import { canSeeClinical as canSeeClinicalRule } from "@/lib/rules";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import Alerts, { alertLabels } from "@/components/Alerts";
import Odontogram from "@/components/Odontogram";
import Shell, { useUser } from "@/components/Shell";
import Treatments from "@/components/Treatments";
import { api, flash } from "@/components/api";
import { TOBACCO } from "@/lib/patientFields";
import { useApi } from "@/components/useApi";
import { Field, Loading, Message } from "@/components/ui";
import { age, fmtDay } from "@/lib/format";
import { canMarkDone, inr, STATUS } from "@/lib/rules";

const VITALS = [["bp_systolic", "BP systolic"], ["bp_diastolic", "BP diastolic"], ["pulse", "Pulse (bpm)"],
  ["blood_sugar", "Blood sugar (mg/dL)"], ["weight_kg", "Weight (kg)"]];
const FIELDS = [...VITALS.map(([k]) => k), "complaints", "extraoral_findings", "intraoral_findings", "oral_hygiene",
  "investigations", "diagnosis", "prescription", "advice", "follow_up_date"];
const NEW_ITEM = { procedure_id: "", teeth: "", price: "", notes: "", done_today: false };

function Visit({ data, reload }) {
  const user = useUser();
  const router = useRouter();
  const { appointment: appt, patient: p } = data;
  const { data: prices } = useApi("procedures");
  const [record, setRecord] = useState(() => Object.fromEntries(FIELDS.map((k) => [k, String(data.record?.[k] ?? "")])));
  const [chart, setChart] = useState(data.chart);
  const [item, setItem] = useState(NEW_ITEM);
  const [result, setResult] = useState({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(Boolean(data.record));

  async function save(extra = {}) {
    setBusy(true);
    try {
      // As in the original app, any save also adds a procedure that is chosen but not yet added.
      const add = item.procedure_id ? item : undefined;
      await api(`visits/${appt.id}`, { method: "PUT", body: { record: { ...record, dental_chart: chart }, add, ...extra } });
      if (add) setItem(NEW_ITEM);
      if (extra.finish) {
        flash(`Visit for ${p.first_name} ${p.last_name} completed. Reception can now bill it.`);
        return router.push("/");
      }
      setSaved(true);
      setResult({ ok: "Saved." });
      reload();
    } catch (e) {
      setResult({ error: e.message });
      window.scrollTo(0, 0);
    }
    setBusy(false);
  }
  const set = (name) => (e) => setRecord({ ...record, [name]: e.target.value });
  const area = (name, label, rows = 2, placeholder = "", help = "") =>
    <Field help={help} label={label} className={name === "complaints" ? "full" : ""}><textarea rows={rows} placeholder={placeholder} value={record[name]} onChange={set(name)} /></Field>;
  const chosen = prices?.procedures.find((x) => String(x.id) === item.procedure_id);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{p.first_name} {p.last_name} <span className="token">#{appt.token}</span></h1>
          <div className="muted">{p.patient_code} · {age(p) ?? "?"} yrs · {appt.doctor_name} · {fmtDay(appt.date)}</div>
          {appt.reason && <div>Reason: {appt.reason}</div>}
        </div>
        <div className="actions">
          <span className={`badge ${appt.status}`}>{STATUS[appt.status]}</span>
          <Link className="btn" href={`/patients/${p.id}`}>Full record</Link>
          {saved && <Link className="btn" href={`/visits/${appt.id}/prescription`} target="_blank">Print prescription</Link>}
        </div>
      </div>
      <Alerts p={p} />
      <Message {...result} />
      <div className="grid visit-grid">
        <form className="card" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <fieldset><legend>Vitals</legend>
            <div className="grid grid-5">
              {VITALS.map(([name, label]) => <Field key={name} label={label}><input type="number" step={name === "weight_kg" ? "0.1" : "1"} min="0" value={record[name]} onChange={set(name)} /></Field>)}
            </div>
          </fieldset>
          <fieldset><legend>Examination</legend>
            <div className="form-grid">
              {area("complaints", "Chief complaint", 2, "e.g. Pain in lower left back tooth for 3 days")}
              {area("extraoral_findings", "Extra-oral findings", 2, "", "Face, swelling, lymph nodes, TMJ, mouth opening")}
              {area("intraoral_findings", "Intra-oral findings", 2, "", "Gums, soft tissues, occlusion, calculus, stains")}
              <Field label="Oral hygiene"><select value={record.oral_hygiene} onChange={set("oral_hygiene")}>
                <option value="">Not recorded</option><option value="good">Good</option><option value="fair">Fair</option><option value="poor">Poor</option></select></Field>
              {area("investigations", "X-rays & investigations", 2, "", "e.g. IOPA 36: periapical radiolucency; OPG")}
            </div>
          </fieldset>
          <fieldset><legend>Dental chart</legend>
            <Odontogram chart={chart} onChange={setChart}
              onUse={(t) => setItem((i) => ({ ...i, teeth: [...new Set([...i.teeth.split(/[\s,]+/).filter(Boolean), t])].join(", ") }))} />
          </fieldset>
          <fieldset>{area("diagnosis", "Diagnosis", 2, "e.g. 36 irreversible pulpitis")}</fieldset>
          <fieldset><legend>Treatment plan</legend>
            <Treatments items={data.treatments} show="plan" actions={(t) => (
              <>
                {canMarkDone(user) && <button type="button" className="btn sm primary" disabled={busy} onClick={() => save({ done_id: t.id })}>Done today</button>}{" "}
                <button type="button" className="btn sm danger" disabled={busy} onClick={() => window.confirm("Remove this procedure from the plan?") && save({ cancel_id: t.id })}>Remove</button>
              </>
            )} />
            <div className="add-treatment">
              <div className="field grow"><select value={item.procedure_id} onChange={(e) => setItem({ ...item, procedure_id: e.target.value, price: "" })}>
                <option value="">Choose a procedure…</option>
                {prices?.procedures.filter((x) => x.is_active).map((x) => <option key={x.id} value={x.id}>{x.name} ({inr(x.default_price)})</option>)}
              </select></div>
              <div className="field" style={{ width: "7rem" }}><input placeholder="Tooth, e.g. 36" value={item.teeth} onChange={(e) => setItem({ ...item, teeth: e.target.value })} /></div>
              <div className="field" style={{ width: "7.5rem" }}><input type="number" min="0" step="0.01" placeholder={chosen ? chosen.default_price : "Fee"} value={item.price} onChange={(e) => setItem({ ...item, price: e.target.value })} /></div>
              <div className="field grow"><input placeholder="e.g. 1st sitting of 3" value={item.notes} onChange={(e) => setItem({ ...item, notes: e.target.value })} /></div>
              {canMarkDone(user) && <label className="small"><input type="checkbox" checked={item.done_today} onChange={(e) => setItem({ ...item, done_today: e.target.checked })} /> Done today</label>}
              <button type="button" className="btn" disabled={busy || !item.procedure_id} onClick={() => save()}>+ Add procedure</button>
            </div>
            <div className="muted small">Teeth: FDI numbers (e.g. 36, or 11, 21). Leave empty for whole-mouth work like scaling. Saving also saves your notes above.</div>
          </fieldset>
          <fieldset><legend>Treatment undergone</legend>
            <Treatments items={data.treatments} show="done" />
          </fieldset>
          <fieldset><legend>Prescription &amp; advice</legend>
            {area("prescription", "Prescription (one medicine per line)", 4, "Amoxicillin 500mg — 1-1-1 — 5 days")}
            {area("advice", "Advice", 2, "e.g. Don't eat for 1 hour. Avoid chewing on the left side.")}
            <div style={{ maxWidth: 240 }}><Field label="Follow-up date"><input type="date" value={record.follow_up_date} onChange={set("follow_up_date")} /></Field></div>
          </fieldset>
          <div className="form-actions">
            <button className="btn" disabled={busy}>Save notes</button>
            {user.role === "doctor" && appt.status === "in_consultation" &&
              <button type="button" className="btn primary" disabled={busy} onClick={() => save({ finish: true })}>Save &amp; finish visit</button>}
          </div>
        </form>
        <div>
          <div className="card">
            <h2>Medical background</h2>
            <p>{alertLabels(p).join(", ") || "No conditions ticked."}</p>
            {[["Medicines", p.current_medications], ["Tobacco", p.tobacco_use && TOBACCO.find(([v]) => v === p.tobacco_use)?.[1]],
              ["Other", p.medical_history], ["Past dental", p.dental_history]]
              .filter(([, v]) => v).map(([k, v]) => <p key={k}><span className="muted">{k}:</span> {v}</p>)}
          </div>
          <div className="card">
            <h2>Previous visits</h2>
            {data.past.map((c) => (
              <div key={c.id} style={{ padding: ".5rem 0", borderBottom: "1px solid var(--line)" }}>
                <strong>{fmtDay(c.date)}</strong> <span className="muted small">{c.doctor_name}</span>
                {c.complaints && <div className="small">{c.complaints.slice(0, 120)}</div>}
                {c.diagnosis && <div>{c.diagnosis}</div>}
                {c.done.map((t) => <div key={t.id} className="small">✓ {t.name}{t.teeth && ` — tooth ${t.teeth}`}</div>)}
              </div>
            ))}
            {!data.past.length && <p className="empty">First visit.</p>}
          </div>
        </div>
      </div>
    </>
  );
}

function Load() {
  const { id } = useParams();
  const { data, error, reload } = useApi(`visits/${id}`);
  // Reloading after a save keeps what is typed in the form and refreshes the treatment plan.
  return data ? <Visit data={data} reload={reload} /> : <Loading error={error} />;
}

export default function VisitPage() {
  return <Shell allow={canSeeClinicalRule}><Load /></Shell>;
}
