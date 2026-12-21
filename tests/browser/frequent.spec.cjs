const { expect, test } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const radKey = 'rh-frequent:rad';
const labKey = 'rh-frequent:lab';
const radTitle = 'КТ головного мозга · Кратко';
const labTitle = 'Расчет СКФ';
const home = (page, lab = false) => page.locator(lab ? '#labHomeLink' : '#homeBtn');
const section = page => page.getByRole('region', { name: 'Часто используемые', includeHidden: true });
const catalog = page => page.locator('#catalog');
const labCatalog = page => page.locator('#labLinks');
const readIds = (page, key) => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]')
  .map(([id]) => id), key);

test('RadHelper учитывает смену шаблона и прямые ссылки, пропускает повторы, сброс и перезагрузку', async ({ page }) => {
  await page.goto('/#radhelper');
  await expect(catalog(page)).toBeVisible();
  await expect(section(page)).toBeHidden();
  const search = page.getByRole('searchbox');
  await search.fill('головного мозга кратко');
  const short = page.getByRole('tab', { name: 'Кратко', exact: true });
  await expect(short).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Дополнительные находки').fill('Демонстрационное поле');
  await short.click();
  await search.fill('головного мозга кратко ');
  expect(await readIds(page, radKey)).toEqual(['ct-brain-short']);
  expect(await page.evaluate(key => localStorage.getItem(key), radKey)).not.toContain('Демонстрационное поле');
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await page.getByRole('tab', { name: 'Подробно', exact: true }).click();
  await short.click();
  expect(await readIds(page, radKey)).toEqual(['ct-brain-short', 'ct-brain', 'ct-brain-short']);
  await home(page).click();
  await expect(section(page)).toBeHidden();

  await page.goto('/?protocol=ct-brain-short');
  await expect(short).toHaveAttribute('aria-selected', 'true');
  await page.reload();
  await expect(short).toHaveAttribute('aria-selected', 'true');
  expect(await readIds(page, radKey)).toEqual(['ct-brain-short', 'ct-brain', 'ct-brain-short', 'ct-brain-short']);
  await home(page).click();
  await expect(section(page).getByRole('link')).toHaveText([radTitle]);
  await section(page).getByRole('link', { name: radTitle, exact: true }).click();
  await expect(page).toHaveURL('/?protocol=ct-brain-short');
  await expect(short).toHaveAttribute('aria-selected', 'true');
  await expect(section(page)).toBeHidden();
  expect((await readIds(page, radKey)).filter(id => id === 'ct-brain-short')).toHaveLength(4);

  await home(page).click();
  await page.route(url => url.pathname === '/' && !url.search, async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('<input id="q"', '<input id="q" value="головного мозга кратко"');
    await route.fulfill({ response, body });
  });
  await page.reload();
  await expect(short).toHaveAttribute('aria-selected', 'true');
  expect((await readIds(page, radKey)).filter(id => id === 'ct-brain-short')).toHaveLength(4);
});

test('LabHelper учитывает оглавление и прямую ссылку, очищает историю только после подтверждения', async ({ page }) => {
  await page.goto('/?lab');
  await labCatalog(page).getByText('Калькуляторы', { exact: true }).click();
  const button = labCatalog(page).getByRole('button', { name: labTitle, exact: true });
  const egfr = page.locator('#egfr');
  await expect(button).toBeVisible();
  await expect(section(page)).toBeHidden();
  for (let i = 0; i < 2; i++) {
    await button.click();
    await expect(egfr).toHaveAttribute('open', '');
    await expect(page).toHaveURL('/?lab#egfr');
    await home(page, true).click();
    await expect(section(page)).toBeHidden();
  }
  await page.goto('/?lab#egfr');
  await expect(egfr).toHaveAttribute('open', '');
  await page.reload();
  await expect(egfr).toHaveAttribute('open', '');
  await page.evaluate(() => window.dispatchEvent(new HashChangeEvent('hashchange')));
  expect(await readIds(page, labKey)).toEqual(['egfr', 'egfr', 'egfr']);
  await home(page, true).click();
  await expect(section(page).getByRole('link')).toHaveText([labTitle]);
  await section(page).getByRole('link', { name: labTitle, exact: true }).click();
  await expect(page).toHaveURL('/?lab#egfr');
  await expect(egfr).toHaveAttribute('open', '');
  expect(await readIds(page, labKey)).toEqual(['egfr', 'egfr', 'egfr', 'egfr']);
  await home(page, true).click();
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify(
    Array.from({ length: 3 }, () => ['ct-brain-short', Date.now()])
  )), radKey);
  const clear = section(page).getByRole('button', { name: 'Очистить историю' });
  page.once('dialog', async dialog => {
    expect(dialog.type()).toBe('confirm');
    await dialog.dismiss();
  });
  await clear.click();
  await expect(section(page)).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await clear.click();
  await expect(section(page)).toBeHidden();
  expect(await readIds(page, labKey)).toEqual([]);
  await page.goto('/#radhelper');
  await expect(section(page).getByRole('link')).toHaveText([radTitle]);
});

test('Список обновляет название и ссылку после переименования и скрывает удалённые шаблоны', async ({ page }) => {
  const oldId = 'ct-brain-short';
  const newId = 'ct-brain-brief';
  const newTitle = 'КТ головного мозга без контраста, краткий шаблон';
  const readTemplate = file => readFileSync(join(__dirname, '../../content/templates', file), 'utf8');
  await page.route('**/content/templates/order.txt', route => route.fulfill({
    body: readTemplate('order.txt').replace(oldId + '.md', newId + '.md')
  }));
  await page.route('**/content/templates/' + newId + '.md', route => route.fulfill({
    body: readTemplate(oldId + '.md').replace('Исследование: КТ головного мозга',
      'Исследование: ' + newTitle + '\nИдентификатор: ' + oldId)
  }));
  await page.goto('/#radhelper');
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify(
    ['deleted-protocol', 'ct-brain-short'].flatMap(id => Array.from({ length: 3 }, () => [id, Date.now()]))
  )), radKey);
  await page.reload();
  const link = section(page).getByRole('link');
  await expect(link).toHaveText([newTitle]);
  await link.click();
  await expect(page).toHaveURL('/?protocol=' + newId);
  await expect(page.locator('#study h2')).toHaveText(newTitle);
  expect((await readIds(page, radKey)).filter(id => id === oldId)).toHaveLength(4);
});

test('История истекает на открытой главной через 30 дней', async ({ page }) => {
  const day = 24 * 60 * 60 * 1000;
  const start = new Date('2026-12-04T12:00:00+03:00');
  await page.clock.install({ time: new Date(start.getTime() - 60000) });
  await page.clock.pauseAt(start);
  await page.goto('/#radhelper');
  await page.evaluate(({ key, day }) => localStorage.setItem(key, JSON.stringify([
    ['ct-brain-short', Date.now() - 30 * day + 1000],
    ['ct-brain-short', Date.now() - day],
    ['ct-brain-short', Date.now()]
  ])), { key: radKey, day });
  await page.reload();
  await expect(section(page)).toBeVisible();
  await page.clock.runFor(1000);
  await expect(section(page)).toBeHidden();
  expect(await readIds(page, radKey)).toEqual(['ct-brain-short', 'ct-brain-short']);
});

test('При заблокированном localStorage работают шаблон, оглавление и прямая ссылка', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Denied', 'SecurityError'); }
  }));
  await page.goto('/?protocol=ct-brain-short');
  await expect(page.getByRole('tab', { name: 'Кратко', selected: true })).toBeVisible();
  await home(page).click();
  await expect(catalog(page)).toBeVisible();
  await expect(section(page)).toBeHidden();
  await page.goto('/?lab');
  await labCatalog(page).getByText('Калькуляторы', { exact: true }).click();
  await labCatalog(page).getByRole('button', { name: labTitle, exact: true }).click();
  await expect(page).toHaveURL('/?lab#egfr');
  await expect(page.locator('#egfr')).toHaveAttribute('open', '');
  await home(page, true).click();
  await expect(section(page)).toBeHidden();
  expect(errors).toEqual([]);
});

for (const colorScheme of ['light', 'dark']) {
  test(`Раздел после каталога обеих главных помещается на экране, тема ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.addInitScript(({ radKey, labKey }) => {
      for (const [key, ids] of [[radKey, ['ct-brain-short', 'cta-thoracoabdominal-aorta']], [labKey, ['egfr', 'contrast-volume']]]) {
        localStorage.setItem(key, JSON.stringify(ids.flatMap(id => Array.from({ length: 3 }, () => [id, Date.now()]))));
      }
    }, { radKey, labKey });
    for (const lab of [false, true]) {
      await page.goto(lab ? '/?lab' : '/#radhelper');
      const frequent = section(page);
      const links = frequent.getByRole('link');
      await expect(links).toHaveCount(2);
      await expect(links.first()).toHaveCSS('background-color', colorScheme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(27, 30, 34)');
      const bounds = await frequent.boundingBox();
      const catalogBox = await (lab ? labCatalog(page) : catalog(page)).boundingBox();
      expect(catalogBox.y + catalogBox.height).toBeLessThanOrEqual(bounds.y);
      for (const link of await links.all()) {
        const { x, width } = await link.boundingBox();
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(page.viewportSize().width);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
    }
  });
}
