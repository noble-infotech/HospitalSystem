import { ALERTS } from "@/lib/patientFields";

export const alertLabels = (p) => ALERTS.filter(([k]) => p[k]).map(([, label]) => label);

export default function Alerts({ p }) {
  const labels = alertLabels(p);
  if (!labels.length && !p.allergies) return null;
  return (
    <div className="allergy" style={{ marginBottom: "1rem" }}>
      {p.allergies && <div>Allergies: {p.allergies}</div>}
      {labels.length > 0 && <div>Medical alert: {labels.join(" · ")}</div>}
    </div>
  );
}
