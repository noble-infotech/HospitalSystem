import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";

const derive = promisify(scrypt);

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password, stored) {
  const [, salt, hex] = stored.split("$");
  const expected = Buffer.from(hex, "hex");
  const key = await derive(password, Buffer.from(salt, "hex"), expected.length);
  return timingSafeEqual(key, expected);
}

let common;
function isCommon(password) {
  common ??= new Set(gunzipSync(readFileSync(join(process.cwd(), "lib", "common-passwords.txt.gz"))).toString().split("\n").map((l) => l.trim()));
  return common.has(password.toLowerCase().trim());
}

// How alike two strings are, from the letters they share (0 to 1).
function likeness(a, b) {
  const left = {};
  for (const ch of b) left[ch] = (left[ch] || 0) + 1;
  let shared = 0;
  for (const ch of a) if (left[ch] > 0) { left[ch]--; shared++; }
  return (2 * shared) / (a.length + b.length);
}

/** The same four rules as the Django app. `user` holds username, first_name, last_name, email. */
export function passwordProblem(password, user = {}) {
  if (typeof password !== "string" || password.length < 8) return "This password is too short. It must contain at least 8 characters.";
  const lower = password.toLowerCase();
  for (const field of ["username", "first_name", "last_name", "email"]) {
    const value = String(user[field] || "").toLowerCase();
    if (!value) continue;
    if ([value, ...value.split(/\W+/)].some((part) => part && likeness(lower, part) >= 0.7))
      return `The password is too similar to the ${field.replace("_", " ")}.`;
  }
  if (isCommon(password)) return "This password is too common.";
  if (/^\d+$/.test(password)) return "This password is entirely numeric.";
  return null;
}
