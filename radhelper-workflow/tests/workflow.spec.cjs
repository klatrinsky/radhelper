const { expect, test } = require('@playwright/test');

const studies = [
  ['cta-legs', 'КТ-ангиография артерий нижних конечностей', 5],
  ['cta-pulmonary', 'КТ-ангиография лёгочных артерий при подозрении на ТЭЛА', 5],
  ['ct-brain', 'КТ головного мозга без контрастирования', 2],
];

function recordErrors(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

async function computedBackgroundColor(page, color) {
  return page.evaluate(color => {
    const sample = document.createElement('span');
    sample.style.backgroundColor = color;
    document.body.append(sample);
    const backgroundColor = getComputedStyle(sample).backgroundColor;
    sample.remove();
    return backgroundColor;
  }, color);
}

test('каталог ведёт к зарегистрированным картам, доступен возврат и обрабатывается неизвестный адрес', async ({ page }) => {
  const { loadCatalog } = await import('../js/catalog.mjs');
  const catalog = await loadCatalog({ includeDrafts: true });
  const errors = recordErrors(page);
  await page.goto('./');
  await expect(page.locator('#catalog a')).toHaveCount(catalog.length);
  for (const { id, title } of catalog) {
    await expect(page.locator('#catalog a').first()).toBeHidden();
    await page.getByText('Все исследования', { exact: true }).click();
    await page.getByRole('link', { name: title }).click();
    await expect(page).toHaveURL(new RegExp('study=' + id + '$'));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await page.goto('./?protocol=' + id + '#after');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    const after = page.locator('#after');
    const afterTitles = {
      'ct-enterography': ['Контроль качества', 'Типичные технические ошибки', 'Лучевая нагрузка'],
      'ct-perfusion': ['Постобработка и передача', 'Контроль качества', 'Лучевая нагрузка'],
    }[id] || ['Контроль качества', 'Лучевая нагрузка'];
    if (id === 'ct-enterography') {
      for (const check of await page.locator('#oral-checklist input').all()) await check.check();
      await expect(page.locator('#during #scan')).toBeVisible();
    } else {
      await expect(after).not.toContainText(/реконструкц/i);
    }
    await expect(after.getByRole('heading', { level: 3 })).toHaveText(afterTitles);
    await page.getByRole('link', { name: 'К каталогу исследований' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName('Технологические карты');
  }
  await page.goto('./?study=unknown');
  await expect(page.locator('#catalog-status')).toHaveText('Технологическая карта не найдена.');
  expect(errors).toEqual([]);
});

for (const [id, title, figureCount] of studies) {
  test(id + ' открывается по прямой ссылке, меняет темы и увеличивает каждую схему', async ({ page, baseURL }) => {
    const errors = recordErrors(page);
    const origin = new URL(baseURL).origin;
    const failures = [];
    page.on('requestfailed', request => failures.push(request.url()));
    page.on('response', response => {
      if (response.status() >= 400 || new URL(response.url()).origin !== origin) failures.push(response.url());
    });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('./?study=' + id + '#sequence');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    const phases = ['До исследования', 'Исследование', 'После исследования'];
    if (id !== 'cta-pulmonary') phases.splice(2, 0, 'Последовательность сканирования');
    await expect(page.locator('.phase > h2')).toHaveText(phases);
    if (id === 'cta-pulmonary') {
      await expect(page.locator('#during #sequence > h3')).toHaveText('Последовательность сканирования');
    } else {
      await expect(page.locator('#sequence')).toHaveText('Последовательность сканирования');
    }
    await expect(page.getByText('Экспериментальная версия. Не для клинического применения')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Этапы исследования' })
      .getByRole('link', { name: 'Исследование', exact: true })).toHaveAttribute('aria-current', 'location');
    if (id === 'ct-brain') {
      await expect(page.locator('#access, #tracking, #contrast, #egfr')).toHaveCount(0);
      const bounds = await page.locator('#steps .scan-boundary').evaluateAll(lines =>
        lines.map(line => [line.y1.baseVal.value, line.y2.baseVal.value]));
      expect(bounds).toEqual([[55, 55], [310, 310]]);
    } else {
      await expect(page.locator('#access, #tracking, #contrast, #egfr')).toHaveCount(4);
      await expect(page.getByRole('link', { name: 'Рассчитать СКФ' })).toHaveCount(0);
      await expect(page.locator('#egfr-widget [data-creatinine]')).toBeVisible();
      await expect(page.locator('#contrast-form').getByText('Калькулятор предназначен для взрослых пациентов (18+)', { exact: true })).toBeVisible();
      await expect(page.locator('#scan .scan-modes, #scan .inline-warning'))
        .toHaveCount(id === 'cta-pulmonary' ? 2 : 0);
    }
    if (id === 'cta-legs') {
      await expect(page.locator('#scan .start span')).toHaveText('Уровень аортального отверстия диафрагмы');
      await expect(page.locator('#scan .end span')).toHaveText('Кончики пальцев обеих стоп');
      await expect(page.locator('#tracking')).toContainText('Срез мониторинга на уровне почек');
      const scan = page.locator('#scan-figure');
      await expect(scan).toHaveAccessibleName(/от уровня аортального отверстия диафрагмы до кончиков пальцев обеих стоп/i);
      // Две пунктирные линии на топограмме 600 × 900.
      await expect.poll(() => scan.evaluate(canvas => {
        const context = canvas.getContext('2d');
        return [352, 879].map(y => Array.from(context.getImageData(89, y, 1, 1).data));
      })).toEqual([[98, 238, 226, 255], [98, 238, 226, 255]]);
    }

    const root = page.locator('html');
    const phaseTitle = page.locator('.phase-title').first();
    for (const [theme, accent, card] of [
      ['dark', 'rgb(127, 178, 238)', '#1b1e22'],
      ['light', 'rgb(29, 95, 168)', '#ffffff'],
      ['dark', 'rgb(127, 178, 238)', '#1b1e22'],
    ]) {
      await page.emulateMedia({ colorScheme: theme });
      await expect(root).toHaveCSS('color-scheme', theme);
      await expect(phaseTitle).toHaveCSS('color', accent);
      const background = await computedBackgroundColor(page, `color-mix(in srgb, ${accent} 7%, ${card})`);
      await expect(phaseTitle).toHaveCSS('background-color', background);
    }

    const buttons = page.getByRole('button', { name: /^Увеличить/ });
    const viewer = page.getByRole('dialog');
    await expect(buttons).toHaveCount(figureCount);
    for (const button of await buttons.all()) {
      await button.click();
      await expect(viewer).toBeVisible();
      const asset = viewer.getByRole('img');
      if (id === 'ct-brain') {
        await expect(asset.locator('image')).toHaveAttribute('href', /^\.\/illustrations\/ct-brain\//);
      } else {
        await expect.poll(() => asset.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
      }
      await viewer.getByRole('button', { name: 'Закрыть' }).click();
      await expect(viewer).toBeHidden();
      await expect(button).toBeFocused();
    }
    await buttons.first().press('Enter');
    await expect(viewer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(viewer).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
    expect(failures).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const id of ['cta-legs', 'cta-pulmonary']) {
  test(id + ' выделяет хорошее усиление зелёным, а слабое красным', async ({ page }) => {
    const isLegs = id === 'cta-legs';
    await page.goto('./?study=' + id + '#quality');
    const verdict = page.locator('#quality-verdict');
    const title = verdict.locator('strong');
    const hu = page.locator('#quality-hu');
    await expect(verdict).toHaveAttribute('data-tone', 'idle');
    if (isLegs) await page.getByRole('radio', { name: 'Да' }).check();

    for (const [theme, card, good, error] of [
      ['light', '#ffffff', '#1e7a3c', '#b42318'],
      ['dark', '#1b1e22', '#6fcf8a', '#ff8a80'],
    ]) {
      await page.emulateMedia({ colorScheme: theme });
      const green = await computedBackgroundColor(page, `color-mix(in srgb, ${good} 12%, ${card})`);
      const red = await computedBackgroundColor(page, `color-mix(in srgb, ${error} 10%, ${card})`);
      await hu.fill('199');
      await expect(title).toHaveText(isLegs ? 'Слабо' : 'Слабое усиление');
      await expect(verdict).toHaveCSS('background-color', red);
      await hu.fill('250');
      await expect(title).toHaveText(isLegs ? 'Хорошее усиление' : 'Хорошее усиление ствола');
      await expect(verdict).toHaveCSS('background-color', green);
      if (!isLegs) {
        await page.locator('#quality-aorta').fill('260');
        await expect(verdict).toHaveClass('warn-tone');
        await expect(verdict).toContainText('Аорта ярче ствола');
        await expect(title).toHaveCSS('background-color', green);
        await page.locator('#quality-aorta').clear();
      }
    }
    await hu.clear();
    await expect(verdict).toHaveAttribute('data-tone', 'idle');
  });
}

test('КТА лёгочных артерий объявляет изменившуюся программу инжектора без переноса фокуса', async ({ page }) => {
  await page.goto('./?study=cta-pulmonary#contrast');
  const form = page.locator('#contrast-form');
  const concentration = form.locator('#concentration');
  const weight = form.locator('#weight');
  const height = form.locator('#height');
  const status = form.getByRole('status').and(form.locator('#contrast-result-status'));
  const initialResult = 'Объём контраста 50 мл. Скорость 4,5 мл/с. Время введения контраста 11,1 с.';

  await expect(status).toBeEmpty();
  await expect(status).toHaveAttribute('aria-atomic', 'true');
  await concentration.focus();
  await concentration.selectOption('350');
  await expect(status).toHaveText(initialResult);
  await expect(concentration).toBeFocused();

  const resultText = await status.evaluateHandle(element => element.firstChild);
  await weight.fill('80');
  await expect(weight).toBeFocused();
  await height.fill('180');
  await expect(height).toBeFocused();
  await expect(form.locator('#contrast-bmi')).toHaveText('ИМТ 24,7 кг/кв.м');
  expect(await status.evaluate((element, text) => element.firstChild === text, resultText)).toBe(true);
  await resultText.dispose();

  await height.fill('100');
  await expect(status).toBeEmpty();
  await expect(form.locator('#contrast-feedback')).toContainText('Проверьте рост');
  await expect(height).toBeFocused();
  await height.fill('180');
  await expect(status).toHaveText(initialResult);

  await concentration.selectOption('300');
  await expect(status).toHaveText('Объём контраста 58 мл. Скорость 4,5 мл/с. Время введения контраста 12,9 с.');
  await expect(form.getByRole('table', { name: 'Программа инжектора' })).toBeVisible();
});

test('ввод на одной карте не заполняет калькуляторы и чек-лист другой', async ({ page }) => {
  const errors = recordErrors(page);
  await page.goto('./?study=cta-legs');
  await page.locator('#weight').fill('70');
  await page.locator('#concentration').selectOption('350');
  await expect(page.locator('#contrast-volume')).toHaveText('92 мл');
  await page.locator('[data-age]').fill('60');
  await page.locator('.w-dlp').fill('1000');
  await expect(page.locator('.w-out').last()).toContainText('6,20 мЗв');
  await page.getByRole('link', { name: 'К каталогу исследований' }).click();
  await page.getByText('Все исследования', { exact: true }).click();
  await page.getByRole('link', { name: studies[1][1] }).click();
  await expect(page.locator('#concentration')).toHaveValue('');
  await expect(page.locator('[data-age]')).toHaveValue('');
  await expect(page.locator('.w-dlp')).toHaveValue('');
  await page.locator('.w-dlp').fill('500');
  await expect(page.locator('.w-out').last()).toContainText('6,00 мЗв');

  await page.getByRole('link', { name: 'К каталогу исследований' }).click();
  await page.getByText('Все исследования', { exact: true }).click();
  await page.getByRole('link', { name: studies[2][1] }).click();
  await expect(page.locator('#dose-rows input')).toHaveValue('');
  await expect(page.locator('#dose-phantom')).toHaveCount(0);
  await expect(page.locator('#quality-status')).toHaveText('Отмечено 0 из 3');
  await page.locator('#dose-rows input').fill('750');
  await expect(page.locator('#dose-result')).toContainText('1,05 мЗв');
  await page.locator('#quality-checks input').first().check();
  await expect(page.locator('#quality-status')).toHaveText('Отмечено 1 из 3');
  expect(errors).toEqual([]);
});
