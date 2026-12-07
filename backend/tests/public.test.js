const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { api, db, seedAccounts, anyDestinationIds } = require("./helpers");

describe("Endpoint publik", () => {
  let users, dests;
  before(async () => {
    ({ users } = await seedAccounts());
    dests = await anyDestinationIds(2);
    // dests[0]: rating 5 & 4 (rata-rata 4.5), dests[1]: rating 2
    await db.query("INSERT INTO ratings (user_id, destination_id, score) VALUES (?,?,5),(?,?,4),(?,?,2)", [
      users.wisatawan.id, dests[0].id, users.wisatawan2.id, dests[0].id, users.wisatawan.id, dests[1].id,
    ]);
  });
  after(() => db.end());

  it("GET /api/health", async () => {
    const res = await api().get("/api/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
    assert.ok(res.body.destinations > 1000);
  });

  it("GET /api/categories: total per kategori sama dengan jumlah destinasi", async () => {
    const res = await api().get("/api/categories");
    assert.equal(res.status, 200);
    assert.ok(res.body.length >= 1);
    const sum = res.body.reduce((n, c) => n + Number(c.total), 0);
    const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM destinations");
    assert.equal(sum, Number(n));
  });

  it("GET /api/destinations: paginasi default 12", async () => {
    const res = await api().get("/api/destinations");
    assert.equal(res.status, 200);
    assert.equal(res.body.items.length, 12);
    assert.equal(res.body.page, 1);
    assert.equal(res.body.totalPages, Math.ceil(res.body.total / 12));
  });

  it("limit dibatasi maksimal 48, page minimal 1", async () => {
    const res = await api().get("/api/destinations?limit=500&page=-3");
    assert.equal(res.body.items.length, 48);
    assert.equal(res.body.page, 1);
  });

  it("pencarian q mencocokkan nama atau lokasi", async () => {
    const res = await api().get("/api/destinations").query({ q: "pantai", limit: 48 });
    assert.ok(res.body.total > 0);
    for (const d of res.body.items) assert.match(`${d.name} ${d.location}`, /pantai/i);
  });

  it("filter kategori", async () => {
    const cats = (await api().get("/api/categories")).body;
    const cat = cats.find((c) => Number(c.total) > 0);
    const res = await api().get("/api/destinations").query({ category: cat.id, limit: 48 });
    assert.equal(res.body.total, Number(cat.total));
    for (const d of res.body.items) assert.equal(d.category_id, cat.id);
  });

  it("filter min_rating dan urutan rating", async () => {
    const res = await api().get("/api/destinations").query({ min_rating: 4, sort: "rating" });
    assert.equal(res.body.total, 1);
    assert.equal(res.body.items[0].id, dests[0].id);
    assert.equal(res.body.items[0].avg_rating, 4.5);
    assert.equal(res.body.items[0].rating_count, 2);
  });

  it("urutan nama A-Z", async () => {
    const res = await api().get("/api/destinations").query({ sort: "name", limit: 20 });
    const names = res.body.items.map((d) => d.name);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })));
  });

  it("pencarian aman dari SQL injection", async () => {
    const res = await api().get("/api/destinations").query({ q: "' OR 1=1 -- " });
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 0);
  });

  it("GET /api/destinations/:id: detail + sebaran bintang", async () => {
    const res = await api().get(`/api/destinations/${dests[0].id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.destination.name, dests[0].name);
    assert.equal(res.body.destination.avg_rating, 4.5);
    assert.deepEqual(res.body.distribution, { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 });
    assert.equal(res.body.isFavorite, false);
    assert.equal(res.body.myRating, 0);
  });

  it("detail destinasi tidak ada → 404", async () => {
    const res = await api().get("/api/destinations/99999999");
    assert.equal(res.status, 404);
    assert.equal(res.body.message, "Destinasi tidak ditemukan");
  });

  it("GET /api/home", async () => {
    const res = await api().get("/api/home");
    assert.equal(res.status, 200);
    assert.ok(res.body.stats);
    assert.ok(Array.isArray(res.body.categories));
    assert.ok(Array.isArray(res.body.latestReviews));
  });

  it("GET /api/recommendations untuk tamu tidak dipersonalisasi", async () => {
    const res = await api().get("/api/recommendations");
    assert.equal(res.status, 200);
    assert.equal(res.body.personalized, false);
    assert.ok(res.body.items.length > 0);
  });

  it("GET /api/reports/status", async () => {
    const res = await api().get("/api/reports/status");
    assert.equal(res.status, 200);
    assert.equal(res.body.enabled, true);
    assert.ok(res.body.reasons.some((r) => r.key === "spam"));
  });

  it("endpoint butuh login menolak tamu (401)", async () => {
    for (const [m, url] of [
      ["get", "/api/profile"],
      ["get", "/api/notifications"],
      ["get", "/api/review-suggestions"],
      ["put", `/api/destinations/${dests[0].id}/rating`],
      ["post", `/api/destinations/${dests[0].id}/favorite`],
      ["get", "/api/manage/summary"],
      ["get", "/api/admin/summary"],
    ]) {
      const res = await api()[m](url);
      assert.equal(res.status, 401, `${m.toUpperCase()} ${url}`);
    }
  });
});
