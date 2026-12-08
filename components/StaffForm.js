"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, flash } from "./api";
import { Field, Message } from "./ui";
import { fmtDay } from "@/lib/format";
import { WEEKDAYS } from "@/lib/rules";

const DOCTOR = { specialization: "Dental Surgeon", qualification: "", registration_number: "", consultation_fee: "0", slot_minutes: 15 };

export default function StaffForm({ record, reload }) {
  const router = useRouter();
  const staff = record?.staff;
  const [user, setUser] = useState(() => ({
    first_name: staff?.first_name ?? "", last_name: staff?.last_name ?? "", username: staff?.username ?? "",
    phone: staff?.phone ?? "", email: staff?.email ?? "", role: staff?.role ?? "receptionist", is_active: staff ? Boolean(staff.is_active) : true, password: "",
  }));
  const [doctor, setDoctor] = useState(() => ({ ...DOCTOR, ...record?.doctor }));
  const [hours, setHours] = useState(() => (record?.availability ?? []).map((h) => ({
    weekday: h.weekday, start_time: h.start_time.slice(0, 5), end_time: h.end_time.slice(0, 5),
  })));
  const [leave, setLeave] = useState({ date: "", reason: "" });
  const [result, setResult] = useState({});

  const bind = (state, setState, name) => ({ value: state[name], onChange: (e) => setState({ ...state, [name]: e.target.value }) });
  const input = (label, state, setState, name, props) => <Field label={label}><input {...bind(state, setState, name)} {...props} /></Field>;
  const setHour = (i, name, value) => setHours(hours.map((h, j) => (j === i ? { ...h, [name]: value } : h)));

  async function run(action) {
    try {
      setResult({ ok: await action() });
    } catch (e) {
      setResult({ error: e.message });
    }
    window.scrollTo(0, 0);
  }
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      await api(staff ? `staff/${staff.id}` : "staff", { method: staff ? "PUT" : "POST", body: { ...user, doctor, availability: hours } });
      flash(`Saved ${`${user.first_name} ${user.last_name}`.trim()}.`);
      router.push("/staff");
      return "Saved.";
    });
  };
  const addLeave = (e) => {
    e.preventDefault();
    run(async () => {
      const { clashing } = await api(`staff/${staff.id}/leave`, { method: "POST", body: leave });
      reload();
      return clashing ? `Leave added. ${clashing} existing appointment(s) that day need to be rescheduled.` : "Leave added.";
    });
  };

  return (
    <>
      <Message {...result} />
      <form className="card" onSubmit={save}>
        <fieldset>
          <legend>Login &amp; role</legend>
          <div className="form-grid">
            {input("First name", user, setUser, "first_name", { required: true })}
            {input("Last name", user, setUser, "last_name")}
            {input("Username", user, setUser, "username", { required: true, autoComplete: "off", title: "Used to log in. Letters, numbers and . _ - only." })}
            {input(staff ? "New password (blank keeps current)" : "Password", user, setUser, "password", { type: "password", required: !staff, autoComplete: "new-password" })}
            {input("Email", user, setUser, "email", { type: "email" })}
            {input("Phone", user, setUser, "phone")}
            <Field label="Role">
              <select {...bind(user, setUser, "role")}>
                <option value="admin">Admin / Owner</option><option value="doctor">Doctor</option>
                <option value="receptionist">Receptionist</option><option value="nurse">Nurse / Assistant</option>
              </select>
            </Field>
          </div>
          <label><input type="checkbox" checked={user.is_active} onChange={(e) => setUser({ ...user, is_active: e.target.checked })} /> Can log in</label>
          <div className="help">Untick when someone leaves the clinic. Their past records stay intact.</div>
        </fieldset>
        {user.role === "doctor" && (
          <>
            <fieldset>
              <legend>Doctor details</legend>
              <div className="form-grid">
                {input("Specialization", doctor, setDoctor, "specialization")}
                {input("Qualification", doctor, setDoctor, "qualification")}
                {input("Dental Council reg. no.", doctor, setDoctor, "registration_number")}
                {input("Consultation fee (₹)", doctor, setDoctor, "consultation_fee", { type: "number", min: 0, step: "0.01" })}
                {input("Slot length (minutes)", doctor, setDoctor, "slot_minutes", { type: "number", min: 5, max: 240 })}
              </div>
            </fieldset>
            <fieldset>
              <legend>Weekly working hours</legend>
              <p className="muted small">Add one row per working block. Split shifts (e.g. 9–1 and 5–8) are two rows for the same day. Patients can only be booked inside these hours.</p>
              <table><tbody>
                {hours.map((h, i) => (
                  <tr key={i}>
                    <td><select value={h.weekday} onChange={(e) => setHour(i, "weekday", Number(e.target.value))}>
                      {WEEKDAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}</select></td>
                    <td><input type="time" value={h.start_time} onChange={(e) => setHour(i, "start_time", e.target.value)} required /></td>
                    <td><input type="time" value={h.end_time} onChange={(e) => setHour(i, "end_time", e.target.value)} required /></td>
                    <td><button type="button" className="btn sm danger" onClick={() => setHours(hours.filter((_, j) => j !== i))}>Remove</button></td>
                  </tr>
                ))}
              </tbody></table>
              <button type="button" className="btn sm" onClick={() => setHours([...hours, { weekday: 0, start_time: "09:00", end_time: "13:00" }])}>+ Add working block</button>
            </fieldset>
          </>
        )}
        <div className="form-actions"><button className="btn primary">Save</button></div>
      </form>
      {record?.doctor && (
        <form className="card" onSubmit={addLeave}>
          <h2>Leave days</h2>
          <p className="muted small">No appointments can be booked for this doctor on these dates.</p>
          <ul>
            {record.leaves.map((l) => (
              <li key={l.id}>{fmtDay(l.date, { weekday: "short" })}{l.reason && ` — ${l.reason}`}{" "}
                <button type="button" className="btn sm danger" onClick={() => run(async () => {
                  await api(`leave/${l.id}`, { method: "DELETE" }); reload(); return "Leave removed.";
                })}>Remove</button></li>
            ))}
            {!record.leaves.length && <li className="empty">No upcoming leave.</li>}
          </ul>
          <div className="actions">
            <input type="date" required style={{ width: 180 }} {...bind(leave, setLeave, "date")} />
            <input placeholder="Reason (optional)" style={{ width: 280 }} {...bind(leave, setLeave, "reason")} />
            <button className="btn">Add leave day</button>
          </div>
        </form>
      )}
    </>
  );
}
