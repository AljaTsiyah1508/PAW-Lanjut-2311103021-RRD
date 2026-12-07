// Mock backend untuk pengujian E2E. Semua request ke http://localhost:5000 dicegat
// dan dijawab dengan data palsu, sehingga test tidak bergantung pada database.

export const API = 'http://localhost:5000';

export const USERS = {
  wisatawan: { id: 1, name: 'Budi Santoso', username: 'budi', email: 'budi@test.id', role: 'wisatawan', avatar: null },
  pengelola: { id: 2, name: 'Sari Mitra', username: 'sari', email: 'sari@test.id', role: 'pengelola', avatar: null },
  admin: { id: 3, name: 'Admin Utama', username: 'admin', email: 'admin@test.id', role: 'admin', avatar: null },
};
export const PASSWORD = 'Rahasia123!';

export const CATEGORIES = [
  { id: 1, name: 'Pantai', total: 2 },
  { id: 2, name: 'Gunung', total: 1 },
];

const dest = (id, name, category, location, avg, count) => ({
  id, name, category, location,
  category_id: CATEGORIES.find((c) => c.name === category).id,
  description: `Deskripsi ${name} yang indah.`,
  cover_image: null, avg_rating: avg, rating_count: count, review_count: count,
  highlights: null, best_time: 'Mei - September', price: 15000, open_hours: '08.00 - 17.00',
  address: location, latitude: null, longitude: null, match: 90,
});

export const DESTINATIONS = [
  dest(101, 'Pantai Kuta', 'Pantai', 'Badung, Bali', 4.6, 2),
  dest(102, 'Pantai Pink', 'Pantai', 'Lombok Timur, NTB', 3.8, 1),
  dest(103, 'Gunung Bromo', 'Gunung', 'Probolinggo, Jawa Timur', 4.9, 3),
];

export const REVIEW = {
  id: 501, user_name: 'Rina Wati', destination_name: 'Pantai Kuta', score: 5,
  title: 'Sunset terbaik', content: 'Pemandangan matahari terbenam luar biasa.',
  photos: [], helpful_count: 3, liked: false, mine: false, reported: false, reply: null,
  user_review_count: 4, created_at: new Date().toISOString(), visit_date: null,
};

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/**
 * Pasang mock backend pada sebuah page.
 * @param {import('@playwright/test').Page} page
 * @param {{ loggedInAs?: keyof USERS }} opts  user yang sudah login (token di localStorage)
 * @returns {{ calls: {method:string, path:string, body:any}[] }}  catatan request untuk asersi
 */
export async function mockApi(page, { loggedInAs } = {}) {
  const calls = [];
  let current = loggedInAs ? USERS[loggedInAs] : null;
  const favorites = new Set();

  if (loggedInAs) {
    await page.addInitScript((role) => localStorage.setItem('token', `token-${role}`), loggedInAs);
  }

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, '');
    const method = req.method();
    let body = null;
    try { body = req.postDataJSON(); } catch { body = req.postData(); }
    calls.push({ method, path, body, query: Object.fromEntries(url.searchParams) });

    // ---------- Auth ----------
    if (path === '/auth/login' && method === 'POST') {
      const user = Object.values(USERS).find((u) => u.email === body.email || u.username === body.email);
      if (!user || body.password !== PASSWORD) return json(route, { message: 'Email atau kata sandi salah' }, 401);
      current = user;
      return json(route, { token: `token-${user.role}` });
    }
    if (path === '/auth/register' && method === 'POST') {
      if (body.email === 'budi@test.id') return json(route, { message: 'Email sudah terdaftar' }, 409);
      return json(route, { user: { id: 99, ...body } }, 201);
    }
    if (path === '/auth/me') {
      const token = req.headers().authorization?.replace('Bearer ', '');
      const role = token?.replace('token-', '');
      return USERS[role] ? json(route, USERS[role]) : json(route, { message: 'Unauthorized' }, 401);
    }

    // ---------- Publik ----------
    if (path === '/home') {
      return json(route, {
        stats: { destinations: DESTINATIONS.length, reviews: 6, contributors: 4 },
        categories: CATEGORIES,
        latestReviews: [REVIEW],
      });
    }
    if (path === '/recommendations') {
      return json(route, { personalized: !!current, items: DESTINATIONS });
    }
    if (path === '/categories') return json(route, CATEGORIES);
    if (path === '/reports/status') return json(route, { enabled: true });
    if (path === '/notifications') return json(route, { items: [], unread: 0 });

    if (path === '/destinations') {
      const q = (url.searchParams.get('q') || '').toLowerCase();
      const cat = url.searchParams.get('category');
      const min = Number(url.searchParams.get('min_rating') || 0);
      const items = DESTINATIONS.filter(
        (d) =>
          (!q || d.name.toLowerCase().includes(q) || d.location.toLowerCase().includes(q)) &&
          (!cat || String(d.category_id) === cat) &&
          d.avg_rating >= min
      );
      return json(route, { items, total: items.length, page: 1, totalPages: 1 });
    }

    const detail = path.match(/^\/destinations\/(\d+)$/);
    if (detail) {
      const d = DESTINATIONS.find((x) => x.id === Number(detail[1]));
      if (!d) return json(route, { message: 'Tidak ditemukan' }, 404);
      return json(route, {
        destination: d,
        gallery: [],
        distribution: { 5: 1, 4: 1 },
        reviews: d.id === 101 ? [REVIEW] : [],
        isFavorite: favorites.has(d.id),
        myRating: 0,
        myReview: null,
      });
    }

    const fav = path.match(/^\/destinations\/(\d+)\/favorite$/);
    if (fav && method === 'POST') {
      const id = Number(fav[1]);
      favorites.has(id) ? favorites.delete(id) : favorites.add(id);
      return json(route, { favorite: favorites.has(id) });
    }

    const helpful = path.match(/^\/reviews\/(\d+)\/helpful$/);
    if (helpful && method === 'POST') return json(route, { liked: true, total: REVIEW.helpful_count + 1 });

    // ---------- Fallback: respons kosong yang aman ----------
    if (path.startsWith('/uploads')) return route.fulfill({ status: 404, body: '' });
    return json(route, method === 'GET' ? [] : {});
  });

  return { calls };
}
