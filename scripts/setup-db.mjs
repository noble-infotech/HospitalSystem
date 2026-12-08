// Local setup: creates the tables in an empty database. `--demo` adds test logins (never on the live server).
import { readFileSync } from "node:fs";
import mysql from "mysql2/promise";
import { demo } from "./demo.mjs";

const db = await mysql.createConnection({
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER,
  password: process.env.DB_PASSWORD, database: process.env.DB_NAME, multipleStatements: true, charset: "utf8mb4",
  ssl: process.env.DB_SSL === "true" ? { minVersion: "TLSv1.2" } : undefined,
});
const [tables] = await db.query("SHOW TABLES LIKE 'users'");
if (!tables.length) {
  await db.query(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  console.log("Tables created.");
}
// Databases made by an earlier version.
const [email] = await db.query("SHOW COLUMNS FROM users LIKE 'email'");
if (!email.length) {
  await db.query("ALTER TABLE users ADD COLUMN email VARCHAR(254) NOT NULL DEFAULT '' AFTER phone");
  console.log("Added the staff email column.");
}
await db.query(`CREATE TABLE IF NOT EXISTS reminder_calls (
  appointment_id BIGINT NOT NULL, party ENUM('patient','doctor') NOT NULL, status VARCHAR(10) NOT NULL,
  detail VARCHAR(255) NOT NULL DEFAULT '', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (appointment_id, party), FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
// Age is now entered directly; work it out once for patients registered with only a date of birth.
const [aged] = await db.query(
  "UPDATE patients SET age_years = TIMESTAMPDIFF(YEAR, date_of_birth, CURDATE()) WHERE age_years IS NULL AND date_of_birth IS NOT NULL");
if (aged.affectedRows) console.log(`Filled in the age of ${aged.affectedRows} patient(s).`);
console.log("Database is up to date.");
if (process.argv.includes("--demo")) await demo(db);
await db.end();
