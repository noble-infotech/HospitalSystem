import { Field } from "./ui";
import { PAY_MODES } from "@/lib/rules";

export default function PaymentFields({ value, onChange }) {
  const set = (name) => (e) => onChange({ ...value, [name]: e.target.value });
  return (
    <div className="form-grid">
      <Field label="Amount (₹)"><input type="number" min="0.01" step="0.01" value={value.amount} onChange={set("amount")} /></Field>
      <Field label="Mode"><select value={value.mode} onChange={set("mode")}>{PAY_MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      <Field label="Reference (GPay / card ID)" className="full"><input value={value.reference} onChange={set("reference")} maxLength={100} /></Field>
    </div>
  );
}
