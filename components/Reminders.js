"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useApi } from "./useApi";
import { fmtTime } from "@/lib/format";

const call = (label, phone, status) => (
  <>
    {phone ? <a className="btn sm primary" href={`tel:${phone}`}>Call {label}: {phone}</a> : <span className="muted small">No {label} phone number. </span>}
    {status && <span className="muted small">Auto call: {status}. </span>}
  </>
);

/** Appointments starting within 15 minutes, checked every 30 seconds. */
export default function Reminders() {
  const { data, reload } = useApi("reminders");
  useEffect(() => {
    const timer = setInterval(reload, 30000);
    return () => clearInterval(timer);
  }, [reload]);
  if (!data?.items.length) return null;
  return (
    <div className="card reminders no-print">
      <h2>Starting within 15 minutes</h2>
      {!data.auto && <p className="muted small">Automatic calling is not set up. Use the call buttons.</p>}
      <table className="compact"><tbody>
        {data.items.map((a) => (
          <tr key={a.id}>
            <td><strong>{fmtTime(a.time)}</strong></td>
            <td><Link href={`/patients/${a.patient_id}`}>{a.patient_name}</Link><div className="muted small">{a.doctor_name}</div></td>
            <td>{call("patient", a.patient_phone, a.patient_call)}</td>
            <td>{call("doctor", a.doctor_phone, a.doctor_call)}</td>
          </tr>
        ))}
      </tbody></table>
    </div>
  );
}
