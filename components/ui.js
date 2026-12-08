import Link from "next/link";
import { Children } from "react";

export const Message = ({ error, ok }) =>
  error || ok ? <ul className="messages"><li className={error ? "error" : "success"}>{error || ok}</li></ul> : null;

export const Denied = ({ message = "Your role doesn't include this. Ask the clinic admin if you need it." }) => (
  <div className="card">
    <h1>You don&apos;t have access to this page</h1>
    <p className="muted">{message}</p>
    <Link className="btn" href="/">Back to today</Link>
  </div>
);

export const Loading = ({ error }) => (error ? <Message error={error} /> : <p className="empty">Loading…</p>);

export const Star = () => <span style={{ color: "var(--danger)" }}> *</span>;

export function Field({ label, className = "", help, children }) {
  const required = Children.toArray(children).some((c) => c.props?.required);
  return (
    <div className={`field ${className}`}>
      <label>{label}{required && <Star />}{children}</label>
      {help && <div className="help">{help}</div>}
    </div>
  );
}
