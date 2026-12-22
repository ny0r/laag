import { test, expect } from '@playwright/test';

test('password reset request and recovery update work without exposing account existence', async ({ page }) => {
  const mockSdk = `
    (() => {
      const listeners = [];
      window.__authMock = { resetRequest: null, updatedPassword: null };
      window.supabase = {
        createClient() {
          return {
            auth: {
              onAuthStateChange(callback) {
                listeners.push(callback);
                return { data: { subscription: { unsubscribe() {} } } };
              },
              async getSession() { return { data: { session: null }, error: null }; },
              async resetPasswordForEmail(email, options) {
                window.__authMock.resetRequest = { email, ...options };
                return { error: null };
              },
              async updateUser({ password }) {
                window.__authMock.updatedPassword = password;
                return { error: null };
              },
              async signOut() {
                listeners.forEach(callback => callback('SIGNED_OUT', null));
                return { error: null };
              }
            }
          };
        }
      };
      window.__triggerPasswordRecovery = () => {
        const session = { user: { id: 'recovery-user', email: 'traveler@example.test' } };
        listeners.forEach(callback => callback('PASSWORD_RECOVERY', session));
      };
    })();
  `;

  await page.route(/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\.120\.1/, route =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: mockSdk })
  );

  await page.goto('/');
  await page.getByLabel('EMAIL ADDRESS').fill('traveler@example.test');
  await page.getByRole('button', { name: 'Forgot password?' }).click();

  await expect(page.locator('#toast')).toContainText('If an account exists');
  const resetRequest = await page.evaluate(() => window.__authMock.resetRequest);
  expect(resetRequest.email).toBe('traveler@example.test');
  expect(resetRequest.redirectTo).toBe(await page.evaluate(() => new URL('/', location.href).toString()));

  await page.evaluate(() => window.__triggerPasswordRecovery());
  await expect(page.locator('#authTitle')).toHaveText('Choose a new password.');
  await expect(page.locator('#appShell')).toBeHidden();
  await expect(page.locator('#passwordConfirmField')).toBeVisible();

  await page.getByLabel('NEW PASSWORD', { exact: true }).fill('NewSecurePass1!');
  await page.getByLabel('CONFIRM NEW PASSWORD').fill('DifferentPass1!');
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.locator('#toast')).toContainText('do not match');
  expect(await page.evaluate(() => window.__authMock.updatedPassword)).toBeNull();

  await page.getByLabel('CONFIRM NEW PASSWORD').fill('NewSecurePass1!');
  await page.getByRole('button', { name: 'Update password' }).click();
  await expect(page.locator('#toast')).toContainText('password has been updated');
  expect(await page.evaluate(() => window.__authMock.updatedPassword)).toBe('NewSecurePass1!');
  await expect(page.locator('#authScreen')).toBeVisible();
  await expect(page.locator('#authTitle')).toContainText('Pick up where');
});
