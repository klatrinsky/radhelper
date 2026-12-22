const { test, expect } = require('@playwright/test');

const variants = [
  ['ct-abdomen', 'В просвете определяются конкременты до 7 мм.', 'размеры, количество'],
  ['ct-abdomen-contrast', 'Конкременты до 7 мм.', 'описание'],
];

for (const [variant, stone, stoneDefault] of variants) {
  test(`после холецистэктомии копируется актуальное описание желчного пузыря в ${variant}`, async ({ context, page }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/?protocol=' + variant);

    const study = page.locator('#study');
    const gallbladder = study.locator('[data-update-target="toggle:патология желчного пузыря"]');
    const bileDuct = study.locator('[data-update-target="toggle:патология холедоха"]');
    const normal = 'Желчный пузырь обычных размеров. Стенка тонкая, содержимое однородное.';
    const removed = 'Желчный пузырь удалён.';
    const surgery = 'Состояние после холецистэктомии';

    async function copy(section) {
      await page.evaluate(() => navigator.clipboard.writeText(''));
      await study.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
      const readClipboard = () => page.evaluate(() => navigator.clipboard.readText());
      await expect.poll(readClipboard).toBeTruthy();
      return readClipboard();
    }

    await expect(study.getByText('Желчный пузырь обычных размеров.', { exact: true })).toBeVisible();
    await expect(study.getByText('Стенка тонкая, содержимое однородное.', { exact: true })).toBeVisible();
    const initialReport = await copy('протокол');
    const initialConclusion = await copy('заключение');

    await gallbladder.click();
    const stoneField = gallbladder.locator('input').first();
    await stoneField.fill('до 7 мм');
    expect(await copy('протокол')).toContain(stone);

    await gallbladder.click();
    const wallThickness = gallbladder.locator('input[placeholder="__"]');
    await wallThickness.fill('4');
    await gallbladder.click();
    await expect(gallbladder).toHaveAccessibleName(surgery);
    await expect(study.getByText(removed, { exact: true })).toBeVisible();
    await expect(study.getByText('Желчный пузырь обычных размеров.', { exact: true })).toBeHidden();
    await expect(study.getByText('Стенка тонкая, содержимое однородное.', { exact: true })).toBeHidden();
    await expect(stoneField).toBeHidden();
    await expect(wallThickness).toBeHidden();

    await bileDuct.click();
    await bileDuct.locator('input[placeholder="__"]').fill('9');
    const postoperativeReport = await copy('протокол');
    expect(postoperativeReport).toContain(`${removed}\nВнутрипечёночные желчные протоки обычного калибра.`);
    expect(postoperativeReport).not.toContain('и внепечёночные желчные протоки обычного калибра');
    expect(postoperativeReport).toContain('Холедох расширен до 9 мм');
    expect(postoperativeReport).not.toMatch(/обычных размеров\. Стенка тонкая|содержимое однородное|конкременты|стенка утолщена|холецистэктомии/i);
    expect(await copy('заключение')).toBe(`${initialConclusion}\n${surgery}.`);

    await gallbladder.click();
    const ordinaryReport = await copy('протокол');
    expect(ordinaryReport).toContain(normal);
    expect(ordinaryReport).toContain('Холедох расширен до 9 мм');
    expect(ordinaryReport).not.toContain(removed);
    expect(await copy('заключение')).toBe(initialConclusion);
    await gallbladder.click();
    await expect(stoneField).toHaveValue('до 7 мм');
    expect(await copy('протокол')).toContain(stone);

    await gallbladder.click();
    await gallbladder.click();
    await study.getByRole('button', { name: 'Сбросить', exact: true }).click();
    expect(await copy('протокол')).toBe(initialReport);
    expect(await copy('заключение')).toBe(initialConclusion);
    await gallbladder.click();
    await expect(stoneField).toHaveValue(stoneDefault);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });
}
