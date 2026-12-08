// Used by both the form (browser) and the API (server).
export const GENDERS = [["M", "Male"], ["F", "Female"], ["O", "Other"]];
export const BLOOD_GROUPS = [["", "Unknown"], ...["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((g) => [g, g])];
export const TOBACCO = [["", "None"], ["smoking", "Smokes"], ["chewing", "Chews tobacco / gutka / paan"], ["both", "Smokes and chews"]];

export const ALERTS = [
  ["has_diabetes", "Diabetes"],
  ["has_hypertension", "High blood pressure"],
  ["has_heart_condition", "Heart disease / stent / pacemaker"],
  ["on_blood_thinners", "Takes blood thinners (aspirin, clopidogrel, warfarin)"],
  ["has_bleeding_disorder", "Bleeding disorder"],
  ["has_asthma", "Asthma / breathing problems"],
  ["has_epilepsy", "Epilepsy / fits"],
  ["has_thyroid_disorder", "Thyroid disorder"],
  ["has_infectious_disease", "Hepatitis B/C, HIV or TB"],
  ["takes_bisphosphonates", "Osteoporosis medicine (bisphosphonates)"],
  ["is_pregnant", "Pregnant or breastfeeding"],
];

export const TEXT_FIELDS = {
  first_name: ["First name", 60], last_name: ["Last name", 60], phone: ["Phone", 15], email: ["Email", 254],
  address: ["Address", 2000], referred_by: ["Referred by / heard about us from", 100],
  allergies: ["Allergies", 2000], current_medications: ["Current medications", 2000],
  medical_history: ["Other medical history", 2000], dental_history: ["Past dental treatment", 5000],
  emergency_contact_name: ["Emergency contact name", 100], emergency_contact_phone: ["Emergency contact phone", 15],
  abha_number: ["ABHA number", 20],
};
