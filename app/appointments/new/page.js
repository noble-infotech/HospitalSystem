"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import PatientPicker from "@/components/PatientPicker";
import Shell from "@/components/Shell";
import { api, flash } from "@/components/api";
import { useApi, useQueryString } from "@/components/useApi";
import { Field, Message } from "@/components/ui";
import { fmtDay, fmtTime, todayIST } from "@/lib/format";
import { VISIT_REASONS } from "@/lib/rules";

function Form({ query }) {
  const router = useRouter();
  const walkIn = query.mode === "walkin";
  const { data: doctors } = useApi("doctors");
  const [patient, setPatient] = useState(null);
  const [form, setForm] = useState({ doctor_id: query.doctor || "", date: todayIST(), time: "", reason: "", notes: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const slots = useApi(!walkIn && form.doctor_id && form.date ? `slots?doctor=${form.doctor_id}&date=${form.date}` : null);
  useEffect(() => {
    if (query.patient) api(`patients/${query.patient}`).then((d) => setPatient(d.patient)).catch((e) => setError(e.message));
  }, [query.patient]);
  const set = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value, ...(name !== "time" && name !== "reason" && name !== "notes" && { time: "" }) }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const made = await api("appointments", { method: "POST", body: { ...form, patient_id: patient?.id, kind: walkIn ? "walk_in" : "booked" } });
      const name = `${patient.first_name} ${patient.last_name}`.trim();
      flash(walkIn ? `${name} added to ${made.doctor}'s queue — token #${made.token}.`
        : `Booked ${name} with ${made.doctor} on ${fmtDay(made.date)} at ${fmtTime(form.time)} (token #${made.token}).`);
      router.push(walkIn ? "/" : `/appointments?date=${made.date}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
      slots.reload();
    }
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{walkIn ? "Add a walk-in patient" : "Book an appointment"}</h1>
          <div className="muted">{walkIn ? "The patient goes straight into today's waiting queue with the next token number." : "Pick the patient, doctor, date and a free slot."}</div>
        </div>
      </div>
      <form className="card" style={{ maxWidth: 760 }} onSubmit={submit}>
        <Message error={error} />
        <div className="field" style={{ marginBottom: "1rem" }}><label>Patient</label><PatientPicker patient={patient} onPick={setPatient} /></div>
        <div className="form-grid">
          <Field label="Doctor">
            <select value={form.doctor_id} onChange={set("doctor_id")} required>
              <option value="">Choose a doctor</option>
              {doctors?.doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
          {!walkIn && <Field label="Date"><input type="date" value={form.date} min={todayIST()} onChange={set("date")} required /></Field>}
          {!walkIn && (
            <Field label="Time slot" className="full" help={slots.data ? slots.data.message || `${slots.data.slots.length} free slots` : ""}>
              <select value={form.time} onChange={set("time")} required>
                <option value="">{form.doctor_id ? "Choose a time" : "Pick doctor and date first"}</option>
                {form.doctor_id && slots.data?.slots.map((t) => <option key={t} value={t}>{fmtTime(t)}</option>)}
              </select>
            </Field>
          )}
          <Field label="Reason for visit" className="full">
            <input value={form.reason} onChange={set("reason")} list="reasons" maxLength={255} autoComplete="off" />
          </Field>
          <datalist id="reasons">{VISIT_REASONS.map((r) => <option key={r} value={r} />)}</datalist>
          {!walkIn && <Field label="Front-desk notes" className="full"><input value={form.notes} onChange={set("notes")} maxLength={255} /></Field>}
        </div>
        <div className="form-actions">
          <button className="btn primary" disabled={busy || !patient}>{walkIn ? "Add to queue" : "Book appointment"}</button>
          <Link className="btn" href="/">Cancel</Link>
        </div>
      </form>
    </>
  );
}

export default function NewAppointment() {
  const query = useQueryString();
  return <Shell>{query && <Form query={query} />}</Shell>;
}
