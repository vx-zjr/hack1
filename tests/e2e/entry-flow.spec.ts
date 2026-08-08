import { expect, test } from '@playwright/test';

test('fixed login reaches the Command Deck within the approved timing', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  const started = Date.now();
  await page.goto('/');
  await expect(page.getByTestId('boot-screen')).toBeVisible();
  await expect(page.getByTestId('login-screen')).toBeVisible({ timeout: 3_000 });
  const loginReady = Date.now();

  await page.getByLabel('用户名').fill('test');
  await page.getByLabel('密码').fill('123');
  const submitted = Date.now();
  await page.getByRole('button', { name: /进入|enter/i }).click();
  await expect(page.getByTestId('handshake-screen')).toBeVisible();
  await expect(page.getByTestId('command-deck')).toBeVisible({ timeout: 5_000 });

  expect(loginReady - started).toBeLessThanOrEqual(3_000);
  expect(Date.now() - submitted).toBeLessThanOrEqual(5_000);
});

test('invalid credentials return to the login form with a field error', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('skip-boot').click();
  await expect(page.getByTestId('login-screen')).toBeVisible();
  await page.getByLabel('用户名').fill('test');
  await page.getByLabel('密码').fill('wrong');
  await page.getByRole('button', { name: /进入|enter/i }).click();
  await expect(page.getByTestId('handshake-screen')).toBeVisible();
  await expect(page.getByText('输入错误，请联系管理员')).toBeVisible({ timeout: 5_000 });
});

test('desktop particle scene renders WebGL and advances its morph HUD', async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.getByTestId('skip-boot').click();

  expect(page.viewportSize()).toEqual({ width: 1440, height: 900 });
  const scene = page.getByTestId('model-scene');
  const canvas = scene.locator('canvas');
  await expect(scene).toBeVisible();
  await expect(canvas).toBeVisible();
  await expect(scene).toHaveAttribute('data-animate', 'true');
  await expect(page.getByTestId('particle-static-fallback')).toBeHidden();

  const state = page.getByTestId('particle-state');
  await expect(state).toHaveText('HOLD');
  const initialState = await state.textContent();
  await expect.poll(() => state.textContent(), { timeout: 4_500 }).not.toBe(initialState);
  await expect(state).toHaveText('DISPERSE');
});
