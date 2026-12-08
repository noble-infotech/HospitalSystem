"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ALERTS, BLOOD_GROUPS, GENDERS, TEXT_FIELDS, TOBACCO } from "@/lib/patientFields";
import { fmtDateTime, todayIST } from "@/lib/format";
import { api, flash } from "./api";
import { Star } from "./ui";

const EMPTY = {
  ...Object.fromEntries(Object.keys(TEXT_FIELDS).map((k) => [k, ""])),
  ...Object.fromEntries(ALERTS.map(([k]) => [k, false])),
  gender: "", blood_group: "", tobacco_use: "", age_years: "", consent_given: false,
};

function initial(patient) {
  if (!patient) return EMPTY;
  return Object.fromEntries(Object.entries(EMPTY).map(([k, blank]) =>
    [k, typeof blank === "boolean" ? Boolean(patient[k]) : String(patient[k] ?? "")]));
}

export default function PatientForm({ patient }) {
  const router = useRouter();
  const [values, setValues] = useState(() => initial(patient));
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (name) => (e) =>
    setValues((v) => ({ ...v, [name]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const error = (name) => errors[name] && <ul className="errorlist"><li>{errors[name]}</li></ul>;

  function input(name, { label = TEXT_FIELDS[name]?.[0], area, options, help, ...props } = {}) {
    const common = { id: name, value: values[name], onChange: set(name), ...props };
    return (
      <div className="field">
        <label htmlFor={name}>{label}{["first_name", "gender", "phone", "age_years"].includes(name) && <Star />}</label>
        {options ? <select {...common}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          : area ? <textarea rows={2} {...common} /> : <input {...common} />}
        {help && <div className="help">{help}</div>}
        {error(name)}
      </div>
    );
  }
  const check = (name, label) => (
    <div className="field" key={name}>
      <label><input type="checkbox" checked={values[name]} onChange={set(name)} /> {label}</label>
      {error(name)}
    </div>
  );

  async function submit(e) {
    e.preventDefault();
    const next = e.nativeEvent.submitter?.value;
    setBusy(true);
    setMessage("");
    try {
      const saved = await api(patient ? `patients/${patient.id}` : "patients", { method: patient ? "PUT" : "POST", body: values });
      flash(patient ? "Patient details saved." : `Registered ${values.first_name} ${values.last_name} as ${saved.patient_code}.`);
      if (next === "book") router.push(`/appointments/new?patient=${saved.id}`);
      else if (next === "walkin") router.push(`/appointments/new?mode=walkin&patient=${saved.id}`);
      else router.push(`/patients/${saved.id}`);
    } catch (err) {
      setErrors(err.fields || {});
      setMessage(err.message);
      setBusy(false);
      window.scrollTo(0, 0);
    }
  }

  return (
    <form className="card" onSubmit={submit} noValidate>
      {message && <ul className="errorlist"><li>{message}</li></ul>}
      <fieldset>
        <legend>Basic details</legend>
        <div className="form-grid">
          {input("first_name")}
          {input("last_name")}
          {input("gender", { label: "Gender", options: [["", "---------"], ...GENDERS] })}
          {input("phone", { type: "tel" })}
          {input("age_years", { label: "Age", type: "number", min: 0, max: 130 })}
          {input("email", { type: "email" })}
          {input("blood_group", { label: "Blood group", options: BLOOD_GROUPS })}
          {input("address", { area: true })}
          {input("referred_by")}
        </div>
      </fieldset>
      <fieldset>
        <legend>Medical history <span className="muted small">· important before injections, extractions and surgery</span></legend>
        <div className="check-grid">{ALERTS.map(([name, label]) => check(name, label))}</div>
        <div className="form-grid" style={{ marginTop: "1rem" }}>
          {input("allergies", { area: true, help: "Drug allergies (e.g. penicillin, local anaesthetic, latex) or food allergies" })}
          {input("current_medications", { area: true, help: "Medicines the patient takes regularly" })}
          {input("medical_history", { area: true, help: "Other conditions, past surgeries, hospital admissions" })}
          {input("tobacco_use", { label: "Tobacco use", options: TOBACCO })}
        </div>
      </fieldset>
      <fieldset>
        <legend>Dental history</legend>
        {input("dental_history", { area: true, help: "Previous fillings, root canals, extractions, braces or dentures, and when they last saw a dentist" })}
      </fieldset>
      <fieldset>
        <legend>Emergency contact &amp; IDs</legend>
        <div className="form-grid">
          {input("emergency_contact_name")}
          {input("emergency_contact_phone", { type: "tel" })}
          {input("abha_number")}
        </div>
      </fieldset>
      <fieldset className="card" style={{ background: "var(--brand-soft)" }}>
        {check("consent_given", "Patient consented to storing their data")}
        <div className="muted small">Required. Explain to the patient how their data will be used before ticking.</div>
        {patient?.consent_at && <div className="muted small">Consent recorded on {fmtDateTime(patient.consent_at)}</div>}
      </fieldset>
      <div className="form-actions">
        {patient ? (
          <>
            <button className="btn primary" type="submit" disabled={busy}>Save changes</button>
            <Link className="btn" href={`/patients/${patient.id}`}>Cancel</Link>
          </>
        ) : (
          <>
            <button className="btn primary" type="submit" value="book" disabled={busy}>Save &amp; book appointment</button>
            <button className="btn" type="submit" value="walkin" disabled={busy}>Save &amp; add as walk-in</button>
            <button className="btn" type="submit" value="" disabled={busy}>Save only</button>
          </>
        )}
      </div>
    </form>
  );
}
