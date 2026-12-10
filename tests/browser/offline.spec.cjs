const { createServer } = require('node:http');
const { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { extname, join } = require('node:path');
const { test: base, expect } = require('@playwright/test');
const { assemble, writeWorker } = require('../../scripts/pages/build.cjs');

const scope = '/radhelper/';
const versionedFile = 'assets/js/calculators.js';
const newFile = 'assets/js/release-b.js';
const status = page => page.locator('#offlineStatus');
const contentType = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon',
};

const test = base.extend({
  pagesSite: async ({}, use) => {
    const temp = mkdtempSync(join(tmpdir(), 'radhelper-offline-'));
    const a = join(temp, 'a');
    const b = join(temp, 'b');
    assemble(a);
    const versionA = writeWorker(a);
    assemble(b);
    const bIndex = join(b, 'index.html');
    writeFileSync(bIndex, readFileSync(bIndex, 'utf8').replace('</head>', '<meta name="test-release" content="B"></head>'));
    appendFileSync(join(b, versionedFile), '\n// Test release B\n');
    writeFileSync(join(b, newFile), '// Added in B\n');
    const versionB = writeWorker(b);

    const site = { live: a, offline: false, hold: null, heldResponse: null, failure: null,
      cacheA: 'radhelper-offline:' + scope + ':' + versionA,
      cacheB: 'radhelper-offline:' + scope + ':' + versionB };
    const server = createServer((request, response) => {
      if (site.offline) return request.socket.destroy();
      const url = new URL(request.url, 'http://localhost');
      if (!url.pathname.startsWith(scope)) return response.writeHead(404).end();
      const path = decodeURIComponent(url.pathname.slice(scope.length)) + (url.pathname.endsWith('/') ? 'index.html' : '');
      const precache = url.searchParams.has('rh-revision');
      if (precache && path === site.hold) {
        site.heldResponse = response;
        return;
      }
      send(response, path, precache);
    });
    function send(response, path, precache) {
      const failure = precache && path === versionedFile && site.failure;
      if (failure === 'missing') return response.writeHead(404).end();
      const directory = failure === 'stale' ? a : site.live;
      let bytes;
      try {
        bytes = readFileSync(join(directory, path));
      } catch {
        return response.writeHead(404).end();
      }
      response.writeHead(200, {
        'Content-Type': contentType[extname(path)] || 'text/plain',
        'Cache-Control': 'no-store',
      }).end(bytes);
    }
    site.release = () => {
      send(site.heldResponse, site.hold, true);
      site.heldResponse = site.hold = null;
    };
    site.interrupt = () => {
      site.offline = true;
      site.heldResponse.destroy();
      site.heldResponse = site.hold = null;
    };
    site.publishB = () => { site.live = b; };
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    site.url = 'http://127.0.0.1:' + server.address().port + scope;
    try {
      await use(site);
    } finally {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
      rmSync(temp, { recursive: true, force: true });
    }
  },
});

async function registry(page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return {
      installing: registration?.installing?.state ?? null,
      waiting: registration?.waiting?.state ?? null,
      caches: (await caches.keys()).sort(),
    };
  });
}

async function fillProtocol(page, site) {
  await page.goto(site.url + '?protocol=ct-spine-lumbar');
  await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/ct-spine-lumbar.md');
  await page.getByText('Схема дисков', { exact: true }).click();
  const area = page.locator('[data-disc-level="L4–L5"] [data-disc-canal-area]');
  await expect(area).toHaveValue('');
  await area.fill('74');
  return area;
}

async function copyConclusion(page) {
  await page.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(
    'Абсолютный центральный стеноз позвоночного канала на уровне L4–L5 (площадь поперечного сечения дурального мешка 74 кв.мм).'
  );
}

test('главная скачивает полную сборку Pages для работы без сети', async ({ context, page, pagesSite: site }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  site.hold = 'updates.json';
  await page.goto(site.url);
  await expect.poll(() => Boolean(site.heldResponse)).toBe(true);
  await expect(page.getByRole('searchbox')).toBeEditable();
  await expect(page.locator('#catalog')).toBeVisible();
  await expect(status(page)).toBeHidden();
  site.release();
  await expect(status(page)).toBeVisible({ timeout: 15_000 });
  await expect(status(page)).toHaveText('Доступно офлайн');
  expect(await status(page).evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(page.viewportSize().width);

  const session = await context.newCDPSession(page);
  const manifest = await session.send('Page.getAppManifest');
  expect(manifest.errors).toEqual([]);
  expect(JSON.parse(manifest.data)).toMatchObject({ start_url: './', scope: './', display: 'standalone' });
  expect((await session.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
  await session.detach();

  await page.close();
  site.offline = true;
  await context.setOffline(true);
  const offline = await context.newPage();
  const launch = await offline.goto(site.url);
  expect(launch.fromServiceWorker()).toBe(true);
  await expect(status(offline)).toBeVisible();

  await fillProtocol(offline, site);
  await copyConclusion(offline);
  await offline.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(() => offline.evaluate(() => navigator.clipboard.readText()))
    .toContain('Площадь поперечного сечения дурального мешка 74 кв.мм.');

  await offline.goto(site.url);
  await offline.locator('#sideLink').click();
  await expect(offline).toHaveURL(site.url + '?lab');
  await offline.locator('#labLinks').getByRole('button', { name: 'Расчёт дозы', exact: true }).click();
  const calculator = offline.locator('#dose-dlp');
  await calculator.getByRole('combobox', { name: 'Исследование' })
    .selectOption({ label: 'КТ коленных суставов (Body 32)' });
  await calculator.getByRole('textbox', { name: 'DLP, мГр·см' }).fill('80,5');
  await expect(calculator.locator('.w-out')).toHaveText('0,016 мЗв');

  await offline.goto(site.url + '?lab#contrast-volume');
  const contrast = offline.locator('#contrast-volume');
  await contrast.getByRole('tab', { name: 'Ангиография', exact: true }).click();
  await contrast.locator('[data-z="legs"]').click();
  await contrast.getByRole('button', { name: '400', exact: true }).click();
  await contrast.locator('#w-a-weight').fill('92,5');
  await expect(contrast.locator('.w-a-out .w-num')).toHaveText('96 мл');
  await expect(contrast.locator('.w-a-more .w-line').first()).toHaveText('Скорость: 3,2 мл/с');

  await offline.goto(site.url + 'lab');
  await expect(offline).toHaveURL(site.url + '?lab');
  await offline.getByRole('link', { name: 'Технологические карты КТ', exact: true }).click();
  await expect(offline.getByRole('group', { name: 'Анатомические области' })).toBeVisible();
  await offline.goto(site.url + 'radhelper-workflow/?study=cta-legs#contrast');
  await offline.locator('#concentration').selectOption('400');
  await offline.locator('#weight').fill('92,5');
  await expect(offline.locator('#contrast-volume')).toHaveText('96 мл');
  await expect(offline.locator('#injection-flow')).toHaveText('3,2 мл/с');
  await offline.goto(site.url + 'radhelper-workflow/?study=ct-brain');
  await expect(offline.getByRole('heading', { level: 1 })).toHaveText('КТ головного мозга без контрастирования');
  await offline.getByRole('button', { name: /^Увеличить/ }).first().click();
  const viewer = offline.getByRole('dialog');
  await expect(viewer).toBeVisible();
  await expect(viewer.locator('svg image')).toHaveAttribute('href', './illustrations/ct-brain/position.webp');

  await offline.goto(site.url + '?protocol=ct-spine-lumbar');
  await offline.getByText('Схема дисков', { exact: true }).click();
  await expect(offline.locator('[data-disc-level="L4–L5"] [data-disc-canal-area]')).toHaveValue('');
});

test('прерванная, неполная или смешанная версия B не заменяет A, а целая ждёт закрытия окон', async ({
  context, page, pagesSite: site,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.clock.install();
  await page.goto(site.url);
  await expect(status(page)).toBeVisible({ timeout: 15_000 });
  const area = await fillProtocol(page, site);
  const originalController = await page.evaluateHandle(() => navigator.serviceWorker.controller);
  const originalDocument = await page.evaluateHandle(() => document);
  const workflow = await context.newPage();
  await workflow.goto(site.url + 'radhelper-workflow/?study=ct-brain');
  await expect(workflow.getByRole('heading', { level: 1 })).toHaveText('КТ головного мозга без контрастирования');
  await page.bringToFront();

  async function reconnect() {
    await context.setOffline(true);
    await context.setOffline(false);
  }

  site.publishB();
  site.hold = 'updates.json';
  await reconnect();
  await expect.poll(async () => Boolean(site.heldResponse) && (await registry(page)).installing).toBe('installing');
  await expect(area).toHaveValue('74');
  site.interrupt();
  await context.setOffline(true);
  const onlyA = { installing: null, waiting: null, caches: [site.cacheA] };
  await expect.poll(() => registry(page)).toEqual(onlyA);
  await expect(area).toHaveValue('74');
  await copyConclusion(page);

  const offline = await context.newPage();
  const oldLaunch = await offline.goto(site.url);
  expect(oldLaunch.fromServiceWorker()).toBe(true);
  await expect(status(offline)).toBeVisible();
  await expect(offline.locator('meta[name="test-release"]')).toHaveCount(0);
  await offline.close();
  await page.bringToFront();

  for (const failure of ['missing', 'stale']) {
    site.offline = false;
    site.failure = failure;
    site.hold = versionedFile;
    await reconnect();
    await expect.poll(() => Boolean(site.heldResponse)).toBe(true);
    site.release();
    await expect.poll(() => registry(page)).toEqual(onlyA);
    await expect(area).toHaveValue('74');
  }

  site.failure = null;
  await page.clock.fastForward(5 * 60_000);
  await expect.poll(() => registry(page)).toEqual({
    installing: null, waiting: 'installed', caches: [site.cacheA, site.cacheB].sort(),
  });
  expect(await page.evaluate(([controller, doc]) => controller === navigator.serviceWorker.controller && doc === document,
    [originalController, originalDocument])).toBe(true);
  await expect(area).toHaveValue('74');
  await copyConclusion(page);
  const fromCache = current => current.evaluate(path => fetch(path).then(response => response.text()), site.url + versionedFile);
  expect(await fromCache(page)).not.toContain('Test release B');
  const newFileStatus = current => current.evaluate(url => fetch(url).then(response => response.status), site.url + newFile);
  expect(await newFileStatus(page)).toBe(404);

  await page.close();
  expect(await fromCache(workflow)).not.toContain('Test release B');
  await expect.poll(async () => (await registry(workflow)).waiting).toBe('installed');
  await workflow.close();

  site.offline = true;
  await context.setOffline(true);
  const updated = await context.newPage();
  expect((await updated.goto(site.url)).fromServiceWorker()).toBe(true);
  await expect(updated.locator('meta[name="test-release"]')).toHaveAttribute('content', 'B');
  await expect(status(updated)).toBeVisible();
  expect(await fromCache(updated)).toContain('Test release B');
  expect(await newFileStatus(updated)).toBe(200);
  await expect.poll(() => registry(updated)).toEqual({ installing: null, waiting: null, caches: [site.cacheB] });
});
