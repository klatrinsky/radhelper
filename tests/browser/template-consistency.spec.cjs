const { test, expect } = require('@playwright/test');

async function copy(page, section) {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await expect.poll(clipboard).not.toBe('');
  return clipboard();
}

for (const id of ['ct-abdomen', 'ct-abdomen-contrast']) {
  test(`ГПОД заменяет норму отверстия пищевода в ${id}`, async ({ context, page }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/?protocol=' + id);
    const study = page.locator('#study');
    const hiatal = study.locator('[data-update-target="toggle:ГПОД"]');
    const wall = study.locator('[data-update-target="toggle:грыжа стенки"]');
    const normal = 'Диафрагмальное отверстие пищевода без особенностей.';
    const finding = 'Определяется грыжа пищеводного отверстия диафрагмы.';
    const conclusion = 'Грыжа пищеводного отверстия диафрагмы.';

    await expect(study.getByText(normal, { exact: true })).toBeVisible();
    const initial = await copy(page, 'протокол');
    expect(initial).toContain(normal);
    expect(initial).not.toContain(finding);

    await wall.click();
    await wall.locator('input[placeholder="__"]').nth(0).fill('12');
    await wall.locator('input[placeholder="__"]').nth(1).fill('жировая клетчатка');
    await hiatal.click();
    await hiatal.locator('input[placeholder="__"]').nth(0).fill('26');
    await hiatal.locator('input[placeholder="__"]').nth(1).fill('35');
    await expect(study.getByText(normal, { exact: true })).toBeHidden();
    const selected = await copy(page, 'протокол');
    expect(selected.split(finding)).toHaveLength(2);
    expect(selected).toContain('Грыжевые ворота размером 26 мм.');
    expect(selected).toContain('ворота 12 мм');
    expect(selected).not.toMatch(/Диафрагмальное отверстие пищевода без особенностей|Брюшная стенка без особенностей/);
    const both = await copy(page, 'заключение');
    expect(both).toContain(conclusion);
    expect(both).toContain('Грыжа брюшной стенки.');

    await hiatal.click();
    await expect(study.getByText(normal, { exact: true })).toBeVisible();
    const restored = await copy(page, 'протокол');
    expect(restored).toContain(normal);
    expect(restored).toContain('ворота 12 мм');
    expect(restored).not.toContain(finding);
    expect(await copy(page, 'заключение')).not.toContain(conclusion);

    await hiatal.click();
    await study.getByRole('button', { name: 'Сбросить', exact: true }).click();
    expect(await copy(page, 'протокол')).toBe(initial);
    expect(await copy(page, 'заключение')).not.toMatch(/Грыжа (пищеводного отверстия|брюшной стенки)/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });
}

test('расширение ЧЛС справа сохраняет описание левой почки и остальных признаков справа', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=ct-kidneys-short');
  const study = page.locator('#study');
  const right = study.locator('[data-update-target="toggle:дилатация ЧЛС справа"]');
  const rightNormal = 'Чашечно-лоханочная система и лоханочно-мочеточниковый сегмент правой почки не расширены.';
  const leftNormal = 'Чашечно-лоханочная система и лоханочно-мочеточниковый сегмент левой почки не расширены.';
  const initial = await copy(page, 'протокол');
  expect(initial).toContain(rightNormal);
  expect(initial).toContain(leftNormal);

  await right.click();
  await right.getByRole('textbox').fill('лоханка до 14 мм');
  await expect(study.getByText(rightNormal, { exact: true })).toBeHidden();
  await expect(study.getByText(leftNormal, { exact: true })).toBeVisible();
  const selected = await copy(page, 'протокол');
  expect(selected).toContain('Расширение чашечно-лоханочной системы правой почки, лоханка до 14 мм.');
  expect(selected).toContain(leftNormal);
  expect(selected).toContain('Конкременты в чашечно-лоханочной системе правой почки не определяются.');
  expect(selected).not.toContain(rightNormal);
  const conclusion = await copy(page, 'заключение');
  expect(conclusion).toContain('Расширение чашечно-лоханочной системы правой почки');
  expect(conclusion).not.toContain('ЧЛС не расширены.');

  await right.click();
  expect(await copy(page, 'протокол')).toBe(initial);
  await right.click();
  await study.getByRole('button', { name: 'Сбросить', exact: true }).click();
  expect(await copy(page, 'протокол')).toBe(initial);
});
