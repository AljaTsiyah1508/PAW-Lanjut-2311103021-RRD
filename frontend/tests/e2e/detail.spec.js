import { test, expect } from '@playwright/test';
import { mockApi } from './mock-api';

test.describe('Detail Destinasi', () => {
  test('menampilkan informasi destinasi dan ulasan', async ({ page }) => {
    await mockApi(page);
    await page.goto('/destinasi/101');

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pantai Kuta');
    await expect(page.locator('.dt-meta')).toContainText('4.6');
    await expect(page.locator('.dt-meta')).toContainText('Badung, Bali');
    await expect(page.locator('.dt-desc')).toHaveText('Deskripsi Pantai Kuta yang indah.');
    await expect(page.locator('.dt-info.warm')).toContainText('Tiket: Rp 15rb');
    await expect(page.locator('.dt-info.warm')).toContainText('Jam buka: 08.00 - 17.00');
    await expect(page.locator('.dt-map-empty')).toBeVisible();

    const review = page.locator('.dt-review');
    await expect(review).toHaveCount(1);
    await expect(review).toContainText('Rina Wati');
    await expect(review).toContainText('Sunset terbaik');
  });

  test('destinasi tanpa ulasan menampilkan ajakan menulis', async ({ page }) => {
    await mockApi(page);
    await page.goto('/destinasi/103');
    await expect(page.getByText('Belum ada ulasan. Jadilah yang pertama menulis!')).toBeVisible();
  });

  test('destinasi tidak ditemukan (404)', async ({ page }) => {
    await mockApi(page);
    await page.goto('/destinasi/9999');
    await expect(page.locator('.alert')).toHaveText('Destinasi tidak ditemukan.');
    await page.getByRole('link', { name: /Kembali ke Jelajah/ }).click();
    await expect(page).toHaveURL(/\/jelajah$/);
  });

  test('tamu menekan Simpan diarahkan ke login', async ({ page }) => {
    await mockApi(page);
    await page.goto('/destinasi/101');
    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('tamu menekan Laporkan diarahkan ke login', async ({ page }) => {
    await mockApi(page);
    await page.goto('/destinasi/101');
    await page.getByRole('button', { name: /Laporkan/ }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('user login bisa menyimpan dan menghapus favorit', async ({ page }) => {
    await mockApi(page, { loggedInAs: 'wisatawan' });
    await page.goto('/destinasi/101');

    await page.getByRole('button', { name: 'Simpan' }).click();
    await expect(page.locator('.dt-toast')).toHaveText('Disimpan ke favorit');
    await expect(page.getByRole('button', { name: 'Tersimpan' })).toHaveClass(/on/);

    await page.getByRole('button', { name: 'Tersimpan' }).click();
    await expect(page.locator('.dt-toast')).toHaveText('Dihapus dari favorit');
    await expect(page.getByRole('button', { name: 'Simpan' })).toBeVisible();
  });

  test('klik bintang membuka halaman tulis review dengan rating terpilih', async ({ page }) => {
    await mockApi(page, { loggedInAs: 'wisatawan' });
    await page.goto('/destinasi/101');
    await page.getByRole('button', { name: '4 bintang' }).click();
    await expect(page).toHaveURL(/\/destinasi\/101\/tulis-review\?rating=4$/);
  });

  test('tombol Tulis Review oleh tamu berakhir di login', async ({ page }) => {
    await mockApi(page);
    await page.goto('/destinasi/101');
    await page.getByRole('button', { name: /Tulis Review Sekarang/ }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
