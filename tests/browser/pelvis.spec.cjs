const { test, expect } = require('@playwright/test');

const url = '/?protocol=xr-pelvis';
const select = (page, name) => page.getByRole('combobox', { name, exact: true });

async function copy(page, section) {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
  const readClipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await expect.poll(readClipboard).not.toBe('');
  return readClipboard();
}

test('Двусторонний коксартроз показывает выбранную методику и сбрасывает её', async ({ page }) => {
  const hipUrl = '/?protocol=xr-hip-oa-both';
  const direct = 'На рентгенограмме костей таза и тазобедренных суставов, выполненной в прямой проекции:';
  const withAbduction = 'На рентгенограммах костей таза и тазобедренных суставов, выполненных в прямой проекции и с отведением:';
  await page.goto(hipUrl);
  const technique = select(page, 'методика исследования');
  await expect(technique).toHaveValue('Прямая проекция');
  await expect(page.getByText(direct, { exact: true })).toBeVisible();

  await technique.selectOption('Прямая проекция и с отведением');
  await expect(page.getByText(withAbduction, { exact: true })).toBeVisible();
  await expect(page.getByText(direct, { exact: true })).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page).toHaveURL(hipUrl);
  await expect(technique).toHaveValue('Прямая проекция');
  await expect(page.getByText(direct, { exact: true })).toBeVisible();
});

test('Рентгенография таза открывается напрямую и копирует изменения костей и суставов', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Рентгенография таза', exact: true })).toBeVisible();
  await expect(page.locator('.study-hints')).toHaveJSProperty('open', false);
  const right = select(page, 'стадия справа');
  const left = select(page, 'стадия слева');
  await expect(right).toHaveValue('0 — норма');
  await expect(left).toHaveValue('0 — норма');
  const normalProtocol = await copy(page, 'протокол');
  const normalConclusion = await copy(page, 'заключение');
  expect(normalProtocol).toContain('Целостность костей таза сохранена.');
  expect(normalConclusion).toContain('патологических изменений костей таза и тазобедренных суставов не выявлено');

  await right.selectOption('III');
  expect(await copy(page, 'заключение')).toBe('Рентгенологические признаки коксартроза справа, III стадия по Kellgren–Lawrence.');
  await left.selectOption('II');
  const bilateral = 'Рентгенологические признаки двустороннего коксартроза по Kellgren–Lawrence: справа — III стадия, слева — II стадия.';
  expect(await copy(page, 'заключение')).toBe(bilateral);

  await select(page, 'лонное сочленение').selectOption('Изменения');
  await select(page, 'травматические изменения').selectOption('Изменения');
  await select(page, 'деструктивные изменения').selectOption('Есть');
  await page.getByLabel('Описание изменений лонного сочленения').fill('Щель лонного сочленения расширена.');
  await page.getByLabel('Описание травматических изменений костей таза').fill('Перелом верхней ветви правой лобковой кости.');
  await page.getByLabel('Описание деструктивных изменений костей таза').fill('Очаг костной деструкции в левой подвздошной кости, 12 × 8 мм.');
  const protocol = await copy(page, 'протокол');
  expect(protocol).toContain('Справа суставная щель неравномерно сужена, субхондральный склероз определяется, краевые остеофиты множественные.');
  expect(protocol).toContain('Слева суставная щель незначительно сужена, субхондральный склероз не выражен, краевые остеофиты определяются.');
  expect(protocol).toContain('Щель лонного сочленения расширена.');
  expect(protocol).toContain('Перелом верхней ветви правой лобковой кости.');
  expect(protocol).toContain('Очаг костной деструкции в левой подвздошной кости, 12 x 8 мм.');
  expect(protocol).not.toMatch(/Целостность костей таза сохранена|Костно-деструктивных изменений не выявлено|Щель лонного сочленения не расширена/);
  expect(await copy(page, 'заключение')).toBe([
    bilateral,
    'Рентгенологические признаки изменений лонного сочленения.',
    'Рентгенологические признаки травматических изменений костей таза.',
    'Рентгенологические признаки костной деструкции.',
  ].join('\n'));
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page).toHaveURL(url);
  expect(await copy(page, 'протокол')).toBe(normalProtocol);
  expect(await copy(page, 'заключение')).toBe(normalConclusion);
});
