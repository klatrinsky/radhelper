const { expect, test } = require('@playwright/test');

test('последовательность КТА лёгочных артерий раскрывает одну подсказку мышью и клавиатурой', async ({ page }) => {
  await page.goto('./?study=cta-pulmonary#sequence');
  const sequence = page.locator('#during #sequence');
  await expect(sequence.getByRole('heading', { name: 'Последовательность сканирования' })).toBeVisible();
  await expect(sequence.getByText('Вариант с нативной серией')).toBeVisible();
  const cards = sequence.locator('.scan-stage-card');
  await expect(cards).toHaveText([
    'Топограмма', 'Нативная серия грудной клетки', 'Контрольный срез и ROI', 'Болюс-трекинг', 'Артериальная фаза'
  ]);
  await expect(sequence.getByText('Срабатывание триггера')).toBeVisible();
  const tips = sequence.locator('.scan-stage-tip:visible');
  await expect(tips).toHaveCount(0);

  const first = await cards.first().boundingBox();
  const last = await cards.last().boundingBox();
  if (page.viewportSize().width === 320) {
    expect(last.y).toBeGreaterThan(first.y + first.height);
    expect(last.x).toBe(first.x);
  } else {
    expect(last.x).toBeGreaterThan(first.x + first.width);
    expect(last.y).toBe(first.y);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);

  const fills = ['rgb(39, 182, 255)', 'rgb(33, 79, 232)', 'rgb(162, 28, 175)', 'rgb(0, 214, 160)', 'rgb(255, 145, 0)'];
  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme });
    await expect(page.locator('html')).toHaveCSS('color-scheme', theme);
    await expect.poll(() => cards.evaluateAll(elements =>
      elements.map(element => getComputedStyle(element, '::after').backgroundColor))).toEqual(fills);
  }

  for (const card of await cards.all()) {
    await card.click();
    await expect(card).toHaveAttribute('aria-expanded', 'true');
    await expect(tips).toHaveCount(1);
    await expect(tips.getByRole('heading')).toHaveText(await card.textContent());
  }
  const native = cards.nth(1);
  const roi = cards.nth(2);
  await native.focus();
  await page.keyboard.press('Tab');
  await expect(roi).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(roi).toHaveAttribute('aria-expanded', 'true');
  await expect(tips).toHaveCount(1);
  await expect(tips).toContainText('Порог, задержку и альтернативный способ синхронизации определяет местный протокол.');
  expect(await roi.evaluate(element => getComputedStyle(element, '::after').backgroundColor)).toBe(fills[2]);
  const image = tips.getByRole('img', { name: /ROI в просвете лёгочного ствола/ });
  await expect(image).toBeVisible();
  const zoom = tips.getByRole('button', { name: /^Увеличить/ });
  await zoom.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(zoom).toBeFocused();
  await expect(roi).toHaveAttribute('aria-expanded', 'true');
  await roi.press('Space');
  await expect(roi).toHaveAttribute('aria-expanded', 'false');
  await expect(tips).toHaveCount(0);
});
