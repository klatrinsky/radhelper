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

const hipVariants = [
  ['xr-hip', 'Норма', 'Суставные щели тазобедренных суставов не сужены, симметричны.', 'Рентгенологических признаков патологических изменений тазобедренных суставов не выявлено.'],
  ['xr-hip-oa', 'Коксартроз', 'Суставная щель правого тазобедренного сустава', 'Рентгенологические признаки остеоартроза правого тазобедренного сустава, II стадия по Kellgren–Lawrence.'],
  ['xr-hip-oa-both', 'Коксартроз, оба', 'Справа: суставная щель', 'справа — II стадия, слева — II стадия.'],
];

for (const [id, variant, description, conclusion] of hipVariants) {
  test(`Рентгенография ТБС, «${variant}»: методика отображается, копируется и сбрасывается`, async ({ context, page }) => {
    const hipUrl = `/?protocol=${id}`;
    const direct = 'На рентгенограмме костей таза и тазобедренных суставов, выполненной в прямой проекции:';
    const withAbduction = 'На рентгенограммах костей таза и тазобедренных суставов, выполненных в прямой проекции и с отведением:';
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(hipUrl);
    await expect(page.getByRole('tab', { name: variant, exact: true })).toHaveAttribute('aria-selected', 'true');
    const technique = select(page, 'методика исследования');
    await expect(technique).toHaveValue('Прямая проекция');
    await expect(page.getByText(direct, { exact: true })).toBeVisible();
    const initialProtocol = await copy(page, 'протокол');
    const initialConclusion = await copy(page, 'заключение');
    expect(initialProtocol.split('\n')[0]).toBe(direct);
    expect(initialProtocol).toContain(description);
    expect(initialConclusion).toContain(conclusion);

    await technique.selectOption('Прямая проекция и с отведением');
    await expect(page.getByText(withAbduction, { exact: true })).toBeVisible();
    await expect(page.getByText(direct, { exact: true })).toBeHidden();
    expect(await copy(page, 'протокол')).toBe(initialProtocol.replace(direct, withAbduction));
    expect(await copy(page, 'заключение')).toBe(initialConclusion);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

    await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await expect(page).toHaveURL(hipUrl);
    await expect(technique).toHaveValue('Прямая проекция');
    await expect(page.getByText(direct, { exact: true })).toBeVisible();
    expect(await copy(page, 'протокол')).toBe(initialProtocol);
  });
}

test('Рентгенография таза открывается напрямую и копирует изменения костей и суставов', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Рентгенография таза', exact: true })).toBeVisible();
  await expect(page.locator('.study-hints')).toHaveJSProperty('open', false);
  const protocolBody = page.locator('.tpl');
  const right = protocolBody.getByRole('button', { name: /^Справа суставная щель/ });
  const left = protocolBody.getByRole('button', { name: /^Слева суставная щель/ });
  const symphysis = protocolBody.getByRole('button', { name: /^Щель лонного сочленения не расширена/ });
  await expect(protocolBody.locator('.ctl')).toHaveCount(0);
  await expect(right).toContainText('не сужена');
  await expect(left).toContainText('не сужена');
  await expect(page.getByLabel('Описание изменений лонного сочленения')).toBeHidden();
  const normalProtocol = await copy(page, 'протокол');
  const normalConclusion = await copy(page, 'заключение');
  expect(normalProtocol).toContain('Целостность костей таза сохранена.');
  expect(normalConclusion).toContain('патологических изменений костей таза и тазобедренных суставов не выявлено');

  await right.click();
  expect(await copy(page, 'заключение')).toBe('Сомнительные рентгенологические признаки коксартроза справа (I стадия по Kellgren–Lawrence).');
  await right.press('Enter');
  await right.press('Enter');
  expect(await copy(page, 'заключение')).toBe('Рентгенологические признаки коксартроза справа, III стадия по Kellgren–Lawrence.');
  await left.click();
  await left.press('Space');
  const bilateral = 'Рентгенологические признаки двустороннего коксартроза по Kellgren–Lawrence: справа — III стадия, слева — II стадия.';
  expect(await copy(page, 'заключение')).toBe(bilateral);

  await symphysis.click();
  await protocolBody.getByRole('button', { name: /^Целостность костей таза сохранена/ }).click();
  await protocolBody.getByRole('button', { name: /^Костно-деструктивных изменений не выявлено/ }).click();
  await page.getByLabel('Описание изменений лонного сочленения').fill('Щель лонного сочленения расширена.');
  await page.getByLabel('Описание травматических изменений костей таза').fill('Перелом верхней ветви правой лобковой кости.');
  await page.getByLabel('Описание деструктивных изменений костей таза').fill('Очаг костной деструкции в левой подвздошной кости, 12 × 8 мм.');
  const protocol = await copy(page, 'протокол');
  expect(protocol).toContain('Справа суставная щель неравномерно сужена, субхондральный склероз определяется, краевые остеофиты множественные.');
  expect(protocol).toContain('Слева суставная щель незначительно сужена, субхондральный склероз не выражен, краевые остеофиты определяются.');
  expect(protocol).toContain('Щель лонного сочленения расширена.');
  expect(protocol).toContain('Перелом верхней ветви правой лобковой кости.');
  expect(protocol).toContain('Очаг костной деструкции в левой подвздошной кости, 12 x 8 мм.');
  expect(protocol).not.toMatch(/Целостность костей таза сохранена|Костно-деструктивных изменений не выявлено|Щель лонного сочленения не расширена|Вернуть норму/);
  expect(await copy(page, 'заключение')).toBe([
    bilateral,
    'Рентгенологические признаки изменений лонного сочленения.',
    'Рентгенологические признаки травматических изменений костей таза.',
    'Рентгенологические признаки костной деструкции.',
  ].join('\n'));
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await protocolBody.getByRole('button', { name: 'Вернуть норму · лонное сочленение', exact: true }).click();
  await expect(symphysis).toBeVisible();
  await expect(page.getByLabel('Описание изменений лонного сочленения')).toBeHidden();
  expect(await copy(page, 'протокол')).toContain('Щель лонного сочленения не расширена.');
  expect(await copy(page, 'заключение')).not.toContain('изменений лонного сочленения');
  await symphysis.click();
  await expect(page.getByLabel('Описание изменений лонного сочленения')).toHaveValue('Щель лонного сочленения расширена.');

  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page).toHaveURL(url);
  expect(await copy(page, 'протокол')).toBe(normalProtocol);
  expect(await copy(page, 'заключение')).toBe(normalConclusion);
  await symphysis.click();
  await expect(page.getByLabel('Описание изменений лонного сочленения')).toHaveValue('');
});
