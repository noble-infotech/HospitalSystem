"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";
import { useApi } from "./useApi";
import { Denied } from "./ui";
import Reminders from "./Reminders";
import { canSeeCollections } from "@/lib/rules";

const ROLES = { admin: "Admin / Owner", doctor: "Doctor", receptionist: "Receptionist", nurse: "Nurse / Assistant" };
const UserContext = createContext(null);
export const useUser = () => useContext(UserContext);

const TITLES = [["/appointments/new", "Appointment"], ["/appointments", "Appointments"], ["/patients/new", "New patient"],
  ["/patients", "Patients"], ["/billing", "Billing"], ["/collections", "Collections"], ["/prices", "Price list"],
  ["/staff", "Doctors & staff"], ["/audit", "Access log"], ["/visits", "Dental visit"], ["/password", "Change password"]];

export default function Shell({ children, allow }) {
  const path = usePathname();
  const { data: me } = useApi("me");
  const [note, setNote] = useState(null);
  useEffect(() => {
    const stored = window.sessionStorage.getItem("flash");
    if (!stored) return;
    window.sessionStorage.removeItem("flash");
    setNote(JSON.parse(stored));
  }, [path]);
  useEffect(() => {
    if (me) document.title = `${TITLES.find(([p]) => path.startsWith(p))?.[1] || "Today"} · ${me.clinicName}`;
  }, [path, me]);
  if (!me) return <p className="empty">Loading…</p>;
  const { user, clinicName } = me;
  const link = (href, label) =>
    <Link href={href} className={(href === "/" ? path === "/" : path.startsWith(href)) ? "active" : ""}>{label}</Link>;
  async function logout() {
    await api("logout", { method: "POST" });
    window.location.assign("/login");
  }
  return (
    <UserContext.Provider value={user}>
      <div className="shell">
        <aside className="sidebar">
          <Link className="brand" href="/"><img src="/logo.png" alt="" />{clinicName}</Link>
          <nav>
            {link("/", "Today")}
            {link("/appointments", "Appointments")}
            {link("/patients", "Patients")}
            {link("/billing", "Billing")}
            {canSeeCollections(user) && link("/collections", "Collections")}
            {user.role === "admin" && (
              <><div className="section">Admin</div>{link("/prices", "Price list")}{link("/staff", "Doctors & staff")}{link("/audit", "Access log")}</>
            )}
          </nav>
          <div className="me">
            <div><strong>{`${user.first_name} ${user.last_name}`.trim() || user.username}</strong></div>
            <div className="small role">{ROLES[user.role]}</div>
            <div style={{ margin: ".4rem 0" }}><Link href="/password">Change password</Link></div>
            <button className="btn sm" type="button" onClick={logout}>Log out</button>
          </div>
        </aside>
        <main>
          {note && <ul className="messages"><li className={note.type}>{note.message}</li></ul>}
          <Reminders />
          {allow && !allow(user) ? <Denied /> : children}
        </main>
      </div>
    </UserContext.Provider>
  );
}
