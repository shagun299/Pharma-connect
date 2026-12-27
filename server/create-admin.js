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
  const hash = await bcrypt.hash(password,12);
  const existing = await pool.query("SELECT id,role FROM users WHERE email=$1",[email]);
  if (existing.rowCount) {
    if (existing.rows[0].role !== "admin") {
      throw new Error("The configured admin email already belongs to a non-admin account. Choose a separate admin email.");
    }
    await pool.query("UPDATE users SET password_hash=$1,status='active',updated_at=NOW() WHERE id=$2",[hash,existing.rows[0].id]);
  } else {
    await pool.query(
      "INSERT INTO users (email,password_hash,full_name,role,status) VALUES ($1,$2,$3,'admin','active')",
      [email,hash,"Pharma Connect Admin"]
    );
  }
  console.log("Admin account is ready for " + email);
} catch (error) {
  console.error("Admin setup failed:",error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
