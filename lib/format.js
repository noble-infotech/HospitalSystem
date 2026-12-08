export const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

export const age = (p) => p.age_years;

// Database DATETIME strings are UTC.
const parse = (v) => new Date(v.replace(" ", "T") + "Z");
export const fmtDate = (v) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" }).format(parse(v));
export const fmtDateTime = (v) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(parse(v));

export const nowTimeIST = () =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
// For DATE ("2026-12-08") and TIME ("17:30:00") columns, which have no time zone.
export const fmtDay = (v, extra) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric", ...extra }).format(new Date(`${v}T00:00:00Z`));
export function fmtTime(v) {
  const [h, m] = v.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "") && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
// UTC start (inclusive) and end (exclusive) of a range of clinic days.
export const utcRange = (from, to = from) =>
  [from, addDays(to, 1)].map((d) => new Date(`${d}T00:00:00+05:30`).toISOString().slice(0, 19).replace("T", " "));
export const fmtStamp = (v) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" }).format(parse(v));
export const fmtClock = (v) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(parse(v));
