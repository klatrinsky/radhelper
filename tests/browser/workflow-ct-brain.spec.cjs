const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');

const workflow = pathToFileURL(path.join(__dirname, '../../radhelper-workflow/prototypes/workflow-ct-brain.html')).href;

test('карта открывается автономно, схемы увеличиваются на обеих ширинах', async ({ page, context }) => {
  const externalRequests = [];
  const errors = [];
  page.on('request', request => {
    if (/^https?:/.test(request.url())) externalRequests.push(request.url());
  });
  page.on('pageerror', error => errors.push(error.message));
  await context.setOffline(true);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(workflow + '#sequence');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('КТ головного мозга без контрастирования');
  const sequence = page.getByRole('region', { name: 'Последовательность сканирования' });
  await expect(sequence).toHaveText('Последовательность сканирования');
  await expect(page.getByRole('link', { name: 'Исследование', exact: true })).toHaveAttribute('aria-current', 'location');

  const root = page.locator('html');
  const theme = page.getByLabel('Тема');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await theme.selectOption('light');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await theme.selectOption('dark');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await theme.selectOption('system');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');

  const figures = page.getByRole('button', { name: /^Увеличить/ });
  const viewer = page.getByRole('dialog');
  await expect(figures).toHaveCount(2);
  const scanBoundaries = page.locator('.scan-boundary');
  await expect(scanBoundaries).toHaveCount(2);
  const boundaries = await scanBoundaries.evaluateAll(lines => lines.map(line => [line.y1.baseVal.value, line.y2.baseVal.value]));
  expect(boundaries[0][0]).toBeLessThan(boundaries[1][0]);
  for (const [left, right] of boundaries) expect(left).toBe(right);
  for (const button of await figures.all()) {
    await expect(button.locator('svg image')).toHaveAttribute('href', /^data:image\/webp;base64,/);
    await button.click();
    await expect(viewer).toBeVisible();
    await expect.poll(() => viewer.getByRole('img').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await viewer.getByRole('button', { name: 'Закрыть' }).click();
    await expect(viewer).toBeHidden();
    await expect(button).toBeFocused();
  }
  await figures.first().press('Enter');
  await expect(viewer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();

  await expect(page.locator('#after').getByRole('heading', { level: 3 })).toHaveText(['Контроль качества', 'Лучевая нагрузка']);
  const quality = page.getByRole('region', { name: 'Контроль качества' });
  await expect(quality.getByRole('status')).toHaveText('Отмечено 0 из 3');
  const check = quality.getByRole('checkbox').first();
  await check.check();
  await expect(quality.getByRole('status')).toHaveText('Отмечено 1 из 3');
  await check.uncheck();
  await expect(quality.getByRole('status')).toHaveText('Отмечено 0 из 3');
  await expect(quality.locator('details')).not.toHaveAttribute('open', '');
  await quality.getByText('Подсказки', { exact: true }).click();
  await expect(quality.locator('details')).toHaveAttribute('open', '');

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  expect(externalRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('узкая навигация помещается при увеличенном тексте и не перекрывает раздел', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(workflow);
  await page.addStyleTag({ content: '.navigation a { font-size: 14px; }' });
  const navigation = page.getByRole('navigation', { name: 'Этапы исследования' });
  await navigation.getByRole('link', { name: 'После исследования' }).click();

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const nav = await navigation.boundingBox();
  const target = await page.locator('#after').boundingBox();
  expect(target.y).toBeGreaterThanOrEqual(nav.y + nav.height - 1);
});

test('DLP суммируется по заполненным строкам без подтверждения фантома', async ({ page, context }) => {
  await context.setOffline(true);
  await page.goto(workflow + '#dose-title');
  const dose = page.getByRole('region', { name: 'Лучевая нагрузка' });
  const fields = dose.getByRole('textbox');
  const result = dose.getByRole('status');

  await expect(result).toHaveText('Введите DLP из отчёта.');
  await expect(dose.getByRole('checkbox')).toHaveCount(0);
  await expect(dose).toContainText('фантом 16 см');
  await fields.first().fill('750');
  await expect(result).toContainText('1,05 мЗв');
  await dose.getByRole('button', { name: '+ Ещё сканирование' }).click();
  await expect(result).toHaveText('Заполните или уберите пустые строки.');
  await expect(fields.last()).toBeFocused();
  await fields.last().fill('249,5');
  await expect(result).toContainText('1,40 мЗв');
  await expect(result).toContainText('DLP 999,5 мГр·см');

  for (const value of ['-1', '0', '20001', '1e3']) {
    await fields.last().fill(value);
    await expect(fields.last()).toHaveAttribute('aria-invalid', 'true');
    await expect(result).toContainText('Введите число');
  }
  await dose.getByRole('button', { name: 'Убрать строку' }).last().click();
  await expect(result).toContainText('1,05 мЗв');
  await expect(fields).toHaveCount(1);
  await fields.first().clear();
  await expect(result).toHaveText('Введите DLP из отчёта.');
});
