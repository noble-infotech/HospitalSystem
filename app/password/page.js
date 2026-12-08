"use client";
import { useState } from "react";
import Shell from "@/components/Shell";
import { api } from "@/components/api";

export default function Password() {
  const [result, setResult] = useState(null);
  async function submit(e) {
    e.preventDefault();
    const form = e.target;
    const data = Object.fromEntries(new FormData(form));
    if (data.new_password !== data.confirm) return setResult({ error: "The two new passwords don't match." });
    try {
      await api("password", { method: "POST", body: data });
      form.reset();
      setResult({ ok: "Password changed." });
    } catch (err) {
      setResult({ error: err.message });
    }
  }
  const field = (name, label) => (
    <div className="field"><label htmlFor={name}>{label}</label><input id={name} name={name} type="password" required /></div>
  );
  return (
    <Shell>
      <div className="page-head"><h1>Change password</h1></div>
      <form className="card" onSubmit={submit} method="post" style={{ maxWidth: 420 }}>
        {result && <ul className="messages"><li className={result.error ? "error" : "success"}>{result.error || result.ok}</li></ul>}
        {field("old_password", "Old password")}
        {field("new_password", "New password")}
        {field("confirm", "New password again")}
        <div className="form-actions"><button className="btn primary" type="submit">Change password</button></div>
      </form>
    </Shell>
  );
}
