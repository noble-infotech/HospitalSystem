"use client";
import { isAdmin as isAdminRule } from "@/lib/rules";
import { useState } from "react";
import Shell from "@/components/Shell";
import { api } from "@/components/api";
import { useApi } from "@/components/useApi";
import { Loading, Message } from "@/components/ui";
import { CATEGORIES } from "@/lib/rules";

function Editor({ initial }) {
  const [items, setItems] = useState(initial);
  const [result, setResult] = useState({});
  const set = (i, change) => setItems(items.map((x, j) => (j === i ? { ...x, ...change } : x)));
  async function save(e) {
    e.preventDefault();
    try {
      await api("procedures", { method: "PUT", body: { items } });
      setItems((await api("procedures")).procedures);
      setResult({ ok: "Price list saved." });
    } catch (err) {
      setResult({ error: err.message });
    }
    window.scrollTo(0, 0);
  }
  return (
    <form className="card" onSubmit={save}>
      <Message {...result} />
      <table>
        <thead><tr><th>Procedure</th><th>Category</th><th>Fee (₹)</th><th>In use</th></tr></thead>
        <tbody>
          {items.map((x, i) => (
            <tr key={x.id ?? `new-${i}`}>
              <td><input value={x.name} required maxLength={120} onChange={(e) => set(i, { name: e.target.value })} /></td>
              <td><select value={x.category} onChange={(e) => set(i, { category: e.target.value })}>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
              <td><input type="number" min="0" step="0.01" required value={x.default_price} onChange={(e) => set(i, { default_price: e.target.value })} /></td>
              <td><input type="checkbox" checked={Boolean(x.is_active)} onChange={(e) => set(i, { is_active: e.target.checked })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="form-actions">
        <button type="button" className="btn" onClick={() => setItems([...items, { name: "", category: "other", default_price: "", is_active: true }])}>+ Add procedure</button>
        <button className="btn primary">Save price list</button>
      </div>
    </form>
  );
}

function Load() {
  const { data, error } = useApi("procedures");
  return data ? <Editor initial={data.procedures} /> : <Loading error={error} />;
}

export default function Prices() {
  return <Shell allow={isAdminRule}><div className="page-head"><div><h1>Price list</h1><div className="muted">Procedures and their usual fees. The dentist can change the fee for a patient when adding a procedure. Untick “In use” to hide one; past bills are never affected.</div></div></div><Load /></Shell>;
}
