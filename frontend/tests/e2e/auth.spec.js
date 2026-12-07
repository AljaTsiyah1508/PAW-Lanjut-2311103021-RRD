import { test, expect } from '@playwright/test';
import { mockApi, PASSWORD } from './mock-api';

test.describe('Login', () => {
  test.beforeEach(async ({ page }) => {
    await mockApi(page);
    await page.goto('/login');
  });

  test('menampilkan form login', async ({ page }) => {
    await expect(page.getByRole('heading', { name: /Selamat Datang Kembali/ })).toBeVisible();
    await expect(page.getByLabel('Email atau Username')).toBeVisible();
    await expect(page.getByPlaceholder('Minimal 8 karakter', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Masuk Sekarang/ })).toBeEnabled();
  });

  test('menampilkan pesan error bila kata sandi salah', async ({ page }) => {
    await page.getByLabel('Email atau Username').fill('budi@test.id');
    await page.getByPlaceholder('Minimal 8 karakter', { exact: true }).fill('salah12345');
    await page.getByRole('button', { name: /Masuk Sekarang/ }).click();
    await expect(page.locator('.alert')).toHaveText('Email atau kata sandi salah');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('tombol mata menampilkan/menyembunyikan kata sandi', async ({ page }) => {
    const pw = page.getByPlaceholder('Minimal 8 karakter', { exact: true });
    await expect(pw).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Tampilkan password' }).click();
    await expect(pw).toHaveAttribute('type', 'text');
  });

  const roles = [
    { email: 'budi@test.id', url: /\/$/, name: 'wisatawan' },
    { email: 'sari', url: /\/pengelola$/, name: 'pengelola (pakai username)' },
    { email: 'admin@test.id', url: /\/admin$/, name: 'admin' },
  ];
  for (const r of roles) {
    test(`login ${r.name} diarahkan ke halaman sesuai role`, async ({ page }) => {
      await page.getByLabel('Email atau Username').fill(r.email);
      await page.getByPlaceholder('Minimal 8 karakter', { exact: true }).fill(PASSWORD);
      await page.getByRole('button', { name: /Masuk Sekarang/ }).click();
      await expect(page).toHaveURL(r.url);
      expect(await page.evaluate(() => localStorage.getItem('token'))).toMatch(/^token-/);
    });
  }

  test('setelah login wisatawan, navbar menampilkan nama user', async ({ page }) => {
    await page.getByLabel('Email atau Username').fill('budi@test.id');
    await page.getByPlaceholder('Minimal 8 karakter', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: /Masuk Sekarang/ }).click();
    await expect(page.locator('.nav-user-name')).toHaveText('Budi Santoso');
    await expect(page.getByRole('link', { name: 'Masuk', exact: true })).toHaveCount(0);
  });
});

test.describe('Registrasi', () => {
  const fill = async (page, { name = 'Citra Dewi', email = 'citra@test.id', phone = '081234567890', pw = PASSWORD, confirm = pw } = {}) => {
    await page.getByPlaceholder('e.g. Bagus Pratama').fill(name);
    await page.getByPlaceholder('nama@domain.com').fill(email);
    await page.getByPlaceholder('812 3456 7890').fill(phone);
    await page.getByPlaceholder('Minimal 8 karakter unik').fill(pw);
    await page.getByPlaceholder('Ulangi kata sandi Anda').fill(confirm);
  };
  const submit = (page) => page.getByRole('button', { name: 'Buat Akun' }).click();
  const agree = (page) => page.locator('label.terms input[type=checkbox]').check();

  test('judul berbeda untuk mitra pengelola', async ({ page }) => {
    await mockApi(page);
    await page.goto('/register?role=pengelola');
    await expect(page.getByRole('heading', { name: /Daftar Mitra Pengelola/ })).toBeVisible();
  });

  test('validasi: kata sandi kurang dari 8 karakter', async ({ page }) => {
    await mockApi(page);
    await page.goto('/register');
    await fill(page, { pw: 'Ab1!', confirm: 'Ab1!' });
    await agree(page);
    await submit(page);
    await expect(page.locator('.alert')).toHaveText('Kata sandi minimal 8 karakter');
  });

  test('validasi: konfirmasi kata sandi tidak sama', async ({ page }) => {
    await mockApi(page);
    await page.goto('/register');
    await fill(page, { confirm: 'BedaSandi999!' });
    await agree(page);
    await submit(page);
    await expect(page.locator('.alert')).toHaveText('Konfirmasi kata sandi tidak sama');
  });

  test('validasi: wajib menyetujui syarat & ketentuan', async ({ page }) => {
    await mockApi(page);
    await page.goto('/register');
    await fill(page);
    await submit(page);
    await expect(page.locator('.alert')).toHaveText('Anda harus menyetujui Syarat & Ketentuan');
  });

  test('indikator kekuatan kata sandi', async ({ page }) => {
    await mockApi(page);
    await page.goto('/register');
    const pw = page.getByPlaceholder('Minimal 8 karakter unik');
    await pw.fill('abc');
    await expect(page.locator('.strength-label')).toHaveText('Terlalu pendek');
    await pw.fill('abcdefgh');
    await expect(page.locator('.strength-label')).toHaveText('Lemah');
    await pw.fill('Abcdefgh');
    await expect(page.locator('.strength-label')).toHaveText('Cukup');
    await pw.fill(PASSWORD);
    await expect(page.locator('.strength-label')).toHaveText('Kuat (Sesuai Standar Keamanan)');
    await expect(page.locator('.strength .bar.on')).toHaveCount(4);
  });

  test('input nomor HP hanya menerima angka', async ({ page }) => {
    await mockApi(page);
    await page.goto('/register');
    const phone = page.getByPlaceholder('812 3456 7890');
    await phone.pressSequentially('08ab12-34');
    await expect(phone).toHaveValue('081234');
  });

  test('email sudah terdaftar menampilkan pesan dari server', async ({ page }) => {
    await mockApi(page);
    await page.goto('/register');
    await fill(page, { email: 'budi@test.id' });
    await agree(page);
    await submit(page);
    await expect(page.locator('.alert')).toHaveText('Email sudah terdaftar');
  });

  test('registrasi berhasil diarahkan ke login dengan email terisi', async ({ page }) => {
    const { calls } = await mockApi(page);
    await page.goto('/register');
    await fill(page);
    await agree(page);
    await submit(page);

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('status')).toContainText('Akun berhasil dibuat');
    await expect(page.getByLabel('Email atau Username')).toHaveValue('citra@test.id');

    const req = calls.find((c) => c.path === '/auth/register');
    expect(req.body).toMatchObject({ name: 'Citra Dewi', email: 'citra@test.id', phone: '+6281234567890', role: 'wisatawan' });
  });
});
