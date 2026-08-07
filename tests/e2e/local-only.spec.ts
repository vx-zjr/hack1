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

test('does not make runtime external requests', async ({ page, baseURL }) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const requestUrl = new URL(request.url());
    const local = new URL(baseURL!);
    if (requestUrl.origin !== local.origin && requestUrl.protocol !== 'data:') external.push(request.url());
  });

  await login(page);
  await page.getByTestId('command-input').fill('scan 10.0.8.0/24');
  await page.getByTestId('command-input').press('Enter');
  await expect(page.getByTestId('terminal-transcript')).toContainText('node14');
  expect(external).toEqual([]);
});
