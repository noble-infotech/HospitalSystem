"use client";
import { useEffect, useState } from "react";
import { api } from "@/components/api";

export default function Login() {
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  useEffect(() => { api("clinic").then((c) => { setName(c.name); document.title = `Log in · ${c.name}`; }).catch(() => {}); }, []);
  async function submit(e) {
    e.preventDefault();
    try {
      await api("login", { method: "POST", body: Object.fromEntries(new FormData(e.target)) });
      // Go back to the page that asked for the login, but never to another website.
      const next = new URL(new URLSearchParams(window.location.search).get("next") || "/", window.location.origin);
      window.location.assign(next.origin === window.location.origin ? next.pathname + next.search : "/");
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <div className="login-wrap">
      <div className="card login-card">
        <img className="login-logo" src="/logo.png" alt="" />
        <h1>{name || "\u00a0"}</h1>
        <p className="muted">Staff login</p>
        {error && <ul className="messages"><li className="error">{error}</li></ul>}
        <form onSubmit={submit} method="post">
          <div className="field"><label htmlFor="username">Username</label><input id="username" name="username" autoComplete="username" required autoFocus /></div>
          <div style={{ height: ".75rem" }} />
          <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
          <div style={{ height: ".75rem" }} />
          <button className="btn primary" type="submit" style={{ width: "100%", justifyContent: "center" }}>Log in</button>
        </form>
      </div>
    </div>
  );
}
