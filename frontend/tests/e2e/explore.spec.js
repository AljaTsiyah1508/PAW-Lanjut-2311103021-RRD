import { test, expect } from '@playwright/test';
import { mockApi, API } from './mock-api';

test.describe('Jelajah Destinasi', () => {
  test.beforeEach(async ({ page }) => {
    await mockApi(page);
    await page.goto('/jelajah');
  });

  const result = (page) => page.locator('.result-info');
  const cards = (page) => page.locator('.place-card');

  test('menampilkan semua destinasi', async ({ page }) => {
    await expect(result(page)).toHaveText('3 destinasi ditemukan');
    await expect(cards(page)).toHaveCount(3);
    await expect(page.locator('.cat-item', { hasText: 'Semua' })).toHaveClass(/on/);
  });

  test('pencarian berdasarkan nama', async ({ page }) => {
    await page.getByPlaceholder('Cari nama atau lokasi...').fill('bromo');
    await page.getByRole('button', { name: 'Cari' }).click();
    await expect(page).toHaveURL(/q=bromo/);
    await expect(result(page)).toHaveText('1 destinasi ditemukan');
    await expect(cards(page).first()).toContainText('Gunung Bromo');
  });

  test('pencarian berdasarkan lokasi', async ({ page }) => {
    await page.getByPlaceholder('Cari nama atau lokasi...').fill('Bali');
    await page.getByPlaceholder('Cari nama atau lokasi...').press('Enter');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page).first()).toContainText('Pantai Kuta');
  });

  test('filter kategori', async ({ page }) => {
    await page.locator('.cat-item', { hasText: 'Pantai' }).click();
    await expect(page).toHaveURL(/category=1/);
    await expect(cards(page)).toHaveCount(2);
    await expect(page.locator('.cat-item', { hasText: 'Pantai' })).toHaveClass(/on/);
  });

  test('filter rating minimal', async ({ page }) => {
    await page.locator('.explore-search select').first().selectOption('4.5');
    await expect(page).toHaveURL(/min_rating=4.5/);
    await expect(cards(page)).toHaveCount(2);
    await expect(page.getByText('Pantai Pink')).toHaveCount(0);
  });

  test('urutan dikirim ke API', async ({ page }) => {
    const req = page.waitForRequest((r) => r.url().includes('/api/destinations?') && r.url().includes('sort=rating'));
    await page.locator('.explore-search select').nth(1).selectOption('rating');
    await req;
    await expect(page).toHaveURL(/sort=rating/);
  });

  test('pesan saat tidak ada hasil', async ({ page }) => {
    await page.getByPlaceholder('Cari nama atau lokasi...').fill('raja ampat');
    await page.getByRole('button', { name: 'Cari' }).click();
    await expect(result(page)).toHaveText('0 destinasi ditemukan');
    await expect(page.getByText('Tidak ada destinasi yang cocok. Coba ubah filter.')).toBeVisible();
  });

  test('klik kartu membuka detail destinasi', async ({ page }) => {
    await cards(page).filter({ hasText: 'Pantai Kuta' }).click();
    await expect(page).toHaveURL(/\/destinasi\/101$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pantai Kuta');
  });
});

test('Jelajah menampilkan error bila API destinasi gagal', async ({ page }) => {
  await mockApi(page);
  await page.route(`${API}/api/destinations?**`, (r) => r.fulfill({ status: 500, body: '{}' }));
  await page.goto('/jelajah');
  await expect(page.locator('.alert')).toHaveText('Gagal memuat destinasi. Pastikan backend berjalan.');
});
