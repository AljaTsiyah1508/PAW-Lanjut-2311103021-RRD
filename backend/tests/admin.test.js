const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { api, auth, db, PASSWORD, seedAccounts, anyDestinationIds, login } = require("./helpers");

describe("Panel admin (/api/admin)", () => {
  let users, tokens, dest;
  const A = () => auth(tokens.admin);

  before(async () => {
    ({ users, tokens } = await seedAccounts());
    [dest] = await anyDestinationIds(1);
  });
  after(() => db.end());

  describe("hak akses", () => {
    it("wisatawan & pengelola ditolak (403)", async () => {
      for (const t of [tokens.wisatawan, tokens.pengelola]) {
        const res = await api().get("/api/admin/summary").set(auth(t));
        assert.equal(res.status, 403);
      }
    });

    it("admin boleh membuka summary & statistik", async () => {
      for (const url of ["/api/admin/summary", "/api/admin/users/stats", "/api/admin/destinations/stats", "/api/admin/reviews/stats"]) {
        const res = await api().get(url).set(A());
        assert.equal(res.status, 200, url);
      }
    });

    it("token admin yang akunnya sudah dihapus → 401", async () => {
      const ghost = await require("./helpers").createUser({ name: "Admin Hantu", email: "ghost@test.id", role: "admin" });
      const token = await login("ghost@test.id");
      await db.query("DELETE FROM users WHERE id = ?", [ghost.id]);
      const res = await api().get("/api/admin/summary").set(auth(token));
      assert.equal(res.status, 401);
    });
  });

  describe("kelola user", () => {
    let newUserId;

    it("daftar user bisa difilter role", async () => {
      const res = await api().get("/api/admin/users?role=pengelola").set(A());
      assert.equal(res.status, 200);
      const items = res.body.items ?? res.body;
      assert.ok(items.length >= 1);
      assert.ok(items.every((u) => u.role === "pengelola"));
      assert.ok(items.every((u) => u.password === undefined), "password tidak boleh dikirim");
    });

    it("role tidak dikenal → 400", async () => {
      const res = await api().get("/api/admin/users?role=raja").set(A());
      assert.equal(res.status, 400);
    });

    const bad = [
      ["email tidak valid", { email: "salah" }, 400],
      ["role tidak valid", { role: "raja" }, 400],
      ["sandi < 8", { password: "123" }, 400],
      ["email sudah dipakai", { email: "budi@test.id" }, 409],
      ["username sudah dipakai", { username: "rina" }, 409],
    ];
    for (const [name, patch, code] of bad) {
      it(`tambah user: ${name} → ${code}`, async () => {
        const res = await api()
          .post("/api/admin/users")
          .set(A())
          .send({ name: "User Baru", email: "baru@test.id", role: "wisatawan", password: PASSWORD, ...patch });
        assert.equal(res.status, code);
      });
    }

    it("tambah user berhasil dan bisa login", async () => {
      const res = await api()
        .post("/api/admin/users")
        .set(A())
        .send({ name: "User Baru", email: "baru@test.id", username: "baru", role: "pengelola", password: PASSWORD });
      assert.equal(res.status, 201);
      newUserId = res.body.user.id;
      assert.ok(await login("baru"));
    });

    it("ubah role user", async () => {
      const res = await api().patch(`/api/admin/users/${newUserId}/role`).set(A()).send({ role: "wisatawan" });
      assert.equal(res.status, 200);
      assert.equal(res.body.user.role, "wisatawan");
    });

    it("tidak bisa mengubah role / menghapus akun sendiri", async () => {
      let res = await api().patch(`/api/admin/users/${users.admin.id}/role`).set(A()).send({ role: "wisatawan" });
      assert.equal(res.status, 400);
      res = await api().delete(`/api/admin/users/${users.admin.id}`).set(A());
      assert.equal(res.status, 400);
    });

    it("hapus user ikut menghapus ulasan & ratingnya (cascade)", async () => {
      const t = await login("baru");
      await api().put(`/api/destinations/${dest.id}/rating`).set(auth(t)).send({ score: 4 });
      await api().put(`/api/destinations/${dest.id}/review`).set(auth(t)).send({ content: "Ulasan dari user yang akan dihapus." });

      const res = await api().delete(`/api/admin/users/${newUserId}`).set(A());
      assert.equal(res.status, 200);
      const [rv] = await db.query("SELECT id FROM reviews WHERE user_id = ?", [newUserId]);
      const [rt] = await db.query("SELECT id FROM ratings WHERE user_id = ?", [newUserId]);
      assert.equal(rv.length + rt.length, 0);
    });

    it("hapus user yang tidak ada → 404", async () => {
      const res = await api().delete("/api/admin/users/99999999").set(A());
      assert.equal(res.status, 404);
    });
  });

  describe("kategori", () => {
    let catId;

    it("tambah, nama ganda ditolak (409)", async () => {
      let res = await api().post("/api/admin/categories").set(A()).send({ name: "Kategori Uji" });
      assert.equal(res.status, 201);
      catId = res.body.id;
      res = await api().post("/api/admin/categories").set(A()).send({ name: "Kategori Uji" });
      assert.equal(res.status, 409);
    });

    it("ubah nama", async () => {
      const res = await api().put(`/api/admin/categories/${catId}`).set(A()).send({ name: "Kategori Uji 2" });
      assert.equal(res.status, 200);
    });

    it("kategori yang masih dipakai destinasi tidak bisa dihapus (409)", async () => {
      const [[used]] = await db.query("SELECT category_id AS id FROM destinations LIMIT 1");
      const res = await api().delete(`/api/admin/categories/${used.id}`).set(A());
      assert.equal(res.status, 409);
    });

    it("hapus kategori kosong, lalu 404", async () => {
      let res = await api().delete(`/api/admin/categories/${catId}`).set(A());
      assert.equal(res.status, 200);
      res = await api().delete(`/api/admin/categories/${catId}`).set(A());
      assert.equal(res.status, 404);
    });
  });

  describe("destinasi", () => {
    it("pemilik harus ber-role pengelola", async () => {
      const res = await api().patch(`/api/admin/destinations/${dest.id}/owner`).set(A()).send({ owner_id: users.wisatawan.id });
      assert.equal(res.status, 400);
      assert.equal(res.body.message, "Pemilik harus user ber-role pengelola");
    });

    it("tetapkan pengelola sebagai pemilik → muncul di portal pengelola", async () => {
      const res = await api().patch(`/api/admin/destinations/${dest.id}/owner`).set(A()).send({ owner_id: users.pengelola.id });
      assert.equal(res.status, 200);
      const list = await api().get("/api/manage/destinations").set(auth(tokens.pengelola));
      assert.ok(list.body.items.some((d) => d.id === dest.id));
    });
  });

  describe("moderasi ulasan", () => {
    let reviewId;
    before(async () => {
      await api().put(`/api/destinations/${dest.id}/review`).set(auth(tokens.wisatawan)).send({ content: "Ulasan yang akan dilaporkan." });
      [[{ id: reviewId }]] = await db.query("SELECT id FROM reviews WHERE user_id = ?", [users.wisatawan.id]);
    });

    it("abaikan laporan saat tidak ada laporan → 404", async () => {
      const res = await api().patch(`/api/admin/reviews/${reviewId}/dismiss`).set(A());
      assert.equal(res.status, 404);
    });

    it("laporan masuk hitungan, lalu bisa diabaikan", async () => {
      await api().post(`/api/reviews/${reviewId}/report`).set(auth(tokens.wisatawan2)).send({ reason: "spam" });
      let c = await api().get("/api/admin/reports/count").set(A());
      assert.equal(c.status, 200);
      assert.equal(JSON.stringify(c.body).includes("1"), true);

      const res = await api().patch(`/api/admin/reviews/${reviewId}/dismiss`).set(A());
      assert.equal(res.status, 200);
      const [[r]] = await db.query("SELECT status FROM review_reports WHERE review_id = ?", [reviewId]);
      assert.equal(r.status, "dismissed");
    });

    it("laporan ulang setelah diabaikan dibuka kembali (201), lalu ganda → 409", async () => {
      const report = () => api().post(`/api/reviews/${reviewId}/report`).set(auth(tokens.wisatawan2)).send({ reason: "kasar" });
      let res = await report();
      assert.equal(res.status, 201);
      const [[r]] = await db.query("SELECT status, reason FROM review_reports WHERE review_id = ?", [reviewId]);
      assert.deepEqual({ ...r }, { status: "open", reason: "kasar" });
      res = await report();
      assert.equal(res.status, 409);
    });

    it("hapus ulasan", async () => {
      const res = await api().delete(`/api/admin/reviews/${reviewId}`).set(A());
      assert.equal(res.status, 200);
      const [rv] = await db.query("SELECT id FROM reviews WHERE id = ?", [reviewId]);
      assert.equal(rv.length, 0);
    });
  });
});
