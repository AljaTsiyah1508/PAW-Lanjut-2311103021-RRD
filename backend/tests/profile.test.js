const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { api, auth, db, PASSWORD, seedAccounts, login } = require("./helpers");

describe("Profil", () => {
  let tokens;
  const T = () => auth(tokens.wisatawan);
  before(async () => ({ tokens } = await seedAccounts()));
  after(() => db.end());

  it("GET /api/profile", async () => {
    const res = await api().get("/api/profile").set(T());
    assert.equal(res.status, 200);
    assert.equal(res.body.profile.name, "Budi Santoso");
    assert.equal(res.body.profile.password, undefined);
    assert.ok(Array.isArray(res.body.interestOptions));
  });

  it("nama terlalu pendek ditolak", async () => {
    const res = await api().put("/api/profile").set(T()).send({ name: "B" });
    assert.equal(res.status, 400);
  });

  it("format username salah ditolak", async () => {
    const res = await api().put("/api/profile").set(T()).send({ name: "Budi", username: "Budi Ganteng!" });
    assert.equal(res.status, 400);
  });

  it("username milik orang lain ditolak (409)", async () => {
    const res = await api().put("/api/profile").set(T()).send({ name: "Budi", username: "rina" });
    assert.equal(res.status, 409);
    assert.equal(res.body.message, "Username sudah dipakai");
  });

  it("update profil berhasil (username dinormalisasi)", async () => {
    const res = await api().put("/api/profile").set(T()).send({ name: "Budi S.", username: "@Budi_Baru", city: "Malang" });
    assert.equal(res.status, 200);
    assert.equal(res.body.profile.name, "Budi S.");
    assert.equal(res.body.profile.username, "budi_baru");
  });

  it("profil publik via username", async () => {
    let res = await api().get("/api/users/budi_baru");
    assert.equal(res.status, 200);
    res = await api().get("/api/users/tidak_ada_orangnya");
    assert.equal(res.status, 404);
  });

  describe("ganti kata sandi", () => {
    it("kata sandi lama salah ditolak", async () => {
      const res = await api().put("/api/profile/password").set(T()).send({ current_password: "salah12345", new_password: "BaruSekali123" });
      assert.equal(res.status, 400);
      assert.equal(res.body.message, "Kata sandi lama salah");
    });

    it("kata sandi baru < 8 ditolak", async () => {
      const res = await api().put("/api/profile/password").set(T()).send({ current_password: PASSWORD, new_password: "pendek" });
      assert.equal(res.status, 400);
    });

    it("berhasil, lalu login hanya dengan sandi baru", async () => {
      const res = await api().put("/api/profile/password").set(T()).send({ current_password: PASSWORD, new_password: "BaruSekali123" });
      assert.equal(res.status, 200);
      await assert.rejects(login("budi@test.id", PASSWORD));
      assert.ok(await login("budi@test.id", "BaruSekali123"));
    });
  });

  describe("ganti email", () => {
    it("format salah ditolak", async () => {
      const res = await api().put("/api/profile/email").set(T()).send({ email: "bukan-email", current_password: "BaruSekali123" });
      assert.equal(res.status, 400);
    });

    it("sandi salah ditolak", async () => {
      const res = await api().put("/api/profile/email").set(T()).send({ email: "budi2@test.id", current_password: "salah12345" });
      assert.equal(res.status, 400);
    });

    it("email milik akun lain ditolak (409)", async () => {
      const res = await api().put("/api/profile/email").set(T()).send({ email: "rina@test.id", current_password: "BaruSekali123" });
      assert.equal(res.status, 409);
    });

    it("berhasil", async () => {
      const res = await api().put("/api/profile/email").set(T()).send({ email: "budi2@test.id", current_password: "BaruSekali123" });
      assert.equal(res.status, 200);
      assert.ok(await login("budi2@test.id", "BaruSekali123"));
    });
  });
});
