"use client";
import { canSeeCollections as canSeeCollectionsRule } from "@/lib/rules";
import Link from "next/link";
import { useState } from "react";
import Shell from "@/components/Shell";
import { useApi } from "@/components/useApi";
import { Loading } from "@/components/ui";
import { addDays, fmtClock, fmtDateTime, fmtDay, todayIST } from "@/lib/format";
import { billNumber, inr, MODES } from "@/lib/rules";

function Report() {
  const today = todayIST();
  const [range, setRange] = useState({ from: today, to: today });
  const { data, error } = useApi(`collections?${new URLSearchParams(range)}`);
  const preset = (label, from, to) => <button className="btn sm" onClick={() => setRange({ from, to })}>{label}</button>;
  return (
    <>
      <div className="page-head">
        <div><h1>Collections</h1><div className="muted">{range.from === range.to ? fmtDay(range.from, { weekday: "long" }) : `${fmtDay(range.from)} to ${fmtDay(range.to)}`}</div></div>
      </div>
      <div className="card actions">
        <input type="date" value={range.from} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} style={{ width: 180 }} />
        <input type="date" value={range.to} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} style={{ width: 180 }} />
        {preset("Today", today, today)}
        {preset("Yesterday", addDays(today, -1), addDays(today, -1))}
        {preset("This month", `${today.slice(0, 8)}01`, today)}
      </div>
      {!data ? <Loading error={error} /> : (
        <>
          <div className="grid grid-4">
            <div className="card stat"><div className="num">{inr(data.collected)}</div><div className="label">Collected ({data.payments.length} payment{data.payments.length === 1 ? "" : "s"})</div></div>
            {data.modes.filter((m) => m.count).map((m) => <div className="card stat" key={m.label}><div className="num">{inr(m.total)}</div><div className="label">{m.label} · {m.count}</div></div>)}
          </div>
          <p className="muted small">Bills issued in this period: {data.billed.n} for {inr(data.billed.total)}{Number(data.billed.discount) > 0 && ` (after ${inr(data.billed.discount)} discounts)`}.</p>
          {data.byDay.length > 1 && (
            <div className="card">
              <h2>By day</h2>
              <table className="compact">
                <thead><tr><th>Date</th><th className="num">Payments</th><th className="num">Collected</th></tr></thead>
                <tbody>{data.byDay.map((d) => <tr key={d.day}><td>{fmtDay(d.day, { weekday: "short" })}</td><td className="num">{d.count}</td><td className="num">{inr(d.total)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
          <div className="card">
            <div className="actions" style={{ justifyContent: "space-between" }}>
              <h2>Payments received</h2>
              <span className="actions no-print">
                <a className="btn sm" href={`/api/collections?${new URLSearchParams({ ...range, format: "csv" })}`}>Download CSV</a>
                <button className="btn sm" onClick={() => window.print()}>Print</button>
              </span>
            </div>
            <table>
              <thead><tr><th>Time</th><th>Bill no.</th><th>Patient</th><th>Mode</th><th>Reference</th><th>Received by</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {data.payments.map((y) => (
                  <tr key={y.id}><td>{range.from === range.to ? fmtClock(y.received_at) : fmtDateTime(y.received_at)}</td>
                    <td><Link href={`/billing/${y.invoice_id}`}>{billNumber(y)}</Link></td><td>{y.patient_name}</td>
                    <td>{MODES.find(([m]) => m === y.mode)?.[1]}</td><td className="muted small">{y.reference || "–"}</td>
                    <td className="muted small">{y.received_by_name || "–"}</td><td className="num">{inr(y.amount)}</td></tr>
                ))}
                {!data.payments.length && <tr><td colSpan={7} className="empty">No payments in this period.</td></tr>}
              </tbody>
              {data.payments.length > 0 && <tfoot><tr><th colSpan={6}>Total</th><th className="num">{inr(data.collected)}</th></tr></tfoot>}
            </table>
          </div>
          <div className="card">
            <h2>Money due from patients <span className="muted small">· all dates · {inr(data.duesTotal)}</span></h2>
            <table className="compact">
              <thead><tr><th>Bill no.</th><th>Date</th><th>Patient</th><th>Phone</th><th className="num">Total</th><th className="num">Due</th></tr></thead>
              <tbody>
                {data.dues.map((i) => (
                  <tr key={i.id}><td><Link href={`/billing/${i.id}`}>{billNumber(i)}</Link></td><td>{fmtDay(i.date)}</td>
                    <td><Link href={`/patients/${i.patient_id}`}>{i.patient_name}</Link></td><td>{i.phone}</td>
                    <td className="num">{inr(i.total)}</td><td className="num"><strong>{inr(i.balance)}</strong></td></tr>
                ))}
                {!data.dues.length && <tr><td colSpan={6} className="empty">Nothing due.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

export default function Collections() {
  return <Shell allow={canSeeCollectionsRule}><Report /></Shell>;
}
