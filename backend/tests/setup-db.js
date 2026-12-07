// Membuat ulang database uji (default "rrd_test") dari sql/database.sql.
// Database utama "rrd" tidak disentuh: nama database di file SQL diganti sebelum dijalankan.
// Dijalankan otomatis oleh `npm test` sebelum pengujian.
const fs = require("fs");
const path = require("path");
const { TEST_DB } = require("./env");
const mysql = require("mysql2/promise");

(async () => {
  const sql = fs
    .readFileSync(path.join(__dirname, "../sql/database.sql"), "utf8")
    .replace(/CREATE DATABASE IF NOT EXISTS rrd\b/, `CREATE DATABASE IF NOT EXISTS \`${TEST_DB}\``)
    .replace(/^USE rrd;/m, `USE \`${TEST_DB}\`;`);
  if (/\brrd\b/.test(sql.split("\n").filter((l) => /^(CREATE DATABASE|USE)\b/.test(l)).join("\n"))) {
    throw new Error("Gagal mengganti nama database di database.sql");
  }

  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true,
  });
  await conn.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\``);
  await conn.query(sql);
  const [[{ n }]] = await conn.query(`SELECT COUNT(*) AS n FROM \`${TEST_DB}\`.destinations`);
  await conn.end();
  console.log(`Database uji "${TEST_DB}" siap (${n} destinasi) di ${process.env.DB_HOST}:${process.env.DB_PORT}`);
})().catch((err) => {
  console.error(`Gagal menyiapkan database uji: ${err.message}`);
  console.error("Pastikan MySQL berjalan dan kredensial di backend/.env (atau TEST_DB_*) benar.");
  process.exit(1);
});
