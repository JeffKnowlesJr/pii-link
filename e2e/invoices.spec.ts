import { test, expect } from '@playwright/test';

/**
 * Invoice page E2E smoke tests.
 * Authenticated tests require PLAYWRIGHT_USER_EMAIL and PLAYWRIGHT_USER_PASSWORD env vars
 * pointing to a test account in the Firebase project.
 * If these are not set, the auth-required tests are skipped.
 */

const hasTestCredentials =
  !!process.env.PLAYWRIGHT_USER_EMAIL && !!process.env.PLAYWRIGHT_USER_PASSWORD;

test.describe('Invoice list page (unauthenticated)', () => {
  test('redirects to login', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page).not.toHaveURL('/invoices');
  });
});

test.describe('Invoice list page (authenticated)', () => {
  test.skip(!hasTestCredentials, 'Set PLAYWRIGHT_USER_EMAIL and PLAYWRIGHT_USER_PASSWORD to run');

  test.beforeEach(async ({ page }) => {
    await page.goto('/auth/login');
    await page.getByLabel(/email/i).fill(process.env.PLAYWRIGHT_USER_EMAIL!);
    await page.getByLabel(/password/i).fill(process.env.PLAYWRIGHT_USER_PASSWORD!);
    await page.getByRole('button', { name: /sign in|log in/i }).click();
    await page.waitForURL(/dashboard/);
  });

  test('can navigate to invoices page', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('heading', { name: /invoices/i })).toBeVisible();
  });

  test('shows new invoice button', async ({ page }) => {
    await page.goto('/invoices');
    await expect(page.getByRole('button', { name: /new invoice/i })).toBeVisible();
  });
});
