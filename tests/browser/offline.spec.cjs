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
    appendFileSync(join(b, 'updates.json'), '\n');
    writeFileSync(join(b, newFile), '// Added in B\n');
    const versionB = writeWorker(b);

    const site = { live: a, offline: false, hold: null, heldResponse: null, failure: null, downloaded: [],
      cacheA: 'radhelper-offline:' + scope + ':' + versionA,
      cacheB: 'radhelper-offline:' + scope + ':' + versionB };
    const server = createServer((request, response) => {
      if (site.offline) return request.socket.destroy();
      const url = new URL(request.url, 'http://localhost');
      if (!url.pathname.startsWith(scope)) return response.writeHead(404).end();
      const path = decodeURIComponent(url.pathname.slice(scope.length)) + (url.pathname.endsWith('/') ? 'index.html' : '');
      const precache = url.searchParams.has('rh-revision');
      if (precache) site.downloaded.push(path);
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
  await page.goto(site.url + '?rad');
  await expect.poll(() => Boolean(site.heldResponse)).toBe(true);
  await expect(page.getByRole('searchbox')).toBeEditable();
  await expect(page.locator('#catalog')).toBeVisible();
  await expect(status(page)).toBeHidden();
  site.release();
  await expect(status(page)).toBeVisible({ timeout: 15_000 });
  await expect(status(page)).toHaveText('Доступно офлайн');
  expect(site.downloaded).toContain('assets/img/roi-pa.svg');
  expect(site.downloaded).not.toContain('radhelper-workflow/illustrations/cta-pulmonary/tracking-axial.svg');
  expect(await status(page).evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(page.viewportSize().width);

  const session = await context.newCDPSession(page);
  const manifest = await session.send('Page.getAppManifest');
  expect(manifest.errors).toEqual([]);
  expect(JSON.parse(manifest.data)).toMatchObject({ start_url: './', scope: './', display: 'standalone' });
  expect((await session.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
  await session.detach();

  await page.evaluate(() => localStorage.removeItem('rh-workspace'));
  await page.close();
  site.offline = true;
  await context.setOffline(true);
  const offline = await context.newPage();
  const launch = await offline.goto(site.url);
  await expect(offline.locator('.workspace-picker')).toBeVisible();
  await offline.locator('.workspace-card').first().click();
  expect(launch.fromServiceWorker()).toBe(true);
  await expect(status(offline)).toBeVisible();

  await fillProtocol(offline, site);
  await copyConclusion(offline);
  await offline.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(() => offline.evaluate(() => navigator.clipboard.readText()))
    .toContain('Площадь поперечного сечения дурального мешка 74 кв.мм.');

  await offline.goto(site.url);
  await offline.locator('#labWorkspace').click();
  await expect(offline).toHaveURL(site.url + 'lab/');
  await offline.goto(site.url);
  await expect(offline).toHaveURL(site.url + 'lab/');
  await expect(offline.locator('#labWorkspace')).toHaveAttribute('aria-current', 'page');
  await offline.locator('#labLinks').getByText('Калькуляторы', { exact: true }).click();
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
  await expect(offline).toHaveURL(site.url + 'lab/');
  await offline.getByRole('link', { name: 'Карты КТ', exact: true }).click();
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

  expect(site.downloaded.filter(path => path.startsWith('radhelper-workflow/') && /drafts\/|ct-perfusion/.test(path)))
    .toEqual([]);
  await offline.goto(site.url + 'radhelper-workflow/?study=ct-perfusion');
  await expect(offline.locator('#catalog-status')).toHaveText('Технологическая карта не найдена.');
  await offline.getByRole('searchbox', { name: 'Поиск технологических карт' }).fill('перфузия');
  await expect(offline.locator('#catalog-search-status')).toHaveText('Карты не найдены.');

  await offline.goto(site.url + '?protocol=ct-spine-lumbar');
  await offline.getByText('Схема дисков', { exact: true }).click();
  await expect(offline.locator('[data-disc-level="L4–L5"] [data-disc-canal-area]')).toHaveValue('');
});

test('прерванная, неполная или смешанная версия B не заменяет A, а целая ждёт закрытия окон', async ({
  context, page, pagesSite: site,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.clock.install();
  await page.goto(site.url + '?rad');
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
  const oldLaunch = await offline.goto(site.url + '?rad');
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
  site.downloaded.length = 0;
  await page.clock.fastForward(5 * 60_000);
  await expect.poll(() => registry(page)).toEqual({
    installing: null, waiting: 'installed', caches: [site.cacheA, site.cacheB].sort(),
  });
  expect(site.downloaded.sort()).toEqual(['assets/js/calculators.js', 'assets/js/release-b.js', 'index.html', 'updates.json'].sort());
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
  expect((await updated.goto(site.url + '?rad')).fromServiceWorker()).toBe(true);
  await expect(updated.locator('meta[name="test-release"]')).toHaveAttribute('content', 'B');
  await expect(status(updated)).toBeVisible();
  expect(await fromCache(updated)).toContain('Test release B');
  expect(await newFileStatus(updated)).toBe(200);
  await expect.poll(() => registry(updated)).toEqual({ installing: null, waiting: null, caches: [site.cacheB] });
});

test('страницы публичного каталога показывают заголовки, ссылки и содержимое без JavaScript', async ({ browser, page, pagesSite: site }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: page.viewportSize(),
  });
  const reader = await context.newPage();
  const checks = [
    ['', 'Что описываем?', '#catalog a[href="protocols/ct-brain/"]'],
    ['protocols/ct-brain/', 'КТ головного мозга', '#study .tpl p'],
    ['lab/', 'Что нужно для исследования?', '#labLinks a[href="lab/tools/contrast-volume/"]'],
    ['lab/tools/contrast-volume/', 'Расчёт объёма контраста', '#contrast-volume .w-rule'],
    ['protocols/ct-chest-ldct/', 'Низкодозная КТ для скрининга рака лёгкого', 'a[href="guides/lungrads/"]'],
    ['protocols/ct-abdomen-obstruction/', 'КТ при кишечной непроходимости', '#study .study-hints'],
    ['findings/lung-nodule/', 'Узел в лёгком', '#study .src'],
    ['guides/fleischner/', 'Fleischner 2017 — случайные узлы в лёгких', '#fleischner .src a'],
    ['guides/sos-extravasation/', 'Экстравазация', '#sos-extravasation .body'],
    ['lab/tools/dose-dlp/', 'Расчёт дозы', '#dose-dlp .w-rule a'],
    ['pages/fractures.html', 'Конструктор переломов', 'main .hero p'],
    ['radhelper-workflow/', 'Технологические карты', '#catalog a[href="cards/ct-brain/"]'],
    ['radhelper-workflow/cards/ct-brain/', 'КТ головного мозга без контрастирования', '#sources a'],
  ];
  try {
    for (const path of ['radhelper-workflow/cards/ct-perfusion/',
      'radhelper-workflow/drafts/ct-perfusion/study.mjs',
      'radhelper-workflow/drafts/ct-perfusion/illustrations/position.webp']) {
      expect((await reader.request.get(site.url + path)).status()).toBe(404);
    }
    for (const [path, heading, selector] of checks) {
      expect((await reader.goto(site.url + path)).status()).toBe(200);
      await expect(reader.locator('h1')).toHaveText(heading);
      await expect(reader.locator(selector).first()).toBeAttached();
      await expect.poll(() => reader.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(reader.viewportSize().width);
    }
    await reader.locator('.navigation a').first().click();
    await expect(reader).toHaveURL(site.url + 'radhelper-workflow/cards/ct-brain/#before');
    await expect(reader.locator('#before')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('прямые ссылки публичного каталога сохраняют вариант и работают с текущими интерактивными движками', async ({ context, page, pagesSite: site }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(site.url + '?protocol=ct-brain-short');
  const protocol = site.url + 'protocols/ct-brain/';
  await expect(page).toHaveURL(protocol + '?protocol=ct-brain-short');
  await expect(page.getByRole('tab', { name: 'Кратко' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Подробно' }).click();
  await expect(page).toHaveURL(protocol);
  await page.locator('summary[data-update-target="details:Измерения для индекса Эванса"]').click();
  await page.getByRole('textbox', { name: 'Рога', exact: true }).fill('30');
  await page.getByRole('textbox', { name: 'Череп', exact: true }).fill('140');
  await page.getByRole('textbox', { name: 'gca', exact: true }).fill('0');
  await page.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Внутримозговых, субарахноидальных/);
  await page.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('МСКТ картина без признаков острой интракраниальной патологии');
  await page.getByRole('button', { name: 'Поделиться', exact: true }).click();
  await page.getByRole('button', { name: 'Скопировать ссылку', exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('https://radhelper.ru/protocols/ct-brain/');

  await page.goto(site.url + 'lab/#contrast-volume');
  await expect(page).toHaveURL(site.url + 'lab/tools/contrast-volume/#contrast-volume');
  const calculator = page.locator('#contrast-volume');
  await calculator.getByRole('button', { name: '350', exact: true }).click();
  await calculator.locator('#w-weight').fill('70');
  await expect(calculator.locator('.w-num').first()).toHaveText('98 мл');

  await expect(status(page)).toBeVisible({ timeout: 15000 });

  await page.goto(site.url + 'radhelper-workflow/?protocol=ct-brain#sequence');
  const card = site.url + 'radhelper-workflow/cards/ct-brain/';
  await expect(page).toHaveURL(card + '#sequence');
  await expect(page.locator('#sequence')).toBeVisible();
  await page.locator('#quality-checks input').first().check();
  await expect(page.locator('#quality-status')).toContainText('1 из 3');

  await context.setOffline(true);
  for (const [path, target] of [
    ['?protocol=ct-brain-short', '#study [aria-selected="true"]'],
    ['protocols/ct-brain/', '#study .tpl'],
    ['?lab#contrast-volume', '#contrast-volume #w-weight'],
    ['lab/', '#labLinks summary'],
    ['lab/tools/contrast-volume/', '#contrast-volume #w-weight'],
    ['radhelper-workflow/?study=ct-brain#after', '#after'],
    ['radhelper-workflow/cards/ct-brain/#sequence', '#sequence'],
  ]) {
    await page.goto(site.url + path);
    await expect(page.locator(target).first()).toBeVisible();
  }
});

test('специализированные вкладки, старые справочные адреса и SOS сохраняют поведение', async ({ context, page, pagesSite: site }) => {
  await page.goto(site.url + '?protocol=ct-chest-ldct');
  await expect(page).toHaveURL(site.url + 'protocols/ct-chest-ldct/');
  await expect(page.getByRole('tab', { name: 'Скрининг НДКТ' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Кратко' }).click();
  await expect(page).toHaveURL(site.url + 'protocols/ct-chest/?protocol=ct-chest-short');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/protocols\/ct-chest\/$/);
  await page.getByRole('tab', { name: 'Скрининг НДКТ' }).click();
  await expect(page).toHaveURL(site.url + 'protocols/ct-chest-ldct/');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/protocols\/ct-chest-ldct\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Низкодозная КТ для скрининга рака лёгкого');

  await page.goto(site.url + '?protocol=xr-hand-oa-joints');
  await expect(page).toHaveURL(site.url + 'pages/hand-oa.html');
  await page.goto(site.url + '#fleischner');
  await expect(page).toHaveURL(site.url + 'guides/fleischner/#fleischner');
  await expect(page.locator('#fleischner')).toHaveAttribute('open', '');

  await page.goto(site.url + '?lab#sos-extravasation');
  await expect(page).toHaveURL(site.url + 'guides/sos-extravasation/?lab=#sos-extravasation');
  await expect(page.locator('#sos-extravasation')).toBeVisible();

  await page.goto(site.url + 'lab/tools/contrast-volume/');
  const contrast = page.locator('#contrast-volume');
  await contrast.getByRole('button', { name: '350', exact: true }).click();
  await contrast.locator('#w-weight').fill('70');
  await page.getByRole('button', { name: /SOS/ }).click();
  await page.locator('#sosSwitch .sos-next').click();
  await page.locator('#sosSwitch .sos-return').click();
  await expect(contrast.locator('#w-weight')).toHaveValue('70');
  await expect(contrast.locator('.w-num').first()).toHaveText('98 мл');

  await expect(status(page)).toBeVisible({ timeout: 15000 });
  await context.setOffline(true);
  for (const [path, target] of [
    ['?protocol=ct-abdomen-obstruction', '#study .tpl'],
    ['?protocol=adrenal-mass', '#study .fx'],
    ['?lab#egfr', '#egfr input[data-age]'],
    ['radhelper-workflow/?study=cta-pulmonary#after', '#after .step'],
  ]) {
    await page.goto(site.url + path);
    await expect(page.locator(target).first()).toBeVisible();
  }
});

test('собранная страница загружает только данные и компоненты выбранного инструмента', async ({
  browser, page, pagesSite: site,
}) => {
  const context = await browser.newContext({ viewport: page.viewportSize(), serviceWorkers: 'block' });
  const reader = await context.newPage();
  const requests = [];
  reader.on('request', request => requests.push(new URL(request.url()).pathname));
  try {
    await reader.goto(site.url + 'protocols/ct-brain/');
    await expect(reader.locator('#study .tpl')).toBeVisible();
    expect(requests.filter(path => path.endsWith('.md'))).toEqual([]);
    expect(requests.some(path => path.endsWith('/stroke-template.js'))).toBe(false);
    await reader.getByRole('tab', { name: 'ОНМК' }).click();
    await expect(reader.locator('#study')).toHaveAttribute('data-src', 'content/templates/ct-brain-stroke.md');
    expect(requests.filter(path => path.endsWith('.md'))).toEqual([scope + 'content/templates/ct-brain-stroke.md']);
    expect(requests.some(path => path.endsWith('/stroke-template.js'))).toBe(true);

    requests.length = 0;
    await reader.goto(site.url + 'lab/tools/contrast-volume/');
    await expect(reader.getByRole('button', { name: '350', exact: true })).toBeEnabled();
    expect(requests.some(path => path.endsWith('/template-engine.js') || path.endsWith('.md'))).toBe(false);
    await reader.getByRole('button', { name: /^SOS/ }).click();
    await expect(reader.locator('#sos-anaphylaxis .body .print-btn')).toBeVisible();
    expect(requests.some(path => path.endsWith('/sos-anaphylaxis.md'))).toBe(false);

    requests.length = 0;
    await reader.goto(site.url + '?rad');
    await expect(reader.getByRole('link', { name: 'История обновлений' })).toBeVisible();
    expect(requests.some(path => path.endsWith('/news.md') || path.endsWith('/search-index.json'))).toBe(false);
    await reader.getByRole('searchbox').fill('кишечная непроходимость');
    await expect(reader.getByRole('tab', { name: 'Кишечная непроходимость' })).toHaveAttribute('aria-selected', 'true');
    expect(requests.filter(path => path.endsWith('/search-index.json'))).toHaveLength(1);
    expect(requests.filter(path => path.endsWith('.md'))).toContain(scope + 'content/templates/ct-abdomen-obstruction.md');
    expect(requests.some(path => path.includes('/og/'))).toBe(false);
  } finally { await context.close(); }
});

test('меню делится публичным маршрутом без данных формы и работает из офлайн-кеша', async ({
  context, page, pagesSite: site,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async data => { window.lastShared = data; },
    });
  });
  const share = () => page.getByRole('button', { name: 'Поделиться', exact: true });
  async function openMenu(url) {
    await share().click();
    const telegram = page.getByRole('link', { name: 'Отправить в Telegram', exact: true });
    const target = new URL(await telegram.getAttribute('href'));
    expect(target.origin + target.pathname).toBe('https://t.me/share/url');
    expect([...target.searchParams]).toEqual([['url', url]]);
  }

  await page.goto(site.url + 'protocols/ct-brain/?protocol=ct-brain-short&extra=discard#study');
  await expect(page.getByRole('tab', { name: 'Кратко', exact: true })).toHaveAttribute('aria-selected', 'true');
  await page.locator('[data-update-target="toggle:расширение желудочков"]').click();
  await page.locator('summary[data-update-target="details:Измерения для индекса Эванса"]').click();
  const horns = page.getByRole('textbox', { name: 'Максимальная ширина передних рогов боковых желудочков, мм', exact: true });
  await horns.fill('31');
  const variant = 'https://radhelper.ru/protocols/ct-brain/?protocol=ct-brain-short#study';
  await openMenu(variant);
  await page.getByRole('button', { name: 'Другие приложения', exact: true }).click();
  expect(await page.evaluate(() => window.lastShared)).toEqual({ url: variant });
  await expect(horns).toHaveValue('31');
  await openMenu(variant);
  await page.keyboard.press('Escape');
  await expect(share()).toBeFocused();
  await expect(share()).toHaveAttribute('aria-expanded', 'false');

  await expect(status(page)).toBeVisible({ timeout: 15000 });
  await context.setOffline(true);
  const calculator = await page.goto(site.url + 'lab/tools/contrast-volume/#contrast-volume');
  expect(calculator.fromServiceWorker()).toBe(true);
  await expect(page.locator('#contrast-volume > summary + .rh-share')).toHaveCount(1);
  await page.getByRole('button', { name: '350', exact: true }).click();
  await page.locator('#w-weight').fill('71');
  const volume = 'https://radhelper.ru/lab/tools/contrast-volume/#contrast-volume';
  await openMenu(volume);
  await page.getByRole('button', { name: 'Скопировать ссылку', exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(volume);
  await expect(page.locator('#w-weight')).toHaveValue('71');

  await page.goto(site.url + 'radhelper-workflow/cards/ct-brain/#sequence');
  await page.locator('#sequence').waitFor();
  await openMenu('https://radhelper.ru/radhelper-workflow/cards/ct-brain/#sequence');

  for (const path of ['pages/fractures.html', 'pages/hand-oa.html']) {
    await page.goto(site.url + path);
    await openMenu('https://radhelper.ru/' + path);
  }
});

test('примечание об обновлении собранного шаблона видно до получения общего списка', async ({
  browser, page, pagesSite: site,
}) => {
  const context = await browser.newContext({ viewport: page.viewportSize(), serviceWorkers: 'block' });
  const reader = await context.newPage();
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  try {
    await reader.clock.install({ time: new Date('2026-12-13T20:00:00Z') });
    await reader.route('**/updates.json', async route => {
      await pending;
      await route.continue();
    });
    await reader.goto(site.url + 'protocols/ct-brain/');
    const note = reader.locator('#study [data-update-note]');
    await expect(note).toHaveText('Измерения для индекса Эванса раскрываются рядом с описанием желудочков.');
    await expect(note).toBeVisible();
    await reader.clock.fastForward(61 * 60_000);
    await expect(note).toBeHidden();
  } finally {
    release();
    await context.close();
  }
});
