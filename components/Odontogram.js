"use client";
import { useState } from "react";
import { CONDITIONS, PERMANENT, PRIMARY } from "@/lib/rules";

const INFO = Object.fromEntries(CONDITIONS.map(([code, label, abbr, kind]) => [code, { label, abbr, kind }]));
const RANK = ["problem", "treated", "missing"];

/** Dental chart (FDI numbering). Give onChange to make it editable. */
export default function Odontogram({ chart, onChange, onUse }) {
  const [selected, setSelected] = useState(null);
  const editable = Boolean(onChange);

  function tooth(code) {
    const list = chart[code] || [];
    const kind = RANK.find((k) => list.some((c) => INFO[c].kind === k)) || "";
    const content = <><span className="no">{code}</span><span className="marks">{list.map((c) => INFO[c].abbr).join(" ")}</span></>;
    const title = `Tooth ${code}${list.length ? `: ${list.map((c) => INFO[c].label).join(", ")}` : ""}`;
    return editable
      ? <button type="button" key={code} className={`tooth ${kind} ${selected === code ? "selected" : ""}`} title={title} onClick={() => setSelected(code)}>{content}</button>
      : <span key={code} className={`tooth ${kind}`} title={title}>{content}</span>;
  }
  const rows = (layout) => layout.map(([right, left], i) => (
    <div key={i}>
      <div className="jaw-row"><div className="quad">{right.map(tooth)}</div><div className="quad">{left.map(tooth)}</div></div>
      {i === 0 && <div className="occlusal" />}
    </div>
  ));
  function toggle(code, on) {
    const list = CONDITIONS.map(([c]) => c).filter((c) => (c === code ? on : (chart[selected] || []).includes(c)));
    const next = { ...chart };
    if (list.length) next[selected] = list; else delete next[selected];
    onChange(next);
  }
  const charted = Object.keys(chart).sort((a, b) => a - b);
  const hasMilk = charted.some((t) => Number(t) > 50);

  return (
    <div className={`odonto ${editable ? "editable" : ""}`}>
      <div className="jaw-label">Upper / lower <span className="muted small">· patient&apos;s right ← → patient&apos;s left</span></div>
      {rows(PERMANENT)}
      <details className="milk" open={hasMilk || undefined}><summary>Milk teeth (children)</summary>{rows(PRIMARY)}</details>
      <div className="legend small">
        <span><i className="sw problem" /> Needs treatment</span><span><i className="sw treated" /> Treated</span><span><i className="sw missing" /> Missing</span>
      </div>
      {editable && selected && (
        <div className="tooth-panel">
          <div className="actions" style={{ justifyContent: "space-between" }}>
            <strong>Tooth {selected}</strong>
            <span className="actions">
              {onUse && <button type="button" className="btn sm" onClick={() => onUse(selected)}>Use for procedure ↓</button>}
              <button type="button" className="btn sm" onClick={() => { const next = { ...chart }; delete next[selected]; onChange(next); }}>Clear tooth</button>
              <button type="button" className="btn sm primary" onClick={() => setSelected(null)}>Done</button>
            </span>
          </div>
          <div className="tp-conds">
            {CONDITIONS.map(([code, label, abbr, kind]) => (
              <label key={code} className={`cond ${kind}`}>
                <input type="checkbox" checked={(chart[selected] || []).includes(code)} onChange={(e) => toggle(code, e.target.checked)} /> {label} <span className="muted small">({abbr})</span>
              </label>
            ))}
          </div>
        </div>
      )}
      <ul className="chart-summary">
        {charted.map((t) => <li key={t}><strong>{t}</strong> {chart[t].map((c) => INFO[c].label).join(", ")}</li>)}
        {!charted.length && !editable && <li className="empty">No findings charted.</li>}
      </ul>
    </div>
  );
}
