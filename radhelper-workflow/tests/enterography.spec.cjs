const { expect, test } = require('@playwright/test');

test('КТ-энтерография открывает следующие этапы после сверки подготовки', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('./');
  await page.getByRole('button', { name: 'Живот', exact: true }).click();
  await page.getByRole('link', { name: 'КТ-энтерография', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('КТ-энтерография');

  await page.goto('./?study=ct-enterography#after');
  await expect(page).toHaveURL(/#after$/);
  await expect(page.locator('#indications')).toHaveCount(0);
  await expect(page.locator('#oral-contrast')).toContainText('медсестра отделения');
  const help = page.getByText('Как подготовить пациента', { exact: true });
  const source = page.locator('#preparation details a').filter({ hasText: 'рекомендации ACR' });
  await expect(source).toBeHidden();
  await help.click();
  await expect(source).toBeVisible();
  await expect(source).toHaveAttribute('href', /^https:\/\/gravitas\.acr\.org\/.*DocId=75.*#page=3$/);
  await expect(page.getByText('около 900 мл питьевой воды без добавок', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Объём воды · Petrocelli и Dane' })).toHaveAttribute('href', 'https://doi.org/10.1016/j.jradnu.2021.08.006');
  await expect(page.locator('#preparation')).toContainText('примерно через 30 минут от первого глотка');
  await help.click();
  await expect(source).toBeHidden();
  const preparation = page.getByRole('group', { name: 'Сверка подготовки' });
  const checks = preparation.getByRole('checkbox');
  await expect(checks).toHaveCount(2);
  await expect(checks.first()).toHaveAccessibleName('Сверено время первого глотка');
  await expect(checks.last()).toHaveAccessibleName('Сверен фактически выпитый объём воды');
  await expect(preparation.locator('input:checked')).toHaveCount(0);
  const stages = await page.locator('#contrast, #access, #position, #during, #after, #dose, #navigation a[href="#after"]').all();
  for (const stage of stages) await expect(stage).toBeHidden();
  await checks.first().check();
  for (const stage of stages) await expect(stage).toBeHidden();
  await checks.last().check();
  for (const stage of stages) await expect(stage).toBeVisible();
  await checks.first().uncheck();
  for (const stage of stages) await expect(stage).toBeHidden();
  await checks.first().check();

  await expect(page.locator('#during').getByRole('heading', { level: 3 })).toHaveText(['Границы сканирования', 'Программа сканирования']);
  await expect(page.locator('#scan-program')).toContainText('около 70 секунд от начала внутривенного введения контраста');
  const scan = await page.locator('#scan').boundingBox();
  const program = await page.locator('#scan-program').boundingBox();
  if (page.viewportSize().width > 740) {
    expect(program.x).toBeGreaterThan(scan.x);
    expect(program.y).toBe(scan.y);
  } else {
    expect(program.y).toBeGreaterThan(scan.y + scan.height);
  }
  await expect(page.locator('#planning, #reconstruction')).toHaveCount(0);
  const viewer = page.getByRole('dialog');
  for (const section of ['#position', '#scan']) {
    const zoom = page.locator(section).getByRole('button', { name: /^Увеличить/ });
    await zoom.click();
    const illustration = viewer.getByRole('img');
    await expect(illustration).toBeVisible();
    await expect.poll(() => illustration.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await viewer.getByRole('button', { name: 'Закрыть' }).click();
    await expect(zoom).toBeFocused();
  }

  const volume = page.locator('#contrast-volume');
  await expect(volume).toHaveText('—');
  await page.getByLabel('Масса пациента, кг').fill('70');
  await page.getByLabel('Концентрация, мг йода/мл').selectOption('350');
  await expect(volume).toHaveText('98 мл');
  const access = page.locator('#access');
  await access.getByRole('button', { name: '20G' }).click();
  await access.getByLabel('Место установки').selectOption('forearm');
  await expect(access.locator('.venous-result')).toHaveAttribute('data-status', 'green');

  const quality = page.locator('#quality');
  const status = quality.getByRole('status');
  const issues = quality.locator('[data-quality-issue]:visible');
  const questions = quality.getByRole('group');
  await expect(questions).toHaveCount(5);
  await expect(status).toHaveText('Проверено 0 из 5.');
  await expect(issues).toHaveCount(0);
  await questions.nth(1).getByRole('radio', { name: 'Нет', exact: true }).check();
  await questions.last().getByRole('radio', { name: 'Нет', exact: true }).check();
  await expect(status).toHaveText('Проверено 2 из 5. Требуют внимания: 2.');
  await expect(issues).toHaveText([/^Недостаточное усиление/, /^Комплект неполный/]);
  for (const question of await questions.all()) await question.getByRole('radio', { name: 'Да', exact: true }).check();
  await expect(status).toHaveText('Все пункты проверены. Замечаний по ответам нет.');
  await expect(issues).toHaveCount(0);
  await questions.first().getByRole('radio', { name: 'Нет', exact: true }).check();
  await expect(status).toHaveText('Проверено 5 из 5. Требуют внимания: 1.');
  await expect(issues).toHaveText([/^Недостаточное растяжение/]);
  await expect(page.locator('#protocol-review')).toHaveCount(0);
  const dose = page.locator('#dose');
  const dlp = dose.getByRole('textbox', { name: 'DLP, мГр·см' });
  await expect(dose.getByRole('combobox').locator('option:checked')).toHaveText('живот + таз (Body 32)');
  await dlp.fill('1000');
  await expect(dose.locator('.w-num')).toHaveText('15,00 мЗв');
  await dlp.fill('0');
  await expect(dlp).toHaveAttribute('aria-invalid', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  expect(errors).toEqual([]);
});
