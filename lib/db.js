import mysql from "mysql2/promise";

function createPool() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    // Cloud databases need an encrypted connection.
    ssl: process.env.DB_SSL === "true" ? { minVersion: "TLSv1.2" } : undefined,
    connectionLimit: 5,
    charset: "utf8mb4",
    dateStrings: true,
    timezone: "Z",
  });
  // CURRENT_TIMESTAMP must produce UTC whatever the server's own time zone is.
  pool.on("connection", (c) => c.query("SET time_zone = '+00:00'"));
  return pool;
}

export const pool = (globalThis.__clinicPool ??= createPool());

export async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/** Runs fn(q) in one transaction; q works like query(). */
export async function tx(fn) {
  const connection = await pool.getConnection();
  const q = async (sql, params = []) => (await connection.execute(sql, params))[0];
  try {
    await connection.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
    await connection.beginTransaction();
    const result = await fn(q);
    await connection.commit();
    return result;
  } catch (e) {
    await connection.rollback();
    throw e;
  } finally {
    connection.release();
  }
}
