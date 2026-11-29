const { expect, test } = require('@playwright/test');

for (const colorScheme of ['light', 'dark']) {
  test(`LabHelper открывает Workflow и принимает возврат в теме ${colorScheme}`, async ({ page, hasTouch }) => {
    const follow = link => hasTouch ? link.tap() : link.click();
    const entry = page.getByRole('link', { name: 'Технологические карты КТ' });
    const back = page.getByRole('link', { name: 'На главную LabHelper' });
    const toc = page.getByRole('navigation', { name: 'Разделы', exact: true });

    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    await expect(entry).toBeHidden();
    await page.goto('/?lab#egfr');
    await expect(page.locator('#egfr')).toBeVisible();
    await expect(entry).toBeHidden();
    await page.goto('/?lab');
    await expect(entry).toBeVisible();
    await expect(toc.getByRole('button', { name: 'Расчет СКФ' })).toBeVisible();
    await expect(page.locator('#news')).toContainText('Доступны девять экспериментальных технологических карт КТ');
    const entryBox = await entry.boundingBox();
    const tocBox = await toc.boundingBox();
    expect(entryBox.y + entryBox.height).toBeLessThanOrEqual(tocBox.y);
    expect(entryBox.x + entryBox.width).toBeLessThanOrEqual(page.viewportSize().width);

    await follow(entry);
    await expect(page).toHaveURL('/radhelper-workflow/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
    await expect(page.getByRole('group', { name: 'Анатомические области' })).toBeVisible();
    await expect(page.locator('#catalog-page .prototype-label')).toContainText('Не для клинического применения');
    await follow(back);
    await expect(page).toHaveURL('/?lab');
    await expect(entry).toBeVisible();

    await page.goto('/radhelper-workflow/?protocol=ct-brain');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('КТ головного мозга без контрастирования');
    await expect(page.locator('#prototype-label')).toContainText('Не для клинического применения');
    await expect(back).toBeVisible();
    await expect(page.getByRole('link', { name: 'К каталогу исследований' })).toBeVisible();
    await follow(back);
    await expect(page).toHaveURL('/?lab');
    await expect(toc).toBeVisible();
  });
}
