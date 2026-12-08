import { fmtDay } from "@/lib/format";
import { inr } from "@/lib/rules";

/** "plan" lists what is still to be done; "done" lists treatment already undergone. */
export default function Treatments({ items, show, actions }) {
  const done = show === "done";
  const list = items.filter((t) => t.status === (done ? "completed" : "planned"));
  if (done) list.sort((a, b) => b.completed_on.localeCompare(a.completed_on));
  return (
    <table className="compact">
      <thead><tr>{done && <th>Date</th>}<th>Tooth</th><th>Procedure</th><th className="num">Fee</th>{done && <th>Bill</th>}{actions && <th />}</tr></thead>
      <tbody>
        {list.map((t) => (
          <tr key={t.id}>
            {done && <td>{fmtDay(t.completed_on)}</td>}
            <td>{t.teeth || "–"}</td>
            <td>{t.name}{t.notes && <div className="muted small">{t.notes}</div>}</td>
            <td className="num">{inr(t.price)}</td>
            {done && <td><span className={`badge ${t.billed ? "paid" : "partial"}`}>{t.billed ? "Billed" : "Not billed"}</span></td>}
            {actions && <td className="num">{actions(t)}</td>}
          </tr>
        ))}
        {!list.length && <tr><td colSpan={6} className="empty">{done ? "No treatment done yet." : "Nothing planned."}</td></tr>}
      </tbody>
    </table>
  );
}
