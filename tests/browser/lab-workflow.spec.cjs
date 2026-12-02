const { expect, test } = require('@playwright/test');

test('LabHelper рассчитывает дозу КТ коленных суставов по прямой ссылке', async ({ page }) => {
  await page.goto('/?lab#dose-dlp');
  const calculator = page.locator('#dose-dlp');
  const study = calculator.getByRole('combobox', { name: 'Исследование' });
  const result = calculator.locator('.w-out');

  await expect(result).toContainText('выберите исследование и введите DLP');
  await study.selectOption({ label: 'КТ коленных суставов (Body 32)' });
  await expect(result).toContainText('введите DLP');
  await calculator.getByRole('textbox', { name: 'DLP, мГр·см' }).fill('80,5');
  await expect(result).toHaveText('0,016 мЗв');
  await expect(calculator.locator('.w-sum')).toContainText('80,5 × 0,00020 = 0,016 мЗв');
  await expect(calculator.getByRole('link', { name: /МУ 2\.6\.1\.2944-11/ })).toBeVisible();
  const bounds = await study.boundingBox();
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width);
});

for (const colorScheme of ['light', 'dark']) {
  test(`LabHelper открывает Workflow и принимает возврат в теме ${colorScheme}`, async ({ page, hasTouch }) => {
    const follow = link => hasTouch ? link.tap() : link.click();
    const entry = page.getByRole('link', { name: 'Технологические карты КТ', exact: true });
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
    await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme);
    await expect(page.getByRole('combobox', { name: 'Тема', exact: true })).toHaveCount(0);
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
