const { test, expect } = require('@playwright/test');

async function copy(page, section) {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: 'Скопировать ' + section, exact: true }).click();
  const readClipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await expect.poll(readClipboard).not.toBe('');
  return readClipboard();
}

for (const colorScheme of ['light', 'dark']) {
  test(`Атлас Келлгрена — Лоуренса в теме ${colorScheme}: выбор стороны, ручная правка, увеличение и сброс`, async ({ page, context, isMobile }) => {
    await page.emulateMedia({ colorScheme });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/?protocol=xr-pelvis');

    const guide = page.locator('.classification-guide');
    const summary = guide.locator('summary');
    await expect(guide).toHaveJSProperty('open', false);
    const credits = guide.locator('.kl-source');
    await expect(credits).toBeHidden();
    await summary.click();
    await expect(credits.getByRole('link', { name: 'CC BY 4.0', exact: true })).toHaveCount(5);
    await expect(credits.getByRole('link', { name: /рис\. 2, степень 4/ })).toBeVisible();
    const right = guide.getByRole('button', { name: /^Справа/ });
    const left = guide.getByRole('button', { name: /^Слева/ });
    const grade = value => guide.getByRole('button', { name: 'Степень ' + value, exact: true });
    const activeGrade = guide.locator('.classification-choice[aria-pressed="true"]');
    const rightPhrase = page.getByRole('button', { name: /^Справа суставная щель/ });
    const leftPhrase = page.getByRole('button', { name: /^Слева суставная щель/ });
    await expect(grade(3)).toBeDisabled();
    await expect(rightPhrase).toContainText('не сужена');
    await expect(leftPhrase).toContainText('не сужена');
    await right.click();
    if (isMobile) await grade(3).locator('img').tap();
    else await grade(3).press('Enter');
    await expect(grade(3)).toHaveAttribute('aria-pressed', 'true');
    await expect(rightPhrase.getByRole('textbox').first()).toHaveValue('неравномерно сужена');
    await expect(leftPhrase).toContainText('не сужена');

    const outline = await grade(3).evaluate(button => {
      const marker = getComputedStyle(button, '::after');
      return { width: marker.borderTopWidth, color: marker.borderTopColor };
    });
    expect(outline).toEqual({ width: '3px', color: colorScheme === 'light' ? 'rgb(29, 95, 168)' : 'rgb(127, 178, 238)' });
    await left.click();
    await expect(activeGrade).toHaveCount(0);
    await leftPhrase.click();
    await expect(grade(1)).toHaveAttribute('aria-pressed', 'true');
    await leftPhrase.press('Enter');
    await expect(grade(2)).toHaveAttribute('aria-pressed', 'true');
    await expect(right).toHaveText('Справа · Степень 3');
    await expect(left).toHaveText('Слева · Степень 2');

    await guide.getByRole('button', { name: 'Увеличить: Степень 4' }).click();
    const dialog = page.getByRole('dialog', { name: 'Увеличенная рентгенограмма' });
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.locator('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await dialog.getByRole('button', { name: 'Закрыть' }).click();
    await expect(grade(2)).toHaveAttribute('aria-pressed', 'true');
    const protocol = await copy(page, 'протокол');
    expect(protocol).toContain('Справа суставная щель неравномерно сужена');
    expect(protocol).not.toContain('CC BY');
    expect(await copy(page, 'заключение')).toContain('справа — III стадия, слева — II стадия');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

    await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await expect(guide).toHaveJSProperty('open', false);
    await summary.click();
    await expect(activeGrade).toHaveCount(0);
    await expect(grade(3)).toBeDisabled();
    await expect(right).toHaveText('Справа');
    await expect(left).toHaveText('Слева');
    await expect(rightPhrase).toContainText('не сужена');
    await expect(leftPhrase).toContainText('не сужена');
  });
}

test('Панели GCA обновляют поле и копируемый протокол', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=ct-brain-short');
  const input = page.getByRole('textbox', { name: 'Степень корковой атрофии по шкале GCA, 0–3 балла' });
  const guide = page.locator('.classification-guide');
  const grade = value => guide.getByRole('button', { name: 'Степень ' + value, exact: true });
  await guide.locator('summary').click();
  await grade(3).locator('img').click();
  await expect(input).toHaveValue('3');
  await expect(grade(3)).toHaveAttribute('aria-pressed', 'true');
  await input.fill('0');
  await expect(grade(0)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('summary[data-update-target="details:Измерения для индекса Эванса"]').click();
  await page.getByRole('textbox', { name: /Максимальная ширина передних рогов/ }).fill('25');
  await page.getByRole('textbox', { name: /Максимальный внутренний поперечник черепа/ }).fill('100');
  expect(await copy(page, 'протокол')).toContain('Атрофия по шкале GCA 0.');
  expect(await copy(page, 'заключение')).not.toContain('GCA');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});
