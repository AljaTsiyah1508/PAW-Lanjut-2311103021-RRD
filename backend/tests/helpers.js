require("./env");
const bcrypt = require("bcryptjs");
const request = require("supertest");
const app = require("../src/app");
const db = require("../src/config/db");

const PASSWORD = "Rahasia123!";

// Tabel data pengguna yang dikosongkan sebelum tiap file test (destinasi & kategori bawaan tetap)
const USER_TABLES = [
  "review_reports",
  "review_replies",
  "review_helpful",
  "notifications",
  "photos",
  "favorites",
  "ratings",
  "reviews",
  "users",
];

async function resetUserData() {
  await db.query("SET FOREIGN_KEY_CHECKS = 0");
  for (const t of USER_TABLES) await db.query(`TRUNCATE TABLE \`${t}\``);
  await db.query("UPDATE destinations SET owner_id = NULL");
  await db.query("DELETE FROM destinations WHERE source = 'manual'");
  await db.query("SET FOREIGN_KEY_CHECKS = 1");
}

let hash;
async function createUser({ name, email, username = null, role = "wisatawan" }) {
  hash ||= await bcrypt.hash(PASSWORD, 4);
  const [r] = await db.query(
    "INSERT INTO users (name, email, username, role, password) VALUES (?, ?, ?, ?, ?)",
    [name, email, username, role, hash],
  );
  return { id: r.insertId, name, email, username, role };
}

async function login(email, password = PASSWORD) {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (res.status !== 200) throw new Error(`Login ${email} gagal: ${res.status} ${res.text}`);
  return res.body.token;
}

// Siapkan 3 akun (wisatawan, pengelola, admin) + token login masing-masing
async function seedAccounts() {
  await resetUserData();
  const users = {
    wisatawan: await createUser({ name: "Budi Santoso", email: "budi@test.id", username: "budi" }),
    wisatawan2: await createUser({ name: "Rina Wati", email: "rina@test.id", username: "rina" }),
    pengelola: await createUser({ name: "Sari Mitra", email: "sari@test.id", username: "sari", role: "pengelola" }),
    admin: await createUser({ name: "Admin Utama", email: "admin@test.id", username: "admin", role: "admin" }),
  };
  const tokens = {};
  for (const [k, u] of Object.entries(users)) tokens[k] = await login(u.email);
  return { users, tokens };
}

// Ambil id destinasi bawaan (pertama) dari database uji
async function anyDestinationIds(n = 2) {
  const [rows] = await db.query("SELECT id, name FROM destinations ORDER BY id LIMIT ?", [n]);
  return rows;
}

const api = () => request(app);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { app, db, api, auth, PASSWORD, resetUserData, createUser, login, seedAccounts, anyDestinationIds };
