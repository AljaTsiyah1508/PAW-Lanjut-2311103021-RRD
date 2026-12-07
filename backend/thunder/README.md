# Koleksi Thunder Client: Nusantara Review API

Pengujian manual (demo) backend lewat ekstensi **Thunder Client** di VS Code.
Pengujian otomatis ada di `backend/tests` (`npm test`).

> Request di sini memakai backend yang sedang berjalan dan database utama `rrd`, jadi datanya benar-benar berubah
> (akun demo, ulasan, destinasi demo). Semua data demo dibuat dengan email `demo.*@nusantara.test`.

## Impor (sekali saja)

1. Buka Thunder Client (ikon petir di sidebar).
2. Tab **Collections** → menu `≡` → **Import** → pilih `thunder-collection_Nusantara-Review-API.json`.
3. Tab **Env** → menu `≡` → **Import** → pilih `thunder-environment_Nusantara-Review-Lokal.json`.
4. Klik environment **Nusantara Review (Lokal)** → **Set Active**.

## Menyiapkan akun demo (sekali saja)

1. Jalankan backend: `cd backend && npm run dev`.
2. Jalankan folder **00. Registrasi Akun Demo** (klik kanan folder → **Run All**).
3. Jadikan akun admin lewat MySQL (HeidiSQL / terminal):

   ```sql
   UPDATE rrd.users SET role = 'admin' WHERE email = 'demo.admin@nusantara.test';
   ```

Password semua akun demo ada di variabel environment `password` (`DemoNusantara123!`).

## Demo

1. Jalankan folder **01. Login**: token ketiga role tersimpan otomatis ke environment.
2. Jalankan folder lain berurutan (02 → 06), per request atau **Run All** per folder.
   Atau klik kanan koleksi → **Run All** (folder 00 akan gagal 409 karena akun sudah ada, itu wajar).

| Folder | Isi |
|---|---|
| 00. Registrasi Akun Demo | Daftar wisatawan, pengelola, calon admin |
| 01. Login | Login 3 role, simpan token & id |
| 02. Publik | Health, kategori, cari/filter destinasi, detail, beranda, rekomendasi |
| 03. Wisatawan | Rating, ulasan, favorit, profil, membantu, laporan, notifikasi |
| 04. Validasi & Keamanan | Request yang harus ditolak: 400, 401, 403, 404, 409, SQL injection |
| 05. Pengelola | Tambah/ubah/hapus destinasi milik sendiri, tanggapi ulasan |
| 06. Admin | Kelola user, kategori, pemilik destinasi, moderasi laporan & ulasan |

Setiap request punya tab **Tests** (status code dan isi respons yang diharapkan) dan beberapa
menyimpan nilai ke environment (`token_*`, `destId`, `reviewId`, `myDestId`, dan lain-lain) untuk request berikutnya.
Data yang dibuat di folder 05 dan 06 (destinasi, user, kategori demo) dihapus lagi di akhir folder yang sama.
