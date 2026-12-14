const { test, expect } = require('@playwright/test');

const protocol = '/?protocol=ct-brain-stroke';
const noIschemia = 'Ранние КТ-признаки ишемии в бассейнах средних мозговых артерий не выявлены.';
const negative = 'МСКТ картина: Внутричерепное кровоизлияние и ранние КТ-признаки ишемии в бассейнах средних мозговых артерий не выявлены.';
const absenceOfBleeding = 'Внутричерепное кровоизлияние не выявлено.';
const intactBones = 'Костно-травматических повреждений костей черепа в зоне исследования не выявлено.';
const quick = page => page.getByRole('button', { name: 'Подтвердить норму по нативной КТ' });

async function copyText(page, buttonName) {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: buttonName, exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).not.toBe('');
  return page.evaluate(() => navigator.clipboard.readText());
}

test('ОНМК открывается по ссылке и копирует нативное описание и заключение отдельно', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(protocol);
  await expect(page.getByRole('tab', { name: 'ОНМК', selected: true })).toBeVisible();
  const conclusion = page.getByRole('region', { name: 'Заключение' });
  const ischemia = page.getByRole('combobox', { name: 'Ранние КТ-признаки ишемии', exact: true });
  const bleeding = page.getByRole('combobox', { name: 'Внутричерепное кровоизлияние', exact: true });
  await expect(ischemia).toHaveValue('');
  await expect(bleeding).toHaveValue('');
  await expect(conclusion).not.toContainText('не выявлены');
  await expect(page.getByText('Схема ASPECTS', { exact: true })).toBeVisible();
  await expect(page.locator('[data-aspects-mode]')).toBeHidden();
  await expect(page.getByText(/КТ-ангиография головы и шеи/)).toHaveCount(0);

  await expect(page.locator('.tpl')).not.toContainText('Срединные структуры не смещены.');
  await expect(page.getByRole('checkbox')).toHaveCount(1);
  await expect(page.getByRole('checkbox', { name: 'Скопировать в заключение', exact: true })).not.toBeChecked();
  await quick(page).click();
  await expect(ischemia).toHaveValue('no');
  await expect(bleeding).toHaveValue('no');
  const description = await copyText(page, 'Скопировать протокол');
  expect(description).toBe('Исследование выполнено без внутривенного контрастирования.\n\n' +
    absenceOfBleeding + '\nРанние КТ-признаки ишемии в бассейнах средних мозговых артерий не определяются.\n' +
    'Срединные структуры не смещены. КТ-признаков объёмного образования и масс-эффекта не выявлено.\n' +
    'Желудочковая система не расширена. Базальные цистерны прослеживаются, не сдавлены.\n' + intactBones);
  expect(await copyText(page, 'Скопировать заключение')).toBe(negative);

  await ischemia.selectOption('doubtful');
  await expect(conclusion).not.toContainText(negative);
  await page.getByLabel('Сторона ишемических изменений').selectOption('слева');
  await page.getByLabel('Локализация ишемических изменений').fill('в островковой коре');
  await page.getByLabel('Наблюдаемые признаки').fill('сглаженность границы серого и белого вещества');
  const doubtful = 'Сомнительные ранние КТ-признаки ишемии в островковой коре слева.';
  expect(await copyText(page, 'Скопировать заключение')).toBe('МСКТ картина: ' + doubtful + '\n' + absenceOfBleeding);

  await bleeding.selectOption('yes');
  await page.getByLabel('Тип кровоизлияния').selectOption('Внутримозговое кровоизлияние');
  await page.getByLabel('Сторона кровоизлияния').selectOption('справа');
  await page.getByLabel('Локализация кровоизлияния').fill('в лобной доле');
  await page.getByLabel('Размеры, мм').fill('18 × 12');
  const hematoma = 'Внутримозговое кровоизлияние в лобной доле справа.';
  expect(await copyText(page, 'Скопировать заключение')).toBe('МСКТ картина: ' + hematoma + '\n' + doubtful);
  const positiveDescription = await copyText(page, 'Скопировать протокол');
  expect(positiveDescription).toContain('размеры 18 x 12 мм');
  expect(positiveDescription).toContain('сглаженность границы серого и белого вещества');
  expect(positiveDescription).not.toContain(absenceOfBleeding);
  expect(positiveDescription).toContain('масс-эффекта не выявлено');
  expect(positiveDescription).toContain(intactBones);

  await ischemia.selectOption('yes');
  const ischemicFinding = 'Ранние КТ-признаки ишемии в островковой коре слева.';
  expect(await copyText(page, 'Скопировать заключение')).toBe('МСКТ картина: ' + hematoma + '\n' + ischemicFinding);
  await bleeding.selectOption('no');
  expect(await copyText(page, 'Скопировать заключение')).toBe('МСКТ картина: ' + ischemicFinding + '\n' + absenceOfBleeding);
  await bleeding.selectOption('yes');
  await ischemia.selectOption('no');
  expect(await copyText(page, 'Скопировать заключение')).toBe('МСКТ картина: ' + hematoma + '\n' + noIschemia);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('структуры оцениваются независимо, а норму можно подтвердить повторно', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(protocol);
  const assessment = label => page.getByRole('combobox', { name: label, exact: true });
  const mass = assessment('Масс-эффект');
  const midline = assessment('Срединные структуры');
  const ventricles = assessment('Желудочковая система');
  const cisterns = assessment('Базальные цистерны');
  const distance = page.getByLabel('Величина смещения, мм');
  for (const select of [mass, midline, ventricles, cisterns]) await expect(select).toHaveValue('');
  await expect(distance).toBeHidden();
  const conclusion = page.getByRole('region', { name: 'Заключение' });
  await mass.selectOption('present');
  await expect(conclusion).toContainText('Выявлен масс-эффект.');
  await expect(midline).toHaveValue('');
  await expect(ventricles).toHaveValue('');
  await expect(cisterns).toHaveValue('');
  await quick(page).click();
  await ventricles.selectOption('compressed');
  const compression = await copyText(page, 'Скопировать протокол');
  expect(compression).toContain('Срединные структуры не смещены.');
  expect(compression).not.toContain('масс-эффекта не выявлено');
  expect(await copyText(page, 'Скопировать заключение')).toBe(negative + '\nЖелудочковая система сдавлена.');
  await ventricles.selectOption('normal');
  await midline.selectOption('left');
  await distance.fill('4.5');
  const shift = 'Срединные структуры смещены влево на 4,5 мм.';
  const mixed = await copyText(page, 'Скопировать протокол');
  expect(mixed).toContain(shift);
  expect(mixed).toContain('Желудочковая система не расширена.');
  expect(mixed).not.toMatch(/не смещены|масс-эффекта не выявлено/);
  expect(await copyText(page, 'Скопировать заключение')).toBe(negative + '\n' + shift);

  await mass.selectOption('present');
  await ventricles.selectOption('compressed');
  await cisterns.selectOption('effaced');
  const findings = ['Выявлен масс-эффект.', shift, 'Желудочковая система сдавлена.', 'Базальные цистерны не прослеживаются.'];
  const description = await copyText(page, 'Скопировать протокол');
  for (const finding of findings) expect(description).toContain(finding);
  expect(description).not.toMatch(/не смещены|масс-эффекта не выявлено|не расширена|не сдавлены/);
  expect(await copyText(page, 'Скопировать заключение')).toBe([negative, ...findings].join('\n'));

  await midline.selectOption('normal');
  await expect(distance).toBeHidden();
  await ventricles.selectOption('dilated');
  await cisterns.selectOption('compressed');
  expect(await copyText(page, 'Скопировать заключение')).toBe([negative, findings[0],
    'Желудочковая система расширена.', 'Базальные цистерны сдавлены.'].join('\n'));
  await quick(page).click();
  for (const select of [mass, midline, ventricles, cisterns]) await expect(select).toHaveValue('normal');
  expect(await copyText(page, 'Скопировать заключение')).toBe(negative);
  await midline.selectOption('right');
  await expect(distance).toHaveValue('');
  expect(await copyText(page, 'Скопировать заключение')).toBe(negative + '\nСрединные структуры смещены вправо.');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('ASPECTS на двух уровнях оценивается вручную и отдельно для каждой стороны', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(protocol);
  await quick(page).click();
  await page.getByText('Схема ASPECTS', { exact: true }).click();
  const scheme = page.locator('.aspects-picker');
  const status = scheme.getByRole('status');
  const guidance = scheme.getByText('Рекомендации с учётом ASPECTS', { exact: true });
  const copyGuidance = scheme.getByRole('checkbox', { name: 'Добавить рекомендацию в протокол' });
  const mode = scheme.getByLabel('Отметка зоны');
  const zone = (side, code) => scheme.locator(`[data-side="${side}"][data-zone="${code}"]`);
  const conclude = page.getByRole('region', { name: 'Заключение' });
  await expect(scheme.locator('figure')).toHaveCount(2);
  await expect(scheme.locator('[data-zone]')).toHaveCount(20);
  await expect(status).toContainText('Слева — оценено 0 из 10');
  await expect(conclude).not.toContainText('ASPECTS');
  await expect(guidance).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  const island = zone('left', 'I');
  if (info.project.use.hasTouch) await island.locator('circle').tap();
  else await island.press('Enter');
  await expect(island).toHaveAttribute('data-state', 'affected');
  await expect(conclude).not.toContainText(negative);
  await page.getByRole('combobox', { name: 'Ранние КТ-признаки ишемии', exact: true }).selectOption('yes');
  await page.getByLabel('Сторона ишемических изменений').selectOption('слева');
  await page.getByLabel('Локализация ишемических изменений').fill('в бассейне левой СМА');
  await mode.selectOption('doubtful');
  await zone('left', 'M4').press('Space');
  const confirm = scheme.getByRole('button', { name: 'Подтвердить отсутствие изменений в остальных зонах' });
  await confirm.click();
  await expect(status).toContainText('Слева — оценено 9 из 10');
  await expect(conclude).not.toContainText('ASPECTS');
  await expect(guidance).toBeHidden();
  await expect(zone('left', 'M4')).toHaveAttribute('data-state', 'doubtful');

  await mode.selectOption('affected');
  await zone('left', 'M4').press('Enter');
  await expect(status).toContainText('ASPECTS слева — 8/10');
  await expect(guidance).toBeVisible();
  const withoutRecommendation = await copyText(page, 'Скопировать протокол');
  expect(withoutRecommendation).toContain('ASPECTS слева — 8 баллов (I, M4).');
  expect(withoutRecommendation).not.toContain('Рекомендации:');
  await copyGuidance.check();
  const withRecommendation = await copyText(page, 'Скопировать протокол');
  expect(withRecommendation).toContain('Рекомендации: Срочная консультация невролога.');
  expect(withRecommendation).toContain('МРТ головного мозга с DWI');
  const conclusionText = await copyText(page, 'Скопировать заключение');
  expect(conclusionText).toContain('МСКТ-признаки ранних ишемических изменений в зонах I, M4 слева (ASPECTS слева — 8 баллов).');
  expect(conclusionText).not.toContain('Рекомендации:');
  const signs = page.getByLabel('Наблюдаемые признаки');
  await signs.fill('снижение плотности');
  await expect(conclude).toContainText('МСКТ-признаки гиподенсивных изменений в зонах I, M4 слева');
  await signs.fill('сглаженность борозд');
  await expect(conclude).toContainText('МСКТ-признаки ранних ишемических изменений в зонах I, M4 слева');
  await signs.fill('');

  const extraZones = ['M1', 'M2', 'M3', 'C', 'L', 'IC'];
  for (const code of extraZones.slice(0, 3)) await zone('left', code).press('Enter');
  await expect(status).toContainText('ASPECTS слева — 5/10');
  await expect(scheme.getByText(/изменениями слева — 5 из 10/)).toBeVisible();
  for (const code of extraZones.slice(3)) await zone('left', code).press('Enter');
  await expect(status).toContainText('ASPECTS слева — 2/10');
  await expect(scheme.getByText(/изменениями слева — 8 из 10/)).toBeVisible();
  const bleeding = page.getByRole('combobox', { name: 'Внутричерепное кровоизлияние', exact: true });
  await bleeding.selectOption('yes');
  await expect(scheme.getByText(/Срочная консультация невролога в связи с внутричерепным кровоизлиянием/)).toBeVisible();
  await expect(scheme.getByText(/МРТ головного мозга/)).toBeHidden();
  await bleeding.selectOption('no');
  await mode.selectOption('normal');
  for (const code of extraZones) await zone('left', code).press('Enter');
  await expect(status).toContainText('ASPECTS слева — 8/10');

  await scheme.getByLabel('Сторона для подтверждения').selectOption('right');
  await confirm.click();
  await expect(status).toContainText('ASPECTS справа — 10/10');
  await expect(status).toContainText('ASPECTS слева — 8/10');
  await mode.selectOption('affected');
  await zone('right', 'C').press('Enter');
  await expect(conclude).toContainText('МСКТ-признаки ранних ишемических изменений в зоне C справа (ASPECTS справа — 9 баллов).');
  await mode.selectOption('normal');
  await zone('right', 'C').press('Enter');
  await page.getByRole('tab', { name: 'Кратко' }).click();
  await page.getByRole('tab', { name: 'ОНМК' }).click();
  await expect(page).toHaveURL(protocol);
  await expect(status).toContainText('ASPECTS слева — 8/10');
  await quick(page).click();
  await expect(conclude).toContainText(negative);
  await expect(status).toContainText('Слева — оценено 8 из 10');
  await expect(conclude).not.toContainText('ASPECTS слева');
  await expect(conclude).toContainText('ASPECTS справа — 10 баллов');
  await expect(scheme.getByText(/Ранние изменения в оценённых зонах СМА справа не видны/)).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(conclude).not.toContainText('ASPECTS');
  await page.getByText('Схема ASPECTS', { exact: true }).click();
  await expect(status).toContainText('Слева — оценено 0 из 10');
  await expect(status).toContainText('Справа — оценено 0 из 10');
});

test('противоречие между ишемией островковой коры и зоной I блокирует копирование', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(protocol);
  await quick(page).click();
  await page.getByRole('combobox', { name: 'Ранние КТ-признаки ишемии', exact: true }).selectOption('yes');
  const side = page.getByLabel('Сторона ишемических изменений');
  const location = page.getByLabel('Локализация ишемических изменений');
  await side.selectOption('справа');
  await location.fill('в островковой коре');
  await page.getByText('Схема ASPECTS', { exact: true }).click();
  const scheme = page.locator('.aspects-picker');
  const mode = scheme.getByLabel('Отметка зоны');
  const island = scheme.locator('[data-side="right"][data-zone="I"]');
  const status = scheme.getByRole('status');
  const warning = /противоречат отметке зоны I «Без изменений» справа/;
  await scheme.getByLabel('Сторона для подтверждения').selectOption('right');
  await scheme.getByRole('button', { name: 'Подтвердить отсутствие изменений в остальных зонах' }).click();
  await expect(status).toContainText('ASPECTS справа — 10/10');
  await page.evaluate(() => navigator.clipboard.writeText('Проверка буфера'));
  for (const buttonName of ['Скопировать протокол', 'Скопировать заключение', 'Скопировать заключение']) {
    await page.getByRole('button', { name: buttonName, exact: true }).click();
    await expect(page.locator('#toast')).toContainText(warning);
    await expect(location).toBeFocused();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Проверка буфера');
  }

  await side.selectOption('слева');
  expect(await copyText(page, 'Скопировать заключение')).toContain('ASPECTS справа — 10 баллов');
  await side.selectOption('справа');
  await location.fill('в бассейне задней мозговой артерии');
  expect(await copyText(page, 'Скопировать заключение')).toContain('ASPECTS справа — 10 баллов');

  await location.fill('в островковой коре');
  await island.press('Enter');
  await expect(status).toContainText('ASPECTS справа — 9/10');
  expect(await copyText(page, 'Скопировать протокол')).toContain('ASPECTS справа — 9 баллов (I).');
  expect(await copyText(page, 'Скопировать заключение')).toContain(
    'МСКТ-признаки ранних ишемических изменений в зоне I справа (ASPECTS справа — 9 баллов).'
  );

  await scheme.locator('[data-side="right"][data-zone="C"]').press('Enter');
  await mode.selectOption('normal');
  await island.press('Enter');
  await expect(status).toContainText('ASPECTS справа — 9/10');
  await page.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect(page.locator('#toast')).toContainText(warning);
});

test('ASPECTS проверяет локализацию во всех десяти зонах и сохраняет введённые данные', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(protocol);
  await quick(page).click();
  await page.getByRole('combobox', { name: 'Ранние КТ-признаки ишемии', exact: true }).selectOption('yes');
  const side = page.getByLabel('Сторона ишемических изменений');
  const location = page.getByLabel('Локализация ишемических изменений');
  const signs = page.getByLabel('Наблюдаемые признаки');
  await side.selectOption('справа');
  await signs.fill('снижение плотности');
  await page.getByText('Схема ASPECTS', { exact: true }).click();
  const scheme = page.locator('.aspects-picker');
  await scheme.getByLabel('Сторона для подтверждения').selectOption('right');
  await scheme.getByRole('button', { name: 'Подтвердить отсутствие изменений в остальных зонах' }).click();
  const status = scheme.getByRole('status');
  const toast = page.locator('#toast');
  const copyConclusion = page.getByRole('button', { name: 'Скопировать заключение', exact: true });

  await page.evaluate(() => navigator.clipboard.writeText('Прежний текст'));
  const cases = [
    ['C', 'в головке правого хвостатого ядра'],
    ['I', 'в области островка'],
    ['L', 'в чечевицеобразном ядре'],
    ['IC', 'во внутренней капсуле'],
    ['M1', 'в передней корковой зоне на уровне базальных ядер'],
    ['M2', 'в латеральной корковой зоне на уровне базальных ядер'],
    ['M3', 'в задней корковой зоне на уровне базальных ядер'],
    ['M4', 'в передней корковой зоне выше базальных ядер'],
    ['M5', 'в зоне М5 по ASPECTS'],
    ['M6', 'в задней корковой зоне выше базальных ядер']
  ];
  for (const [zone, text] of cases) {
    await location.fill(text);
    await copyConclusion.click();
    await expect(toast).toContainText(`отметке зоны ${zone} «Без изменений» справа`);
    await expect(location).toHaveValue(text);
  }
  await expect(side).toHaveValue('справа');
  await expect(signs).toHaveValue('снижение плотности');
  const caudate = scheme.locator('[data-side="right"][data-zone="C"]');
  await expect(scheme.locator('[data-side="right"][data-state="normal"]')).toHaveCount(10);
  await expect(status).toContainText('ASPECTS справа — 10/10');
  await location.fill('в головке хвостатого ядра');
  await page.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect(toast).toContainText('отметке зоны C «Без изменений» справа');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Прежний текст');

  await caudate.press('Enter');
  await expect(caudate).toHaveAttribute('data-state', 'affected');
  expect(await copyText(page, 'Скопировать протокол')).toContain('ASPECTS справа — 9 баллов (C).');
  expect(await copyText(page, 'Скопировать заключение')).toContain('в зоне C справа (ASPECTS справа — 9 баллов).');
});

test('ASPECTS учитывает только однозначную зону на выбранной стороне', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(protocol);
  await quick(page).click();
  await page.getByRole('combobox', { name: 'Ранние КТ-признаки ишемии', exact: true }).selectOption('yes');
  await page.getByText('Схема ASPECTS', { exact: true }).click();
  const scheme = page.locator('.aspects-picker');
  await scheme.getByLabel('Сторона для подтверждения').selectOption('right');
  await scheme.getByRole('button', { name: 'Подтвердить отсутствие изменений в остальных зонах' }).click();
  const location = page.getByLabel('Локализация ишемических изменений');
  const side = page.getByLabel('Сторона ишемических изменений');

  for (const [selectedSide, text] of [
    ['слева', 'в головке хвостатого ядра'],
    ['midline', 'в зоне C по ASPECTS'],
    ['справа', 'в бассейне средней мозговой артерии'],
    ['справа', 'в хвостатом ядре'],
    ['справа', 'в головке хвостатого ядра или в островковой коре'],
    ['справа', 'в латеральной корковой зоне'],
    ['справа', 'в головке левого хвостатого ядра']
  ]) {
    await side.selectOption(selectedSide);
    await location.fill(text);
    expect(await copyText(page, 'Скопировать заключение')).toContain('ASPECTS справа — 10 баллов');
  }

  await location.fill('в зоне C по ASPECTS');
  await side.selectOption('с обеих сторон');
  await page.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect(page.locator('#toast')).toContainText('отметке зоны C «Без изменений» справа');
});
