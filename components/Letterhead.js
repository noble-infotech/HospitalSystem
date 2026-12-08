/** The clinic's printed stationery (A4): used for prescriptions and bills. */
export default function Letterhead({ clinic, sign, children }) {
  const [first, ...rest] = clinic.name.split(" ");
  return (
    <div className="sheet">
      <img className="lh-top" src="/letterhead/top.png" alt="" />
      <header className="lh-head">
        <img className="lh-logo" src="/letterhead/logo.png" alt="" />
        <div className="lh-name">
          <div className="lh-first">{first}</div>
          {rest.length > 0 && <div className="lh-rest">{rest.join(" ")}</div>}
          {clinic.tagline && <div className="lh-tag">{clinic.tagline}</div>}
        </div>
        <div className="lh-contact">
          {clinic.phone && <div className="lh-phone">☎ {clinic.phone}</div>}
          {clinic.hours.map((h) => <div key={h}>{h}</div>)}
        </div>
      </header>
      <div className="lh-body">
        <img className="lh-mark" src="/letterhead/watermark.png" alt="" />
        <div className="lh-content">{children}</div>
      </div>
      <div className="lh-foot">
        <address>{clinic.address}</address>
        <div className="lh-sign">{sign}</div>
      </div>
      <img className="lh-bottom" src="/letterhead/bottom.png" alt="" />
    </div>
  );
}
