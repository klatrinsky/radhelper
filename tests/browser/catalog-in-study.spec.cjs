const { test, expect } = require('@playwright/test');

const catalogInStudy = page => page.locator('#study .study-meta > #catalog');
const summary = catalog => catalog.locator(':scope > summary');

for (const colorScheme of ['light', 'dark']) {
  test(`Каталог в шаблоне открывает другую модальность в теме ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/?protocol=ct-sinus');

    const catalog = catalogInStudy(page);
    const share = page.getByRole('button', { name: 'Поделиться', exact: true });
    await expect(summary(catalog)).toHaveText('Все инструменты');
    await expect(summary(catalog)).toBeVisible();
    await expect(catalog).toHaveJSProperty('open', false);
    await expect(page.locator('#study .study-meta')).not.toContainText(/^КТ/);
    await expect(page.locator('#catalog')).toHaveCount(1);
    await expect(share).toBeVisible();
    const top = await summary(catalog).boundingBox();
    const shareBox = await share.boundingBox();
    expect(top.y).toBe(shareBox.y);
    expect(top.x + top.width).toBeLessThan(shareBox.x);

    await summary(catalog).press('Enter');
    await expect(catalog).toHaveJSProperty('open', true);
    await expect(catalog.locator('.search-group > summary')).toHaveCount(7);
    const xr = catalog.locator('.search-group', { has: page.getByText('Рентгенография', { exact: true }) });
    await summary(xr).click();
    await xr.getByText('Голова', { exact: true }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
    await xr.getByRole('link', { name: 'Рентгенография придаточных пазух носа', exact: true }).click();
    await expect(page).toHaveURL('/?protocol=xr-sinus');
    await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/xr-sinus.md');
    await expect(catalog).toHaveJSProperty('open', false);

    await summary(catalog).click();
    await catalog.locator('summary').getByText('Маммография', { exact: true }).click();
    await catalog.getByRole('link', { name: 'Маммография', exact: true }).click();
    await expect(page).toHaveURL('/?protocol=mmg');
    await page.reload();
    await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/mmg.md');
    await expect(summary(catalog)).toBeVisible();
  });
}

test('Каталог шаблона открывает калькулятор из прямой ссылки и из поиска', async ({ page }) => {
  await page.goto('/?protocol=ct-sinus');
  const search = page.getByRole('searchbox');
  const catalog = catalogInStudy(page);
  const openCalculator = async () => {
    await summary(catalog).click();
    await catalog.getByText('Калькуляторы и классификации', { exact: true }).click();
    await catalog.getByText('Оценка риска', { exact: true }).click();
    await catalog.getByRole('link', { name: /Bosniak 2019/ }).click();
    await expect(page).toHaveURL('/#bosniak');
    await expect(page.locator('#bosniak .body')).toBeVisible();
    await expect(page.locator('#study')).toBeHidden();
  };
  await openCalculator();
  await page.goBack();
  await expect(page).toHaveURL('/?protocol=ct-sinus');
  await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/ct-sinus.md');

  await page.goto('/#radhelper');
  await search.fill('денситометрия');
  await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/dxa.md');
  await openCalculator();
  await expect(search).toHaveValue('');
});
