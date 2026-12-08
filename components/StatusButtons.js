"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "./api";
import { useUser } from "./Shell";
import { canSeeClinical, isOwnDoctor } from "@/lib/rules";

export default function StatusButtons({ a, onDone }) {
  const user = useUser();
  const router = useRouter();
  async function move(status, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      await api(`appointments/${a.id}/status`, { method: "POST", body: { status } });
      if (status === "in_consultation") router.push(`/visits/${a.id}`);
      else onDone();
    } catch (e) {
      window.alert(e.message);
    }
  }
  const button = (label, status, cls = "", confirmText) =>
    <button type="button" className={`btn sm ${cls}`} onClick={() => move(status, confirmText)}>{label}</button>;
  const open = a.status === "scheduled" || a.status === "checked_in";
  return (
    <span className="actions">
      {a.status === "scheduled" && button("Check in", "checked_in", "primary")}
      {a.status === "checked_in" && (user.role === "admin" || isOwnDoctor(user, a.doctor_id)) && button("Call in", "in_consultation", "primary")}
      {a.status === "in_consultation" && canSeeClinical(user) && <Link className="btn sm primary" href={`/visits/${a.id}`}>Open consultation</Link>}
      {a.status === "completed" && canSeeClinical(user) && Boolean(a.has_consultation) &&
        <Link className="btn sm" href={`/visits/${a.id}/prescription`}>Prescription</Link>}
      {a.status === "completed" && (a.invoice_id
        ? <Link className="btn sm" href={`/billing/${a.invoice_id}`}>Bill {a.invoice_number}</Link>
        : <Link className="btn sm primary" href={`/billing/new?patient=${a.patient_id}&appointment=${a.id}`}>Create bill</Link>)}
      {open && button("No-show", "no_show")}
      {open && button("Cancel", "cancelled", "danger", "Cancel this appointment?")}
    </span>
  );
}
