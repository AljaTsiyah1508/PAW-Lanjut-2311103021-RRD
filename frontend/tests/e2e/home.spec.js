import { test, expect } from '@playwright/test';
import { mockApi, API } from './mock-api';

test.describe('Beranda', () => {
  test('menampilkan statistik, kategori, rekomendasi, dan ulasan terbaru', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Temukan & Ulas Keindahan/);
    await expect(page.locator('.hero-pill').first()).toContainText('3 Destinasi');
    await expect(page.locator('.hero-stats')).toContainText('6 Ulasan Terkumpul');

    await expect(page.locator('.cat-item')).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'Destinasi Terpopuler' })).toBeVisible();
    await expect(page.locator('.dest-card')).toHaveCount(3);
    await expect(page.locator('.review-card')).toContainText('Sunset terbaik');
  });

  test('rekomendasi dipersonalisasi untuk user yang login', async ({ page }) => {
    await mockApi(page, { loggedInAs: 'wisatawan' });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Untuk Anda, Budi Santoso' })).toBeVisible();
  });

  test('form pencarian membawa parameter ke halaman jelajah', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByPlaceholder('Labuan Bajo, Flores').fill('Kuta');
    await page.locator('.landing-search select').nth(0).selectOption({ label: 'Pantai' });
    await page.locator('.landing-search select').nth(1).selectOption('4');
    await page.getByRole('button', { name: /Cari Destinasi/ }).click();

    await expect(page).toHaveURL(/\/jelajah\?q=Kuta&category=1&min_rating=4$/);
    await expect(page.locator('.place-card')).toHaveCount(1);
  });

  test('tombol tren mengisi kolom pencarian', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: '#BromoSunrise' }).click();
    await expect(page.getByPlaceholder('Labuan Bajo, Flores')).toHaveValue('BromoSunrise');
  });

  test('kartu kategori membuka jelajah dengan filter kategori', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.locator('.cat-item', { hasText: 'Gunung' }).click();
    await expect(page).toHaveURL(/\/jelajah\?category=2$/);
    await expect(page.locator('.place-card')).toHaveCount(1);
  });

  test('tamu yang menekan "Membantu" diarahkan ke login', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.locator('.review-card').getByRole('button', { name: /Membantu/ }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('user login menekan "Membantu" menambah hitungan', async ({ page }) => {
    await mockApi(page, { loggedInAs: 'wisatawan' });
    await page.goto('/');
    const btn = page.locator('.review-card').getByRole('button', { name: /Membantu/ });
    await expect(btn).toHaveText(/Membantu \(3\)/);
    await btn.click();
    await expect(btn).toHaveText(/Membantu \(4\)/);
    await expect(btn).toHaveClass(/on/);
  });

  test('menampilkan pesan error bila backend gagal', async ({ page }) => {
    await mockApi(page);
    await page.route(`${API}/api/home`, (r) => r.fulfill({ status: 500, body: '{}' }));
    await page.goto('/');
    await expect(page.locator('.alert')).toHaveText('Gagal memuat data. Pastikan backend sudah berjalan.');
  });
});
