"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import PaymentFields from "@/components/PaymentFields";
import Shell from "@/components/Shell";
import { api, flash } from "@/components/api";
import { useApi, useQueryString } from "@/components/useApi";
import { Field, Loading, Message } from "@/components/ui";
import { fmtDay } from "@/lib/format";
import { inr, paise, rupees } from "@/lib/rules";

const LINE = { description: "", quantity: "1", unit_price: "" };

function Form({ data }) {
  const router = useRouter();
  const { patient, appointment, unbilled } = data;
  const fee = appointment ? paise(appointment.consultation_fee) : 0;
  const { data: prices } = useApi("procedures");
  const [consult, setConsult] = useState(fee > 0 && !appointment?.invoice_id);
  const [chosen, setChosen] = useState(() => unbilled.map((t) => t.id));
  const [lines, setLines] = useState([LINE, LINE, LINE]);
  const [discount, setDiscount] = useState("");
  const [notes, setNotes] = useState("");
  const [payment, setPayment] = useState({ amount: "", mode: "cash", reference: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const subtotal = (consult ? fee : 0)
    + unbilled.filter((t) => chosen.includes(t.id)).reduce((s, t) => s + paise(t.price), 0)
    + lines.reduce((s, l) => s + (l.description.trim() ? paise(l.unit_price) * (Number(l.quantity) || 1) : 0), 0);
  const total = Math.max(subtotal - paise(discount), 0);
  const setLine = (i, change) => setLines(lines.map((l, j) => (j === i ? { ...l, ...change } : l)));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const bill = await api("invoices", { method: "POST", body: {
        patient_id: patient.id, appointment_id: appointment?.id, consult_fee: consult, treatments: chosen, lines, discount, notes, payment,
      } });
      flash(`Bill ${bill.number} created.`);
      router.push(`/billing/${bill.id}`);
    } catch (err) {
      if (err.message.includes("already been billed")) {
        flash(err.message, "error");
        return window.location.reload(); // show the up-to-date list
      }
      setError(err.message);
      setBusy(false);
      window.scrollTo(0, 0);
    }
  }
  const row = (key, checked, toggle, label, amount) => (
    <tr key={key}><td><input type="checkbox" checked={checked} onChange={toggle} /></td><td>{label}</td><td className="num">{inr(amount)}</td></tr>
  );
  return (
    <>
      <div className="page-head">
        <div><h1>New bill</h1><div className="muted"><Link href={`/patients/${patient.id}`}>{patient.name}</Link> · {patient.patient_code} · {patient.phone}</div></div>
      </div>
      <form className="card" style={{ maxWidth: 960 }} onSubmit={submit}>
        <Message error={error} />
        <fieldset><legend>What to bill</legend>
          <table className="compact"><tbody>
            {fee > 0 && row("consult", consult, () => setConsult(!consult), `Consultation — ${appointment.doctor_name}`, appointment.consultation_fee)}
            {unbilled.map((t) => row(t.id, chosen.includes(t.id),
              () => setChosen(chosen.includes(t.id) ? chosen.filter((x) => x !== t.id) : [...chosen, t.id]),
              <>{t.name}{t.teeth && ` — tooth ${t.teeth}`} <span className="muted small">· done {fmtDay(t.completed_on)}</span></>, t.price))}
            {!fee && !unbilled.length && <tr><td className="muted small">No completed procedures waiting to be billed. Add items below.</td></tr>}
          </tbody></table>
        </fieldset>
        <fieldset><legend>Other items</legend>
          {lines.map((l, i) => (
            <div className="add-treatment" key={i}>
              <div className="field grow"><select value="" onChange={(e) => {
                const x = prices.procedures.find((p) => String(p.id) === e.target.value);
                if (x) setLine(i, { description: x.name, unit_price: x.default_price });
              }}>
                <option value="">— Pick from price list —</option>
                {prices?.procedures.filter((x) => x.is_active).map((x) => <option key={x.id} value={x.id}>{x.name} ({inr(x.default_price)})</option>)}
              </select></div>
              <div className="field grow"><input placeholder="…or type a description" value={l.description} maxLength={200} onChange={(e) => setLine(i, { description: e.target.value })} /></div>
              <div className="field" style={{ width: "4.5rem" }}><input type="number" min="1" max="99" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} /></div>
              <div className="field" style={{ width: "8rem" }}><input type="number" min="0" step="0.01" placeholder="Fee" value={l.unit_price} onChange={(e) => setLine(i, { unit_price: e.target.value })} /></div>
            </div>
          ))}
          <button type="button" className="btn sm" onClick={() => setLines([...lines, LINE])}>+ Add line</button>
        </fieldset>
        <div className="grid grid-2">
          <fieldset><legend>Total</legend>
            <div className="form-grid">
              <Field label="Discount (₹)"><input type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} /></Field>
              <Field label="Note on bill"><input value={notes} maxLength={255} onChange={(e) => setNotes(e.target.value)} /></Field>
            </div>
            <dl className="totals">
              <dt>Subtotal</dt><dd>{inr(rupees(subtotal))}</dd>
              <dt>Discount</dt><dd>{inr(discount)}</dd>
              <dt className="grand">Total</dt><dd className="grand">{inr(rupees(total))}</dd>
            </dl>
          </fieldset>
          <fieldset className="pay-box"><legend>Payment received now (leave empty if paying later)</legend>
            <PaymentFields value={payment} onChange={setPayment} />
            <button type="button" className="btn sm" onClick={() => setPayment({ ...payment, amount: rupees(total) })}>Paid in full</button>
          </fieldset>
        </div>
        <div className="form-actions"><button className="btn primary" disabled={busy}>Create bill</button><Link className="btn" href={`/patients/${patient.id}`}>Cancel</Link></div>
      </form>
    </>
  );
}

function Load({ query }) {
  const { data, error } = useApi(`invoices/new?patient=${Number(query.patient) || ""}&appointment=${Number(query.appointment) || ""}`);
  return data ? <Form data={data} /> : <Loading error={error} />;
}

export default function NewBill() {
  const query = useQueryString();
  return <Shell>{query && <Load query={query} />}</Shell>;
}
