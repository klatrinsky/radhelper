const { expect, test } = require('@playwright/test');

const studies = [
  { id: 'ct-sinus', figureCount: 2, dose: '1,40' },
  { id: 'ct-neck', figureCount: 2, dose: '6,00' },
  { id: 'cta-bca', figureCount: 5, dose: '2,50', volume: '55' },
  { id: 'cta-aorta-thoracic', figureCount: 5, dose: '12,00', volume: '85' },
  { id: 'cta-aorta-abdominal', figureCount: 5, dose: '14,00', volume: '85' },
  { id: 'cta-aorta-full', figureCount: 5, dose: '14,00', volume: '113' },
];

for (const { id, figureCount, dose, volume } of studies) {
  test(id + ' открывает локальные схемы и рассчитывает значения', async ({ page, baseURL }) => {
    const { catalog } = await import('../js/catalog.mjs');
    const { title } = catalog.find(entry => entry.id === id);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('requestfailed', request => errors.push(request.url()));
    page.on('response', response => {
      if (response.status() >= 400) errors.push(response.url());
    });
    await page.route(url => url.origin !== new URL(baseURL).origin, route => {
      errors.push(route.request().url());
      return route.abort();
    });

    await page.goto('./?study=' + id + '#sequence');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.getByText('Экспериментальная версия. Не для клинического применения')).toHaveCount(0);
    await expect(page.locator('#sequence')).toHaveText('Последовательность сканирования');
    const buttons = page.getByRole('button', { name: /^Увеличить/ });
    await expect(buttons).toHaveCount(figureCount);
    const viewer = page.getByRole('dialog');
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme });
      await expect(page.locator('html')).toHaveCSS('color-scheme', theme);
      for (const button of await buttons.all()) {
        await button.click();
        const enlarged = viewer.getByRole('img');
        await expect(enlarged).toBeVisible();
        await expect.poll(() => enlarged.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
        await viewer.getByRole('button', { name: 'Закрыть' }).click();
        await expect(viewer).toBeHidden();
        await expect(button).toBeFocused();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
    }

    await expect(page.locator('#quality-status')).toHaveText('Отмечено 0 из 3');
    await page.locator('#quality-checks input').first().check();
    await expect(page.locator('#quality-status')).toHaveText('Отмечено 1 из 3');
    const dlp = page.locator('#dose .w-dlp').first();
    await dlp.fill('1000');
    await expect(page.locator('#dose .w-num')).toHaveText(dose + ' мЗв');
    await dlp.fill('0');
    await expect(dlp).toHaveAttribute('aria-invalid', 'true');
    if (id === 'cta-aorta-full') {
      await dlp.fill('1000');
      await page.locator('#dose .w-add').click();
      await expect(page.locator('#dose .w-out')).toContainText('Неполная сумма');
      await page.locator('#dose .w-sel').last().selectOption({ label: 'грудная клетка (Body 32)' });
      await page.locator('#dose .w-dlp').last().fill('100,5');
      await expect(page.locator('#dose .w-num')).toHaveText('15,21 мЗв');
    }

    if (volume) {
      await expect(page.locator('#contrast-form').getByText('Калькулятор предназначен для взрослых пациентов (18+)', { exact: true })).toBeVisible();
      await page.locator('#weight').fill('70');
      await page.locator('#concentration').selectOption('350');
      await expect(page.locator('#contrast-volume')).toHaveText(volume + ' мл');
      await expect(page.locator('#injection-flow')).toHaveText('4,5 мл/с');
      await expect(page.locator('#saline-volume')).toHaveText('50 мл');
      await page.locator('[data-age]').fill('60');
      await page.locator('[data-sex]').selectOption('male');
      await page.locator('[data-creatinine]').fill('200');
      await expect(page.locator('#egfr .w-egfr-notice')).toBeVisible();
      await page.locator('[data-creatinine]').fill('88,4');
      await expect(page.locator('#egfr .w-num')).toHaveText('86,1');
      await expect(page.locator('#egfr .w-egfr-notice')).toBeHidden();
      const hu = page.locator('#quality-hu-0');
      const verdict = page.locator('#quality-verdict-0');
      for (const [value, text] of [['199', 'Слабое усиление'], ['200', 'Пограничное усиление'], ['250,0', 'Хорошее усиление']]) {
        await hu.fill(value);
        await expect(verdict).toHaveText(text);
      }
      await hu.fill('1001');
      await expect(hu).toHaveAttribute('aria-invalid', 'true');
      if (id === 'cta-aorta-full') {
        await page.locator('#height').fill('190');
        await expect(page.locator('#contrast-volume')).toHaveText('113 мл');
        await page.locator('#weight').clear();
        await expect(page.locator('#contrast-volume')).toHaveText('150 мл');
        await page.locator('#quality-hu-1').fill('220');
        await expect(page.locator('#quality-verdict-1')).toHaveText('Пограничное усиление');
      }
    }

    await page.goto('./?protocol=' + id + '#scan');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.locator('#scan-title')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('КТ шеи переключает подготовку и контроль качества по назначенному варианту', async ({ page }) => {
  await page.goto('./?study=ct-neck');
  const mode = page.getByLabel('Вариант исследования');
  const contrast = page.locator('#contrast, #egfr, #access');
  await expect(mode).toHaveValue('native');
  for (const block of await contrast.all()) await expect(block).toBeHidden();
  await expect(page.locator('#planning .native-only')).toBeVisible();
  await expect(page.locator('#quality .native-only')).toBeVisible();
  await page.locator('#quality-checks input').first().check();

  await mode.selectOption('enhanced');
  for (const block of await contrast.all()) await expect(block).toBeVisible();
  await expect(page.locator('#contrast-form').getByText('Калькулятор предназначен для взрослых пациентов (18+)', { exact: true })).toBeVisible();
  await expect(page.locator('#planning .contrast-only')).toBeVisible();
  await expect(page.locator('#quality .contrast-only')).toBeVisible();
  await expect(page.locator('#quality-status')).toHaveText('Отмечено 0 из 3');
  const access = page.getByRole('button', { name: /Увеличить: Венозный доступ/ });
  await access.click();
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#tracking, .injector')).toHaveCount(0);
  const assessment = page.locator('#access .venous-result');
  await expect(assessment).toContainText('3 мл/с');
  await page.locator('#access').getByRole('button', { name: '20G' }).click();
  await page.locator('#access').getByLabel('Место установки').selectOption('forearm');
  await expect(assessment).toHaveAttribute('data-status', 'green');
  await page.locator('#weight').fill('70');
  await page.locator('#concentration').selectOption('350');
  await expect(page.locator('#contrast-volume')).toHaveText('98 мл');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await mode.selectOption('native');
  for (const block of await contrast.all()) await expect(block).toBeHidden();
  await expect(page.locator('#quality .contrast-only')).toBeHidden();
});
