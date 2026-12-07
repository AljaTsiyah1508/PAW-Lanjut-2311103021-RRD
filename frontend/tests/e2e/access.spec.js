import { test, expect } from '@playwright/test';
import { mockApi } from './mock-api';

test.describe('Hak akses halaman', () => {
  for (const path of ['/profil', '/tulis-review', '/destinasi/101/tulis-review', '/admin', '/pengelola']) {
    test(`tamu yang membuka ${path} diarahkan ke /login`, async ({ page }) => {
      await mockApi(page);
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
    });
  }

  test('wisatawan tidak bisa membuka panel admin', async ({ page }) => {
    await mockApi(page, { loggedInAs: 'wisatawan' });
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/);
  });

  test('wisatawan tidak bisa membuka portal pengelola', async ({ page }) => {
    await mockApi(page, { loggedInAs: 'wisatawan' });
    await page.goto('/pengelola');
    await expect(page).toHaveURL(/\/$/);
  });

  test('admin yang membuka situs publik dialihkan ke /admin', async ({ page }) => {
    await mockApi(page, { loggedInAs: 'admin' });
    await page.goto('/jelajah');
    await expect(page).toHaveURL(/\/admin$/);
  });

  test('pengelola yang membuka situs publik dialihkan ke /pengelola', async ({ page }) => {
    await mockApi(page, { loggedInAs: 'pengelola' });
    await page.goto('/');
    await expect(page).toHaveURL(/\/pengelola$/);
  });

  test('token tidak valid dihapus dan user dianggap tamu', async ({ page }) => {
    await mockApi(page);
    await page.addInitScript(() => localStorage.setItem('token', 'token-kadaluarsa'));
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Masuk', exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  });

  test('route tidak dikenal diarahkan ke beranda', async ({ page }) => {
    await mockApi(page);
    await page.goto('/halaman-tidak-ada');
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe('Navbar', () => {
  test('tamu melihat tombol Masuk dan Daftar', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Masuk', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Daftar', exact: true })).toBeVisible();
  });

  test('link navigasi berpindah halaman dan menandai menu aktif', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Beranda' })).toHaveClass(/active/);

    await page.getByRole('link', { name: 'Jelajah Destinasi' }).click();
    await expect(page).toHaveURL(/\/jelajah$/);
    await expect(page.getByRole('link', { name: 'Jelajah Destinasi' })).toHaveClass(/active/);

    await page.getByRole('link', { name: 'Daftar', exact: true }).click();
    await expect(page).toHaveURL(/\/register$/);
  });
});
