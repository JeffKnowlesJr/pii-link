import { test, expect } from '@playwright/test';

/**
 * Auth flow E2E tests.
 * These tests run against the live (or local) app and do NOT use test Firebase credentials.
 * They verify the public-facing flows only (landing, register page gate, login redirect).
 */

test.describe('Landing page', () => {
  test('shows hero section with CTA', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const cta = page.getByRole('link', { name: /get started/i });
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute('href', /register/);
  });

  test('navigates to register page', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /get started/i }).click();
    await expect(page).toHaveURL(/register/);
  });
});

test.describe('Register page', () => {
  test('shows email and password fields', async ({ page }) => {
    await page.goto('/auth/register');
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(page.getByLabel(/password/i).first()).toBeVisible();
  });

  test('shows link to login', async ({ page }) => {
    await page.goto('/auth/register');
    await expect(page.getByRole('link', { name: /sign in|log in|already have/i })).toBeVisible();
  });
});

test.describe('Login page', () => {
  test('shows email and password fields', async ({ page }) => {
    await page.goto('/auth/login');
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(page.getByLabel(/password/i)).toBeVisible();
  });

  test('shows link to register', async ({ page }) => {
    await page.goto('/auth/login');
    await expect(page.getByRole('link', { name: /create account|register|sign up/i })).toBeVisible();
  });
});

test.describe('Protected routes', () => {
  test('redirects unauthenticated user away from dashboard', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).not.toHaveURL('/dashboard');
  });

  test('redirects unauthenticated user away from clients page', async ({ page }) => {
    await page.goto('/clients');
    await expect(page).not.toHaveURL('/clients');
  });

  test('redirects unauthenticated user away from invoices page', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page).not.toHaveURL('/invoices');
  });
});
