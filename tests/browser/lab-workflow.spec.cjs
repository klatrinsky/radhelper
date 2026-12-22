const { expect, test } = require('@playwright/test');

test('LabHelper открывает памятку о трудностях укладки из своей группы и по прямой ссылке', async ({ page, hasTouch }) => {
  const guide = page.locator('#patient-positioning');
  const card = guide.locator('.study-hints');
  const summary = card.getByText('Пациент не может поднять руки над головой', { exact: true });
  const figure = card.locator('p + figure');
  const note = card.locator('summary + p');
  const alt = 'Укладка для КТ при невозможности поднять руки над головой. Вид сбоку и сравнение положения рук на аксиальной схеме';
  const image = figure.getByRole('img', { name: alt, exact: true });

  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/?lab');
  const group = page.locator('#labLinks details').filter({
    has: page.getByText('Памятки и контроль качества', { exact: true }),
  });
  await group.locator('summary').click();
  await group.getByRole('button', { name: 'Трудности укладки', exact: true }).click();
  await expect(page).toHaveURL('/?lab#patient-positioning');
  await expect(summary).toBeVisible();
  await expect(card).toHaveJSProperty('open', false);
  await expect(figure).toBeHidden();
  await expect(note).toBeHidden();

  if (hasTouch) await summary.tap();
  else await summary.press('Enter');
  await expect(figure).toBeVisible();
  await expect(note).toBeVisible();
  const bounds = await figure.boundingBox();
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width);
  await expect(image).toHaveAttribute('src', /ct-positioning-two-views\.svg$/);
  await page.getByRole('button', { name: 'Включить тёмную тему' }).click();
  await expect(card).toHaveJSProperty('open', true);
  await expect(image).toHaveAttribute('src', /ct-positioning-two-views-dark\.svg$/);

  await page.reload();
  await expect(summary).toBeVisible();
  await expect(card).toHaveJSProperty('open', false);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await summary.click();
  await expect(image).toHaveAttribute('src', /ct-positioning-two-views-dark\.svg$/);
  await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBe(820);

  const zoom = figure.getByRole('link', { name: 'Увеличить изображение. ' + alt });
  if (hasTouch) await zoom.tap();
  else await zoom.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Схема укладки' });
  const enlarged = dialog.getByRole('img', { name: alt, exact: true });
  await expect(enlarged).toBeVisible();
  await expect(enlarged).toHaveAttribute('src', /ct-positioning-two-views-dark\.svg$/);
  if (hasTouch) {
    const viewport = dialog.locator('.image-viewport');
    expect(await viewport.evaluate(element => element.scrollWidth)).toBeGreaterThan(bounds.width);
    expect(await viewport.evaluate(element => {
      element.scrollLeft = element.scrollWidth;
      return element.scrollLeft;
    })).toBeGreaterThan(0);
  }
  await dialog.getByRole('button', { name: 'Закрыть' }).click();
  await expect(dialog).toBeHidden();
  await expect(zoom).toBeFocused();
  await page.getByRole('button', { name: 'Включить светлую тему' }).click();
  await expect(image).toHaveAttribute('src', /ct-positioning-two-views\.svg$/);
});

test('клавиатура переключает режимы контраста и ведёт в выбранную панель', async ({ page }) => {
  await page.goto('/?lab#contrast-volume');
  const calculator = page.locator('#contrast-volume');
  const modes = calculator.getByRole('tablist', { name: 'Режим расчёта контраста' });
  const plain = modes.getByRole('tab', { name: 'Не ангиография', exact: true });
  const angio = modes.getByRole('tab', { name: 'Ангиография', exact: true });
  const plainPanel = calculator.getByRole('tabpanel', { name: 'Не ангиография', exact: true });
  const angioPanel = calculator.getByRole('tabpanel', { name: 'Ангиография', exact: true });

  await expect(plain).toHaveAttribute('aria-selected', 'true');
  await expect(plain).toHaveAttribute('aria-controls', await plainPanel.getAttribute('id'));
  await expect(plainPanel).toHaveAttribute('aria-labelledby', await plain.getAttribute('id'));
  await plainPanel.getByRole('textbox', { name: 'Вес пациента, кг' }).fill('70');
  const concentration = calculator.getByRole('button', { name: '400', exact: true });
  await concentration.focus();
  await page.keyboard.press('Tab');
  await expect(plain).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(angio).toBeFocused();
  await expect(plain).toHaveAttribute('aria-selected', 'true');
  await expect(angioPanel).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(plainPanel).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(plain).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(angio).toBeFocused();
  await page.keyboard.press('Space');
  await expect(angio).toBeFocused();
  await expect(angio).toHaveAttribute('aria-selected', 'true');
  await expect(angio).toHaveAttribute('aria-controls', await angioPanel.getAttribute('id'));
  await expect(angioPanel).toHaveAttribute('aria-labelledby', await angio.getAttribute('id'));
  await expect(plainPanel).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(angioPanel).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(angioPanel.getByRole('button', { name: 'БЦА', exact: true })).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(angio).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(plain).toBeFocused();
  await expect(plainPanel.getByRole('textbox', { name: 'Вес пациента, кг' })).toHaveValue('70');
});

test('LabHelper оценивает обе скорости при обычной КТ и сохраняет расчёт объёма', async ({ page }) => {
  await page.goto('/?lab#contrast-volume');
  const calculator = page.locator('#contrast-volume');
  const plain = calculator.locator('[data-pane="plain"]');
  const access = calculator.locator('.venous-access');
  const results = access.locator('.venous-result');
  const adultNote = calculator.getByText('Калькулятор предназначен для взрослых пациентов (18+)', { exact: true });

  await expect(adultNote).toBeVisible();
  await expect(results).toHaveCount(2);
  await expect(results.first()).not.toContainText("Например");
  await expect(results.last()).not.toContainText("Например");
  await expect(results.first()).toContainText('Рутинное контрастирование · 3 мл/с');
  await expect(results.last()).toContainText('Многофазное контрастирование с артериальной фазой · 4 мл/с');
  await expect(access.locator('[aria-pressed="true"]')).toHaveCount(0);
  await expect(access.getByLabel('Место установки')).toBeHidden();
  await expect(access.locator('[data-status="neutral"]')).toHaveCount(2);
  await calculator.getByRole('button', { name: '350', exact: true }).click();
  await plain.locator('#w-weight').fill('70');
  await expect(plain.locator('.w-num')).toHaveText('98 мл');

  await plain.locator('#w-weight').fill('88');
  await expect(plain.locator('.w-num')).toHaveText('123 мл');
  await access.getByRole('button', { name: '18G' }).click();
  await expect(access.getByLabel('Место установки')).toHaveValue('');
  await access.getByLabel('Место установки').selectOption('hand');
  await expect(access.locator('[data-status="red"]')).toHaveCount(2);
  await expect(results.first()).toContainText('Обеспечьте подходящий венозный доступ или обратитесь к врачу.');
  await expect(access.locator('.venous-results')).not.toContainText(/снизи|адаптац|рабочий ориентир:|верхний протокольный ориентир:/i);
  await access.getByRole('button', { name: '20G' }).click();
  await access.getByLabel('Место установки').selectOption('forearm');
  await expect(results.first()).toHaveAttribute('data-status', 'green');
  await expect(results.last()).toHaveAttribute('data-status', 'red');
  await expect(access.locator('details')).not.toHaveAttribute('open');
  await expect(access).toContainText('немедленно прекратите введение');

  await calculator.getByRole('tab', { name: 'Ангиография', exact: true }).click();
  await expect(adultNote).toBeVisible();
  await expect(results).toHaveCount(1);
  await calculator.getByRole('button', { name: 'ТЭЛА', exact: true }).click();
  await expect(calculator.locator('.w-a-out')).toContainText('1 флакон 50 мл');
  await expect(calculator.locator('.w-a-more')).toContainText('Скорость: 4,5 мл/с');
  await expect(results).toHaveAttribute('data-status', 'red');
  await calculator.getByRole('tab', { name: 'Не ангиография' }).click();
  await plain.locator('#w-weight').fill('301');
  await expect(plain).toContainText('Проверьте вес');
  await expect(results.first()).toHaveAttribute('data-status', 'green');

  const bounds = await access.boundingBox();
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width);
});

test('LabHelper рассчитывает дозу КТ коленных суставов по прямой ссылке', async ({ page }) => {
  await page.goto('/?lab#dose-dlp');
  const calculator = page.locator('#dose-dlp');
  const study = calculator.getByRole('combobox', { name: 'Исследование' });
  const result = calculator.locator('.w-out');

  await expect(result).toContainText('выберите исследование и введите DLP');
  await study.selectOption({ label: 'КТ коленных суставов (Body 32)' });
  await expect(result).toContainText('введите DLP');
  await calculator.getByRole('textbox', { name: 'DLP, мГр·см' }).fill('80,5');
  await expect(result).toHaveText('0,016 мЗв');
  await expect(calculator.locator('.w-sum')).toContainText('80,5 × 0,00020 = 0,016 мЗв');
  await expect(calculator.getByRole('link', { name: /МУ 2\.6\.1\.2944-11/ })).toBeVisible();
  const bounds = await study.boundingBox();
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width);
});

test('КТ всего позвоночника сразу показывает подсказку со ссылкой на таблицу B12', async ({ page }) => {
  await page.goto('/?lab#dose-dlp');
  const calculator = page.locator('#dose-dlp');
  const study = calculator.getByRole('combobox', { name: 'Исследование' });
  const note = calculator.locator('.w-study-note');
  const source = note.getByRole('link', { name: /таблица B12/ });

  await expect(note).toBeHidden();
  await study.selectOption({ label: 'Весь позвоночник одной серией (Body 32)' });
  await expect(source).toBeVisible();
  await expect(source).toHaveAttribute('href', 'https://www.unscear.org/unscear/uploads/documents/publications/UNSCEAR_2020_21_Annex-A.pdf#page=124');
  await expect(source).toHaveAttribute('target', '_blank');
  const bounds = await note.boundingBox();
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width);

  await calculator.getByRole('textbox', { name: 'DLP, мГр·см' }).fill('600');
  await expect(calculator.locator('.w-out')).toHaveText('9,00 мЗв');
  await study.selectOption({ label: 'Грудной + поясничный (Body 32)' });
  await expect(note).toBeHidden();
  await expect(calculator.locator('.w-out')).toHaveText('7,80 мЗв');
});

for (const colorScheme of ['light', 'dark']) {
  test(`поля СКФ в LabHelper и КТА ног совпадают в теме ${colorScheme}`, async ({ page }) => {
    const data = ['60', 'male', '88,4'];
    const selectors = ['[data-age]', '[data-sex]', '[data-creatinine]'];
    const styleProperties = [
      'height', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'color',
      'paddingInlineStart', 'backgroundColor', 'borderTopWidth', 'borderTopStyle',
      'borderTopColor', 'borderTopLeftRadius', 'outlineStyle', 'outlineWidth', 'outlineColor', 'outlineOffset',
    ];
    const snapshots = [];
    await page.emulateMedia({ colorScheme });

    for (const url of ['/?lab#egfr', '/radhelper-workflow/?study=cta-legs#egfr']) {
      await page.goto(url);
      const calculator = page.locator('#egfr');
      const [age, sex, creatinine] = selectors.map(selector => calculator.locator(selector));
      await expect(calculator.locator('.w-num')).toHaveText('—');
      await age.fill(data[0]);
      await sex.selectOption(data[1]);
      await creatinine.fill(data[2]);
      await expect(calculator.locator('.w-num')).toHaveText('86,1');
      await expect(calculator.locator('.w-hint')).toHaveText('мл/мин/1,73 кв.м');

      await age.focus();
      const fields = [];
      for (const field of [age, sex, creatinine]) {
        await expect(field).toBeFocused();
        await expect(field).toHaveCSS('height', '48px');
        await expect(field).toHaveCSS('border-radius', '10px');
        await expect(field).toHaveCSS('outline-width', '2px');
        await expect(field).toHaveCSS('outline-style', 'solid');
        fields.push(await field.evaluate((input, properties) => {
          const style = getComputedStyle(input);
          const label = getComputedStyle(input.previousElementSibling);
          return {
            input: properties.map(property => style[property]),
            label: [label.fontFamily, label.fontSize, label.fontWeight, label.lineHeight, label.color],
          };
        }, styleProperties));
        const bounds = await field.boundingBox();
        expect(bounds.x).toBeGreaterThanOrEqual(3);
        expect(bounds.x + bounds.width + 3).toBeLessThanOrEqual(page.viewportSize().width);
        await page.keyboard.press('Tab');
      }
      snapshots.push(fields);
    }

    expect(snapshots[1]).toEqual(snapshots[0]);
    const invalid = page.locator('#egfr [data-creatinine]');
    await invalid.fill('0');
    await expect(invalid).toHaveAttribute('aria-invalid', 'true');
    await expect(invalid).toHaveCSS('border-top-color', colorScheme === 'light' ? 'rgb(180, 35, 24)' : 'rgb(255, 138, 128)');
    await expect(page.locator('#egfr .w-num')).toHaveText('—');
  });

  test(`LabHelper открывает Workflow и принимает возврат в теме ${colorScheme}`, async ({ page, hasTouch }) => {
    const follow = link => hasTouch ? link.tap() : link.click();
    const entry = page.getByRole('link', { name: 'Карты КТ', exact: true });
    const back = page.getByRole('link', { name: 'LabHelper — на главную' });
    const toc = page.locator('#labLinks');

    await page.emulateMedia({ colorScheme });
    await page.goto('/#radhelper');
    await expect(entry).toBeHidden();
    await page.goto('/?lab#egfr');
    await expect(page.locator('#egfr')).toBeVisible();
    await expect(entry).toBeVisible();
    await page.goto('/?lab');
    await expect(entry).toBeVisible();
    await toc.getByText('Калькуляторы', { exact: true }).click();
    await expect(toc.getByRole('button', { name: 'Расчет СКФ' })).toBeVisible();
    await page.getByRole('link', { name: 'История обновлений' }).click();
    await expect(page.locator('#newsArchive')).toContainText('Доступны девять экспериментальных технологических карт КТ');
    await page.getByRole('link', { name: 'На главную' }).click();
    await expect(entry).toBeVisible();
    const entryBox = await entry.boundingBox();
    await expect(toc).toBeVisible();
    const tocBox = await toc.boundingBox();
    expect(entryBox.y + entryBox.height).toBeLessThanOrEqual(tocBox.y);
    expect(entryBox.x + entryBox.width).toBeLessThanOrEqual(page.viewportSize().width);

    await follow(entry);
    await expect(page).toHaveURL('/radhelper-workflow/');
    await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme);
    await expect(page.getByRole('combobox', { name: 'Тема', exact: true })).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Анатомические области' })).toBeVisible();
    await expect(page.getByText('Экспериментальная версия. Не для клинического применения')).toHaveCount(0);
    await follow(back);
    await expect(page).toHaveURL('/?lab');
    await expect(entry).toBeVisible();

    await page.goto('/radhelper-workflow/?protocol=ct-brain');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('КТ головного мозга без контрастирования');
    await expect(page.getByText('Экспериментальная версия. Не для клинического применения')).toHaveCount(0);
    await expect(back).toBeVisible();
    await expect(page.getByRole('link', { name: 'К каталогу исследований' })).toBeVisible();
    await follow(back);
    await expect(page).toHaveURL('/?lab');
    await expect(toc).toBeVisible();
  });
}
