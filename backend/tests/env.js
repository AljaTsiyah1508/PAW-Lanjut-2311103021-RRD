// Konfigurasi lingkungan pengujian. Wajib di-require PALING AWAL, sebelum src/app atau src/config/db,
// karena pool MySQL dibuat saat modul db pertama kali dimuat.
//
// Koneksi diambil dari backend/.env (DB_HOST, DB_USER, DB_PASSWORD, DB_PORT), lalu bisa ditimpa dengan
// TEST_DB_HOST / TEST_DB_PORT / TEST_DB_USER / TEST_DB_PASSWORD. Nama database SELALU database uji
// (default "rrd_test"), tidak pernah database utama "rrd".
require("dotenv").config({ path: require("path").join(__dirname, "../.env"), quiet: true });

const TEST_DB = process.env.TEST_DB_NAME || "rrd_test";
if (TEST_DB === "rrd" || TEST_DB === process.env.DB_NAME) {
  throw new Error(`TEST_DB_NAME tidak boleh sama dengan database utama (${TEST_DB})`);
}

process.env.NODE_ENV = "test";
process.env.DB_HOST = process.env.TEST_DB_HOST || process.env.DB_HOST || "localhost";
process.env.DB_PORT = process.env.TEST_DB_PORT || process.env.DB_PORT || "3306";
process.env.DB_USER = process.env.TEST_DB_USER || process.env.DB_USER || "root";
process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD ?? process.env.DB_PASSWORD ?? "";
process.env.DB_NAME = TEST_DB;
process.env.DB_SSL = "false";
process.env.JWT_SECRET = "jwt-secret-khusus-pengujian";

module.exports = { TEST_DB };
