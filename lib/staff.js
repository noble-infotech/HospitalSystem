import { ApiError, text } from "./api";
import { hashPassword, passwordProblem } from "./password";
import { tx } from "./db";

const ROLES = ["admin", "doctor", "receptionist", "nurse"];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveStaff(body, id, actingUser) {
  const u = {
    first_name: text(body.first_name, 150), last_name: text(body.last_name, 150), username: text(body.username, 150),
    phone: text(body.phone, 15), email: text(body.email, 254), role: String(body.role), is_active: body.is_active ? 1 : 0,
  };
  const password = String(body.password ?? "").slice(0, 200);
  const errors = [];
  if (!u.first_name) errors.push("First name is required.");
  if (!/^[A-Za-z0-9._-]+$/.test(u.username)) errors.push("Username: letters, numbers and . _ - only.");
  if (u.phone && !/^\+?[0-9]{10,13}$/.test(u.phone)) errors.push("Enter a valid phone number (10–13 digits).");
  if (!ROLES.includes(u.role)) errors.push("Choose a role.");
  if (u.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email)) errors.push("Enter a valid email address.");
  if ((!id || password) && passwordProblem(password, u)) errors.push(`Password: ${passwordProblem(password, u)}`);
  if (id === actingUser.id && (!u.is_active || u.role !== "admin"))
    errors.push("You can't deactivate your own account or remove your own admin role.");

  const d = body.doctor || {};
  const hours = Array.isArray(body.availability) ? body.availability : [];
  const fee = Number(d.consultation_fee || 0);
  const slot = Number(d.slot_minutes || 15);
  if (u.role === "doctor") {
    if (!(fee >= 0 && fee < 1000000)) errors.push("Enter a valid consultation fee.");
    if (!(Number.isInteger(slot) && slot >= 5 && slot <= 240)) errors.push("Slot length must be 5 to 240 minutes.");
    for (const h of hours) {
      if (!(Number.isInteger(Number(h.weekday)) && h.weekday >= 0 && h.weekday <= 6) || !TIME.test(h.start_time) || !TIME.test(h.end_time))
        errors.push("Fill in the day, start and end of every working block.");
      else if (h.start_time >= h.end_time) errors.push("End time must be after start time.");
    }
  }
  if (errors.length) throw new ApiError(400, [...new Set(errors)].join(" "));
  const hash = password ? await hashPassword(password) : null;

  try {
    return await tx(async (q) => {
      let userId = id;
      if (id) {
        if (!(await q("SELECT 1 FROM users WHERE id = ?", [id])).length) throw new ApiError(404, "Staff member not found.");
        await q("UPDATE users SET first_name=?, last_name=?, username=?, phone=?, email=?, role=?, is_active=? WHERE id=?", [...Object.values(u), id]);
        if (hash) await q("UPDATE users SET password_hash = ? WHERE id = ?", [hash, id]);
        // Log the person out everywhere if their access changed.
        if (id !== actingUser.id && (hash || !u.is_active)) await q("DELETE FROM sessions WHERE user_id = ?", [id]);
      } else {
        const r = await q("INSERT INTO users (first_name, last_name, username, phone, email, role, is_active, password_hash) VALUES (?,?,?,?,?,?,?,?)",
          [...Object.values(u), hash]);
        userId = r.insertId;
      }
      const [doctor] = await q("SELECT id FROM doctors WHERE user_id = ?", [userId]);
      if (u.role === "doctor") {
        const values = [text(d.specialization, 100) || "Dental Surgeon", text(d.qualification, 100), text(d.registration_number, 50), fee, slot, u.is_active];
        let doctorId = doctor?.id;
        if (doctorId) {
          await q("UPDATE doctors SET specialization=?, qualification=?, registration_number=?, consultation_fee=?, slot_minutes=?, is_active=? WHERE id=?", [...values, doctorId]);
        } else {
          doctorId = (await q("INSERT INTO doctors (specialization, qualification, registration_number, consultation_fee, slot_minutes, is_active, user_id) VALUES (?,?,?,?,?,?,?)", [...values, userId])).insertId;
        }
        await q("DELETE FROM doctor_availability WHERE doctor_id = ?", [doctorId]);
        for (const h of hours)
          await q("INSERT INTO doctor_availability (doctor_id, weekday, start_time, end_time) VALUES (?,?,?,?)", [doctorId, Number(h.weekday), h.start_time, h.end_time]);
      } else if (doctor) {
        await q("UPDATE doctors SET is_active = 0 WHERE id = ?", [doctor.id]); // keep history, hide from booking
      }
      return { id: userId };
    });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") throw new ApiError(400, "That username is already taken.");
    throw e;
  }
}
