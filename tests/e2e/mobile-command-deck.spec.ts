import { expect, test, type Page } from '@playwright/test';

const mobileViewport = { width: 390, height: 844 };

const clearPersistedState = async (page: Page) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('sek-mobile-e2e-initialized') !== 'true') {
      localStorage.clear();
      sessionStorage.setItem('sek-mobile-e2e-initialized', 'true');
    }
  });
};

const reachLogin = async (page: Page) => {
  await page.goto('/');
  await page.getByTestId('skip-boot').click();
  await expect(page.getByTestId('login-screen')).toBeVisible();
};

const enterDeck = async (page: Page) => {
  await reachLogin(page);
  await page.getByLabel('用户名').fill('test');
  await page.getByLabel('密码').fill('123');
  await page.getByRole('button', { name: /进入|enter/i }).click();
  await expect(page.getByTestId('command-deck')).toBeVisible({ timeout: 5_000 });
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(mobileViewport);
  await clearPersistedState(page);
});

test('fits the login form and adaptive particle panel without horizontal scrolling', async ({ page }) => {
  await reachLogin(page);

  await expect(page.getByTestId('login-screen')).toBeVisible();
  await expect(page.getByLabel('SEK 粒子实体')).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(mobileViewport.width);
  const formBox = await page.locator('.login-panel form').boundingBox();
  expect(formBox).not.toBeNull();
  expect(formBox?.x).toBeGreaterThanOrEqual(0);
  expect((formBox?.x ?? 0) + (formBox?.width ?? 0)).toBeLessThanOrEqual(mobileViewport.width);
});

test('provides prompt actions, completion, history, Ctrl one-shot behavior, and sticky input', async ({ page }) => {
  await enterDeck(page);
  const input = page.getByTestId('command-input');
  const keyRow = page.getByTestId('mobile-key-row');

  await expect(input).toHaveCSS('font-size', '16px');
  for (const name of ['Esc', 'Ctrl', 'Tab', 'ArrowUp', 'ArrowDown', '|', '~/']) {
    await expect(keyRow.getByRole('button', { name, exact: true })).toBeVisible();
  }

  await input.fill('mis');
  await keyRow.getByRole('button', { name: 'Tab', exact: true }).click();
  await expect(input).toHaveValue('missions ');
  await expect(input).toBeFocused();
  await expect(input).toBeInViewport();

  await input.fill('scan');
  await input.press('Enter');
  await keyRow.getByRole('button', { name: 'ArrowUp', exact: true }).click();
  await expect(input).toHaveValue('scan');
  await expect(input).toBeFocused();
  await expect(input).toBeInViewport();
  await keyRow.getByRole('button', { name: 'ArrowDown', exact: true }).click();
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(input).toBeInViewport();

  await input.fill('pending command');
  await keyRow.getByRole('button', { name: 'Ctrl', exact: true }).click();
  await expect(keyRow.getByRole('button', { name: 'Ctrl', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await input.press('c');
  await expect(input).toHaveValue('');
  await expect(keyRow.getByRole('button', { name: 'Ctrl', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(input).toBeFocused();
  await input.fill('echo ');
  await keyRow.getByRole('button', { name: '|', exact: true }).click();
  await expect(input).toHaveValue('echo |');
  await keyRow.getByRole('button', { name: '~/', exact: true }).click();
  await expect(input).toHaveValue('echo |~/');
  await expect(input).toBeFocused();
  await keyRow.getByRole('button', { name: 'Esc', exact: true }).click();
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();

  await page.setViewportSize({ width: 390, height: 500 });
  await expect(input).toBeInViewport();
  const inputBox = await input.boundingBox();
  expect((inputBox?.y ?? 501) + (inputBox?.height ?? 0)).toBeLessThanOrEqual(500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('renders the local static fallback when a WebGL context is unavailable', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.addInitScript(() => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(contextId, ...args) {
      if (!this.isConnected && (contextId === 'webgl2' || contextId === 'webgl')) return null;
      return Reflect.apply(originalGetContext, this, [contextId, ...args]);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });

  await reachLogin(page);
  await page.waitForTimeout(500);
  const fallback = page.getByTestId('particle-static-fallback');
  await expect(fallback).toBeVisible();
  await expect(fallback).toContainText('ENTITY // STATIC FALLBACK');
  await expect(page.getByTestId('model-scene')).toHaveCount(0);
  const fallbackBox = await fallback.boundingBox();
  expect(fallbackBox).not.toBeNull();
  expect(fallbackBox?.x).toBeGreaterThanOrEqual(0);
  expect((fallbackBox?.x ?? 0) + (fallbackBox?.width ?? 0)).toBeLessThanOrEqual(mobileViewport.width);
  expect(fallbackBox?.y).toBeGreaterThanOrEqual(0);
  expect((fallbackBox?.y ?? 0) + (fallbackBox?.height ?? 0)).toBeLessThanOrEqual(mobileViewport.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(mobileViewport.width);
  expect(pageErrors).toEqual([]);
});

test('opens the shared support panels as accessible mobile sheets', async ({ page }) => {
  await enterDeck(page);
  const navigation = page.getByTestId('mobile-navigation');
  await expect(navigation.getByRole('button', { name: 'Home' })).toBeVisible();

  for (const destination of ['Sessions', 'Missions', 'Settings'] as const) {
    await navigation.getByRole('button', { name: destination }).click();
    const sheet = page.getByTestId('mobile-panel-sheet');
    await expect(sheet).toBeVisible();
    const panel = sheet.getByTestId(`${destination.toLowerCase()}-panel`);
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('aria-modal', 'true');
    await expect(panel).not.toHaveAttribute('aria-hidden', 'true');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(navigation.getByRole('button', { name: destination })).toBeFocused();
  }
});

test('scan updates and persists the same deterministic world projection as desktop', async ({ page }) => {
  await enterDeck(page);
  const input = page.getByTestId('command-input');
  await input.fill('scan');
  await input.press('Enter');
  await expect(page.getByTestId('terminal-transcript')).toContainText('10.0.8.14');

  await page.reload();
  await page.getByTestId('skip-boot').click();
  await page.getByLabel('用户名').fill('test');
  await page.getByLabel('密码').fill('123');
  await page.getByRole('button', { name: /进入|enter/i }).click();
  await expect(page.getByTestId('command-deck')).toBeVisible({ timeout: 5_000 });
  await expect(page.getByTestId('terminal-transcript')).toContainText('10.0.8.14');
});
