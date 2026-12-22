const { test, expect } = require('@playwright/test');

const variants = ['ct-abdomen', 'ct-abdomen-contrast', 'ct-abdomen-short', 'ct-cap'];

for (const variant of variants) {
  test(`inline organ sizes in ${variant}`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/?protocol=' + variant);
    const liver = page.getByRole('textbox', { name: 'Краниокаудальный размер печени, см' });
    const length = page.getByRole('textbox', { name: 'Длина селезёнки, см' });
    const width = page.getByRole('textbox', { name: 'Ширина селезёнки, см' });
    const depth = page.getByRole('textbox', { name: 'Толщина селезёнки, см' });
    const addLiver = page.getByRole('button', { name: 'Добавить гепатомегалию' });
    const addSpleen = page.getByRole('button', { name: 'Добавить спленомегалию' });
    const sheet = page.locator('#study .tpl');
    const conclusion = page.getByRole('region', { name: 'Заключение' });
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    const copyConclusion = page.getByRole('button', { name: 'Скопировать заключение', exact: true });

    await expect(liver).toBeVisible();
    await expect(depth).toBeVisible();
    await expect(addLiver).toBeHidden();
    await expect(addSpleen).toBeHidden();
    await expect(sheet.getByText(/^Селезёночный индекс/)).toBeHidden();
    const liverHelp = page.getByRole('button', { name: 'Справка: Размеры печени' });
    await expect(liverHelp).toHaveAttribute('aria-expanded', 'false');
    await liverHelp.click();
    await expect(sheet.getByText(/по правой среднеключичной линии/)).toBeVisible();
    await liverHelp.click();
    const spleenHelp = page.getByRole('button', { name: 'Справка: Размеры селезёнки' });
    await spleenHelp.click();
    await expect(sheet.getByText(/переднезаднюю толщину на аксиальных срезах/)).toBeVisible();
    await spleenHelp.click();

    await liver.fill('16,0');
    await length.fill('12.5');
    await width.fill('8,8');
    await depth.fill('4');
    await expect(sheet.getByText('Селезёночный индекс 440 куб.см.')).toBeVisible();
    await expect(addLiver).toBeHidden();
    await expect(addSpleen).toBeHidden();

    await liver.fill('16.001');
    await depth.fill('4,00001');
    await expect(sheet.getByText('Селезёночный индекс 440,0011 куб.см.')).toBeVisible();
    await expect(conclusion).not.toContainText(/Гепатомегалия|Спленомегалия/);
    await addLiver.click();
    await addSpleen.click();
    await expect(addLiver).toBeHidden();
    await expect(addSpleen).toBeHidden();
    await expect(sheet.getByText('Печень увеличена.', { exact: true })).toBeVisible();
    await expect(sheet.getByText('Селезёнка увеличена.', { exact: true })).toBeVisible();

    await copyConclusion.click();
    await expect.poll(clipboard).toContain('Гепатомегалия. Спленомегалия.');
    expect(await clipboard()).not.toContain('Селезёночный индекс');
    await depth.fill('4');
    await expect(conclusion).not.toContainText('Спленомегалия.');
    await depth.fill('4,00001');
    await addSpleen.click();

    const copyProtocol = page.locator('#study .copy').first();
    await copyProtocol.click();
    if (await copyProtocol.textContent() === 'Всё равно скопировать') await copyProtocol.click();
    await expect.poll(clipboard).toContain('Печень увеличена. Краниокаудальный размер печени 16,001 см.');
    const protocol = await clipboard();
    expect(protocol).toContain('Селезёнка увеличена. Размеры селезёнки 12,5 x 8,8 x 4,00001 см.');
    expect(protocol).not.toMatch(/Селезёночный индекс|Добавить спленомегалию/);
    await expect(sheet.getByText('Селезёночный индекс 440,0011 куб.см.')).toBeVisible();

    const manual = page.getByRole('textbox', { name: 'Дополнительные находки' });
    await manual.fill('Спленомегалия. Ручная запись.');
    await page.getByRole('checkbox', { name: 'Скопировать в заключение' }).check();
    await copyConclusion.click();
    await expect.poll(clipboard).toContain('Гепатомегалия.');
    let copied = await clipboard();
    expect(copied.match(/Спленомегалия\./g)).toHaveLength(1);
    expect(copied).toContain('Ручная запись.');

    await liver.fill('16');
    await width.clear();
    await expect(sheet.getByText('Печень увеличена.', { exact: true })).toBeHidden();
    await expect(sheet.getByText('Селезёнка увеличена.', { exact: true })).toBeHidden();
    await expect(sheet.getByText(/^Селезёночный индекс/)).toBeHidden();
    await copyConclusion.click();
    await expect.poll(clipboard).not.toContain('Гепатомегалия.');
    copied = await clipboard();
    expect(copied).toContain('Спленомегалия. Ручная запись.');
    await expect(manual).toHaveValue('Спленомегалия. Ручная запись.');

    await width.fill('8.8');
    await expect(addSpleen).toBeVisible();
    await addSpleen.click();
    await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
    for (const field of [liver, length, width, depth, manual]) await expect(field).toHaveValue('');
    await expect(conclusion).not.toContainText(/Гепатомегалия|Спленомегалия/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });
}
