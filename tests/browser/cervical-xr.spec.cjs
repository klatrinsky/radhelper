const { test, expect } = require('@playwright/test');

const url = '/?protocol=xr-spine-cervical';

async function copy(page, section) {
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
  await expect.poll(clipboard).not.toBe('');
  return clipboard();
}

test('Функциональные пробы включаются отдельно и копируют только выбранные результаты и уровни', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(url);
  const body = page.locator('.tpl');
  const probes = body.locator('[data-update-target="toggle:функциональные пробы"]');
  const result = body.locator('[data-update-target="toggle:результат функциональных проб"]');
  const c34 = page.getByRole('textbox', { name: 'Изменение смещения C3–C4, мм' });
  const c56 = page.getByRole('textbox', { name: 'Изменение смещения C5–C6, мм' });
  const levels = body.locator(':scope > .ln').filter({ hasText: 'Уровни изменения смещения:' }).locator('.ms');
  const technique = 'Дополнительно выполнены боковые рентгенограммы при сгибании и разгибании.';
  const negative = 'На оценённых уровнях патологического изменения смещения при сгибании и разгибании не выявлено.';
  const limited = 'Оценка межпозвонкового смещения по функциональным снимкам ограничена.';

  async function chooseLevels() {
    await levels.press('Enter');
    await levels.getByRole('button', { name: 'C3–C4', exact: true }).click();
    await levels.getByRole('button', { name: 'C5–C6', exact: true }).click();
    await levels.getByRole('button', { name: 'готово', exact: true }).click();
  }

  await expect(probes).toHaveAccessibleName('+ функциональные пробы');
  await expect(result).toBeHidden();
  const standardProtocol = await copy(page, 'протокол');
  const standardConclusion = await copy(page, 'заключение');
  expect(standardProtocol).toContain('Снимки выполнены в прямой и боковой проекциях.');
  expect(standardProtocol).toContain('В нейтральном положении:');
  expect(`${standardProtocol}\n${standardConclusion}`).not.toMatch(/функциональн|сгибани|разгибани/);

  const hints = page.locator('.study-hints');
  await hints.locator(':scope > summary').click();
  await expect(hints.getByRole('link', { name: 'Alvarez и соавт., 2022' })).toBeVisible();
  await expect(hints.getByRole('link', { name: 'Jiang и соавт., 2011, табл. 2' })).toBeVisible();
  await hints.locator(':scope > summary').click();

  await probes.click();
  await expect(probes).toHaveAccessibleName(technique);
  await expect(result).toHaveAccessibleName('Выбрать: результат функциональных проб');
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect(result).toBeFocused();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('');
  await result.press('Enter');
  expect(await copy(page, 'протокол')).toContain(negative);
  expect(await copy(page, 'заключение')).toContain(negative);
  await expect(c34).toBeHidden();

  await result.click();
  await chooseLevels();
  await c34.fill('2,0');
  await c56.fill('1,5');
  await expect(page.getByRole('textbox', { name: 'Изменение смещения C4–C5, мм' })).toBeHidden();

  const protocol = await copy(page, 'протокол');
  const conclusion = await copy(page, 'заключение');
  expect(protocol).toContain(technique);
  expect(protocol).toContain('C3–C4: изменение смещения — 2,0 мм.');
  expect(protocol).toContain('C5–C6: изменение смещения — 1,5 мм.');
  expect(protocol).not.toMatch(/C4–C5: изменение|\[__\]/);
  expect(conclusion).toContain('Уровни изменения смещения: C3–C4, C5–C6.');
  expect(conclusion).not.toContain(negative);
  expect(conclusion).not.toContain('нестабильност');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await result.click();
  await expect(c34).toBeHidden();
  expect(await copy(page, 'протокол')).toContain(limited);
  const limitedConclusion = await copy(page, 'заключение');
  expect(limitedConclusion).toContain(limited);
  expect(limitedConclusion).not.toContain(negative);
  await probes.click();
  expect(await copy(page, 'протокол')).toBe(standardProtocol);
  expect(await copy(page, 'заключение')).toBe(standardConclusion);

  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page).toHaveURL(url);
  await expect(probes).toHaveAccessibleName('+ функциональные пробы');
  expect(await copy(page, 'протокол')).toBe(standardProtocol);
  expect(await copy(page, 'заключение')).toBe(standardConclusion);
  await probes.click();
  await expect(result).toHaveAccessibleName('Выбрать: результат функциональных проб');
  await result.click();
  await result.click();
  await expect(levels).toHaveAccessibleName('выбрать');
  await chooseLevels();
  await expect(c34).toHaveValue('');
  await expect(c56).toHaveValue('');
});

test('Одиночный и множественный выбор анатомических уровней отражаются в тексте', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(url);
  const body = page.locator('.tpl');
  const canal = body.locator('[data-update-target="toggle:канал"]');
  await canal.click();
  await body.locator('[data-update-target="toggle:уровень измерения канала"]').press('Enter');
  await body.locator(':scope > .ln').getByRole('textbox', { name: 'Сагиттальный размер шейного канала, мм' }).fill('10,5');
  const facets = body.locator('[data-update-target="toggle:фасетки"] .ms');
  await facets.press('Enter');
  await facets.getByRole('button', { name: 'C4–C5', exact: true }).click();
  await facets.getByRole('button', { name: 'C6–C7', exact: true }).click();
  await facets.getByRole('button', { name: 'готово', exact: true }).click();
  const protocol = await copy(page, 'протокол');
  expect(protocol).toContain('Сагиттальный размер позвоночного канала на уровне C6 — 10,5 мм');
  expect(protocol).toContain('дугоотростчатые) суставы на уровнях C3–C4, C5–C6, C6–C7');
  expect(await copy(page, 'заключение')).toContain('Сужение позвоночного канала на уровне C6 до 10,5 мм');
});
