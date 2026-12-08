"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import PaymentFields from "@/components/PaymentFields";
import Shell, { useUser } from "@/components/Shell";
import { api } from "@/components/api";
import { useApi } from "@/components/useApi";
import { Loading, Message } from "@/components/ui";
import { fmtDateTime, fmtDay } from "@/lib/format";
import { BILL_STATUS, billNumber, inr, MODES, paise, rupees } from "@/lib/rules";

function Reason({ label, onSubmit }) {
  return (
    <details className="small"><summary>{label}</summary>
      <form className="actions" onSubmit={(e) => { e.preventDefault(); onSubmit(new FormData(e.target).get("reason")); }}>
        <input name="reason" placeholder="Why? (required)" required maxLength={255} />
        <button className="btn sm danger">{label}</button>
      </form>
    </details>
  );
}

function Bill({ data, reload }) {
  const user = useUser();
  const { invoice: i, items, payments } = data;
  const [payment, setPayment] = useState({ amount: i.balance, mode: "cash", reference: "" });
  const [result, setResult] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => setPayment({ amount: i.balance, mode: "cash", reference: "" }), [i.balance]);

  async function post(path, body, ok) {
    setBusy(true);
    try {
      await api(path, { method: "POST", body });
      setResult({ ok });
      reload();
    } catch (e) {
      setResult({ error: e.message });
    }
    setBusy(false);
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Bill {billNumber(i)} <span className={`badge ${i.status}`}>{BILL_STATUS[i.status]}</span></h1>
          <div className="muted"><Link href={`/patients/${i.patient_id}`}>{i.patient_name}</Link> · {i.patient_code} · {fmtDay(i.date)}{i.doctor_name && ` · ${i.doctor_name}`}</div>
        </div>
        <Link className="btn primary" href={`/billing/${i.id}/print`} target="_blank">Print receipt</Link>
      </div>
      <Message {...result} />
      {Boolean(i.is_cancelled) && <div className="allergy">Cancelled {fmtDateTime(i.cancelled_at)} by {i.cancelled_by_name}: {i.cancel_reason}</div>}
      <div className="grid grid-2">
        <div className="card">
          <table>
            <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Fee</th><th className="num">Amount</th></tr></thead>
            <tbody>{items.map((x) => <tr key={x.id}><td>{x.description}</td><td className="num">{x.quantity}</td><td className="num">{inr(x.unit_price)}</td><td className="num">{inr(rupees(paise(x.unit_price) * x.quantity))}</td></tr>)}</tbody>
          </table>
          <dl className="totals">
            <dt>Subtotal</dt><dd>{inr(i.subtotal)}</dd>
            {paise(i.discount) > 0 && <><dt>Discount</dt><dd>−{inr(i.discount)}</dd></>}
            <dt className="grand">Total</dt><dd className="grand">{inr(i.total)}</dd>
            <dt>Paid</dt><dd>{inr(i.paid)}</dd>
            {!i.is_cancelled && <><dt className="grand">Balance due</dt><dd className="grand">{inr(i.balance)}</dd></>}
          </dl>
          {i.notes && <p className="muted small">Note: {i.notes}</p>}
          <p className="muted small">Created by {i.created_by_name || "–"} on {fmtDateTime(i.created_at)}</p>
        </div>
        <div>
          {paise(i.balance) > 0 && (
            <form className="card pay-box" onSubmit={(e) => { e.preventDefault(); post(`invoices/${i.id}/payments`, payment, `Received ${inr(payment.amount)} by ${MODES.find(([m]) => m === payment.mode)[1]}.`); }}>
              <h2>Receive payment</h2>
              <PaymentFields value={payment} onChange={setPayment} />
              <div className="form-actions"><button className="btn primary" disabled={busy}>Save payment</button></div>
            </form>
          )}
          <div className="card">
            <h2>Payments</h2>
            {payments.map((y) => (
              <div key={y.id} className={`pay-row ${y.is_void ? "void" : ""}`}>
                <strong>{inr(y.amount)}</strong> <span className="muted small">{MODES.find(([m]) => m === y.mode)?.[1]}{y.reference && ` · ${y.reference}`}</span>
                <div className="muted small">{fmtDateTime(y.received_at)} · {y.received_by_name || "–"}</div>
                {y.is_void ? <div className="small">Voided by {y.voided_by_name}: {y.void_reason}</div>
                  : user.role === "admin" && <Reason label="Void payment" onSubmit={(reason) => post(`payments/${y.id}/void`, { reason }, "Payment voided.")} />}
              </div>
            ))}
            {!payments.length && <p className="empty">No payments yet.</p>}
          </div>
          {user.role === "admin" && !i.is_cancelled && (
            <div className="card">
              <p className="muted small">Bills are never deleted. Void any payments before cancelling.</p>
              <Reason label="Cancel bill" onSubmit={(reason) => window.confirm(`Cancel bill ${billNumber(i)}?`) && post(`invoices/${i.id}/cancel`, { reason }, `Bill ${billNumber(i)} cancelled. Its procedures can be billed again.`)} />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Load() {
  const { id } = useParams();
  const { data, error, reload } = useApi(`invoices/${id}`);
  return data ? <Bill data={data} reload={reload} /> : <Loading error={error} />;
}

export default function BillPage() {
  return <Shell><Load /></Shell>;
}
