const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { api, auth, db, seedAccounts, anyDestinationIds } = require("./helpers");

describe("Portal pengelola (/api/manage)", () => {
  let users, tokens, catId, myDestId, reviewId, otherDest;
  const P = () => auth(tokens.pengelola);

  before(async () => {
    ({ users, tokens } = await seedAccounts());
    [[{ id: catId }]] = await db.query("SELECT id FROM categories ORDER BY id LIMIT 1");
    [otherDest] = await anyDestinationIds(1);
  });
  after(() => db.end());

  describe("hak akses", () => {
    it("wisatawan & admin ditolak (403)", async () => {
      for (const t of [tokens.wisatawan, tokens.admin]) {
        const res = await api().get("/api/manage/summary").set(auth(t));
        assert.equal(res.status, 403);
      }
    });

    it("pengelola boleh masuk", async () => {
      const res = await api().get("/api/manage/summary").set(P());
      assert.equal(res.status, 200);
    });

    it("token lama ditolak bila role di database sudah bukan pengelola", async () => {
      await db.query("UPDATE users SET role = 'wisatawan' WHERE id = ?", [users.pengelola.id]);
      try {
        const res = await api().get("/api/manage/summary").set(P());
        assert.equal(res.status, 403);
      } finally {
        await db.query("UPDATE users SET role = 'pengelola' WHERE id = ?", [users.pengelola.id]);
      }
    });
  });

  describe("kelola destinasi", () => {
    const valid = () => ({ name: "Air Terjun Uji", location: "Malang, Jawa Timur", category_id: catId, price: 10000 });
    const invalid = [
      ["nama terlalu pendek", { name: "A" }, "Nama destinasi 2 sampai 150 karakter"],
      ["tanpa kategori", { category_id: "" }, "Pilih kategori"],
      ["kategori tidak ada", { category_id: 999999 }, "Kategori tidak ditemukan"],
      ["harga desimal", { price: 1500.5 }, "Harga tiket harus bilangan bulat"],
      ["latitude tanpa longitude", { latitude: -7.9 }, "Isi latitude dan longitude sekaligus, atau kosongkan keduanya"],
      ["URL cover bukan http", { cover_image: "javascript:alert(1)" }, "URL cover harus diawali http:// atau https://"],
    ];
    for (const [name, patch, msg] of invalid) {
      it(`validasi: ${name}`, async () => {
        const res = await api().post("/api/manage/destinations").set(P()).send({ ...valid(), ...patch });
        assert.equal(res.status, 400);
        assert.equal(res.body.message, msg);
      });
    }

    it("tambah destinasi → pengelola otomatis jadi pemilik", async () => {
      const res = await api().post("/api/manage/destinations").set(P()).send({ ...valid(), latitude: -7.9, longitude: 112.6 });
      assert.equal(res.status, 201);
      myDestId = res.body.id;
      const [[d]] = await db.query("SELECT owner_id, source, price FROM destinations WHERE id = ?", [myDestId]);
      assert.equal(d.owner_id, users.pengelola.id);
      assert.equal(d.source, "manual");
      assert.equal(d.price, 10000);

      const list = await api().get("/api/manage/destinations").set(P());
      assert.equal(list.status, 200);
      assert.deepEqual(list.body.items.map((x) => x.id), [myDestId]);
    });

    it("ubah destinasi milik sendiri", async () => {
      const res = await api().put(`/api/manage/destinations/${myDestId}`).set(P()).send({ ...valid(), name: "Air Terjun Uji Baru" });
      assert.equal(res.status, 200);
      const [[d]] = await db.query("SELECT name FROM destinations WHERE id = ?", [myDestId]);
      assert.equal(d.name, "Air Terjun Uji Baru");
    });

    it("tidak bisa mengubah/menghapus destinasi milik orang lain (403)", async () => {
      let res = await api().put(`/api/manage/destinations/${otherDest.id}`).set(P()).send(valid());
      assert.equal(res.status, 403);
      res = await api().delete(`/api/manage/destinations/${otherDest.id}`).set(P());
      assert.equal(res.status, 403);
    });

    it("destinasi tidak ada → 404, id tidak valid → 400", async () => {
      let res = await api().put("/api/manage/destinations/99999999").set(P()).send(valid());
      assert.equal(res.status, 404);
      res = await api().put("/api/manage/destinations/abc").set(P()).send(valid());
      assert.equal(res.status, 400);
    });
  });

  describe("tanggapan resmi ulasan", () => {
    before(async () => {
      await api()
        .put(`/api/destinations/${myDestId}/review`)
        .set(auth(tokens.wisatawan))
        .send({ content: "Airnya jernih, jalan menuju lokasi agak licin." });
      await api()
        .put(`/api/destinations/${otherDest.id}/review`)
        .set(auth(tokens.wisatawan))
        .send({ content: "Ulasan di destinasi yang bukan milik pengelola." });
      const [[r]] = await db.query("SELECT id FROM reviews WHERE destination_id = ?", [myDestId]);
      reviewId = r.id;
    });

    it("daftar ulasan hanya dari destinasi milik sendiri", async () => {
      const res = await api().get("/api/manage/reviews").set(P());
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.items.map((x) => x.id), [reviewId]);
    });

    it("tanggapan < 10 karakter ditolak", async () => {
      const res = await api().put(`/api/manage/reviews/${reviewId}/reply`).set(P()).send({ content: "Makasih" });
      assert.equal(res.status, 400);
    });

    it("tidak bisa menanggapi ulasan di destinasi orang lain (404)", async () => {
      const [[r]] = await db.query("SELECT id FROM reviews WHERE destination_id = ?", [otherDest.id]);
      const res = await api().put(`/api/manage/reviews/${r.id}/reply`).set(P()).send({ content: "Terima kasih atas ulasannya!" });
      assert.equal(res.status, 404);
    });

    it("kirim tanggapan → notifikasi ke penulis + tampil di detail", async () => {
      let res = await api().put(`/api/manage/reviews/${reviewId}/reply`).set(P()).send({ content: "Terima kasih, jalur akan kami perbaiki." });
      assert.equal(res.status, 200);
      assert.equal(res.body.message, "Tanggapan terkirim");

      const n = await api().get("/api/notifications").set(auth(tokens.wisatawan));
      assert.ok(n.body.items.some((x) => x.type === "review_reply"));

      const d = await api().get(`/api/destinations/${myDestId}`);
      assert.equal(d.body.reviews[0].reply.content, "Terima kasih, jalur akan kami perbaiki.");

      res = await api().put(`/api/manage/reviews/${reviewId}/reply`).set(P()).send({ content: "Update: jalur sudah diperbaiki." });
      assert.equal(res.body.message, "Tanggapan diperbarui");
    });

    it("kirim ulang teks yang sama tetap dihitung 'diperbarui'", async () => {
      const res = await api().put(`/api/manage/reviews/${reviewId}/reply`).set(P()).send({ content: "Update: jalur sudah diperbaiki." });
      assert.equal(res.status, 200);
      assert.equal(res.body.message, "Tanggapan diperbarui");
    });

    it("hapus tanggapan, hapus kedua kali → 404", async () => {
      let res = await api().delete(`/api/manage/reviews/${reviewId}/reply`).set(P());
      assert.equal(res.status, 200);
      res = await api().delete(`/api/manage/reviews/${reviewId}/reply`).set(P());
      assert.equal(res.status, 404);
    });
  });

  it("hapus destinasi milik sendiri ikut menghapus ulasannya", async () => {
    const res = await api().delete(`/api/manage/destinations/${myDestId}`).set(P());
    assert.equal(res.status, 200);
    const [rv] = await db.query("SELECT id FROM reviews WHERE destination_id = ?", [myDestId]);
    assert.equal(rv.length, 0);
  });
});
