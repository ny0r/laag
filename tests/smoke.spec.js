import { test, expect } from '@playwright/test';

test.describe('Laag sign-in experience', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('renders the sign-in screen and loads the Supabase client', async ({ page }) => {
    await expect(page).toHaveTitle('Laag — Group trips, together.');
    await expect(page.locator('#authScreen')).toBeVisible();
    await expect(page.locator('#appShell')).toBeHidden();
    await expect(page.locator('#authTitle')).toContainText('Pick up where');

    await expect(page.getByLabel('EMAIL ADDRESS')).toBeVisible();
    await expect(page.getByLabel('EMAIL ADDRESS')).toHaveAttribute('type', 'email');
    await expect(page.getByLabel('PASSWORD')).toBeVisible();
    await expect(page.getByLabel('PASSWORD')).toHaveAttribute('autocomplete', 'current-password');
    await expect(page.getByLabel('PASSWORD')).not.toHaveAttribute('minlength');

    await page.waitForFunction(() => Boolean(window.supabase?.createClient), null, { timeout: 15_000 });
  });

  test('switches between sign-in and account creation without losing the auth screen', async ({ page }) => {
    await page.getByRole('button', { name: 'Create an account' }).click();

    await expect(page.locator('#displayNameField')).toBeVisible();
    await expect(page.locator('#authTitle')).toContainText('Your next trip');
    await expect(page.getByRole('button', { name: /Create account/ })).toBeVisible();

    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.locator('#displayNameField')).toBeHidden();
    await expect(page.locator('#authTitle')).toContainText('Pick up where');
  });

  test('enforces the configured password policy only during sign-up', async ({ page }) => {
    const password = page.getByLabel('PASSWORD');

    await page.getByRole('button', { name: 'Create an account' }).click();
    await expect(password).toHaveAttribute('autocomplete', 'new-password');
    await expect(password).toHaveAttribute('minlength', '12');
    await expect(password).toHaveAttribute('pattern', /[a-z].*[A-Z]|[A-Z].*[a-z]/);

    await password.fill('short');
    expect(await password.evaluate(input => input.checkValidity())).toBe(false);

    await password.fill('LowercaseUppercase1!');
    expect(await password.evaluate(input => input.checkValidity())).toBe(true);

    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(password).toHaveAttribute('autocomplete', 'current-password');
    await expect(password).not.toHaveAttribute('minlength');
    await expect(password).not.toHaveAttribute('pattern');
  });

  test('keeps the sign-in screen usable at a phone viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();

    await expect(page.locator('.auth-art')).toBeHidden();
    await expect(page.locator('.mobile-brand')).toBeVisible();
    await expect(page.getByLabel('EMAIL ADDRESS')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();

    const widths = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth
    }));
    expect(widths.document).toBeLessThanOrEqual(widths.viewport);
  });

  test('does not throw a JavaScript exception during initial load', async ({ browser }) => {
    const page = await browser.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto('/');
    await page.waitForFunction(() => Boolean(window.supabase?.createClient), null, { timeout: 15_000 });
    expect(pageErrors).toEqual([]);
    await page.close();
  });
});

test.describe('Production deployment', () => {
  test('serves the canonical Laag site with the configured security headers', async ({ request }) => {
    const response = await request.get('https://laag-tana.vercel.app/', { timeout: 30_000 });
    expect(response.status()).toBe(200);

    const headers = response.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['permissions-policy']).toContain('geolocation=()');

    const html = await response.text();
    expect(html).toContain('<title>Laag — Group trips, together.</title>');
  });
});
