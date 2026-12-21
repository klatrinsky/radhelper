const { test, expect } = require('@playwright/test');

const normalUrl = '/?protocol=cta-pulmonary';
const embolismUrl = '/?protocol=cta-pulmonary-pe';
const clipboard = page => page.evaluate(() => navigator.clipboard.readText());
const copyActions = page => page.getByRole('region', { name: 'Заключение' }).getByRole('group', { name: 'Копирование' });
const report = page => page.locator('.sheet-bar').getByRole('button', { name: 'Скопировать протокол', exact: true });
const reportAtConclusion = page => copyActions(page).getByRole('button', { name: 'Скопировать протокол', exact: true });
const impression = page => page.getByRole('button', { name: 'Скопировать заключение', exact: true });
const reset = page => page.getByRole('button', { name: 'Сбросить', exact: true });
const resetConfirmation = page => page.getByRole('dialog', { name: 'Сбросить заполненную форму?' });

test('норма КТА переключает оценку лёгочного ствола и рассчитывает ПЖ/ЛЖ', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(normalUrl);
  await expect(page.getByRole('tab', { name: 'Норма', selected: true })).toBeVisible();
  const trunk = page.locator('[data-update-target="toggle:лёгочный ствол"]');
  const trunkDiameter = page.getByRole('textbox', { name: 'Диаметр лёгочного ствола, мм', exact: true });
  const right = page.getByRole('textbox', { name: 'Диаметр ПЖ, мм', exact: true });
  const left = page.getByRole('textbox', { name: 'Диаметр ЛЖ, мм', exact: true });
  const ratio = page.locator('#study .tpl > .ln').filter({ hasText: 'Соотношение ПЖ/ЛЖ' });
  const size = page.getByRole('button', { name: '+ Размеры правого желудочка', exact: true });
  const notEnlarged = page.getByRole('button', { name: 'Правый желудочек не расширен.', exact: true });

  const copy = async expected => {
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await report(page).click();
    await expect.poll(() => clipboard(page)).toContain(expected);
    return clipboard(page);
  };
  await expect(trunk).toHaveAccessibleName('Лёгочный ствол не расширен');
  await expect(trunkDiameter).toBeHidden();
  await expect(right).toHaveValue('');
  await expect(left).toHaveValue('');
  expect(await copy('Лёгочный ствол не расширен.')).not.toContain('Соотношение ПЖ/ЛЖ');
  await trunk.press('Enter');
  await trunkDiameter.fill('34');
  await right.fill('42,7');
  await left.fill('36.5');
  await expect(ratio).toHaveText('Соотношение ПЖ/ЛЖ — 1,17.');
  let description = await copy('Соотношение ПЖ/ЛЖ — 1,17.');
  expect(description).toMatch(/^Лёгочный ствол расширен до 34 мм\./);
  expect(description).not.toMatch(/42,7|36[,.]5|Диаметр [ПЛ]Ж|Правый желудочек (?:не )?расширен/);

  await trunk.click();
  await expect(trunkDiameter).toBeHidden();
  await size.press('Enter');
  description = await copy('Соотношение ПЖ/ЛЖ — 1,17.\nПравый желудочек не расширен.');
  expect(description).toMatch(/^Лёгочный ствол не расширен\./);
  expect(description).not.toContain('34 мм');
  await notEnlarged.click();
  expect(await copy('Соотношение ПЖ/ЛЖ — 1,17.\nПравый желудочек расширен.')).not.toContain('Правый желудочек не расширен.');

  for (const invalid of ['', '0', '-2', '36,5 мм']) {
    await left.fill(invalid);
    await expect(ratio).toHaveCount(0);
    expect(await copy('Правый желудочек расширен.')).not.toMatch(/ПЖ\/ЛЖ|1,17/);
  }
  await left.fill('36,5');
  expect(await copy('Соотношение ПЖ/ЛЖ — 1,17.')).toContain('Правый желудочек расширен.');
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toBe('МСКТ картина без признаков тромбоэмболии лёгочных артерий.');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await trunk.press('Enter');
  await expect(trunkDiameter).toHaveValue('34');
  await reset(page).click();
  await expect(trunkDiameter).toBeHidden();
  await expect(right).toHaveValue('');
  await expect(left).toHaveValue('');
  expect(await copy('Лёгочный ствол не расширен.')).not.toMatch(/ПЖ\/ЛЖ|Правый желудочек расширен/);
});

test('заполненная ТЭЛА сбрасывается только после подтверждения и сохраняет фокус', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(embolismUrl);
  const locations = page.getByRole('combobox', { name: 'Локализация', exact: true });
  const rv = page.getByLabel('Диаметр ПЖ, мм');
  const lv = page.getByLabel('Диаметр ЛЖ, мм');
  const confirmation = resetConfirmation(page);
  const cancel = confirmation.getByRole('button', { name: 'Отмена', exact: true });
  const confirm = confirmation.getByRole('button', { name: 'Сбросить форму', exact: true });

  await reset(page).focus();
  await page.keyboard.press('Enter');
  await expect(reset(page)).toBeFocused();
  await expect(confirmation).toBeHidden();

  await locations.first().selectOption('в правой лёгочной артерии');
  await page.getByRole('button', { name: 'Добавить локализацию' }).click();
  await locations.nth(1).selectOption('в сегментарных артериях слева');
  await rv.fill('42');
  await lv.fill('36');
  await expect(page.locator('.pe-ratio')).toContainText('ПЖ/ЛЖ 1,17');

  await reset(page).focus();
  await page.keyboard.press('Enter');
  await expect(confirmation).toBeVisible();
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(reset(page)).toBeFocused();
  await expect(locations.first()).toHaveValue('в правой лёгочной артерии');
  await expect(locations.nth(1)).toHaveValue('в сегментарных артериях слева');
  await expect(rv).toHaveValue('42');
  await expect(lv).toHaveValue('36');

  await page.keyboard.press('Enter');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(reset(page)).toBeFocused();
  await expect(rv).toHaveValue('42');
  await expect(lv).toHaveValue('36');

  await page.keyboard.press('Enter');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(confirmation).toBeHidden();
  await expect(reset(page)).toBeFocused();
  await expect(locations).toHaveCount(1);
  await expect(locations.first()).toHaveValue('');
  await expect(rv).toHaveValue('');
  await expect(lv).toHaveValue('');
  await expect(page.locator('.pe-ratio')).toBeEmpty();
  await expect(page).toHaveURL(embolismUrl);
});

test('сброс ТЭЛА защищает отдельно введённые заметки и незаполненные локализации', async ({ page }) => {
  await page.goto(embolismUrl);
  const confirmation = resetConfirmation(page);
  const confirm = confirmation.getByRole('button', { name: 'Сбросить форму', exact: true });
  const notes = page.getByLabel('Дополнительные находки');
  await notes.fill('Тестовая дополнительная находка');
  await reset(page).click();
  await expect(confirmation).toBeVisible();
  await confirm.click();
  await expect(notes).toHaveValue('');

  await page.getByRole('button', { name: 'Добавить локализацию' }).click();
  await reset(page).click();
  await expect(confirmation).toBeVisible();
  await confirm.click();
  await expect(page.getByRole('group', { name: 'Эмбол', exact: true })).toHaveCount(1);
});

test('пустой вариант ТЭЛА сохраняет буфер при копировании сверху и рядом с заключением', async ({ context, page, isMobile }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  if (isMobile) await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(embolismUrl);
  const toast = page.locator('#toast');

  for (const [button, message] of [
    [reportAtConclusion(page), 'Протокол пуст. Копирование пропущено.'],
    [impression(page), 'Заключение пустое. Копирование пропущено.'],
    [report(page), 'Протокол пуст. Копирование пропущено.'],
  ]) {
    const sentinel = 'Прежнее содержимое буфера';
    await page.evaluate(text => navigator.clipboard.writeText(text), sentinel);
    await button.click();
    await expect(toast).toBeVisible();
    await expect(toast).toHaveText(message);
    expect(await clipboard(page)).toBe(sentinel);
  }
});

test('отрицательная находка ТЭЛА копируется в протокол, пустое заключение сохраняет буфер', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(embolismUrl);
  const negativeFinding = 'Плеврального выпота нет.';
  await page.getByLabel('Без плеврального выпота').check();

  await report(page).click();
  await expect(page.locator('#toast')).toHaveText('Скопировано');
  await expect.poll(() => clipboard(page)).toBe(negativeFinding);

  await impression(page).click();
  await expect(page.locator('#toast')).toHaveText('Заключение пустое. Копирование пропущено.');
  expect(await clipboard(page)).toBe(negativeFinding);
});

test('вариант ТЭЛА группируется с нормой и переносит находки по каждой локализации', async ({ context, page, isMobile }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(normalUrl);
  await expect(page.getByRole('tab', { name: 'Норма', selected: true })).toBeVisible();
  await page.getByRole('tab', { name: 'ТЭЛА', exact: true }).click();
  await expect(page).toHaveURL(embolismUrl);
  await expect(page.getByRole('group', { name: 'Эмбол', exact: true })).toHaveCount(1);
  const normalLungs = page.getByLabel('Лёгкие без свежих очагов и инфильтратов');
  const normalPleura = page.getByLabel('Без плеврального выпота');
  const normalBones = page.getByLabel('Без свежих переломов и костной деструкции');
  const confirm = page.getByRole('button', { name: 'Подтвердить нормальные находки' });
  const lungText = 'Свежих очаговых и инфильтративных изменений в лёгких не выявлено.';
  const pleuraText = 'Плеврального выпота нет.';
  const boneText = 'В костях в зоне исследования свежих переломов и деструктивных изменений не выявлено.';
  await expect(normalLungs).not.toBeChecked();
  await expect(normalBones).not.toBeChecked();
  await confirm.click();
  await expect(normalLungs).toBeChecked();
  await expect(normalPleura).toBeChecked();
  await expect(normalBones).toBeChecked();
  await report(page).click();
  await expect.poll(() => clipboard(page)).toContain(lungText);
  const standard = await clipboard(page);
  for (const text of [pleuraText, boneText, 'Трахея и главные бронхи проходимы.',
    'Увеличенных внутригрудных лимфатических узлов не выявлено.', 'в полости перикарда не выявлено.']) {
    expect(standard).toContain(text);
  }
  expect(standard).not.toContain('болюсное контрастирование');

  const first = page.getByRole('group', { name: 'Эмбол', exact: true }).first();
  const guidance = page.getByText('В пользу организованного тромба.', { exact: true });
  await expect(guidance).toBeHidden();
  await first.getByRole('button', { name: 'Как оценить давность?' }).click();
  await expect(guidance).toBeVisible();
  await page.locator('.study-hints > summary').click();
  await first.getByLabel('Степень обтурации').selectOption('partial');
  await reportAtConclusion(page).click();
  await expect(first.getByRole('combobox', { name: 'Локализация', exact: true })).toBeFocused();
  await expect(page.locator('#toast')).toHaveText('Не заполнено: Локализация эмбола');
  expect(await clipboard(page)).toBe(standard);
  await first.getByRole('combobox', { name: 'Локализация', exact: true }).selectOption('в правой лёгочной артерии');
  await first.getByLabel('Характер тромбоэмболии').selectOption('acute');

  await page.getByRole('button', { name: 'Добавить локализацию' }).click();
  const second = page.getByRole('group', { name: 'Эмбол', exact: true }).nth(1);
  await second.getByRole('combobox', { name: 'Локализация', exact: true }).selectOption('в сегментарных артериях слева');
  await second.getByLabel('Уточнение локализации').fill('S10');
  await second.getByLabel('Степень обтурации').selectOption('complete');
  await second.getByLabel('Характер тромбоэмболии').selectOption('chronic');
  await page.getByLabel('Посттромботическая окклюзия', { exact: true }).check();
  await page.getByLabel('Инфаркт лёгкого', { exact: true }).check();
  await page.getByLabel('Плевральный выпот', { exact: true }).check();
  await expect(normalLungs).toBeDisabled();
  await expect(normalPleura).toBeDisabled();
  await confirm.click();
  await expect(normalLungs).not.toBeChecked();
  await expect(normalPleura).not.toBeChecked();
  await page.getByLabel('Плевральный выпот', { exact: true }).uncheck();
  await expect(normalPleura).toBeEnabled();
  await expect(normalPleura).not.toBeChecked();
  await normalPleura.check();
  await normalBones.uncheck();

  const acute = 'МСКТ признаки острой тромбоэмболии в правой лёгочной артерии с частичной обтурацией просвета.';
  const chronic = 'КТ-признаки хронических тромбоэмболических изменений в сегментарных артериях слева (S10) с полной обтурацией просвета.';
  const findings = ['Посттромботическая окклюзия лёгочной артерии.', 'КТ-признаки инфаркта лёгкого.'];
  await copyActions(page).evaluate(actions => actions.scrollIntoView({ block: 'center' }));
  await expect(reportAtConclusion(page)).toBeInViewport({ ratio: 1 });
  await expect(impression(page)).toBeInViewport({ ratio: 1 });
  const scrollPosition = await page.evaluate(() => window.scrollY);
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toBe([acute, chronic, ...findings, 'PE-RADS 4/E'].join('\n'));
  await reportAtConclusion(page).click();
  await expect.poll(() => clipboard(page)).toContain('Дефект наполнения в правой лёгочной артерии с частичной обтурацией просвета (признаки острой тромбоэмболии).');
  const copied = await clipboard(page);
  expect(copied).toContain('в сегментарных артериях слева (S10) с полной обтурацией просвета');
  for (const finding of findings) expect(copied).toContain(finding);
  expect(copied).toContain(pleuraText);
  expect(copied).not.toContain(lungText);
  expect(copied).not.toContain(boneText);
  expect(copied).not.toMatch(/Плевральный выпот|болюсное контрастирование|организованного тромба|PE-RADS|ЗАКЛЮЧЕНИЕ|\[__\]|×/);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollPosition);
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await report(page).click();
  await expect.poll(() => clipboard(page)).toBe(copied);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await second.getByRole('button', { name: 'Удалить локализацию' }).click();
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toBe([acute, ...findings, 'PE-RADS 4'].join('\n'));
  await reset(page).click();
  await resetConfirmation(page).getByRole('button', { name: 'Сбросить форму', exact: true }).click();
  await expect(first.getByRole('combobox', { name: 'Локализация', exact: true })).toHaveValue('');
  await expect(page.getByLabel('Инфаркт лёгкого', { exact: true })).not.toBeChecked();
  await expect(normalLungs).toBeEnabled();
  await expect(normalPleura).not.toBeChecked();

  await page.goto('/#radhelper');
  await page.getByRole('searchbox').fill('ТЭЛА');
  await expect(page.getByRole('tab', { name: 'ТЭЛА', selected: true })).toBeVisible();
});

test('калькулятор ПЖ/ЛЖ применяет порог до округления и позволяет указать ограничение', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(embolismUrl);
  await expect(page.getByRole('tab', { name: 'ТЭЛА', selected: true })).toBeVisible();
  const rv = page.getByLabel('Диаметр ПЖ, мм');
  const lv = page.getByLabel('Диаметр ЛЖ, мм');
  const limited = page.getByLabel('Оценка ПЖ/ЛЖ ограничена', { exact: true });
  const reason = page.getByLabel('Причина ограничения (необязательно)');
  const output = page.locator('.pe-ratio');
  const conclusion = page.getByRole('region', { name: 'Заключение' });
  await expect(output).toBeEmpty();
  await expect(reason).toBeHidden();
  await rv.fill('39,99');
  await lv.fill('40');
  await expect(output).toHaveText('ПЖ/ЛЖ <1,00 (ориентир ≥1,0)');
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toBe('МСКТ картина: ПЖ/ЛЖ <1,00.');
  await rv.fill('40');
  await expect(conclusion).toContainText('Увеличение правого желудочка (ПЖ/ЛЖ 1,00).');
  await rv.fill('44.5');
  await report(page).click();
  await expect.poll(() => clipboard(page)).toContain('Увеличение правого желудочка (ПЖ/ЛЖ 1,11).');
  await lv.fill('40 мм');
  await expect(output).toHaveText('Введите два корректных положительных диаметра.');
  await lv.fill('0');
  await expect(conclusion).not.toContainText('Увеличение правого желудочка');
  await impression(page).click();
  await expect(lv).toBeFocused();
  await lv.fill('40');
  await limited.check();
  await expect(rv).toBeHidden();
  await expect(lv).toBeHidden();
  await expect(reason).toBeVisible();
  await reason.fill('двигательные артефакты');
  const limitation = 'Оценка отношения ПЖ/ЛЖ ограничена (двигательные артефакты).';
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toBe('МСКТ картина: ' + limitation);
  await report(page).click();
  await expect.poll(() => clipboard(page)).toContain(limitation);
  expect(await clipboard(page)).not.toContain('1,11');
  await limited.uncheck();
  await expect(rv).toHaveValue('44.5');
  await expect(conclusion).toContainText('Увеличение правого желудочка (ПЖ/ЛЖ 1,11).');
  await expect(conclusion).not.toContainText(limitation);

  const hints = page.locator('details.study-hints');
  const source = hints.getByRole('link', { name: 'Официальная страница ACR с лексиконом' });
  await expect(source).toBeHidden();
  await hints.getByText('Подсказки', { exact: true }).click();
  await hints.getByText('PE-RADS™ v2026 и измерение ПЖ/ЛЖ', { exact: true }).click();
  await expect(source).toBeVisible();
  await expect(source).toHaveAttribute('href', /^https:\/\/www\.acr\.org\/.*\/PE-RADS$/);
  await expect(hints.getByRole('link', { name: /Таблица категорий ACR/ })).toHaveAttribute('href', /PE-RADS-Assessment-Categories\.pdf$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('PE-RADS учитывает качество, уровень острого эмбола и достоверные модификаторы', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(embolismUrl);
  const conclusion = page.getByRole('region', { name: 'Заключение' });
  const quality = page.locator('[name=quality]');
  const locations = page.locator('[name=location]');
  const types = page.locator('[name=character]');
  const code = value => expect(conclusion).toContainText('PE-RADS ' + value);
  await expect(conclusion).not.toContainText('PE-RADS');
  for (const value of ['0', '0L', 'N']) {
    await quality.selectOption(value);
    await impression(page).click();
    await expect.poll(() => clipboard(page)).toMatch(new RegExp('\\nPE-RADS ' + value + '$'));
  }
  await locations.first().selectOption('в субсегментарных артериях слева');
  await expect(conclusion).not.toContainText('PE-RADS');
  await types.first().selectOption('acute');
  await code('1');
  await page.getByRole('button', { name: 'Добавить локализацию' }).click();
  await locations.nth(1).selectOption('в сегментарных артериях справа');
  await types.nth(1).selectOption('acute');
  await code('2');
  await locations.nth(1).selectOption('в междолевой артерии справа');
  await code('3');
  await locations.first().selectOption('в правой лёгочной артерии');
  await types.first().selectOption('uncertain');
  await expect(conclusion).not.toContainText('PE-RADS');
  await types.first().selectOption('chronic');
  await code('3/E');
  await page.getByLabel('Диаметр ПЖ, мм').fill('40');
  await page.getByLabel('Диаметр ЛЖ, мм').fill('40');
  await page.getByLabel('Тромб в правых камерах сердца').check();
  await code('3/E/RV+/T+');
  await page.getByLabel('Оценка ПЖ/ЛЖ ограничена').check();
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toMatch(/\nPE-RADS 3\/E\/T\+$/);
});

test('септическая эмболия копируется без PE-RADS, а хронический дефект сохраняет 0/E', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(embolismUrl);
  const form = page.locator('.pulmonary-embolism');
  const conclusion = page.getByRole('region', { name: 'Заключение' });
  const character = form.locator('[name=character]');
  await form.locator('[name=quality]').selectOption('0');
  await form.locator('[name=location]').selectOption('в сегментарных артериях справа');
  await character.selectOption({ label: 'Септическая эмболия' });
  await expect(conclusion).toContainText('МСКТ признаки септической эмболии в сегментарных артериях справа.');
  await expect(conclusion).not.toContainText('PE-RADS');
  for (const button of [report(page), reportAtConclusion(page), impression(page)]) {
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await button.click();
    await expect.poll(() => clipboard(page)).toContain('септической эмболии');
    expect(await clipboard(page)).not.toContain('PE-RADS');
  }
  await character.selectOption('chronic');
  await expect(conclusion).toContainText('PE-RADS 0/E');
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toMatch(/\nPE-RADS 0\/E$/);
  expect(await clipboard(page)).not.toContain('септической эмболии');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});
