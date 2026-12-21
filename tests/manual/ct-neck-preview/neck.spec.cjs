const { test, expect } = require('@playwright/test');
const { writeFile } = require('node:fs/promises');
const { join } = require('node:path');

const path = process.env.RADHELPER_NECK_PAGES ? '/protocols/ct-neck/' : '/?protocol=ct-neck';
const tpl = page => page.locator('#study .tpl');
const group = (page, name) => tpl(page).locator(`[data-update-target="toggle:${name}"]`);
const auto = page => tpl(page).locator('.tpl-conclusion .ln').first();

async function open(page, sample) {
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'КТ мягких тканей шеи' })).toBeVisible();
  await expect(tpl(page)).toBeVisible();
  if (sample === 'contrast') {
    await group(page, 'режим шеи').click();
    await group(page, 'образование').click();
    await page.getByLabel('блок образования').selectOption('глотка и гортань');
    await page.getByLabel('сторона образования').selectOption('слева');
    await page.getByLabel('локализация образования').fill('в области небной миндалины');
    await page.getByLabel('размеры образования').fill('24 x 18 x 21');
    await page.getByLabel('структура образования').fill('Неровные контуры, неоднородная структура.');
    await group(page, 'усиление образования').click();
    await page.getByLabel('накопление образования').fill('неоднородное');
  }
}

async function clipboard(page, label, expected) {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: label, exact: true }).click();
  const read = () => page.evaluate(() => navigator.clipboard.readText());
  await expect.poll(read).toContain(expected);
  return read();
}

async function readProtocol(page, expected) {
  return clipboard(page, 'Скопировать протокол', expected);
}

async function readConclusion(page, expected) {
  return clipboard(page, 'Скопировать заключение', expected);
}

async function save(page, testInfo, file, description, conclusion, images = false) {
  const directory = process.env.RADHELPER_NECK_REVIEW;
  if (!directory || testInfo.project.name !== 'desktop') return;
  await writeFile(join(directory, file + '.txt'), 'ОПИСАНИЕ\n\n' + description +
    '\n\nЗАКЛЮЧЕНИЕ\n\n' + conclusion + '\n');
  if (!images) return;
  await expect(page.locator('#toast')).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 1100 });
  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme });
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: join(directory, file + '-' + theme + '.png'), fullPage: true });
  }
}

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('нативная норма в открытых строках, штатное копирование и сброс', async ({ page }, testInfo) => {
  await open(page, 'native');
  await expect(page.locator('#study .study-hints')).not.toHaveAttribute('open');
  await expect(tpl(page).locator('details')).toHaveCount(0);
  await expect(tpl(page).getByText('Текст протокола', { exact: true })).toHaveCount(0);
  await expect(group(page, 'глотка и гортань').getByText('Просвет глотки и гортани сохранён.', { exact: false })).toBeVisible();
  await expect(group(page, 'кости').getByText('Деструктивных изменений костей в зоне исследования не выявлено.')).toBeVisible();
  const description = await readProtocol(page, 'Просвет глотки и гортани сохранён.');
  expect(description).toContain('Увеличенных шейных лимфатических узлов не выявлено.');
  expect(description).toMatch(/^Просвет глотки и гортани сохранён\./);
  expect(description).not.toMatch(/МСКТ мягких тканей шеи выполнена|Границы или ограничения|Объём введения|Контрастное усиление|\[__\]/);
  const conclusion = await readConclusion(page, 'МСКТ картина мягких тканей шеи без видимых патологических изменений');
  await save(page, testInfo, '01-native', description, conclusion, true);

  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(group(page, 'глотка и гортань').getByText('Просвет глотки и гортани сохранён.', { exact: false })).toBeVisible();
  await expect(group(page, 'режим шеи').getByText('без введения контрастного вещества', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Заполнить норму' })).toHaveCount(0);
  await expect(auto(page)).toContainText('без видимых патологических изменений');

  await group(page, 'режим шеи').click();
  await readProtocol(page, 'Просвет глотки и гортани сохранён.');
  await expect(auto(page)).toContainText('без видимых патологических изменений');
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(group(page, 'режим шеи')).toContainText('с внутривенным введением контрастного вещества', { useInnerText: true });
  const contrastDescription = await readProtocol(page, 'Просвет глотки и гортани сохранён.');
  expect(contrastDescription).toBe(description);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await readConclusion(page, 'МСКТ картина мягких тканей шеи без видимых патологических изменений');
});

test('контрастное образование и лимфоузел, смена режима и ручное заключение', async ({ page }, testInfo) => {
  await open(page, 'contrast');
  await expect(group(page, 'режим шеи').getByText('с внутривенным введением контрастного вещества', { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'локализация образования' })).toHaveValue('в области небной миндалины');
  const limitation = 'Оценка границ образования ограничена артефактами от зубных конструкций.';
  await page.getByLabel('структура образования').fill(limitation);
  await group(page, 'изменённый лимфоузел').click();
  await page.getByLabel('уровень лимфоузла').selectOption('уровня IIA');
  await page.getByLabel('сторона лимфоузла').selectOption('слева');
  await page.getByLabel('Короткая ось, мм').fill('13');
  await page.getByLabel('морфология лимфоузла').fill('Округлый, с центральным участком пониженной плотности');
  await expect(group(page, 'лимфоузлы').getByText('+ лимфоузлы', { exact: true })).toBeVisible();
  const description = await readProtocol(page, 'Образование в области небной миндалины слева, размеры 24 x 18 x 21 мм.');
  expect(description).toContain('Изменённый лимфоузел уровня IIA слева, короткая ось 13 мм.');
  expect(description).toContain('Контрастное усиление — неоднородное.');
  expect(description).not.toMatch(/Препарат —|Объём введения|Скорость введения/);
  await expect(page.getByText('параметры введения', { exact: false })).toHaveCount(0);
  expect(description).not.toMatch(/Увеличенных шейных лимфатических узлов не выявлено|\[__\]/);
  const conclusion = await readConclusion(page, 'МСКТ признаки образования в области небной миндалины слева.');
  expect(conclusion).toContain('Признаки изменённого лимфоузла уровня IIA слева.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);
  expect(description).toContain(limitation);
  await save(page, testInfo, '02-contrast', description, conclusion, true);

  await page.getByRole('button', { name: 'Редактировать заключение', exact: true }).click();
  await page.getByLabel('Текст заключения').fill('МСКТ-картина образования небной миндалины слева с неоднородным усилением.');
  expect(await readConclusion(page, 'с неоднородным усилением.')).not.toContain('лимфоузел');
  await group(page, 'режим шеи').click();
  await expect(page.getByLabel('накопление образования')).toBeHidden();
  await expect(page.getByLabel('локализация образования')).toHaveValue('в области небной миндалины');
  const nativeDescription = await readProtocol(page, '24 x 18 x 21 мм');
  expect(nativeDescription).toContain(limitation);
  expect(nativeDescription).not.toMatch(/йогексол|объём|фаза|усиление/i);
  expect(await readConclusion(page, 'лимфоузла уровня IIA слева')).not.toMatch(/усилени|контраст/i);
  await group(page, 'режим шеи').click();
  await expect(page.getByLabel('Текст заключения')).toHaveValue(/неоднородным усилением/);
  await page.getByRole('button', { name: 'Вернуть автоматическое заключение', exact: true }).click();
  await expect(auto(page)).toContainText('уровня IIA слева');
});

test('воспалительные изменения добавляются штатным переключателем, пустые поля пропускаются', async ({ page }, testInfo) => {
  await open(page);
  await group(page, 'режим шеи').click();
  await group(page, 'воспалительные изменения').click();
  await page.getByLabel('блок воспаления').selectOption('клетчаточные пространства шеи');
  await page.getByLabel('локализация воспаления').fill('в поднижнечелюстном пространстве');
  await page.getByLabel('сторона воспаления').selectOption('справа');
  await page.getByLabel('характер воспаления').fill('Уплотнение клетчатки с жидкостным скоплением');
  await group(page, 'распространённость воспаления').click();
  await page.getByLabel('распространение воспаления').fill('переход инфильтрации на подъязычное пространство справа');
  await group(page, 'усиление при воспалении').click();
  await page.getByLabel('накопление при воспалении').fill('периферическое по стенке жидкостного скопления');
  const description = await readProtocol(page, 'переход инфильтрации на подъязычное пространство справа');
  expect(description).not.toMatch(/Уплотнения клетчатки и жидкостных скоплений не выявлено|размеры|\[__\]/);
  const conclusion = await readConclusion(page, 'МСКТ признаки воспалительных изменений в поднижнечелюстном пространстве справа.');
  await save(page, testInfo, '03-inflammation', description, conclusion);

  await page.getByLabel('Дополнительные находки').fill('Шейное ребро справа.');
  await page.getByLabel('Скопировать в заключение', { exact: true }).check();
  await readConclusion(page, 'Шейное ребро справа.');
});

test('публичный шаблон находится из каталога и открывается из поиска', async ({ page }) => {
  await page.goto('/#radhelper');
  const catalog = page.getByRole('region', { name: 'Все инструменты', exact: true });
  const ctName = catalog.getByText('КТ и ангиография', { exact: true });
  const ct = catalog.locator('.search-group').filter({ has: page.getByText('КТ и ангиография', { exact: true }) });
  await ctName.click();
  await ct.getByText('Голова', { exact: true }).click();
  await ct.getByRole('link', { name: 'КТ мягких тканей шеи', exact: true }).click();
  await expect(page).toHaveURL(process.env.RADHELPER_NECK_PAGES ? /\/protocols\/ct-neck\/$/ : /[?&]protocol=ct-neck$/);
  await expect(group(page, 'режим шеи')).toBeVisible();
  await page.goto('/#radhelper');
  const search = page.getByRole('searchbox');
  await search.fill('мягкие ткани шеи');
  const heading = page.getByRole('heading', { name: 'КТ мягких тканей шеи', exact: true });
  await expect(heading).toBeVisible();
  await expect(group(page, 'режим шеи')).toBeVisible();
  await page.getByRole('button', { name: 'Найти' }).click();
  await expect(heading).toBeFocused();
});
