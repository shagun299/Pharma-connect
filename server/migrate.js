import "dotenv/config";
import { ensureSchema, pool } from "./db.js";

try {
  await ensureSchema();
  console.log("Pharma Connect database schema is ready.");
} catch (error) {
  console.error("Database migration failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
