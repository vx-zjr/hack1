import { expect, test, type Page } from '@playwright/test';

const login = async (page: Page) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('sek-e2e-initialized') !== 'true') {
      localStorage.clear();
      sessionStorage.setItem('sek-e2e-initialized', 'true');
    }
  });
  await page.goto('/');
  await enterDeck(page);
};

const enterDeck = async (page: Page) => {
  await page.getByTestId('skip-boot').click();
  await expect(page.getByTestId('login-screen')).toBeVisible();
  await page.getByLabel('用户名').fill('test');
  await page.getByLabel('密码').fill('123');
  await page.getByRole('button', { name: /进入|enter/i }).click();
  await expect(page.getByTestId('command-deck')).toBeVisible({ timeout: 5_000 });
};

const submit = async (page: Page, command: string) => {
  const input = page.getByTestId('command-input');
  await input.fill(command);
  await input.press('Enter');
};

test('executes commands, preserves prompt focus, and dynamically updates telemetry', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Expand telemetry panel' }).click();
  const input = page.getByTestId('command-input');
  await input.fill('scan');
  await input.press('Enter');

  await expect(page.getByTestId('terminal-transcript')).toContainText('10.0.8.14');
  await expect(page.getByTestId('telemetry-panel')).toContainText('discovered 09/10');
  await expect(page.getByTestId('telemetry-panel')).toContainText('ports 11');
  await expect(input).toBeFocused();
});

test('collapses telemetry and releases the reserved desktop column', async ({ page }) => {
  await login(page);
  const workspace = page.getByRole('region', { name: 'Primary terminal workspace' });
  const expand = page.getByRole('button', { name: 'Expand telemetry panel' });
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  const collapsedWidth = (await workspace.boundingBox())?.width ?? 0;

  await expand.click();
  const collapse = page.getByRole('button', { name: 'Collapse telemetry panel' });
  await expect(collapse).toHaveAttribute('aria-expanded', 'true');
  const expandedWidth = (await workspace.boundingBox())?.width ?? 0;
  expect(collapsedWidth - expandedWidth).toBeGreaterThan(180);

  await collapse.click();
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  const restoredWidth = (await workspace.boundingBox())?.width ?? 0;
  expect(restoredWidth - expandedWidth).toBeGreaterThan(180);
});

test('supports command history and quoted virtual paths', async ({ page }) => {
  await login(page);
  const input = page.getByTestId('command-input');
  await input.fill('grep "credential" /var/log/sek/bootstrap.log');
  await input.press('Enter');
  await input.press('ArrowUp');
  await expect(input).toHaveValue('grep "credential" /var/log/sek/bootstrap.log');
});

test('completes an unambiguous command without trapping ordinary Tab navigation', async ({ page }) => {
  await login(page);
  const input = page.getByTestId('command-input');
  await input.fill('whoa');
  await input.press('Tab');
  await expect(input).toHaveValue('whoami ');
  await expect(input).toBeFocused();

  await input.fill('');
  await input.press('Tab');
  await expect(page.getByRole('button', { name: 'Expand telemetry panel' })).toBeFocused();
});

test('keeps one support panel mounted and returns focus after close or Escape', async ({ page }) => {
  await login(page);

  await page.getByRole('button', { name: 'Sessions' }).click();
  await expect(page.getByTestId('sessions-panel')).toBeVisible();
  await expect(page.getByTestId('sessions-panel')).toHaveAttribute('aria-modal', 'false');
  await expect(page.getByRole('region', { name: 'Primary terminal workspace' })).not.toHaveAttribute('inert', '');
  await expect(page.getByRole('heading', { name: 'Sessions' })).toBeVisible();

  await page.getByRole('button', { name: 'Missions' }).click();
  await expect(page.getByTestId('sessions-panel')).toHaveCount(0);
  await expect(page.getByTestId('missions-panel')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Missions' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('missions-panel')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Missions' })).toBeFocused();

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Close settings panel' }).click();
  await expect(page.getByTestId('settings-panel')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
});

test('lists simulated SSH sessions and switches the active session', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Sessions' }).click();
  await expect(page.getByTestId('sessions-panel')).toContainText('local');
  await page.getByRole('button', { name: 'Close sessions panel' }).click();

  await submit(page, 'scan');
  await submit(page, 'grep credential /var/log/sek/bootstrap.log');
  await submit(page, 'ssh ops@node14');

  await page.getByRole('button', { name: 'Sessions' }).click();
  const panel = page.getByTestId('sessions-panel');
  await expect(panel).toContainText('node14');
  await expect(panel).toContainText('ssh-node14-1');
  await panel.getByRole('button', { name: 'Switch to local session' }).click();
  await expect(panel).toContainText('ACTIVE · local');
  await panel.getByRole('button', { name: 'Switch to ssh-node14-1 session' }).click();
  await expect(panel).toContainText('ACTIVE · ssh-node14-1');
});

test('shows mission availability and reflects command-driven mission state', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Missions' }).click();
  const panel = page.getByTestId('missions-panel');
  await expect(panel).toContainText('Recon');
  await expect(panel).toContainText('AVAILABLE');
  await page.keyboard.press('Escape');

  await submit(page, 'use recon');
  await page.getByRole('button', { name: 'Missions' }).click();
  await expect(page.getByTestId('missions-panel')).toContainText('ACTIVE');
  await expect(page.getByTestId('missions-panel')).toContainText('Discover node14.');
});

test('persists sound and reduced-motion settings across reload', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  const sound = page.getByRole('checkbox', { name: 'Sound cues' });
  const reducedMotion = page.getByRole('checkbox', { name: 'Reduced motion' });
  await expect(sound).toBeChecked();
  await expect(reducedMotion).not.toBeChecked();
  await sound.uncheck();
  await reducedMotion.check();

  await page.reload();
  await enterDeck(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('checkbox', { name: 'Sound cues' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Reduced motion' })).toBeChecked();
});

test('rejects an inexact reset confirmation and resets only on literal RESET', async ({ page }) => {
  await login(page);
  await submit(page, 'cd /etc');
  await expect(page.locator('.command-prompt-label')).toContainText('/etc#');

  await page.getByRole('button', { name: 'Settings' }).click();
  const confirmation = page.getByTestId('reset-confirmation');
  await confirmation.getByLabel('Type RESET to confirm').fill('reset');
  await confirmation.getByRole('button', { name: 'Reset simulation' }).click();
  await expect(confirmation).toContainText('Type RESET exactly.');
  await expect(page.locator('.command-prompt-label')).toContainText('/etc#');

  await confirmation.getByLabel('Type RESET to confirm').fill('RESET');
  await confirmation.getByRole('button', { name: 'Reset simulation' }).click();
  await expect(confirmation).toContainText('Simulation reset complete.');
  await expect(page.locator('.command-prompt-label')).toContainText('/root#');
});

test('keeps the narrow panel within the viewport with an unobstructed close control', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.getByRole('button', { name: 'Settings' }).click();

  const panel = page.getByTestId('settings-panel');
  const panelClose = page.getByRole('button', { name: 'Close settings panel' });
  const resetButton = page.getByRole('button', { name: 'Reset simulation' });
  const appRoot = page.locator('#root');
  await expect(panel).toHaveAttribute('aria-modal', 'true');
  await expect(appRoot).toHaveAttribute('inert', '');
  await expect(appRoot).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByRole('button', { name: '关闭应用' })).toHaveCount(0);
  await expect(panelClose).toBeFocused();
  await panelClose.press('Shift+Tab');
  await expect(resetButton).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panelClose).toBeFocused();

  const panelCloseBox = await panelClose.boundingBox();
  expect(panelCloseBox).not.toBeNull();
  expect(panelCloseBox?.x).toBeGreaterThanOrEqual(0);
  expect((panelCloseBox?.x ?? 0) + (panelCloseBox?.width ?? 0)).toBeLessThanOrEqual(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(appRoot).not.toHaveAttribute('inert', '');
  await expect(appRoot).not.toHaveAttribute('aria-hidden');
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByTestId('settings-panel')).toHaveAttribute('aria-modal', 'false');
  await expect(appRoot).not.toHaveAttribute('inert', '');
  await expect(appRoot).not.toHaveAttribute('aria-hidden');
  await expect(page.getByRole('button', { name: '关闭应用' })).toBeVisible();
});
