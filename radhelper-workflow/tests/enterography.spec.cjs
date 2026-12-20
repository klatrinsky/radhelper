const { expect, test } = require('@playwright/test');

test('КТ-энтерография открывает следующие этапы после сверки подготовки', async ({ page, hasTouch }) => {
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
  const instructions = page.locator('#preparation details');
  const summary = instructions.getByText('Как подготовить пациента', { exact: true });
  const water = instructions.getByText(/1000–1350 мл \(до 1,5 л\)/);
  await expect(summary).toBeVisible();
  await expect(instructions).toHaveJSProperty('open', false);
  await expect(water).toBeHidden();

  if (hasTouch) await summary.tap();
  else await summary.press('Enter');
  await expect(water).toBeVisible();
  await expect(instructions.getByText(/начинать через 30 минут от начала приёма воды/)).toBeVisible();
  await expect(instructions.getByText(/последние 150–200 мл/)).toBeVisible();
  await expect(instructions.getByRole('link')).toHaveCount(2);
  expect(await instructions.evaluate(element => element.getBoundingClientRect().right))
    .toBeLessThanOrEqual(page.viewportSize().width);
  await summary.click();
  await expect(instructions).toHaveJSProperty('open', false);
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

test('КТ-энтерография сворачивает пояснения к калькулятору и обозначает ориентир для проверки доступа', async ({ page, hasTouch }) => {
  await page.goto('./?study=ct-enterography#contrast');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('КТ-энтерография');
  for (const check of await page.locator('#oral-checklist input').all()) await check.check();
  const calculatorInfo = page.locator('#contrast-form .contrast-about');
  const calculatorSummary = calculatorInfo.getByText('О калькуляторе', { exact: true });
  const adultNote = calculatorInfo.getByText('Калькулятор предназначен для взрослых пациентов (18+)');
  const methodNote = calculatorInfo.getByText(/Расчёт объёма по существующей ветке/);
  await expect(calculatorSummary).toBeVisible();
  await expect(adultNote).toBeHidden();
  await expect(methodNote).toBeHidden();
  if (hasTouch) await calculatorSummary.tap();
  else await calculatorSummary.press('Enter');
  await expect(adultNote).toBeVisible();
  await expect(methodNote).toBeVisible();
  await calculatorSummary.click();
  await expect(adultNote).toBeHidden();

  const volume = page.locator('#contrast-volume');
  await page.getByLabel('Масса пациента, кг').fill('70');
  await page.getByLabel('Концентрация, мг йода/мл').selectOption('350');
  await expect(volume).toHaveText('98 мл');

  const access = page.locator('#access');
  await expect(access.locator('.venous-result')).toContainText('Ориентир проверки доступа · 3 мл/с');
  await expect(access.locator('.venous-note')).toHaveCount(0);
  await expect(access.getByRole('link', { name: 'памятку SOS' })).toHaveAttribute('href', '../?lab#sos-extravasation');
  await expect(page.locator('#position .position-callouts')).toHaveCount(0);
});
