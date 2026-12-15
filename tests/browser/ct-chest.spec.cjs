const { test, expect } = require('@playwright/test');

async function openChest(page, context) {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=ct-chest');
  return {
    toggle: name => page.locator('#study [data-update-target="toggle:' + name + '"]:visible'),
    conclusion: page.getByRole('region', { name: 'Заключение' }),
    reset: () => page.getByRole('button', { name: 'Сбросить', exact: true }).click(),
    async copy(section) {
      await page.evaluate(() => navigator.clipboard.writeText(''));
      await page.getByRole('button', { name: 'Скопировать ' + section, exact: true }).click();
      const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
      await expect.poll(clipboard).not.toBe('');
      return clipboard();
    },
  };
}

test('КТ ОГК: находки в животе и остеопороз переносятся в заключение', async ({ page, context }) => {
  const { toggle, copy, conclusion, reset } = await openChest(page, context);
  const abdomen = toggle('находки в животе');
  const findings = page.getByRole('textbox', { name: 'Находки в брюшной полости' });
  const normalConclusion = await copy('заключение');
  expect(normalConclusion).not.toMatch(/брюшной полости|остеопороз/i);
  await abdomen.click();
  await expect(findings).toBeVisible();
  expect(await copy('заключение')).toBe(normalConclusion);
  const text = 'Киста правой почки. Конкремент жёлчного пузыря.';
  await findings.fill(text);
  await expect(conclusion).toContainText(text);
  expect(await copy('протокол')).toContain(text);
  expect(await copy('заключение')).toContain(text);
  await findings.clear();
  expect(await copy('заключение')).toBe(normalConclusion);
  await findings.fill(text);
  await abdomen.click();
  await expect(findings).toBeHidden();
  expect(await copy('заключение')).toBe(normalConclusion);
  expect(await copy('протокол')).not.toContain(text);

  const osteoporosis = 'Косвенные МСКТ-признаки остеопороза (плотность L1 не более 110 HU).';
  await toggle('остеопороз').click();
  expect(await copy('заключение')).toContain(osteoporosis);
  await toggle('остеопороз').click();
  expect(await copy('заключение')).toBe(normalConclusion);
  await page.locator('summary').filter({ hasText: /^Плотность тела L1$/ }).click();
  const density = page.locator('input[data-name="L1 HU"]');
  await density.fill('110');
  expect(await copy('заключение')).toContain(osteoporosis);
  expect(await copy('протокол')).toMatch(/косвенные МСКТ-признаки остеопороза/);
  await density.fill('111');
  expect(await copy('заключение')).toBe(normalConclusion);

  await abdomen.click();
  await findings.fill(text);
  await density.fill('110');
  await reset();
  await expect(findings).toBeHidden();
  expect(await copy('заключение')).toBe(normalConclusion);
  expect(await copy('протокол')).not.toMatch(/Киста правой почки|остеопороз/i);
  await abdomen.click();
  await expect(findings).toHaveValue('');
});

test('КТ ОГК: буллы, условный КТИ, раздельное копирование и сброс', async ({ page, context }) => {
  const { toggle, copy, reset } = await openChest(page, context);
  const normalProtocol = await copy('протокол');
  const normalConclusion = await copy('заключение');
  const bullae = toggle('буллы/полости');
  await bullae.click();
  expect(await copy('заключение')).toContain('Множественные буллы');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await bullae.click();
  await bullae.getByRole('textbox', { name: 'локализация единичной буллы' }).fill('в S6 левого лёгкого');
  await bullae.getByRole('textbox', { name: 'Размер единичной буллы, мм' }).fill('12');
  expect(await copy('протокол')).toContain('Единичная булла в S6 левого лёгкого размерами до 12 мм.');
  expect(await copy('заключение')).toContain('Единичная булла в S6 левого лёгкого.');
  const heart = toggle('сердце');
  const width = page.getByRole('textbox', { name: 'Поперечник сердца, мм' });
  await expect(width).toBeHidden();
  await heart.click();
  await expect(width).toBeVisible();
  expect(await copy('протокол')).toContain('Сердце увеличено.');
  expect(await copy('заключение')).toContain('Кардиомегалия.');
  await width.fill('156');
  await page.getByRole('textbox', { name: 'Поперечник грудной клетки, мм' }).fill('300');
  const index = 'кардиоторакальный индекс 52% в горизонтальном положении пациента';
  const protocol = await copy('протокол');
  const conclusion = await copy('заключение');
  expect(protocol).toContain('Сердце увеличено, ' + index);
  expect(conclusion).toContain('Кардиомегалия, ' + index);
  expect(protocol).not.toContain('Кардиомегалия');
  expect(conclusion).not.toContain('Сердце увеличено');
  for (const text of [protocol, conclusion]) {
    expect(text).not.toMatch(/Измерения для КТИ|Поперечник|156|300|Скопировать|Сбросить/);
  }
  await heart.click();
  await expect(width).toBeHidden();
  expect(await copy('протокол')).toContain('Сердце не увеличено.');
  expect(await copy('протокол')).not.toContain(index);
  expect(await copy('заключение')).not.toMatch(/Кардиомегалия|кардиоторакальный индекс/);
  await reset();
  await expect(width).toBeHidden();
  expect(await copy('протокол')).toBe(normalProtocol);
  expect(await copy('заключение')).toBe(normalConclusion);
  await heart.click();
  await expect(width).toHaveValue('');
});

test('КТ ОГК: стороны выпота и объёмы независимы', async ({ page, context }) => {
  const { toggle, copy, reset } = await openChest(page, context);
  const right = toggle('выпот справа');
  const left = toggle('выпот слева');
  const normal = 'Выпота в плевральных полостях нет.';
  expect(await copy('протокол')).toContain(normal);
  await right.click();
  let report = await copy('протокол');
  expect(report).toContain('Плевральный выпот справа.');
  expect(report).not.toMatch(/Выпота в плевральных полостях нет|выпот слева/);
  await right.getByRole('textbox', { name: 'Объём выпота справа, мл' }).fill('120');
  expect(await copy('протокол')).toContain('Плевральный выпот справа, ориентировочно 120 мл.');
  await left.click();
  expect(await copy('протокол')).toContain('Плевральный выпот слева.');
  await left.getByRole('textbox', { name: 'Объём выпота слева, мл' }).fill('250');
  report = await copy('протокол');
  expect(report).toContain('Плевральный выпот справа, ориентировочно 120 мл.');
  expect(report).toContain('Плевральный выпот слева, ориентировочно 250 мл.');
  expect(await copy('заключение')).toContain('Плевральный выпот справа.\nПлевральный выпот слева.');
  await right.press('Enter');
  report = await copy('протокол');
  expect(report).toContain('Плевральный выпот слева, ориентировочно 250 мл.');
  expect(report).not.toMatch(/выпот справа|120 мл/);
  await left.press('Enter');
  expect(await copy('протокол')).toContain(normal);
  expect(await copy('заключение')).not.toMatch(/плевральный выпот/i);
  await right.press('Enter');
  await left.press('Enter');
  await reset();
  expect(await copy('протокол')).toContain(normal);
  expect(await copy('заключение')).not.toMatch(/плевральный выпот/i);
  await right.click();
  await left.click();
  await expect(right.getByRole('textbox', { name: 'Объём выпота справа, мл' })).toHaveValue('');
  await expect(left.getByRole('textbox', { name: 'Объём выпота слева, мл' })).toHaveValue('');
});
