// Clinic rules shared by the browser and the server.
export const STATUS = {
  scheduled: "Scheduled", checked_in: "Waiting", in_consultation: "With doctor",
  completed: "Completed", cancelled: "Cancelled", no_show: "No-show",
};
export const TRANSITIONS = {
  scheduled: ["checked_in", "cancelled", "no_show"],
  checked_in: ["in_consultation", "cancelled", "no_show"],
  in_consultation: ["completed"],
  completed: [], cancelled: [], no_show: [],
};
export const VISIT_REASONS = ["Toothache", "Check-up", "Cleaning / scaling", "Filling", "Root canal sitting", "Extraction",
  "Crown / bridge", "Braces review", "Denture", "Bleeding gums", "Sensitivity", "Broken tooth", "Follow-up", "Implant review"];
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const isAdmin = (u) => u.role === "admin";
export const canSeeClinical = (u) => ["admin", "doctor", "nurse"].includes(u.role);
export const canSeeCollections = (u) => ["admin", "receptionist"].includes(u.role);
export const canMarkDone = (u) => ["admin", "doctor"].includes(u.role);
export const isOwnDoctor = (u, doctorId) => u.role === "doctor" && u.doctor_id === doctorId;

// ---- dental chart (FDI numbering): [right half, left half]
const range = (from, to) => {
  const out = [];
  for (let n = from; from > to ? n >= to : n <= to; n += from > to ? -1 : 1) out.push(String(n));
  return out;
};
export const PERMANENT = [[range(18, 11), range(21, 28)], [range(48, 41), range(31, 38)]];
export const PRIMARY = [[range(55, 51), range(61, 65)], [range(85, 81), range(71, 75)]];
export const ALL_TEETH = new Set([...PERMANENT, ...PRIMARY].flat(2));
export const CONDITIONS = [
  ["caries", "Decay / caries", "C", "problem"], ["fractured", "Fractured", "Fr", "problem"],
  ["rootstump", "Root stump", "RS", "problem"], ["mobile", "Mobile", "Mo", "problem"],
  ["impacted", "Impacted", "Im", "problem"], ["sensitive", "Sensitive", "S", "problem"],
  ["extract", "To be extracted", "X", "problem"], ["filled", "Filled", "F", "treated"],
  ["rct", "Root canal treated", "RCT", "treated"], ["crown", "Crown / bridge", "Cr", "treated"],
  ["implant", "Implant", "Imp", "treated"], ["missing", "Missing", "M", "missing"],
];

// ---- billing
export const CATEGORIES = [
  ["diagnostic", "Consultation & X-rays"], ["preventive", "Cleaning & prevention"], ["restorative", "Fillings"],
  ["endodontic", "Root canal"], ["periodontic", "Gum treatment"], ["prosthodontic", "Crowns, bridges & dentures"],
  ["surgery", "Extractions & surgery"], ["implant", "Implants"], ["orthodontic", "Braces & aligners"],
  ["cosmetic", "Cosmetic"], ["pediatric", "Children's dentistry"], ["other", "Other"],
];
// "bank" and "other" are only there to label payments recorded earlier.
export const MODES = [["cash", "Cash"], ["upi", "GPay"], ["card", "Card"], ["bank", "Bank transfer"], ["other", "Other"]];
export const PAY_MODES = MODES.slice(0, 3);
export const BILL_STATUS = { cancelled: "Cancelled", paid: "Paid", partial: "Part paid", unpaid: "Unpaid" };

/** Money is added up in whole paise to avoid rounding errors. */
export const paise = (v) => Math.round(Number(v || 0) * 100);
export const rupees = (p) => (p / 100).toFixed(2);
export function billStatus(total, paid, cancelled) {
  if (cancelled) return "cancelled";
  if (paise(paid) >= paise(total)) return "paid";
  return paise(paid) > 0 ? "partial" : "unpaid";
}
export function inr(value) {
  const p = paise(value);
  const text = (Math.abs(p) / 100).toLocaleString("en-IN", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 });
  return `${p < 0 ? "−" : ""}₹${text}`;
}
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve",
  "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const belowHundred = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : ""));
function words(n) {
  if (n === 0) return "Zero";
  const parts = [];
  for (const [size, name] of [[1e7, "Crore"], [1e5, "Lakh"], [1000, "Thousand"], [100, "Hundred"]]) {
    if (n >= size) { parts.push(`${words(Math.floor(n / size))} ${name}`); n %= size; }
  }
  if (n) parts.push(belowHundred(n));
  return parts.join(" ");
}
export function amountInWords(value) {
  const p = Math.abs(paise(value));
  const extra = p % 100 ? ` and ${belowHundred(p % 100)} Paise` : "";
  return `Rupees ${words(Math.floor(p / 100))}${extra} Only`;
}
export function financialYear(day) {
  const [y, m] = day.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}
export const billNumber = (b) => `${b.fy}/${String(b.seq).padStart(4, "0")}`;
