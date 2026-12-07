const { test, expect } = require('@playwright/test');

async function copy(page, section) {
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
  await expect.poll(clipboard).not.toBe('');
  return clipboard();
}

for (const [variant, id, diagnosis] of [
  ['Подробно', 'xr-spine-lumbar', 'Остеохондроз поясничного отдела позвоночника'],
  ['Кратко', 'xr-spine-lumbar-short', 'Остеохондроз'],
]) {
  test(`${variant}: стадия по Зекеру указывается только по выбору врача`, async ({ context, page }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const url = `/?protocol=${id}`;
    await page.goto(url);
    await expect(page.getByRole('heading', { name: 'Рентгенография поясничного отдела позвоночника', exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: variant, selected: true })).toBeVisible();
    const stage = page.locator('select[aria-label="стадия по зекеру"]');
    const disclosure = page.locator('details.tpl-extra').filter({ hasText: 'Стадия остеохондроза по Зекеру' });
    await expect(disclosure).toHaveJSProperty('open', false);
    await disclosure.locator('summary').click();
    await expect(stage).toHaveValue('Не указывать');
    await expect(stage.locator('option')).toHaveText(['Не указывать', 'I', 'II', 'III', 'IV']);
    const initialReport = await copy(page, 'протокол');
    const initialConclusion = await copy(page, 'заключение');
    expect(initialConclusion).toContain(variant === 'Кратко'
      ? 'Остеохондроз, спондилез, спондилоартроз поясничного отдела позвоночника.'
      : 'Остеохондроз поясничного отдела позвоночника.');
    expect(initialConclusion).not.toContain('Зекеру');

    for (const value of ['I', 'II', 'III', 'IV']) {
      await stage.selectOption(value);
      expect(await copy(page, 'протокол')).toBe(initialReport);
      expect(await copy(page, 'заключение')).toBe(
        initialConclusion.replace(diagnosis, `${diagnosis} (${value} стадия по Зекеру)`),
      );
    }

    await stage.selectOption('Не указывать');
    expect(await copy(page, 'заключение')).toBe(initialConclusion);
    await page.getByRole('button', { name: 'Поясничный лордоз сохранён.', exact: true }).click();
    await expect(stage).toHaveValue('Не указывать');
    expect(await copy(page, 'заключение')).not.toContain('Зекеру');

    await stage.selectOption('IV');
    const discs = page.locator('.tpl > .ln [data-update-target="toggle:диски"]');
    await discs.press('Enter');
    await expect(discs).toHaveAccessibleName(/^Высота межпозвонковых дисков сохранена/);
    await expect(stage).toBeHidden();
    const normalReport = await copy(page, 'протокол');
    expect(normalReport).toContain('Высота межпозвонковых дисков сохранена.');
    expect(normalReport).not.toMatch(/Высота межпозвонковых дисков снижена|Зекеру/);
    expect(await copy(page, 'заключение')).not.toMatch(/Остеохондроз|Зекеру/);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

    await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await expect(page).toHaveURL(url);
    await expect(disclosure).toHaveJSProperty('open', false);
    await disclosure.locator('summary').click();
    await expect(stage).toHaveValue('Не указывать');
    expect(await copy(page, 'протокол')).toBe(initialReport);
    expect(await copy(page, 'заключение')).toBe(initialConclusion);
  });
}
