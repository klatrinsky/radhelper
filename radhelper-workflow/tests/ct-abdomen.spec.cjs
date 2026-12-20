const { expect, test } = require('@playwright/test');

const url = './?study=ct-abdomen';

test('КТ ОБП открывается по прямой ссылке и показывает укладку, топограмму и болюс-трекинг', async ({ page }) => {
  await page.goto(url + '#tracking');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Многофазная КТ органов брюшной полости');
  const position = page.locator('#position');
  const positionImage = position.getByRole('img');
  await expect(positionImage).toBeVisible();
  await expect.poll(() => positionImage.evaluate(img => img.naturalWidth)).toBe(1200);
  const viewer = page.getByRole('dialog');
  await position.getByRole('button', { name: /Увеличить/ }).click();
  await expect(viewer.getByRole('img', { name: /руки вытянуты за голову/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  const scan = page.locator('#scan');
  await expect(scan).toContainText('Начало — у куполов диафрагмы.');
  await expect(scan.getByRole('listitem')).toHaveText([
    'ОБП — до гребней подвздошных костей.',
    'ОБП с тазом — до лонного сочленения.'
  ]);
  await scan.getByRole('button', { name: /Увеличить/ }).click();
  await expect(viewer).toBeVisible();
  await expect(viewer.getByRole('img').locator('image')).toHaveAttribute('href', './illustrations/aorta/scan.webp');
  await expect(viewer.locator('.scan-boundary')).toHaveCount(3);
  await expect(viewer.locator('.marker')).toHaveText(['Купола диафрагмы', 'Гребни подвздошных костей', 'Лонное сочленение']);
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  const tracking = page.locator('#tracking');
  await expect(tracking).toContainText('Порог запуска (HU) — по протоколу отделения.');
  const figures = tracking.getByRole('button', { name: /^Увеличить/ });
  await expect(figures).toHaveCount(2);
  for (const [index, path] of ['topo-celiac.jpg', 'roi-celiac.svg'].entries()) {
    const figure = figures.nth(index);
    const image = figure.getByRole('img');
    await expect(image).toHaveAttribute('src', './illustrations/' + path);
    await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await figure.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  }
  const program = page.locator('#scan-program');
  await expect(program.getByRole('listitem')).toHaveCount(3);
  await expect(program).toContainText('Одна портальная фаза, если так назначено.');
  await expect(program).toContainText('Задержки фаз берите из протокола.');
  await expect(program).toContainText('срабатывание триггера, начало введения или указанный момент предыдущей серии');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('КТ ОБП рассчитывает СКФ и объём контраста, оценивает доступ по локальной скорости', async ({ page }) => {
  await page.goto(url + '#preparation');
  const egfr = page.locator('#egfr-widget');
  const creatinine = egfr.getByLabel('Креатинин сыворотки, мкмоль/л');
  await egfr.getByLabel('Возраст, лет').fill('60');
  await egfr.getByLabel('Пол').selectOption('male');
  await creatinine.fill('90');
  await expect(egfr.locator('.w-num')).toHaveText('84,3');
  await expect(egfr.getByText('Сообщить врачу')).toBeHidden();
  await creatinine.fill('180');
  await expect(egfr.locator('.w-num')).toHaveText('36,7');
  await expect(egfr.getByText('Сообщить врачу')).toBeVisible();

  const contrast = page.locator('#contrast');
  await expect(contrast).toContainText('4 мл/с с артериальной фазой, 3 мл/с при одной портальной фазе.');
  await contrast.getByLabel('Масса пациента, кг').fill('70');
  await contrast.getByLabel('Концентрация, мг йода/мл').selectOption('350');
  await expect(contrast.locator('#contrast-volume')).toHaveText('98 мл');
  const speed = contrast.getByLabel('Скорость по протоколу отделения, мл/с');
  await expect(speed).toHaveValue('');

  const access = page.locator('#access');
  const result = access.locator('.venous-result');
  const site = access.getByLabel('Место установки');
  await access.getByRole('button', { name: '20G' }).click();
  await site.selectOption('forearm');
  await expect(result).toHaveAttribute('data-status', 'neutral');
  await speed.fill('3');
  await expect(result).toContainText('3 мл/с');
  await expect(result).toHaveAttribute('data-status', 'green');
  await speed.fill('3,5');
  await expect(result.locator('b')).toHaveText(/ · 3,5 мл\/с$/);
  await expect(result).toHaveAttribute('data-status', 'yellow');
  await speed.fill('3,5001');
  await expect(result.locator('b')).toHaveText(/ · 3,5001 мл\/с$/);
  await expect(result).toHaveAttribute('data-status', 'red');
  await speed.fill('3,4999');
  await expect(result.locator('b')).toHaveText(/ · 3,5 мл\/с$/);
  await expect(result).toHaveAttribute('data-status', 'yellow');
  await speed.fill('4');
  await expect(result).toContainText('4 мл/с');
  await expect(result).toHaveAttribute('data-status', 'red');
  await access.getByRole('button', { name: '18G' }).click();
  await site.selectOption('elbow');
  await expect(result).toHaveAttribute('data-status', 'green');
  await speed.fill('4,6');
  await expect(result).toContainText('Скорость вне штатного диапазона');
  await speed.fill('0');
  await expect(speed).toHaveAttribute('aria-invalid', 'true');
  await expect(result).toHaveAttribute('data-status', 'neutral');
  await expect(contrast.locator('#contrast-volume')).toHaveText('98 мл');
});

test('КТ ОБП проверяет качество выполненных фаз и суммирует дозу по охвату каждой серии', async ({ page }) => {
  await page.goto(url + '#after');
  const quality = page.locator('#quality');
  await expect(quality).toContainText('Аорта и печёночные артерии яркие');
  await expect(quality).toContainText('Селезёнка может быть «пёстрой»');
  await quality.getByText('Плотность печени в HU').click();
  await expect(quality.getByText(/>110 HU и прирост от 50 HU по сравнению с нативной серией/)).toBeVisible();
  const phases = quality.getByRole('group', { name: 'Все нужные фазы получились?' });
  await phases.getByRole('radio', { name: 'Нет' }).check();
  await expect(phases.getByText(/Сверьте введение и время запуска/)).toBeVisible();
  await phases.getByRole('radio', { name: 'Да' }).check();
  await expect(phases.getByText(/Сверьте введение и время запуска/)).toBeHidden();

  const dose = page.locator('#dose-widget');
  const rows = dose.locator('.w-row');
  await expect(rows.first().getByLabel('Исследование').locator('option:checked')).toHaveText('Брюшная полость (Body 32)');
  await rows.first().getByLabel('DLP, мГр·см').fill('200');
  await expect(dose.locator('.w-num')).toHaveText('2,80 мЗв');
  await dose.getByRole('button', { name: '+ ещё сканирование' }).click();
  await rows.nth(1).getByLabel('Исследование').selectOption({ label: 'Брюшная полость и малый таз (Body 32)' });
  await rows.nth(1).getByLabel('DLP, мГр·см').fill('300');
  await expect(dose.locator('.w-num')).toHaveText('7,30 мЗв');
  await expect(dose.locator('.w-sum')).toContainText('300 · 0,015 = 4,50 мЗв');
  await expect(dose.getByText('DLP 500 мГр·см')).toBeVisible();
});
