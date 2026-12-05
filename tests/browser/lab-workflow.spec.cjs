const { expect, test } = require('@playwright/test');

test('клавиатура переключает режимы контраста и ведёт в выбранную панель', async ({ page }) => {
  await page.goto('/?lab#contrast-volume');
  const calculator = page.locator('#contrast-volume');
  const modes = calculator.getByRole('tablist', { name: 'Режим расчёта контраста' });
  const plain = modes.getByRole('tab', { name: 'Не ангиография', exact: true });
  const angio = modes.getByRole('tab', { name: 'Ангиография', exact: true });
  const plainPanel = calculator.getByRole('tabpanel', { name: 'Не ангиография', exact: true });
  const angioPanel = calculator.getByRole('tabpanel', { name: 'Ангиография', exact: true });

  await expect(plain).toHaveAttribute('aria-selected', 'true');
  await expect(plain).toHaveAttribute('aria-controls', await plainPanel.getAttribute('id'));
  await expect(plainPanel).toHaveAttribute('aria-labelledby', await plain.getAttribute('id'));
  await plainPanel.getByRole('textbox', { name: 'Вес пациента, кг' }).fill('70');
  const concentration = calculator.getByRole('button', { name: '400', exact: true });
  await concentration.focus();
  await page.keyboard.press('Tab');
  await expect(plain).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(angio).toBeFocused();
  await expect(plain).toHaveAttribute('aria-selected', 'true');
  await expect(angioPanel).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(plainPanel).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(plain).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(angio).toBeFocused();
  await page.keyboard.press('Space');
  await expect(angio).toBeFocused();
  await expect(angio).toHaveAttribute('aria-selected', 'true');
  await expect(angio).toHaveAttribute('aria-controls', await angioPanel.getAttribute('id'));
  await expect(angioPanel).toHaveAttribute('aria-labelledby', await angio.getAttribute('id'));
  await expect(plainPanel).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(angioPanel).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(angioPanel.getByRole('button', { name: 'БЦА', exact: true })).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(angio).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(plain).toBeFocused();
  await expect(plainPanel.getByRole('textbox', { name: 'Вес пациента, кг' })).toHaveValue('70');
});

test('LabHelper показывает скорость рядом с объёмом во вкладке «Не ангиография»', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-02T12:00:00+03:00'));
  await page.goto('/?lab#contrast-volume');
  const calculator = page.locator('#contrast-volume');
  const plain = calculator.locator('[data-pane="plain"]');
  const speed = plain.getByText('Скорость введения: 3,5–4,5 мл/с');
  const weight = plain.getByRole('textbox', { name: 'Вес пациента, кг' });

  await expect(plain).toBeVisible();
  await expect(speed).toBeHidden();
  await calculator.getByRole('button', { name: '350', exact: true }).click();
  await expect(speed).toBeHidden();
  await weight.fill('70');
  await expect(plain.locator('.w-num')).toHaveText('98 мл');
  await expect(speed).toHaveClass(/update-highlight/);
  await expect(plain).toContainText('Предпочтительно ближе к 4,5 мл/с');
  await expect(plain).toContainText('сразу остановите инъекцию');
  const bounds = await speed.boundingBox();
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width);

  await calculator.getByRole('tab', { name: 'Ангиография', exact: true }).click();
  await expect(speed).toBeHidden();
  await calculator.getByRole('button', { name: 'ТЭЛА', exact: true }).click();
  await expect(calculator.locator('.w-a-out')).toContainText('1 флакон 50 мл');
  await expect(calculator.locator('.w-a-more')).toContainText('Скорость: 4,5 мл/с');

  await calculator.getByRole('tab', { name: 'Не ангиография' }).click();
  await expect(speed).toBeVisible();
  await weight.fill('301');
  await expect(plain).toContainText('Проверьте вес');
  await expect(speed).toBeHidden();
});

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
    const news = page.locator('#news');
    await expect(news).not.toContainText('Доступны девять экспериментальных технологических карт КТ');
    await news.getByRole('link', { name: 'Предыдущие обновления' }).click();
    await expect(page.locator('#newsArchive')).toContainText('Доступны девять экспериментальных технологических карт КТ');
    await page.getByRole('link', { name: 'На главную' }).click();
    await expect(entry).toBeVisible();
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
