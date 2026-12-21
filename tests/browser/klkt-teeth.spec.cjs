const { test, expect } = require('@playwright/test');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');

const address = '/pages/klkt-teeth.html';
const binding = (page, name) => page.locator(`[data-b="${name}"]`);
const tooth = (page, number) => page.locator(`[data-tooth="${number}"]`);
const toggleTooth = (page, name) => page.locator(`[data-t="${name}"]`);

function docxText(file) {
  // Читаем текст абзацев и ячеек в порядке документа, сохраняя переносы строк.
  return execFileSync('python3', ['-c', `
from sys import argv
from zipfile import ZipFile
from xml.etree import ElementTree as ET
with ZipFile(argv[1]) as archive:
    root = ET.fromstring(archive.read("word/document.xml"))
ns = {"w": root.tag.split("}")[0][1:]}
for paragraph in root.findall(".//w:p", ns):
    print("".join(node.text or "" for node in paragraph.findall(".//w:t", ns)))
`, file], { encoding: 'utf8' });
}

const comparable = text => text.replace(/^(Зуб\s+Описание|Заключение)\s*$/gm, '')
  .replace(/(?<=\d\.\d) — /g, ' ').replace(/\s+/g, ' ').trim();

test('КЛКТ находится по четырём запросам и открывается по прямому адресу', async ({ page }) => {
  for (const word of ['КЛКТ', 'зубы', 'челюсть', 'одонтограмма']) {
    await page.goto('/#radhelper');
    await page.getByRole('searchbox').fill(word);
    const open = page.getByRole('link', { name: 'Открыть конструктор КЛКТ →', exact: true });
    await expect(open).toBeVisible();
    await open.click();
    await expect(page).toHaveURL(address);
    await expect(page.getByRole('heading', { name: 'КЛКТ зубов и челюстей', exact: true })).toBeVisible();
  }
  await page.goto(address);
  await expect(page.locator('.quadrant')).toHaveCount(4);
});

test('КЛКТ сохраняет область, находки и текст во всех форматах', async ({ page, context }, testInfo) => {
  if (testInfo.project.name === 'mobile') await page.setViewportSize({ width: 390, height: 844 });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const offline = process.env.RADHELPER_KLKT_OFFLINE === '1';
  if (offline) {
    await page.goto('/#radhelper');
    await expect(page.getByText('Доступно офлайн', { exact: true })).toBeVisible({ timeout: 90_000 });
    await context.setOffline(true);
  }
  const libraryLoads = [];
  page.on('request', request => {
    if (request.url().endsWith('/assets/vendor/docx/docx.js')) libraryLoads.push(request.url());
  });
  await page.goto(address);
  const out = page.locator('#out');
  const area = binding(page, 'header.area');
  await area.selectOption('области зубов');
  await binding(page, 'header.areaTeeth').fill('1.6');
  await expect(tooth(page, '1.6')).toBeEnabled();
  await expect(tooth(page, '4.6')).toBeDisabled();
  await tooth(page, '1.6').click();
  await toggleTooth(page, 'pathology').check();
  await toggleTooth(page, 'retention').check();
  await toggleTooth(page, 'retentionType').selectOption('полная');
  await expect(toggleTooth(page, 'dystopia')).not.toBeChecked();
  await expect(out.locator('tbody tr')).toHaveCount(1);
  await expect(out).toContainText('Полная ретенция.');
  await expect(out).not.toContainText('Дистопия');
  await page.getByRole('button', { name: 'Заключение', exact: true }).click();
  await expect(out).toContainText(/ретенция.*1\.6/i);
  await expect(out).not.toContainText(/дистоп/i);

  await area.selectOption('верхней и нижней челюсти');
  await tooth(page, '4.6').click();
  await toggleTooth(page, 'implant').check();
  await page.locator('[data-k="length"]').fill('10');
  await page.locator('[data-k="diameter"]').fill('4,2');
  await page.locator('[data-k="lowerApex"]').selectOption('на уровне стенки канала нижнечелюстного нерва');
  await page.getByRole('button', { name: 'Описание', exact: true }).click();
  await expect(out).toContainText('Апекс расположен на уровне стенки канала нижнечелюстного нерва.');

  await page.getByText('2. Околоносовые пазухи', { exact: true }).click();
  const frontalSwitch = binding(page, 'sinuses.frontal.on');
  await frontalSwitch.locator('..').click();
  await binding(page, 'sinuses.frontal.note').fill('Контрольный текст раздела');
  await expect(out).toContainText('Контрольный текст раздела');
  await frontalSwitch.locator('..').click();
  await expect(out).not.toContainText('Контрольный текст раздела');
  await expect(binding(page, 'sinuses.frontal.note')).toHaveValue('Контрольный текст раздела');
  await page.getByText('2. Околоносовые пазухи', { exact: true }).click();

  await page.getByText('6. Описательная картина челюстей', { exact: true }).click();
  await binding(page, 'jawUpper.on').check();
  await binding(page, 'jawUpper.boneLoss').selectOption('горизонтальная до 1/3 длины корней');
  await binding(page, 'jawLower.on').check();
  await binding(page, 'jawLower.boneLoss').selectOption('вертикальная до 2/3 длины корней');
  await expect(out).toContainText(/Верхняя челюсть:.*горизонтальная до 1\/3.*Нижняя челюсть:.*вертикальная до 2\/3/s);
  await page.getByText('6. Описательная картина челюстей', { exact: true }).click();

  const mobile = page.viewportSize().width === 390;
  if (mobile) {
    const top = page.locator('#rowUpper .quadrant');
    const [right, left] = await Promise.all([top.nth(0).boundingBox(), top.nth(1).boundingBox()]);
    expect(left.y).toBeGreaterThan(right.y);
    await page.getByRole('link', { name: 'К результату' }).click();
    await expect(page).toHaveURL(/#preview$/);
    await expect(page.locator('#preview')).toBeInViewport();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);
  await page.getByLabel('Дополнение к заключению').fill('Синтетическое дополнение.');
  expect(await out.evaluate(element => element.scrollWidth)).toBe(await out.evaluate(element => element.clientWidth));
  const descPreview = await out.innerText();
  await page.locator('#copyDesc').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBeTruthy();
  const description = await page.evaluate(() => navigator.clipboard.readText());
  expect(comparable(description)).toBe(comparable(descPreview));
  await page.getByRole('button', { name: 'Заключение', exact: true }).click();
  const conclusionPreview = await out.innerText();
  await page.locator('#copyConclusion').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Синтетическое дополнение.');
  const conclusion = await page.evaluate(() => navigator.clipboard.readText());
  expect(comparable(conclusion)).toBe(comparable(conclusionPreview));
  expect(conclusion).toContain('Синтетическое дополнение.');

  expect(libraryLoads).toHaveLength(0);
  const downloadEvent = page.waitForEvent('download');
  await page.locator('#docBtn').click();
  const download = await downloadEvent;
  expect(libraryLoads).toHaveLength(1);
  expect(download.suggestedFilename()).toMatch(/\.docx$/);
  expect(comparable(docxText(await download.path()))).toBe(comparable(description + '\n' + conclusion));

  if (process.env.RADHELPER_KLKT_SCREENSHOTS) {
    await page.getByRole('button', { name: 'Описание', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Документ сохранён' })).toBeHidden();
    if (mobile) {
      await page.getByText('5. Одонтограмма', { exact: true }).evaluate(summary => {
        const header = document.querySelector('header.top');
        scrollBy(0, summary.getBoundingClientRect().top - header.offsetHeight - 8);
      });
    } else await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: join(process.env.RADHELPER_KLKT_SCREENSHOTS, mobile ? 'klkt-390.png' : 'klkt-desktop.png') });
  }
});

test('КЛКТ копирует выведение материала за апекс с локализацией и размером', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(address);
  await tooth(page, '1.6').click();
  await toggleTooth(page, 'pathology').check();
  await toggleTooth(page, 'canals').selectOption('1');
  await toggleTooth(page, 'depulp').check();
  await page.getByRole('checkbox', { name: 'За апекс' }).check();
  const amount = page.getByRole('combobox', { name: 'Количество материала' });
  await expect(amount).toHaveValue('');
  await page.locator('[data-ct="beyondLocation"]').selectOption('в полость деструкции');
  await page.locator('[data-ct="beyondFragmentsMM"]').fill('2');
  const expected = 'Отмечается выведение пломбировочного материала за апекс в полость деструкции, фрагменты до 2 мм.';
  await expect(page.locator('#out')).toContainText(expected);
  await page.locator('#copyDesc').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(expected);

  await amount.selectOption('небольшого');
  await expect(page.locator('#out')).toContainText('выведение небольшого количества пломбировочного материала');
});
