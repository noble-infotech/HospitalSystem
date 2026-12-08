"use client";
import { useParams } from "next/navigation";
import Letterhead from "@/components/Letterhead";
import PrintPage from "@/components/PrintPage";
import { useApi } from "@/components/useApi";
import { Loading } from "@/components/ui";
import { fmtDate, fmtDay } from "@/lib/format";
import { amountInWords, billNumber, inr, MODES, paise, rupees } from "@/lib/rules";

export default function Receipt() {
  const { id } = useParams();
  const { data, error } = useApi(`invoices/${id}?print=1`);
  if (!data) return <Loading error={error} />;
  const { clinic, invoice: i, items, payments } = data;
  return (
    <PrintPage>
      <Letterhead clinic={clinic} sign={<div className="lh-doctor">Authorised signatory</div>}>
      <div className="bill-meta"><strong>Bill no. {billNumber(i)}</strong><span>{fmtDay(i.date)}</span></div>
      <div className="doc-title">{i.status === "paid" ? "BILL CUM RECEIPT" : "BILL"}</div>
      {Boolean(i.is_cancelled) && <p><span className="stamp">CANCELLED</span> {i.cancel_reason}</p>}
      <p><strong>{i.patient_name}</strong> ({i.patient_code}) · {i.phone}{i.doctor_name && <><br />Dentist: {i.doctor_name}</>}</p>
      <table>
        <thead><tr><th>#</th><th>Treatment / item</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead>
        <tbody>{items.map((x, n) => (
          <tr key={x.id}><td>{n + 1}</td><td>{x.description}</td><td className="num">{x.quantity}</td><td className="num">{inr(x.unit_price)}</td>
            <td className="num">{inr(rupees(paise(x.unit_price) * x.quantity))}</td></tr>
        ))}</tbody>
      </table>
      <dl className="totals">
        <dt>Subtotal</dt><dd>{inr(i.subtotal)}</dd>
        {paise(i.discount) > 0 && <><dt>Discount</dt><dd>−{inr(i.discount)}</dd></>}
        <dt className="grand">Total</dt><dd className="grand">{inr(i.total)}</dd>
        {payments.filter((y) => !y.is_void).map((y) => (
          <div key={y.id} style={{ display: "contents" }}><dt>Paid {fmtDate(y.received_at)} · {MODES.find(([m]) => m === y.mode)?.[1]}</dt><dd>{inr(y.amount)}</dd></div>
        ))}
        {!i.is_cancelled && <><dt className="grand">Balance due</dt><dd className="grand">{inr(i.balance)}</dd></>}
      </dl>
      {paise(i.paid) > 0 && <div className="words">Received with thanks: <strong>{amountInWords(i.paid)}</strong></div>}
      {i.notes && <p className="small">Note: {i.notes}</p>}
      <p className="muted small">This is a computer-generated bill.</p>
      </Letterhead>
    </PrintPage>
  );
}
