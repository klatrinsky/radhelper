const { expect, test } = require('@playwright/test');

for (const systemTheme of ['light', 'dark']) {
  const theme = systemTheme === 'light' ? 'dark' : 'light';
  const background = theme === 'dark' ? 'rgb(18, 20, 23)' : 'rgb(247, 247, 245)';
  const toggleLabel = theme === 'dark' ? 'Включить тёмную тему' : 'Включить светлую тему';
  const savedLabel = theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему';

  test(`тема ${theme} сохраняется при системной теме ${systemTheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: systemTheme });
    await page.goto(systemTheme === 'light' ? '/#radhelper' : '/?lab');
    await page.getByRole('button', { name: toggleLabel, exact: true }).click();
    await expect(page.getByRole('button', { name: savedLabel, exact: true })).toBeVisible();
    await page.goto('/?lab');
    await expect(page.getByRole('button', { name: savedLabel, exact: true })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('rh-theme'))).toBe(theme);

    // Дать браузеру время показать системную тему, если скрипт перестанет блокировать первый показ.
    await page.route('**/js/theme.js', async route => {
      await new Promise(resolve => setTimeout(resolve, 200));
      await route.continue();
    });
    await page.addInitScript(() => {
      function recordFirstFrame() {
        const root = getComputedStyle(document.documentElement);
        if (!document.body || !root.getPropertyValue('--bg')) {
          requestAnimationFrame(recordFirstFrame);
          return;
        }
        window.firstThemeFrame = {
          scheme: root.colorScheme,
          background: getComputedStyle(document.body).backgroundColor,
        };
      }
      requestAnimationFrame(recordFirstFrame);
    });

    async function expectTheme() {
      await expect.poll(() => page.evaluate(() => window.firstThemeFrame)).toEqual({ scheme: theme, background });
      await expect(page.locator('html')).toHaveCSS('color-scheme', theme);
      await expect(page.locator('body')).toHaveCSS('background-color', background);
      await expect(page.locator('#homeTheme')).toHaveCount(0);
    }

    await page.getByRole('link', { name: 'Карты КТ', exact: true }).click();
    await expect(page).toHaveURL('/radhelper-workflow/');
    await expectTheme();
    await page.reload();
    await expectTheme();
    await page.getByText('Все исследования', { exact: true }).click();
    await page.locator('#catalog a[href="?study=cta-legs"]').click();
    await expect(page).toHaveURL('/radhelper-workflow/?study=cta-legs');
    await expectTheme();
    await page.reload();
    await expectTheme();

    const egfr = page.locator('#egfr-widget');
    await egfr.locator('[data-age]').fill('60');
    await egfr.locator('[data-sex]').selectOption('male');
    await egfr.locator('[data-creatinine]').fill('88,4');
    await expect(egfr.locator('.w-num')).toHaveCSS(
      'background-color', theme === 'dark' ? 'rgb(36, 63, 47)' : 'rgb(216, 241, 223)'
    );

    for (const [path, title] of [
      ['/pages/fractures.html', 'Конструктор переломов'],
      ['/pages/hand-oa.html', 'Остеоартроз суставов кистей'],
      ['/pages/terms.html', 'Условия использования RadHelper'],
      ['/pages/about.html', 'О проекте'],
    ]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
      await expectTheme();
      await page.reload();
      await expectTheme();
    }
  });
}
