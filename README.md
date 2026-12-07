# Nusantara Review

Platform ulasan dan rating destinasi wisata Indonesia. Wisatawan menulis ulasan, memberi rating, dan mengunggah foto. Pengelola destinasi mengelola informasi tempatnya dan menanggapi ulasan secara resmi. Admin memoderasi ulasan, destinasi, dan pengguna.

Data awal berisi **1.311 destinasi** dari seluruh Indonesia (Wikidata/Wikipedia), lengkap dengan foto, deskripsi, dan alamat dari OpenStreetMap.

## Fitur

**Wisatawan**
- Jelajah destinasi dengan pencarian, filter kategori/rating, dan urutan
- Rekomendasi berdasarkan minat
- Tulis, ubah, dan hapus ulasan beserta rating dan foto
- Tandai ulasan "Membantu", laporkan ulasan yang melanggar
- Simpan destinasi ke wishlist, notifikasi, profil publik

**Pengelola destinasi** (portal mitra)
- Dashboard: rata-rata rating, tren rating 6 bulan, ulasan terbaru
- Kelola destinasi milik sendiri: info, alamat (cari lokasi otomatis dari peta), harga, jam buka, galeri foto
- Ulasan & Rating: filter, tanggapan resmi dengan template cepat, ekspor CSV

**Admin**
- Dashboard statistik dan grafik
- Moderasi ulasan (laporan pengguna, rating rendah, ulasan berfoto)
- Kelola destinasi & mitra, kategori, dan pengguna

## Teknologi

| Bagian | Teknologi |
|---|---|
| Frontend | React 19, Vite, React Router, Axios, lucide-react |
| Backend | Node.js, Express 5, mysql2, JWT, bcrypt, multer |
| Database | MySQL 8 |
| Data peta | Nominatim (OpenStreetMap), tanpa API key |

## Kebutuhan

- [Node.js](https://nodejs.org) 20 atau lebih baru
- MySQL 8 (mis. lewat [Laragon](https://laragon.org) atau XAMPP)

## Cara menjalankan

### 1. Database

Impor file database (struktur + 1.311 destinasi, tanpa akun pengguna):

```bash
mysql -u root -p < backend/sql/database.sql
```

Atau buka `backend/sql/database.sql` di HeidiSQL / phpMyAdmin lalu jalankan. File ini membuat database `rrd`.

> Perhatian: bila database `rrd` sudah ada, tabel-tabelnya akan diganti.

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

Buka `.env`, isi password MySQL dan `JWT_SECRET`, lalu jalankan:

```bash
npm run dev               # atau: npm start
```

Backend berjalan di `http://localhost:5000`.

### 3. Frontend

Di terminal lain:

```bash
cd frontend
npm install
npm run dev
```

Buka `http://localhost:5173`.

### 4. Membuat akun admin

1. Daftar akun biasa lewat halaman **Daftar**.
2. Jadikan admin lewat MySQL:

   ```sql
   UPDATE rrd.users SET role = 'admin' WHERE email = 'email-anda@contoh.com';
   ```

3. Keluar lalu masuk lagi. Admin langsung diarahkan ke `/admin`.

Akun **pengelola** dibuat lewat halaman Masuk → kartu "Pengelola Destinasi Wisata?" (atau buka `/register?role=pengelola`). Admin dapat menautkan destinasi yang sudah ada ke akun pengelola di menu Kelola Destinasi & Mitra.

## Skrip data (opsional)

Jalankan dari folder `backend`:

| Perintah | Fungsi |
|---|---|
| `node src/scripts/syncWikidata.js 300` | Menambah destinasi baru dari Wikidata (tidak menimpa data yang ada) |
| `node src/scripts/enrichDestinations.js` | Melengkapi alamat, harga, dan jam buka yang kosong dari Wikidata/OpenStreetMap |
| `node src/scripts/resetPassword.js email@contoh.com` | Mengganti password satu akun |

Tambahkan `tes` di akhir untuk mencoba tanpa menyimpan, mis. `node src/scripts/enrichDestinations.js 20 tes`.

## Pengujian

Proyek ini punya dua jenis pengujian: **otomatis** (backend & frontend) dan **manual** (demo API lewat Thunder Client).

| Jenis | Lokasi | Perintah | Butuh |
|---|---|---|---|
| Backend (otomatis) | `backend/tests/` | `cd backend` lalu `npm test` | MySQL berjalan + `backend/.env` |
| Frontend (otomatis) | `frontend/tests/e2e/` | `cd frontend` lalu `npm run test:e2e` | Tidak butuh backend/MySQL |
| Demo API (manual) | `backend/thunder/` | Thunder Client di VS Code | Backend berjalan (`npm run dev`) |

### Backend: integrasi API

Memakai `node:test` + `supertest` dan memanggil MySQL sungguhan, mencakup auth, endpoint publik,
alur wisatawan (rating, ulasan, favorit, laporan, notifikasi), profil, portal pengelola, dan panel admin.

```bash
cd backend
npm test
```

- Setiap kali dijalankan, database uji **`rrd_test`** dibuat ulang dari `sql/database.sql`.
  Database utama `rrd` **tidak disentuh**.
- Koneksi diambil dari `backend/.env`. Bila MySQL untuk pengujian berbeda, timpa dengan
  `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD`, `TEST_DB_NAME`.
- `npm run test:db` hanya menyiapkan ulang database uji tanpa menjalankan test.

### Frontend: end-to-end (Playwright)

Menjalankan aplikasi di browser Chromium sungguhan: login & registrasi, hak akses per role, beranda,
jelajah (cari/filter), dan detail destinasi. Respons API di-mock (`frontend/tests/e2e/mock-api.js`),
jadi backend dan MySQL tidak perlu berjalan. Server Vite dinyalakan otomatis.

```bash
cd frontend
npm install
npx playwright install chromium   # sekali saja, mengunduh browser
npm run test:e2e                  # jalankan semua test
npm run test:e2e:ui               # mode interaktif
npm run test:e2e:report           # buka laporan HTML hasil run terakhir
```

### Menjalankan test dari VS Code

- **Sidebar Explorer → NPM SCRIPTS**: `backend/package.json` → `test`, atau `frontend/package.json` → `test:e2e`, klik ▶.
- **Ctrl+Shift+P → Tasks: Run Task**: pilih `BACKEND: Test (API + MySQL)`, `FRONTEND: Test E2E (Playwright)`,
  atau `Test Semua` (juga lewat `Ctrl+Shift+B`).
- **Panel Testing (ikon tabung)**: dengan ekstensi *Playwright Test for VS Code*, test frontend bisa dijalankan satu per satu.

### Demo manual API dengan Thunder Client

Koleksi siap pakai berisi 75 request dalam 7 folder, masing-masing dengan tab **Tests** yang memeriksa status code dan isi respons.

> Request ini memakai backend yang sedang berjalan dan database utama `rrd`, jadi datanya benar-benar berubah.
> Semua akun demo memakai email `demo.*@nusantara.test`. Jangan buat akun demo di database online/production,
> karena password demo tercantum di repositori.

**1. Impor (sekali saja)**

1. Pasang ekstensi **Thunder Client** di VS Code, lalu buka (ikon petir).
2. Tab **Collections** → menu `≡` → **Import** → pilih `backend/thunder/thunder-collection_Nusantara-Review-API.json`.
3. Tab **Env** → menu `≡` → **Import** → pilih `backend/thunder/thunder-environment_Nusantara-Review-Lokal.json`.
4. Klik kanan environment **Nusantara Review (Lokal)** → **Set Active**.

**2. Siapkan akun demo (sekali saja)**

1. Jalankan backend: `cd backend` lalu `npm run dev`.
2. Jalankan folder **00. Registrasi Akun Demo** (klik kanan folder → **Run All**).
3. Jadikan akun admin lewat MySQL:

   ```sql
   UPDATE rrd.users SET role = 'admin' WHERE email = 'demo.admin@nusantara.test';
   ```

Password semua akun demo ada di variabel environment `password`.

**3. Jalankan demo**

Jalankan folder **01. Login** lebih dulu (token tiap role tersimpan otomatis ke environment), lalu folder berikutnya berurutan:

| Folder | Isi |
|---|---|
| 00. Registrasi Akun Demo | Daftar wisatawan, pengelola, dan calon admin (sekali saja; berikutnya 409) |
| 01. Login | Login 3 role, simpan token & id |
| 02. Publik | Health, kategori, cari/filter destinasi, detail, beranda, rekomendasi |
| 03. Wisatawan | Rating, ulasan, favorit, profil, "membantu", laporan, notifikasi |
| 04. Validasi & Keamanan | Request yang harus ditolak: 400, 401, 403, 404, 409, uji SQL injection |
| 05. Pengelola | Tambah/ubah/hapus destinasi milik sendiri, tanggapi ulasan |
| 06. Admin | Kelola user, kategori, pemilik destinasi, moderasi laporan & ulasan |

Data yang dibuat di folder 05 dan 06 (destinasi, user, dan kategori demo) dihapus lagi di akhir folder yang sama.
Panduan lengkap ada di [`backend/thunder/README.md`](backend/thunder/README.md).

## Struktur folder

```
backend/
  sql/            database.sql (impor awal), admin.sql (indeks opsional)
  src/
    controllers/  admin/ pengelola/ wisatawan/ shared/
    routes/       admin/ pengelola/ wisatawan/ shared/
    services/     logika bersama (destinasi, galeri, laporan, tanggapan, peta)
    middleware/   auth, role, upload foto
    scripts/      impor & perawatan data
  tests/          pengujian otomatis API (node:test + supertest)
  thunder/        koleksi Thunder Client untuk demo manual API
  uploads/        foto unggahan (dibuat otomatis, tidak ikut Git)
frontend/
  src/
    pages/        admin/ pengelola/ wisatawan/ auth/
    components/   common/ wisatawan/
    layouts/  routes/  styles/  utils/
  tests/e2e/      pengujian end-to-end Playwright
.vscode/          task & panel untuk menjalankan test dari VS Code
```

Endpoint API: `/api/*` (publik & wisatawan), `/api/manage/*` (pengelola), `/api/admin/*` (admin).

## Catatan

- Harga tiket dan jam buka yang belum diisi pengelola ditampilkan sebagai **perkiraan** berdasarkan jenis tempat, dengan label jelas.
- Alamat backend di frontend diatur di `frontend/src/api/axios.js` dan `frontend/src/utils/helpers.js` (bawaan `http://localhost:5000`).

## Sumber data & lisensi data

- Destinasi, deskripsi, dan foto: [Wikidata](https://www.wikidata.org) & [Wikipedia](https://id.wikipedia.org) (CC BY-SA), foto dari [Wikimedia Commons](https://commons.wikimedia.org).
- Alamat, koordinat, dan sebagian jam buka: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).
