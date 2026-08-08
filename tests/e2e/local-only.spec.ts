import {
  expect,
  test,
  type BrowserContext,
  type Page,
  type Request,
  type Route,
  type WebSocket as PlaywrightWebSocket,
  type WebSocketRoute,
  type Worker as PlaywrightWorker,
} from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

test.use({ serviceWorkers: 'block' });

const SETTLE_MS = 300;

const EXPECTED_LOCAL_ONLY_CSP = {
  'default-src': ["'self'"],
  'img-src': ["'self'", 'data:'],
  'style-src': ["'self'", "'unsafe-inline'"],
  'font-src': ["'self'", 'data:'],
  'script-src': ["'self'"],
  'connect-src': ["'self'", 'ws://127.0.0.1:*', 'http://127.0.0.1:*'],
};

const parseCsp = (policy: string) => Object.fromEntries(
  policy
    .split(';')
    .map((directive) => directive.trim())
    .filter(Boolean)
    .map((directive) => {
      const [name, ...sources] = directive.split(/\s+/);
      return [name, sources];
    }),
);

const readSourceCsp = async () => {
  const source = await readFile(resolve(process.cwd(), 'index.html'), 'utf8');
  const content = source.match(/http-equiv="Content-Security-Policy"[\s\S]*?content="([^"]+)"/i)?.[1];
  if (content === undefined) throw new Error('index.html is missing its Content-Security-Policy meta tag');
  return content;
};

const recordOnce = (target: string[], value: string) => {
  if (!target.includes(value)) target.push(value);
};

const allowedChannel = (rawUrl: string, local: URL, webSocket = false) => {
  const candidate = new URL(rawUrl);
  if (candidate.protocol === 'data:') return true;
  if (!webSocket) return candidate.origin === local.origin;
  const localSocketProtocol = local.protocol === 'https:' ? 'wss:' : 'ws:';
  return candidate.protocol === localSocketProtocol && candidate.host === local.host;
};

const startLocalOnlyMonitor = async (context: BrowserContext, page: Page, baseURL: string) => {
  const local = new URL(baseURL);
  const externalRequests: string[] = [];
  const webSockets: string[] = [];
  const externalWebSockets: string[] = [];
  const dedicatedWorkers: string[] = [];
  const serviceWorkers: string[] = [];

  const onRequest = (request: Request) => {
    if (!allowedChannel(request.url(), local)) recordOnce(externalRequests, request.url());
  };
  const onRoute = async (route: Route) => {
    const url = route.request().url();
    if (allowedChannel(url, local)) {
      await route.continue();
      return;
    }
    recordOnce(externalRequests, url);
    await route.abort('blockedbyclient');
  };
  const onWebSocket = (socket: PlaywrightWebSocket) => {
    const url = socket.url();
    recordOnce(webSockets, url);
    if (!allowedChannel(url, local, true)) recordOnce(externalWebSockets, url);
  };
  const onWorker = (worker: PlaywrightWorker) => recordOnce(dedicatedWorkers, worker.url());
  const onServiceWorker = (worker: PlaywrightWorker) => recordOnce(serviceWorkers, worker.url());
  const onWebSocketRoute = async (socket: WebSocketRoute) => {
    const url = socket.url();
    recordOnce(webSockets, url);
    if (allowedChannel(url, local, true)) {
      socket.connectToServer();
      return;
    }
    recordOnce(externalWebSockets, url);
    await socket.close({ code: 1008, reason: 'local-only test boundary' });
  };

  context.on('request', onRequest);
  page.on('websocket', onWebSocket);
  page.on('worker', onWorker);
  context.on('serviceworker', onServiceWorker);
  context.serviceWorkers().forEach(onServiceWorker);
  await context.route('**/*', onRoute);
  await context.routeWebSocket(/.*/, onWebSocketRoute);

  return {
    externalRequests,
    webSockets,
    externalWebSockets,
    dedicatedWorkers,
    serviceWorkers,
    stop: async () => {
      context.off('request', onRequest);
      page.off('websocket', onWebSocket);
      page.off('worker', onWorker);
      context.off('serviceworker', onServiceWorker);
      await context.unroute('**/*', onRoute);
    },
  };
};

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

test('source and runtime CSP expose only self, local Vite, websocket, and data channels', async ({ page }) => {
  const sourcePolicy = await readSourceCsp();
  await page.goto('/');
  const runtimePolicy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');

  expect(runtimePolicy).not.toBeNull();
  expect(parseCsp(sourcePolicy)).toEqual(EXPECTED_LOCAL_ONLY_CSP);
  expect(parseCsp(runtimePolicy!)).toEqual(EXPECTED_LOCAL_ONLY_CSP);
});

test('does not create external request or execution channels', async ({ page, baseURL }) => {
  const monitor = await startLocalOnlyMonitor(page.context(), page, baseURL!);

  try {
    await login(page);
    await page.getByTestId('command-input').fill('scan 10.0.8.0/24');
    await page.getByTestId('command-input').press('Enter');
    await expect(page.getByTestId('terminal-transcript')).toContainText('node14');
    await page.waitForTimeout(SETTLE_MS);

    expect(monitor.externalRequests).toEqual([]);
    expect(monitor.externalWebSockets).toEqual([]);
    expect(monitor.dedicatedWorkers).toEqual([]);
    expect(monitor.serviceWorkers).toEqual([]);
    expect(page.context().serviceWorkers()).toEqual([]);
  } finally {
    await monitor.stop();
  }
});

test('monitor observes non-request channels using only local probes', async ({ page, baseURL }) => {
  const monitor = await startLocalOnlyMonitor(page.context(), page, baseURL!);
  const workerProbeRoute = (route: Route) => route.fulfill({
    contentType: 'text/javascript',
    body: 'postMessage("ready")',
  });
  await page.route('/__local-only-worker-probe.js', workerProbeRoute);

  try {
    await page.goto('/');
    await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return 'unsupported';
      try {
        await navigator.serviceWorker.register('/__local-only-probe-sw.js');
        return 'registered';
      } catch {
        return 'blocked';
      }
    });
    await page.evaluate(async () => {
      await new Promise<void>((resolve, reject) => {
        const worker = new Worker('/__local-only-worker-probe.js');
        worker.addEventListener('message', () => {
          worker.terminate();
          resolve();
        }, { once: true });
        worker.addEventListener('error', () => reject(new Error('local worker probe failed')), { once: true });
      });
      const socket = new WebSocket(`ws://${location.host}/__local-only-probe__`);
      socket.close();
    });
    await expect.poll(() => monitor.dedicatedWorkers.length).toBe(1);
    await expect.poll(() => monitor.webSockets.some((url) => url.endsWith('/__local-only-probe__'))).toBe(true);

    expect(monitor.serviceWorkers).toEqual([]);
    expect(page.context().serviceWorkers()).toEqual([]);
    expect(monitor.externalRequests).toEqual([]);
    expect(monitor.externalWebSockets).toEqual([]);
  } finally {
    await page.unroute('/__local-only-worker-probe.js', workerProbeRoute);
    await monitor.stop();
  }
});
