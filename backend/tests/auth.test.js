const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const { api, auth, db, PASSWORD, seedAccounts } = require("./helpers");

after(() => db.end());

describe("Auth: registrasi", () => {
  before(seedAccounts);

  it("berhasil membuat akun wisatawan + token + notifikasi selamat datang", async () => {
    const res = await api()
      .post("/api/auth/register")
      .send({ name: "Citra Dewi", email: "citra@test.id", password: PASSWORD, phone: "+6281234567890" });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, "wisatawan");
    assert.ok(res.body.token);

    const [[u]] = await db.query("SELECT password, phone FROM users WHERE email = 'citra@test.id'");
    assert.notEqual(u.password, PASSWORD, "password harus di-hash");
    assert.match(u.password, /^\$2[aby]\$/);
    assert.equal(u.phone, "+6281234567890");

    const [n] = await db.query("SELECT type FROM notifications WHERE user_id = ?", [res.body.user.id]);
    assert.deepEqual(n.map((x) => x.type), ["welcome"]);
  });

  it("role admin lewat register publik diturunkan menjadi wisatawan", async () => {
    const res = await api()
      .post("/api/auth/register")
      .send({ name: "Penyusup", email: "hack@test.id", password: PASSWORD, role: "admin" });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, "wisatawan");
  });

  it("bisa mendaftar sebagai pengelola", async () => {
    const res = await api()
      .post("/api/auth/register")
      .send({ name: "Mitra Baru", email: "mitra@test.id", password: PASSWORD, role: "pengelola" });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, "pengelola");
  });

  it("menolak data tidak lengkap (400)", async () => {
    const res = await api().post("/api/auth/register").send({ email: "x@test.id" });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, "Nama, email, dan password wajib diisi");
  });

  it("menolak password < 8 karakter (400)", async () => {
    const res = await api().post("/api/auth/register").send({ name: "A B", email: "y@test.id", password: "1234567" });
    assert.equal(res.status, 400);
    assert.equal(res.body.message, "Password minimal 8 karakter");
  });

  it("menolak email yang sudah terdaftar (409)", async () => {
    const res = await api().post("/api/auth/register").send({ name: "Budi", email: "budi@test.id", password: PASSWORD });
    assert.equal(res.status, 409);
    assert.equal(res.body.message, "Email sudah terdaftar");
  });
});

describe("Auth: login & /me", () => {
  let users;
  before(async () => ({ users } = await seedAccounts()));

  for (const id of ["budi@test.id", "budi", "@budi", "  budi@test.id  "]) {
    it(`login dengan "${id}" berhasil`, async () => {
      const res = await api().post("/api/auth/login").send({ email: id, password: PASSWORD });
      assert.equal(res.status, 200);
      assert.equal(res.body.user.email, "budi@test.id");
      const payload = jwt.verify(res.body.token, process.env.JWT_SECRET);
      assert.equal(payload.id, users.wisatawan.id);
      assert.equal(payload.role, "wisatawan");
    });
  }

  it("password salah ditolak (401)", async () => {
    const res = await api().post("/api/auth/login").send({ email: "budi@test.id", password: "salah12345" });
    assert.equal(res.status, 401);
    assert.equal(res.body.message, "Email/username atau password salah");
  });

  it("akun tidak ada ditolak (401)", async () => {
    const res = await api().post("/api/auth/login").send({ email: "tidakada@test.id", password: PASSWORD });
    assert.equal(res.status, 401);
  });

  it("field kosong ditolak (400)", async () => {
    const res = await api().post("/api/auth/login").send({ email: "", password: "" });
    assert.equal(res.status, 400);
  });

  it("/me tanpa token → 401", async () => {
    const res = await api().get("/api/auth/me");
    assert.equal(res.status, 401);
    assert.equal(res.body.message, "Token tidak ditemukan");
  });

  it("/me dengan token palsu → 401", async () => {
    const forged = jwt.sign({ id: users.admin.id, role: "admin" }, "secret-lain");
    const res = await api().get("/api/auth/me").set(auth(forged));
    assert.equal(res.status, 401);
    assert.equal(res.body.message, "Token tidak valid atau kedaluwarsa");
  });

  it("/me dengan token kedaluwarsa → 401", async () => {
    const expired = jwt.sign({ id: users.wisatawan.id, role: "wisatawan" }, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await api().get("/api/auth/me").set(auth(expired));
    assert.equal(res.status, 401);
  });

  it("/me valid mengembalikan profil tanpa password", async () => {
    const { body } = await api().post("/api/auth/login").send({ email: "budi@test.id", password: PASSWORD });
    const res = await api().get("/api/auth/me").set(auth(body.token));
    assert.equal(res.status, 200);
    assert.equal(res.body.name, "Budi Santoso");
    assert.equal(res.body.password, undefined);
  });
});
