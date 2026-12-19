const { test, expect } = require('@playwright/test');

async function editBrainResponse(page, find, replacement) {
  await page.route('**/studies/ct-brain.mjs', async route => {
    const response = await route.fetch();
    const body = await response.text();
    expect(body).toContain(find);
    await route.fulfill({ response, body: body.replace(find, replacement) });
  }, { times: 1 });
}

test('ошибки конфигурации содержат карту, блок и причину', async ({ page }) => {
  const cases = [
    ['content: "preparation"', 'content: "missing"', /ct-brain · before.preparation.content.*missing/],
    ['widget: "dose-confirmed"', 'widget: "unknown"', /ct-brain · after.dose.widget.*unknown/],
    ['id="dose-add"', 'id="missing-add"', /ct-brain · after.dose.*button#dose-add/],
    ['<figure>', '<figure id="study-title">', /ct-brain · position.*повторяется.*study-title/],
  ];
  for (const [find, replacement, message] of cases) {
    await editBrainResponse(page, find, replacement);
    await page.goto('./?study=ct-brain');
    await expect(page.locator('#catalog-status')).toHaveText(message);
    await expect(page.locator('#study')).toBeHidden();
  }
});

test('иллюстрация внутри заполненной последовательности открывается по прямой ссылке', async ({ page }) => {
  const html = `<figure>
    <img src="./illustrations/ct-brain/scan.webp" alt="Топограмма">
    <figcaption>Схема последовательности</figcaption>
  </figure>`;
  await editBrainResponse(page, 'sequence: true', `sequence: { html: ${JSON.stringify(html)} }`);
  await page.goto('./?study=ct-brain#sequence');
  await page.locator('#sequence').getByRole('button', { name: 'Увеличить: Схема последовательности' }).click();
  const dialog = page.getByRole('dialog', { name: 'Схема последовательности' });
  await expect(dialog.getByRole('img', { name: 'Топограмма' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('отказ медицинского модуля не мешает открыть каталог', async ({ page }) => {
  const requested = [];
  page.on('request', request => requested.push(request.url()));
  await page.route('**/js/widgets/egfr.mjs', route => route.abort());
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Технологические карты' })).toBeVisible();
  expect(requested.some(url => url.includes('/js/widgets/'))).toBe(false);
  await page.getByText('Все исследования', { exact: true }).click();
  await page.locator('#catalog a[href="?study=cta-legs"]').click();
  await expect(page.locator('#catalog-status')).toHaveText(/Не удалось открыть технологическую карту/);
  await expect(page.getByRole('heading', { name: 'Технологические карты' })).toBeVisible();
});

test('отказ img, canvas и растрового слоя SVG оставляет доступную подпись', async ({ page }) => {
  const cases = [
    ['cta-legs', 'position.webp', '#position'],
    ['cta-legs', 'scan.webp', '#scan'],
    ['ct-brain', 'scan.webp', '#coverage'],
  ];
  for (const [id, file, section] of cases) {
    const pattern = '**/illustrations/' + id + '/' + file;
    await page.route(pattern, route => route.abort());
    await page.goto('./?study=' + id);
    const figure = page.locator(section + ' figure');
    await expect(figure.getByRole('status')).toContainText('Не удалось загрузить иллюстрацию.');
    await expect(figure.locator('.figure-zoom')).toBeDisabled();
    await expect(figure.locator('figcaption')).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.unroute(pattern);
  }
});

test('на особо узком экране навигация помещается и якорь остаётся видимым', async ({ page }) => {
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.navigation a[href="#after"][aria-current="location"]')) return;
      observer.disconnect();
      window.anchorClearance = document.querySelector('#after').getBoundingClientRect().top
        - document.querySelector('.navigation').getBoundingClientRect().bottom;
    });
    observer.observe(document, { attributes: true, attributeFilter: ['aria-current'], subtree: true });
  });
  await page.route('**/styles/workflow.css', async route => {
    const response = await route.fetch();
    const css = await response.text();
    await route.fulfill({ response, body: css + `
      .navigation ul { display: grid; }
      @media (min-width: 271px) { .navigation ul { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    ` });
  });
  for (const width of [280, 256]) {
    await page.goto('about:blank');
    await page.setViewportSize({ width, height: 700 });
    await page.goto('./?study=cta-legs#after');
    await expect(page.getByRole('link', { name: 'После исследования' })).toHaveAttribute('aria-current', 'location');
    const clearance = await page.evaluate(() => window.anchorClearance);
    expect(clearance).toBeGreaterThanOrEqual(-1);
    expect(clearance).toBeLessThanOrEqual(105);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const nav = await page.locator('.navigation').boundingBox();
    const target = await page.locator('#after').boundingBox();
    expect(target.y).toBeGreaterThanOrEqual(nav.y + nav.height - 1);

    await page.addStyleTag({ content: `
      .injector th, .injector td { font-size: 1.1rem; }
      .phase-title { font-size: 1.4rem; }
      .footer-links a::after { font-size: 15px; }
    ` });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    if (width === 280) {
      await page.setViewportSize({ width: 256, height: 700 });
      await expect.poll(() => page.evaluate(() => document.querySelector('#after').getBoundingClientRect().top
        - document.querySelector('.navigation').getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(-1);
    }
  }
});

test('при ширине 320 px навигация помещается с увеличенным текстом', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('./?study=ct-brain');
  const navigation = page.getByRole('navigation', { name: 'Этапы исследования' });
  await expect(navigation).toBeVisible();
  await page.addStyleTag({ content: '.navigation a { font-size: 1.125rem; min-height: 64px; }' });
  await navigation.getByRole('link', { name: 'После исследования' }).click();

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const nav = await navigation.boundingBox();
  const target = await page.locator('#after').boundingBox();
  expect(target.y).toBeGreaterThanOrEqual(nav.y + nav.height - 1);
});

test('тема следует браузеру без перезагрузки и записи в хранилище', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('./?study=cta-legs');
  const body = page.locator('body');
  await expect(body).toHaveCSS('background-color', 'rgb(247, 247, 245)');
  await expect(page.getByLabel('Тема')).toHaveCount(0);
  await page.locator('#weight').fill('70');
  await page.locator('[data-age]').fill('65');
  await page.locator('.w-dlp').fill('600');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(body).toHaveCSS('background-color', 'rgb(18, 20, 23)');
  await expect(page.locator('#weight')).toHaveValue('70');
  await expect(page.locator('[data-age]')).toHaveValue('65');
  await expect(page.locator('.w-dlp')).toHaveValue('600');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(body).toHaveCSS('background-color', 'rgb(247, 247, 245)');
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);

  await page.evaluate(() => localStorage.setItem('radhelper-workflow-theme', 'light'));
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('link', { name: 'К каталогу исследований' }).click();
  await expect(body).toHaveCSS('background-color', 'rgb(18, 20, 23)');
  await page.getByText('Все исследования', { exact: true }).click();
  await page.locator('#catalog a[href="?study=cta-pulmonary"]').click();
  await expect(body).toHaveCSS('background-color', 'rgb(18, 20, 23)');
  await expect(page.locator('[data-age]')).toHaveValue('');
  await expect(page.locator('.w-dlp')).toHaveValue('');
  expect(await page.evaluate(() => Object.keys(sessionStorage))).toEqual([]);
});

test('невалидные возраст, креатинин и HU не выдают результат', async ({ page }) => {
  await page.goto('./?study=cta-legs');
  await page.locator('[data-sex]').selectOption('male');
  await page.locator('[data-creatinine]').fill('88,4');
  for (const age of ['-1', '17', '19.5', '1000', '1e3']) {
    await page.locator('[data-age]').fill(age);
    await expect(page.locator('[data-age]')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#egfr-widget .w-num')).toHaveText('—');
  }
  await page.locator('[data-age]').fill('60');
  await expect(page.locator('#egfr-widget .w-num')).toHaveText('86,1');
  for (const input of ['-1', '0', '9'.repeat(400)]) {
    await page.locator('[data-creatinine]').fill(input);
    await expect(page.locator('[data-creatinine]')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#egfr-widget .w-num')).toHaveText('—');
  }
  await page.locator('input[name="quality-shins"][value="yes"]').check();
  await page.locator('#quality-hu').fill('−' + '9'.repeat(400));
  await expect(page.locator('#quality-hu')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#quality-verdict')).not.toContainText('Infinity');
  await page.locator('#quality-hu').fill('−25,5');
  await expect(page.locator('#quality-hu')).toHaveAttribute('aria-invalid', 'false');
  await expect(page.locator('#quality-verdict')).toContainText('Аорта -25.5 HU');
});

test('виджеты дозы различают неполную сумму, точный ввод и очень малый результат', async ({ page }) => {
  for (const id of ['cta-legs', 'cta-pulmonary']) {
    await page.goto('./?study=' + id);
    const result = page.locator('#dose-widget .w-out');
    const fields = page.locator('#dose-widget .w-dlp');
    await fields.first().fill('0,040');
    if (id === 'cta-legs') await expect(page.locator('.w-sum')).toContainText('0,040 · 0,0062');
    await expect(result).not.toContainText('Неполная сумма');
    await page.locator('#dose-widget .w-add').click();
    await expect(result).toContainText('Неполная сумма');
    await page.getByRole('button', { name: 'Убрать строку' }).last().click();
    await expect(result).not.toContainText('Неполная сумма');

    await fields.first().fill('0,00000001');
    await expect(result.locator('.w-num')).toHaveText('< 0,0001 мЗв');
    await expect(result).toContainText('DLP < 0,000001 мГр·см');
    for (const invalid of ['-1', '0', '20001', '9'.repeat(400)]) {
      await fields.first().fill(invalid);
      await expect(fields.first()).toHaveAttribute('aria-invalid', 'true');
      await expect(result).not.toContainText('мЗв');
    }
  }

  await page.goto('./?study=ct-brain');
  await page.locator('#dose-rows input').fill('750');
  await page.locator('#dose-add').click();
  await expect(page.locator('#dose-result')).toHaveText('Заполните или уберите пустые строки.');
  await page.getByRole('button', { name: 'Убрать строку' }).last().click();
  await expect(page.locator('#dose-result')).toContainText('1,05 мЗв');
});

test('подпись ограничения DLP соответствует конфигурации виджета', async ({ page }) => {
  await editBrainResponse(page, 'coefficient: headDose.coefficient, maxDLP, phantom',
    'coefficient: headDose.coefficient, maxDLP: 750, phantom');
  await page.goto('./?study=ct-brain');
  await page.locator('#dose-rows input').fill('751');
  await expect(page.locator('#dose-result')).toContainText('не больше 750 мГр·см');
  await page.locator('#dose-rows input').fill('750');
  await expect(page.locator('#dose-result')).toContainText('1,05 мЗв');
});
