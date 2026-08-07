import { expect, test, type Page } from '@playwright/test';

const login = async (page: Page) => {
  await page.addInitScript(() => localStorage.clear());
  await page.goto('/');
  await page.getByTestId('skip-boot').click();
  await expect(page.getByTestId('login-screen')).toBeVisible();
  await page.getByLabel('用户名').fill('test');
  await page.getByLabel('密码').fill('123');
  await page.getByRole('button', { name: /进入|enter/i }).click();
  await expect(page.getByTestId('command-deck')).toBeVisible({ timeout: 5_000 });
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
