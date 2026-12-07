const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { api, auth, db, seedAccounts, anyDestinationIds } = require("./helpers");

// Alur wisatawan: rating, ulasan, favorit, "membantu", laporan, notifikasi, hapus ulasan.
// Test di file ini berurutan dan saling bergantung.
describe("Wisatawan: rating, ulasan, favorit, laporan", () => {
  let users, tokens, dest, reviewId;
  const T = () => auth(tokens.wisatawan);
  const T2 = () => auth(tokens.wisatawan2);

  before(async () => {
    ({ users, tokens } = await seedAccounts());
    [dest] = await anyDestinationIds(1);
  });
  after(() => db.end());

  describe("rating", () => {
    for (const score of [0, 6, 3.5, "abc"]) {
      it(`skor ${JSON.stringify(score)} ditolak (400)`, async () => {
        const res = await api().put(`/api/destinations/${dest.id}/rating`).set(T()).send({ score });
        assert.equal(res.status, 400);
      });
    }

    it("destinasi tidak ada → 404", async () => {
      const res = await api().put("/api/destinations/99999999/rating").set(T()).send({ score: 4 });
      assert.equal(res.status, 404);
    });

    it("memberi rating lalu mengubahnya (upsert, tidak dobel)", async () => {
      let res = await api().put(`/api/destinations/${dest.id}/rating`).set(T()).send({ score: 3 });
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, { score: 3, avg_rating: 3, rating_count: 1 });

      res = await api().put(`/api/destinations/${dest.id}/rating`).set(T()).send({ score: 5 });
      assert.deepEqual(res.body, { score: 5, avg_rating: 5, rating_count: 1 });

      res = await api().put(`/api/destinations/${dest.id}/rating`).set(T2()).send({ score: 4 });
      assert.deepEqual(res.body, { score: 4, avg_rating: 4.5, rating_count: 2 });
    });
  });

  describe("favorit & ulasan", () => {
    it("favorit bisa di-toggle", async () => {
      let res = await api().post(`/api/destinations/${dest.id}/favorite`).set(T2());
      assert.deepEqual(res.body, { favorite: true });
      res = await api().post(`/api/destinations/${dest.id}/favorite`).set(T2());
      assert.deepEqual(res.body, { favorite: false });
      res = await api().post(`/api/destinations/${dest.id}/favorite`).set(T2());
      assert.deepEqual(res.body, { favorite: true });

      const wl = await api().get("/api/profile/wishlist").set(T2());
      assert.equal(wl.status, 200);
      assert.equal(wl.body.items.length, 1);
    });

    it("ulasan < 10 karakter ditolak (400)", async () => {
      const res = await api().put(`/api/destinations/${dest.id}/review`).set(T()).send({ content: "   pendek  " });
      assert.equal(res.status, 400);
      assert.equal(res.body.message, "Ulasan minimal 10 karakter");
    });

    it("menulis ulasan baru → notifikasi ke pemilik wishlist", async () => {
      const res = await api()
        .put(`/api/destinations/${dest.id}/review`)
        .set(T())
        .send({ title: "Mantap", content: "Tempatnya bersih dan indah sekali.", visit_date: "2026-11-01" });
      assert.equal(res.status, 200);

      const n = await api().get("/api/notifications").set(T2());
      const wish = n.body.items.filter((x) => x.type === "wishlist_review");
      assert.equal(wish.length, 1);
      assert.match(wish[0].message, /Budi Santoso menulis ulasan baru/);
    });

    it("mengubah ulasan tidak membuat ulasan/notifikasi baru", async () => {
      await api().put(`/api/destinations/${dest.id}/review`).set(T()).send({ content: "Revisi: tetap bagus, parkir luas." });
      const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM reviews WHERE destination_id = ?", [dest.id]);
      assert.equal(Number(n), 1);
      const notif = await api().get("/api/notifications").set(T2());
      assert.equal(notif.body.items.filter((x) => x.type === "wishlist_review").length, 1);
    });

    it("detail menampilkan ulasan, mine, myRating, myReview", async () => {
      const res = await api().get(`/api/destinations/${dest.id}`).set(T());
      assert.equal(res.body.reviews.length, 1);
      const r = res.body.reviews[0];
      reviewId = r.id;
      assert.equal(r.content, "Revisi: tetap bagus, parkir luas.");
      assert.equal(r.title, null);
      assert.equal(r.score, 5);
      assert.equal(r.mine, true);
      assert.equal(r.user_id, undefined, "user_id penulis tidak boleh bocor");
      assert.equal(res.body.myRating, 5);
      assert.equal(res.body.myReview.content, "Revisi: tetap bagus, parkir luas.");

      const other = await api().get(`/api/destinations/${dest.id}`).set(T2());
      assert.equal(other.body.reviews[0].mine, false);
      assert.equal(other.body.isFavorite, true);
    });

    it("ulasan muncul di /profile/reviews penulis", async () => {
      const res = await api().get("/api/profile/reviews").set(T());
      assert.equal(res.status, 200);
      assert.equal(res.body.items.length, 1);
    });
  });

  describe("membantu (helpful)", () => {
    it("toggle helpful + notifikasi ke penulis", async () => {
      let res = await api().post(`/api/reviews/${reviewId}/helpful`).set(T2());
      assert.deepEqual(res.body, { liked: true, total: 1 });
      res = await api().post(`/api/reviews/${reviewId}/helpful`).set(T2());
      assert.deepEqual(res.body, { liked: false, total: 0 });

      const n = await api().get("/api/notifications").set(T());
      assert.ok(n.body.items.some((x) => x.type === "helpful"));
    });

    it("ulasan tidak ada → 404", async () => {
      const res = await api().post("/api/reviews/99999999/helpful").set(T2());
      assert.equal(res.status, 404);
    });
  });

  describe("laporan ulasan", () => {
    const report = (token, body, id = reviewId) => api().post(`/api/reviews/${id}/report`).set(auth(token)).send(body);

    it("tidak bisa melaporkan ulasan sendiri", async () => {
      const res = await report(tokens.wisatawan, { reason: "spam" });
      assert.equal(res.status, 400);
      assert.equal(res.body.message, "Kamu tidak bisa melaporkan ulasanmu sendiri");
    });

    it("alasan tidak dikenal ditolak", async () => {
      const res = await report(tokens.wisatawan2, { reason: "bohong" });
      assert.equal(res.status, 400);
    });

    it("alasan 'lainnya' wajib catatan", async () => {
      const res = await report(tokens.wisatawan2, { reason: "lainnya" });
      assert.equal(res.status, 400);
      assert.equal(res.body.message, "Jelaskan alasan laporan");
    });

    it("admin diarahkan ke panel moderasi", async () => {
      const res = await report(tokens.admin, { reason: "spam" });
      assert.equal(res.status, 400);
    });

    it("ulasan tidak ada → 404", async () => {
      const res = await report(tokens.wisatawan2, { reason: "spam" }, 99999999);
      assert.equal(res.status, 404);
    });

    it("laporan berhasil, laporan ganda ditolak (409)", async () => {
      let res = await report(tokens.wisatawan2, { reason: "palsu", note: "kayaknya promosi" });
      assert.equal(res.status, 201);
      res = await report(tokens.wisatawan2, { reason: "spam" });
      assert.equal(res.status, 409);

      const d = await api().get(`/api/destinations/${dest.id}`).set(T2());
      assert.equal(d.body.reviews[0].reported, true);
    });
  });

  describe("notifikasi", () => {
    it("read-all menandai semua dibaca", async () => {
      let n = await api().get("/api/notifications").set(T());
      assert.ok(n.body.unread > 0);
      await api().put("/api/notifications/read-all").set(T());
      n = await api().get("/api/notifications").set(T());
      assert.equal(n.body.unread, 0);
      assert.ok(n.body.items.every((x) => x.is_read === true));
    });

    it("tidak bisa menandai notifikasi milik orang lain", async () => {
      const [[other]] = await db.query("SELECT id FROM notifications WHERE user_id = ? AND is_read = 0 LIMIT 1", [users.wisatawan2.id]);
      await api().put(`/api/notifications/${other.id}/read`).set(T());
      const [[after]] = await db.query("SELECT is_read FROM notifications WHERE id = ?", [other.id]);
      assert.equal(after.is_read, 0);
    });
  });

  describe("hapus ulasan sendiri", () => {
    it("tanpa with_rating: ulasan hilang, rating tetap", async () => {
      const res = await api().delete(`/api/destinations/${dest.id}/review`).set(T());
      assert.equal(res.status, 200);
      assert.equal(res.body.message, "Ulasan dihapus");
      const d = await api().get(`/api/destinations/${dest.id}`).set(T());
      assert.equal(d.body.reviews.length, 0);
      assert.equal(d.body.myRating, 5);
    });

    it("ulasan sudah tidak ada → 404", async () => {
      const res = await api().delete(`/api/destinations/${dest.id}/review`).set(T());
      assert.equal(res.status, 404);
    });

    it("with_rating=1 ikut menghapus rating", async () => {
      await api().put(`/api/destinations/${dest.id}/review`).set(T2()).send({ content: "Ulasan kedua untuk dihapus." });
      const res = await api().delete(`/api/destinations/${dest.id}/review?with_rating=1`).set(T2());
      assert.equal(res.body.message, "Ulasan dan rating dihapus");
      const [r] = await db.query("SELECT 1 FROM ratings WHERE user_id = ? AND destination_id = ?", [users.wisatawan2.id, dest.id]);
      assert.equal(r.length, 0);
    });
  });
});
