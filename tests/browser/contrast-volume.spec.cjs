const { test, expect } = require('@playwright/test');

test('три режима КТА показывают программу инжектора и раскрывают детали расчёта', async ({ page }) => {
  await page.goto('/?lab#contrast-volume');
  const calculator = page.locator('#contrast-volume');
  await calculator.getByRole('tab', { name: 'Ангиография', exact: true }).click();
  await calculator.getByRole('button', { name: '350', exact: true }).click();

  const result = calculator.locator('.w-a-out');
  const more = calculator.locator('.w-a-more');
  const summary = more.locator('details > summary');
  const duration = more.getByText(/^Продолжительность введения РКП/);
  const weight = calculator.getByRole('textbox', { name: 'Вес пациента, кг', exact: true });
  const height = calculator.getByRole('textbox', { name: 'Рост пациента, см', exact: true });
  const selectZone = name => calculator.getByRole('button', { name, exact: true }).click();

  await selectZone('ТЭЛА');
  await expect(result).toHaveText('1 флакон 50 мл');
  await expect(weight).toHaveAccessibleDescription(/необязательны/);
  await weight.fill('97,2');
  await height.fill('180');
  await expect(more.getByText('ИМТ 30,0 кг/кв.м')).toBeVisible();
  await expect(more.getByText(/^При ожирении/)).toBeVisible();
  await expect(result).toHaveText('1 флакон 50 мл');
  await expect(duration).toBeHidden();
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(duration).toHaveText('Продолжительность введения РКП 11,1 с');
  await expect(more.getByRole('link', { name: /Консенсус ESC/ })).toHaveAttribute('href', 'https://doi.org/10.1148/radiol.243833');

  await selectZone('Вся аорта');
  await weight.clear();
  await height.fill('190');
  await expect(result).toHaveText('150 мл');
  await expect(more.getByText(/Ориентировочный расчёт по росту/)).toBeVisible();
  await weight.fill('60');
  await expect(result).toHaveText('100 мл');
  await expect(more.getByText(/Ориентировочный расчёт по росту/)).toHaveCount(0);
  await summary.click();
  await expect(duration).toHaveText('Продолжительность введения РКП 22,2 с');

  await selectZone('Ноги');
  await expect(height).toBeHidden();
  await weight.fill('130');
  await calculator.getByRole('button', { name: '300', exact: true }).click();
  await expect(result.locator('.w-num')).toHaveText('150 мл');
  await expect(more.getByText('Физраствор: 50 мл, 4,5 мл/с')).toBeVisible();
  await expect(more.locator('.w-warn').filter({ hasText: 'Сработал предел объёма' })).toBeVisible();
  await expect(more.locator('.w-warn').filter({ hasText: 'Сработал предел скорости' })).toBeVisible();
  await summary.click();
  await expect(duration).toHaveText('Продолжительность введения РКП 33,3 с');
  await expect(more.getByRole('link')).toHaveCount(3);
  expect(await calculator.evaluate(node => node.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});
