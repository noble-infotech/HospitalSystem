import Link from "next/link";
import { fmtDay } from "@/lib/format";
import { BILL_STATUS, billNumber, inr, paise } from "@/lib/rules";

export default function BillTable({ bills, showPatient }) {
  return (
    <table>
      <thead><tr><th>Bill no.</th><th>Date</th>{showPatient && <th>Patient</th>}<th className="num">Total</th><th className="num">Paid</th><th className="num">Due</th><th>Status</th></tr></thead>
      <tbody>
        {bills.map((i) => (
          <tr key={i.id}>
            <td><Link href={`/billing/${i.id}`}>{billNumber(i)}</Link></td>
            <td>{fmtDay(i.date)}</td>
            {showPatient && <td><Link href={`/patients/${i.patient_id}`}>{i.patient_name}</Link> <span className="muted small">{i.patient_code}</span></td>}
            <td className="num">{inr(i.total)}</td>
            <td className="num">{inr(i.paid)}</td>
            <td className="num">{paise(i.balance) > 0 ? inr(i.balance) : "–"}</td>
            <td><span className={`badge ${i.status}`}>{BILL_STATUS[i.status]}</span></td>
          </tr>
        ))}
        {!bills.length && <tr><td colSpan={showPatient ? 7 : 6} className="empty">No bills.</td></tr>}
      </tbody>
    </table>
  );
}
