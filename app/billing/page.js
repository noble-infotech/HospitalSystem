"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import PatientPicker from "@/components/PatientPicker";
import BillTable from "@/components/BillTable";
import Shell from "@/components/Shell";
import { useApi } from "@/components/useApi";
import { Loading } from "@/components/ui";

function List() {
  const router = useRouter();
  const [filter, setFilter] = useState({ q: "", show: "", page: 1 });
  const { data, error } = useApi(`invoices?${new URLSearchParams(filter)}`);
  return (
    <>
      <div className="page-head">
        <div><h1>Billing</h1><div className="muted">Bills and payments. To bill a finished visit, use <strong>Create bill</strong> on the Today screen.</div></div>
        <div style={{ width: "min(100%, 340px)" }}>
          <PatientPicker placeholder="New bill: type patient name, phone or ID…" patient={null} onPick={(p) => p && router.push(`/billing/new?patient=${p.id}`)} />
        </div>
      </div>
      <div className="card">
        <form className="actions" style={{ marginBottom: ".75rem" }}
          onSubmit={(e) => { e.preventDefault(); setFilter({ ...filter, q: new FormData(e.target).get("q").trim(), page: 1 }); }}>
          <input type="search" name="q" placeholder="Patient, phone or bill no." style={{ maxWidth: 360 }} />
          <button className="btn">Search</button>
          <select value={filter.show} onChange={(e) => setFilter({ ...filter, show: e.target.value, page: 1 })} style={{ maxWidth: 200 }}>
            <option value="">All bills</option><option value="due">Only with money due</option>
          </select>
          {(filter.q || filter.show) && <button type="reset" className="btn sm" onClick={() => setFilter({ q: "", show: "", page: 1 })}>Clear</button>}
        </form>
        {data ? <BillTable bills={data.invoices} showPatient /> : <Loading error={error} />}
        {data && (
          <div className="pager">
            {data.page > 1 && <button className="btn sm" onClick={() => setFilter({ ...filter, page: data.page - 1 })}>← Prev</button>}
            <span className="muted small">Page {data.page} of {data.pages}</span>
            {data.more && <button className="btn sm" onClick={() => setFilter({ ...filter, page: data.page + 1 })}>Next →</button>}
          </div>
        )}
      </div>
    </>
  );
}

export default function Billing() {
  return <Shell><List /></Shell>;
}
