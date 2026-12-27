import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool } from "./db.js";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 14) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD with at least 14 characters.");
  process.exit(1);
}

try {
  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    "INSERT INTO users (email,password_hash,full_name,role,status) VALUES ($1,$2,$3,'admin','active') ON CONFLICT (email) DO NOTHING",
    [email, hash, "Pharma Connect Admin"]
  );
  const result = await pool.query("SELECT role,status FROM users WHERE email=$1", [email]);
  if (result.rows[0]?.role !== "admin" || result.rows[0]?.status !== "active") {
    throw new Error("The configured admin email already belongs to a non-admin or inactive account.");
  }
  console.log("Admin account is ready for " + email);
} catch (error) {
  console.error("Admin setup failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
