const { test, expect } = require('@playwright/test');

const normalUrl = '/?protocol=ct-abdomen';
const obstructionUrl = '/?protocol=ct-abdomen-obstruction';
const tabName = 'Кишечная непроходимость';
const nativeLimit = 'Оценка ишемии ограничена нативной методикой: контрастное усиление стенки кишки не оценено.';
const nativeSuspicion = 'КТ-картина подозрительна на ишемию кишечника по нативным признакам. Контрастное усиление стенки кишки не оценено.';
const clipboard = page => page.evaluate(() => navigator.clipboard.readText());
const copyActions = page => page.getByRole('region', { name: 'Заключение' }).getByRole('group', { name: 'Копирование' });
const report = page => page.locator('.sheet-bar').getByRole('button', { name: 'Скопировать протокол', exact: true });
const reportAtConclusion = page => copyActions(page).getByRole('button', { name: 'Скопировать протокол', exact: true });
const impression = page => page.getByRole('button', { name: 'Скопировать заключение', exact: true });
const select = (page, name) => page.getByRole('combobox', { name, exact: true });
const confirmFindings = page => page.getByRole('checkbox', { name: 'Подтверждаю выбранные сочетания' });

test('клавиатура переключает варианты КТ брюшной полости и сохраняет фокус', async ({ page }) => {
  await page.goto(obstructionUrl);
  const tabs = page.getByRole('tablist', { name: 'Варианты исследования' });
  const obstruction = tabs.getByRole('tab', { name: tabName, exact: true });
  const short = tabs.getByRole('tab', { name: 'Коротко', exact: true });
  const selectedPanel = name => page.getByRole('tabpanel', { name, exact: true });
  const share = page.getByRole('button', { name: 'Поделиться', exact: true });
  await expect(obstruction).toHaveAttribute('aria-selected', 'true');
  for (const tab of await tabs.getByRole('tab').all()) {
    const panel = page.locator('#' + await tab.getAttribute('aria-controls'));
    await expect(panel).toHaveAttribute('role', 'tabpanel');
    await expect(panel).toHaveAttribute('aria-labelledby', await tab.getAttribute('id'));
    if (await tab.getAttribute('aria-selected') === 'false') await expect(panel).toBeHidden();
  }
  await select(page, 'Оценка непроходимости').selectOption('yes');

  await share.focus();
  await page.keyboard.press('Tab');
  await expect(obstruction).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(short).toBeFocused();
  await expect(obstruction).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(obstructionUrl);
  await page.keyboard.press('Shift+Tab');
  await expect(share).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(obstruction).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(short).toBeFocused();
  await expect(short).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL('/?protocol=ct-abdomen-short');
  await page.keyboard.press('Tab');
  await expect(selectedPanel('Коротко')).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await expect(short).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(obstruction).toBeFocused();
  await page.keyboard.press('Space');
  await expect(obstruction).toBeFocused();
  await expect(page).toHaveURL(obstructionUrl);
  await expect(select(page, 'Оценка непроходимости')).toHaveValue('yes');
  await page.keyboard.press('Tab');
  await expect(selectedPanel(tabName)).toBeFocused();
});

test('вкладка КТ брюшной полости переносит уровень, причину и осложнения в обе копии текста', async ({ context, page, isMobile }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(normalUrl);
  await expect(page.getByRole('tab', { name: 'Подробно, натив', selected: true })).toBeVisible();
  await page.getByRole('tab', { name: tabName, exact: true }).click();
  await expect(page).toHaveURL(obstructionUrl);
  await expect(select(page, 'Оценка непроходимости')).toHaveValue('');
  await expect(select(page, 'Переходная зона')).toHaveValue('');
  await expect(page.getByLabel('Локализация первой переходной зоны')).toBeHidden();
  await expect(page.getByLabel('Уточнение причины')).toBeHidden();
  await expect(select(page, 'Контрастное усиление стенки кишки')).toBeHidden();
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toBe('МСКТ картина: ' + nativeLimit);

  await select(page, 'Оценка непроходимости').selectOption('yes');
  await select(page, 'Расширенный отдел кишечника').selectOption('ileum');
  const diameter = page.getByRole('textbox', { name: /Максимальный диаметр расширенных петель/ });
  await diameter.fill('32мм');
  await reportAtConclusion(page).click();
  await expect(diameter).toBeFocused();
  await expect(diameter).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#toast')).toContainText('Не заполнено');
  await expect.poll(() => clipboard(page)).toBe('МСКТ картина: ' + nativeLimit);
  await diameter.fill('32.5');
  await expect(diameter).toHaveAttribute('aria-invalid', 'false');
  await select(page, 'Переходная зона').selectOption('two');
  await page.getByLabel('Локализация первой переходной зоны').fill('в правой подвздошной области');
  await page.getByLabel('Локализация второй переходной зоны').fill('в малом тазу');
  await select(page, 'Предполагаемая причина').selectOption('adhesion');
  await select(page, 'Оценка ишемии').selectOption('suspected');
  await select(page, 'Пневматоз кишечника').selectOption('yes');
  await select(page, 'Свободный газ').selectOption('yes');
  await page.getByLabel('Локализация свободного газа').fill('под правым куполом диафрагмы');
  await select(page, 'Свободная жидкость').selectOption('yes');
  await page.getByLabel('Локализация и количество свободной жидкости').fill('небольшое количество в малом тазу');
  for (const name of ['Непроходимость по типу замкнутой петли', 'С- или U-образная расширенная петля',
    'Завихрение брыжеечных сосудов', 'Отёк брыжейки', 'Газ в портомезентериальных венах']) {
    await page.getByRole('checkbox', { name, exact: true }).check();
  }

  const findings = [
    'Расширение петель подвздошной кишки до 32,5 мм.',
    'Определяются две переходные зоны (первая — в правой подвздошной области, вторая — в малом тазу).',
    'Предполагаемая причина — спаечный процесс.',
    'КТ-признаки непроходимости по типу замкнутой петли.',
    'С- или U-образная конфигурация расширенной петли кишечника.',
    'Завихрение брыжеечных сосудов.',
    'Отёк брыжейки.',
    'Газ в портомезентериальных венах.',
    'Пневматоз кишечника.',
    'Свободный газ (под правым куполом диафрагмы).',
    'Свободная жидкость (небольшое количество в малом тазу).',
    nativeSuspicion
  ];
  await confirmFindings(page).check();
  await copyActions(page).evaluate(actions => actions.scrollIntoView({ block: 'center' }));
  await expect(reportAtConclusion(page)).toBeInViewport({ ratio: 1 });
  await expect(impression(page)).toBeInViewport({ ratio: 1 });
  const scrollPosition = await page.evaluate(() => window.scrollY);
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toBe(['МСКТ признаки механической кишечной непроходимости.', ...findings].join('\n'));
  const protocol = ['Исследование выполнено без внутривенного контрастирования.', ...findings].join('\n');
  await reportAtConclusion(page).click();
  await expect.poll(() => clipboard(page)).toBe(protocol);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollPosition);
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await report(page).click();
  await expect.poll(() => clipboard(page)).toBe(protocol);

  await select(page, 'Переходная зона').selectOption('one');
  await expect(page.getByLabel('Локализация второй переходной зоны')).toBeHidden();
  await select(page, 'Свободный газ').selectOption('no');
  await expect(page.getByLabel('Локализация свободного газа')).toBeHidden();
  await report(page).click();
  await expect.poll(() => clipboard(page)).toContain('Свободного газа не выявлено.');
  expect(await clipboard(page)).not.toMatch(/вторая|под правым куполом диафрагмы|\[__\]|×/);
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toMatch(/^МСКТ признаки механической/);
  expect(await clipboard(page)).not.toContain('Свободного газа не выявлено.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('спорные сочетания требуют подтверждения перед копированием и сохраняются при смене методики', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(obstructionUrl);
  const method = select(page, 'Методика');
  const diagnosis = select(page, 'Оценка непроходимости');
  const transition = select(page, 'Переходная зона');
  const enhancement = select(page, 'Контрастное усиление стенки кишки');
  const ischemia = select(page, 'Оценка ишемии');
  const review = page.getByRole('group', { name: 'Проверка сочетаний перед копированием' });
  const confirmation = confirmFindings(page);
  const unchanged = 'Текст в буфере обмена';
  const expectBlocked = async button => {
    await page.evaluate(text => navigator.clipboard.writeText(text), unchanged);
    await button.click();
    await expect(confirmation).toBeFocused();
    await expect(page.locator('#toast')).toContainText('Подтверждение выбранных сочетаний');
    await expect.poll(() => clipboard(page)).toBe(unchanged);
  };

  await expect(review).toBeHidden();
  await method.selectOption('contrast');
  await enhancement.selectOption('normal');
  await ischemia.selectOption('suspected');
  await expect(review).toContainText('какие другие признаки обосновывают подозрение на ишемию');
  await expectBlocked(report(page));
  await expectBlocked(reportAtConclusion(page));
  await expectBlocked(impression(page));
  await confirmation.check();
  await report(page).click();
  await expect.poll(() => clipboard(page)).toContain('Контрастное усиление стенки кишки сохранено.');
  expect(await clipboard(page)).toContain('КТ-картина подозрительна на ишемию кишечника.');
  expect(await clipboard(page)).not.toContain('Проверьте');

  await ischemia.selectOption('limited');
  await expect(confirmation).not.toBeChecked();
  await expect(review).toContainText('основания для ограничения оценки ишемии');
  await expectBlocked(impression(page));
  await ischemia.selectOption('');
  await expect(review).toBeHidden();

  await diagnosis.selectOption('yes');
  await transition.selectOption('none');
  await expect(review).toContainText('переходная зона не определяется');
  await expectBlocked(reportAtConclusion(page));
  await diagnosis.selectOption('suspected');
  await expect(review).toBeHidden();
  await reportAtConclusion(page).click();
  await expect.poll(() => clipboard(page)).toContain('Переходная зона не определяется.');

  await ischemia.selectOption('suspected');
  await confirmation.check();
  await method.selectOption('native');
  await expect(confirmation).not.toBeChecked();
  await expect(enhancement).toBeHidden();
  await expect(ischemia).toHaveValue('suspected');
  await expect(review).toContainText('подозрение на ишемию при нативной КТ');
  await expectBlocked(impression(page));
  await confirmation.check();
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toBe('МСКТ картина подозрительна на механическую кишечную непроходимость.\n' + nativeSuspicion);
  expect(await clipboard(page)).not.toContain(nativeLimit);
  await report(page).click();
  await expect.poll(() => clipboard(page)).toContain(nativeSuspicion);
  expect(await clipboard(page)).not.toContain('Контрастное усиление стенки кишки сохранено.');
  expect(await clipboard(page)).not.toContain(nativeLimit);

  await method.selectOption('contrast');
  await expect(enhancement).toHaveValue('normal');
  await expect(ischemia).toHaveValue('suspected');
  await expect(confirmation).not.toBeChecked();
  await enhancement.selectOption('reduced');
  await expect(review).toBeHidden();
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toContain('Снижено контрастное усиление стенки кишки.');
  expect(await clipboard(page)).toContain('КТ-картина подозрительна на ишемию кишечника.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('прямая ссылка, оценка усиления по методике, подсказка и сброс', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(obstructionUrl);
  await expect(page.getByRole('tab', { name: tabName, selected: true })).toBeVisible();
  const method = select(page, 'Методика');
  const enhancement = select(page, 'Контрастное усиление стенки кишки');
  const conclusion = page.getByRole('region', { name: 'Заключение' });
  await expect(conclusion).toContainText(nativeLimit);
  await expect(enhancement).toBeHidden();
  await method.selectOption('contrast');
  await enhancement.selectOption('reduced');
  await select(page, 'Расширенный отдел кишечника').selectOption('sigmoid');
  await select(page, 'Предполагаемая причина').selectOption('other');
  await page.getByLabel('Уточнение причины').fill('перегиб в зоне анастомоза');
  const contrastFindings = 'Расширение сигмовидной кишки.\nПредполагаемая причина — перегиб в зоне анастомоза.\nСнижено контрастное усиление стенки кишки.';
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toBe('МСКТ картина: ' + contrastFindings);
  await report(page).click();
  await expect.poll(() => clipboard(page)).toBe('Исследование выполнено с внутривенным контрастированием.\n' + contrastFindings);

  await method.selectOption('native');
  await expect(enhancement).toBeHidden();
  await impression(page).click();
  await expect.poll(() => clipboard(page)).toContain(nativeLimit);
  expect(await clipboard(page)).not.toContain('Снижено контрастное усиление');
  expect(await clipboard(page)).not.toContain('КТ-признаки механической');
  await method.selectOption('contrast');
  await expect(enhancement).toHaveValue('reduced');

  const hints = page.locator('details.study-hints');
  const source = hints.getByRole('link', { name: 'Рекомендации WSES по острой мезентериальной ишемии' });
  await expect(source).toBeHidden();
  await hints.getByText('Подсказки', { exact: true }).click();
  await expect(source).toBeVisible();
  await expect(source).toHaveAttribute('href', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9580452/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(method).toHaveValue('native');
  await expect(select(page, 'Расширенный отдел кишечника')).toHaveValue('');
  await expect(enhancement).toBeHidden();
  await expect(source).toBeHidden();
  await expect(page).toHaveURL(obstructionUrl);

  await page.goto('/');
  await page.getByRole('searchbox').fill(tabName);
  await expect(page.getByRole('tab', { name: tabName, selected: true })).toBeVisible();
});
