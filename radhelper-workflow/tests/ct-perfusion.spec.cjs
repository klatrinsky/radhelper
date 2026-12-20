const { expect, test } = require('@playwright/test');

const route = './?study=ct-perfusion';
const heading = 'КТ-перфузия головного мозга';

test('поиск, прямые ссылки, связанные карты и копирование ссылки на раздел', async ({ context, page, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./');
  const search = page.getByRole('searchbox', { name: 'Поиск технологических карт' });
  await search.fill('КТ перфузия');
  await expect(page.locator('#catalog a:visible')).toHaveText([heading]);
  await search.fill('ct-perfusion');
  await expect(page.locator('#catalog a:visible')).toHaveText([heading]);
  await search.fill('несуществующая карта');
  await expect(page.locator('#catalog-search-status')).toHaveText('Карты не найдены.');
  await search.fill('онмк');
  await page.getByRole('link', { name: heading, exact: true }).click();
  await expect(page).toHaveURL(baseURL + '?study=ct-perfusion');
  await expect(page.getByText('Экспериментальная версия. Не для клинического применения')).toHaveCount(0);

  const indications = page.locator('#indications');
  await indications.getByRole('link', { name: 'нативную КТ головного мозга' }).click();
  await expect(page).toHaveURL(/study=ct-brain$/);
  await page.goBack();
  await indications.getByRole('link', { name: 'КТА БЦА' }).click();
  await expect(page).toHaveURL(/study=cta-bca$/);

  await page.goto('./?protocol=ct-perfusion#quality');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  await expect(page.locator('#navigation a[aria-current="location"]')).toHaveAttribute('href', '#after');
  await page.getByRole('button', { name: 'Поделиться' }).click();
  await page.getByRole('button', { name: 'Скопировать ссылку' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(baseURL + '?study=ct-perfusion#quality');
});

test('СКФ, инжектор, оценка доступа и контроль качества', async ({ page }) => {
  await page.goto(route);
  const egfr = page.locator('#egfr');
  await egfr.getByLabel('Возраст, лет').fill('60');
  await egfr.getByLabel('Пол').selectOption('male');
  await egfr.getByLabel('Креатинин сыворотки, мкмоль/л').fill('200');
  await expect(egfr.getByRole('status')).toContainText('Сообщить врачу');

  const speed = page.getByRole('textbox', { name: 'Скорость обеих фаз, мл/с' });
  const access = page.locator('#access');
  const accessResult = access.locator('.venous-result');
  await expect(accessResult).toHaveAttribute('data-status', 'neutral');
  await expect(page.locator('#contrast-volume')).toHaveText('40 мл');
  await expect(page.locator('#saline-volume')).toHaveText('40 мл');
  await access.getByRole('button', { name: '18G' }).click();
  await access.getByLabel('Место установки').selectOption('forearm');
  await speed.fill('4,5');
  await expect(accessResult).toHaveAttribute('data-status', 'red');
  await expect(page.locator('#injection-flow')).toHaveText('4,5 мл/с');
  await expect(page.locator('#contrast-time')).toHaveText('8,9 с');
  await expect(page.locator('#saline-time')).toHaveText('8,9 с');
  await expect(page.locator('#total-time')).toHaveText('17,8 с');
  await access.getByLabel('Место установки').selectOption('elbow');
  await expect(accessResult).toHaveAttribute('data-status', 'green');
  await speed.fill('4');
  await expect(page.locator('#total-time')).toHaveText('20,0 с');
  await speed.fill('3,9');
  await expect(speed).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#total-time')).toHaveText('—');
  await expect(accessResult).toHaveAttribute('data-status', 'neutral');

  const checks = page.locator('#quality [data-quality-check]');
  await expect(checks).toHaveCount(8);
  const quality = page.locator('#quality-status');
  await expect(quality).toHaveText('Проверено 0 из 8.');
  const bolus = page.getByRole('group', { name: 'Полностью зарегистрировано прохождение контрастного болюса?' });
  await bolus.getByRole('radio', { name: 'Нет' }).check();
  await expect(quality).toHaveText('Проверено 1 из 8. Требуют внимания: 1.');
  await expect(bolus.locator('[data-quality-issue]')).toBeVisible();
  for (const check of await checks.all()) await check.getByRole('radio', { name: 'Да' }).check();
  await expect(quality).toHaveText('Все пункты проверены. Замечаний по ответам нет.');
  await expect(bolus.locator('[data-quality-issue]')).toBeHidden();
});

test('дозиметрия по сериям учитывает фантом и суммирует только DLP и эффективную дозу', async ({ page }) => {
  await page.goto(route + '#dose');
  const dose = page.locator('#dose');
  const output = dose.locator('.w-out');
  const first = dose.locator('.w-row').first();
  await first.getByRole('textbox', { name: 'CTDIvol, мГр' }).fill('250,5');
  await first.getByRole('textbox', { name: 'DLP, мГр·см' }).fill('1200');
  await expect(output).toContainText('Выберите фантом по отчёту о дозе.');
  await first.getByLabel('Фантом из отчёта').selectOption('Body 32');
  await expect(output).toContainText('коэффициент не задан');
  await first.getByLabel('Фантом из отчёта').selectOption('Head 16');
  await expect(output).toContainText('1,68 мЗв');
  await expect(dose.locator('.w-sum')).toContainText('CTDIvol 250,5 мГр');
  await dose.getByRole('button', { name: '+ ещё сканирование' }).click();
  await expect(output).toContainText('Неполная сумма');
  const second = dose.locator('.w-row').nth(1);
  await second.getByRole('combobox', { name: 'Исследование' })
    .selectOption({ label: 'КТА головы и шеи' });
  await second.getByLabel('Фантом из отчёта').selectOption('Head 16');
  await second.getByRole('textbox', { name: 'DLP, мГр·см' }).fill('500');
  await expect(output).toContainText('2,93 мЗв');
  await expect(output).toContainText('DLP 1700 мГр·см');
  await expect(output).not.toContainText('CTDIvol');
  await second.getByRole('textbox', { name: 'CTDIvol, мГр' }).fill('-1');
  await expect(output).toContainText('Проверьте CTDIvol');
  await second.getByRole('button', { name: 'Убрать строку' }).click();
  await expect(output).toContainText('1,68 мЗв');
});

test('основные схемы видны сразу и увеличиваются в обеих темах', async ({ page, baseURL }) => {
  const external = [];
  await page.route('**/*', request => {
    const url = new URL(request.request().url());
    if (url.origin === new URL(baseURL).origin) return request.continue();
    external.push(url.href);
    return request.abort();
  });
  const background = new Set();
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    await page.goto(route);
    await expect(page.locator('#before .step').first()).toHaveAttribute('id', 'position');
    const images = page.locator('#steps img[src*="ct-perfusion/"]');
    await expect(images).toHaveCount(10);
    await expect(images.filter({ visible: true })).toHaveCount(5);
    for (const name of ['position', 'coverage', 'maps', 'curves-normal', 'curves-truncated']) {
      await expect(images.and(page.locator(`[src$="/${name}.webp"]`))).toBeVisible();
    }
    await page.getByText('Другие ошибки на кривых и недостаточный охват', { exact: true }).click();
    for (const img of await images.all()) {
      await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate(el => el.naturalWidth)).toBeGreaterThan(0);
    }
    await page.locator('#coverage .figure-zoom').click();
    const viewer = page.getByRole('dialog');
    await expect(viewer).toBeVisible();
    await expect(viewer.getByRole('img')).toHaveAttribute('src', /coverage\.webp$/);
    await viewer.getByRole('button', { name: 'Закрыть' }).click();
    background.add(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor));
    const dose = page.locator('#dose');
    await dose.getByRole('button', { name: '+ ещё сканирование' }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(page.viewportSize().width);
  }
  expect(background.size).toBe(2);
  expect(external).toEqual([]);
});
