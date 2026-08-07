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

  await input.fill('scan');
  await input.press('Enter');
  await keyRow.getByRole('button', { name: 'ArrowUp', exact: true }).click();
  await expect(input).toHaveValue('scan');
  await keyRow.getByRole('button', { name: 'ArrowDown', exact: true }).click();
  await expect(input).toHaveValue('');

  await input.fill('echo ');
  await keyRow.getByRole('button', { name: 'Ctrl', exact: true }).click();
  await expect(keyRow.getByRole('button', { name: 'Ctrl', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await keyRow.getByRole('button', { name: '|', exact: true }).click();
  await expect(input).toHaveValue('echo |');
  await expect(keyRow.getByRole('button', { name: 'Ctrl', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await keyRow.getByRole('button', { name: '~/', exact: true }).click();
  await expect(input).toHaveValue('echo |~/');

  await page.setViewportSize({ width: 390, height: 500 });
  await expect(input).toBeInViewport();
  const inputBox = await input.boundingBox();
  expect((inputBox?.y ?? 501) + (inputBox?.height ?? 0)).toBeLessThanOrEqual(500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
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
