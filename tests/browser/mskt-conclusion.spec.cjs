const { test, expect } = require('@playwright/test');

test('МСКТ: норма, находки, ограничение и ручной текст совпадают с буфером', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const conclusion = page.getByRole('region', { name: 'Заключение' });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  async function check(first, extra) {
    await expect.poll(async () => (await conclusion.innerText()).trim()).toMatch(/^МСКТ (картина|признаки)/);
    await page.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
    await expect.poll(clipboard).toContain(first);
    const copied = await clipboard();
    expect(copied.startsWith(first)).toBe(true);
    expect((copied.match(/МСКТ (картина|признаки)/g) || [])).toHaveLength(1);
    expect((await conclusion.innerText()).trimStart().startsWith(first)).toBe(true);
    if (extra) expect(copied).toContain(extra);
  }
  await page.goto('/?protocol=cta-pulmonary');
  await check('МСКТ картина без признаков тромбоэмболии лёгочных артерий.');
  await page.getByRole('button', { name: 'В сегментарных и субсегментарных лёгочных артериях дефектов наполнения не выявлено.' }).click();
  await check('МСКТ картина без признаков тромбоэмболии на уровне лёгочного ствола, главных и долевых лёгочных артерий.',
    'Оценка сегментарных и субсегментарных ветвей ограничена дыхательными артефактами.');

  await page.goto('/?protocol=ct-voiding-urethrography');
  const normal = page.getByRole('button', { name: 'Сужений уретры не выявлено.' });
  await normal.click();
  await page.locator('[data-update-target="toggle:стриктура"]').press('Enter');
  await check('МСКТ признаки множественных стриктур уретры.');
  await page.getByRole('button', { name: '+ дивертикул уретры', exact: true }).first().click();
  await check('МСКТ признаки множественных стриктур уретры.', 'Дивертикул уретры.');

  await page.goto('/?protocol=ct-chest-ldct');
  await page.getByRole('button', { name: 'Очаговых образований в лёгких не выявлено. Инфильтративных изменений нет.' }).click();
  await expect(conclusion).not.toContainText('МСКТ картина', { useInnerText: true });
  const manual = 'Ручной текст врача без автоматической вставки.';
  await conclusion.getByRole('textbox').fill(manual);
  await page.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect.poll(clipboard).toBe(manual);
});
