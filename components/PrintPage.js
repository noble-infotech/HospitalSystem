"use client";
export default function PrintPage({ children }) {
  return (
    <div className="print-wrap">
      <div className="no-print print-bar"><button className="btn primary" onClick={() => window.print()}>Print</button></div>
      {children}
    </div>
  );
}
