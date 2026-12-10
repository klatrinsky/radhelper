const { test, expect } = require('@playwright/test');

async function copy(page, section) {
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
  await expect.poll(clipboard).not.toBe('');
  return clipboard();
}

for (const [modality, protocol] of [
  ['КТ', 'ct-brain-short'],
  ['ММГ', 'mmg-ds'],
  ['Рентген', 'xr-shoulder'],
]) {
  test(`${modality}: дополнительные находки обновляются в заключении и копируются один раз`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(`/?protocol=${protocol}`);
    const findings = page.getByRole('textbox', { name: 'Дополнительные находки', exact: true });
    const checkbox = page.getByRole('checkbox', { name: 'Скопировать в заключение', exact: true });
    const conclusion = page.getByRole('region', { name: 'Заключение', exact: true });
    const firstLine = 'Тестовая находка 3 x 5 мм.';
    const secondLine = 'Вторая строка тестовой находки.';
    const fragment = `${firstLine}\n${secondLine}`;

    await expect(checkbox).toBeVisible();
    await expect(checkbox).not.toBeChecked();
    await expect(findings).toHaveValue('');
    if (modality === 'КТ') {
      await page.locator('summary[data-update-target="details:Измерения для индекса Эванса"]').click();
      await page.getByLabel('Максимальная ширина передних рогов боковых желудочков, мм').fill('23');
      await page.getByLabel('Максимальный внутренний поперечник черепа, мм').fill('114');
      await page.getByLabel('Степень корковой атрофии по шкале GCA, 0–3 балла').fill('1');
    }
    if (modality === 'Рентген') {
      await page.locator('[data-update-target="toggle:сторона"]').click();
      await page.locator('[data-update-target="toggle:проекции"]').click();
    }

    const initialConclusion = await copy(page, 'заключение');
    await checkbox.press('Space');
    await expect(checkbox).toBeChecked();
    await findings.fill('  \n ');
    expect(await copy(page, 'заключение')).toBe(initialConclusion);
    await checkbox.uncheck();

    await findings.fill('  Тестовая находка 3 × 5 мм.\nВторая строка тестовой находки.  ');
    if (modality === 'Рентген') {
      await page.getByRole('textbox', { name: 'Текст заключения', exact: true }).fill('Самостоятельное заключение.');
    }
    const baseConclusion = await copy(page, 'заключение');
    const description = await copy(page, 'протокол');
    expect(description.split(fragment)).toHaveLength(2);
    expect(baseConclusion).not.toContain(firstLine);
    if (modality === 'ММГ') expect(description).toContain('Рекомендации: контрольная маммография');

    for (let attempt = 0; attempt < 2; attempt++) {
      await checkbox.check();
      await expect(conclusion.getByText(firstLine, { exact: false })).toHaveCount(1);
      const copiedConclusion = await copy(page, 'заключение');
      const [before, after] = copiedConclusion.split(`\n${fragment}`);
      expect(copiedConclusion.split(fragment)).toHaveLength(2);
      expect(before.trimEnd()).toBe(baseConclusion);
      expect(after).toBe('');
      expect(await copy(page, 'протокол')).toBe(description);
      await checkbox.uncheck();
      await expect(conclusion.getByText(firstLine, { exact: false })).toHaveCount(0);
      expect(await copy(page, 'заключение')).toBe(baseConclusion);
    }

    await checkbox.check();
    await findings.fill('Обновлённая тестовая находка.');
    await expect(conclusion.getByText('Обновлённая тестовая находка.', { exact: true })).toBeVisible();
    const updated = await copy(page, 'заключение');
    expect(updated).toContain('Обновлённая тестовая находка.');
    expect(updated).not.toContain(firstLine);
    await findings.clear();
    await expect(conclusion.getByText('Обновлённая тестовая находка.', { exact: true })).toHaveCount(0);

    await findings.fill('Текст перед сбросом.');
    await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await expect(checkbox).not.toBeChecked();
    await expect(findings).toHaveValue('');
    await expect(conclusion.getByText('Текст перед сбросом.', { exact: true })).toHaveCount(0);
  });
}
