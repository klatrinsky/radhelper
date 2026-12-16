const { test, expect } = require('@playwright/test');

const normal = '/?protocol=xr-shoulder';
const arthrosis = '/?protocol=xr-shoulder-oa';
const select = (page, name) => page.getByRole('combobox', { name, exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const toggle = (page, name) => page.locator(`[data-update-target="toggle:${name}"]`);
const clipboard = page => page.evaluate(() => navigator.clipboard.readText());

async function open(page, url, variant) {
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Рентгенография плечевого сустава', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: variant, selected: true })).toBeVisible();
}

async function copy(page, section) {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
  await expect.poll(() => clipboard(page)).not.toBe('');
  return clipboard(page);
}

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('Норма открывается по исходной ссылке и синхронизирует сторону', async ({ page }) => {
  await open(page, normal, 'Норма');
  const side = toggle(page, 'сторона');
  const projections = toggle(page, 'проекции');
  const copyProtocol = button(page, 'Скопировать протокол');
  await expect(side).toHaveAccessibleName('Выбрать: сторона');
  await expect(projections).toHaveAccessibleName('Выбрать: проекции');
  await expect(select(page, 'сторона')).toHaveCount(0);
  await expect(select(page, 'проекции')).toHaveCount(0);
  await expect(page.locator('.tpl').getByText(/^(Норма по шаблону|Вручную|Новое)$/)).toHaveCount(0);
  await expect(select(page, 'оценка акс')).toBeHidden();
  await page.evaluate(() => navigator.clipboard.writeText('исходный буфер'));
  await copyProtocol.click();
  await copyProtocol.click();
  await expect(page.locator('#toast')).toContainText('сторона');
  expect(await clipboard(page)).toBe('исходный буфер');

  await side.press('Enter');
  await side.press('Space');
  await expect(side).toHaveAccessibleName('левого');
  await expect(side).not.toHaveClass(/\bmiss\b/);
  await copyProtocol.click();
  await expect(page.locator('#toast')).toContainText('проекции');
  expect(await clipboard(page)).toBe('исходный буфер');

  for (const projection of [
    'в прямой проекции',
    'в прямой и боковой проекциях',
    'в прямой и аксиальной проекциях',
  ]) {
    await projections.click();
    await expect(projections).toHaveAccessibleName(projection);
  }
  await page.locator('summary[data-update-target="details:Дополнить описание АКС"]').click();
  await select(page, 'оценка акс').selectOption('Норма');
  const description = await copy(page, 'протокол');
  expect(description).toBe([
    'Рентгенограммы левого плечевого сустава выполнены в прямой и аксиальной проекциях.',
    'Суставные поверхности конгруэнтны. Суставная щель не сужена. Контуры суставных поверхностей ровные, чёткие. Краевых костных разрастаний и субхондрального склероза не выявлено. Рентгенологических признаков перелома и костной деструкции не выявлено.',
    'Суставные поверхности АКС конгруэнтны, суставная щель не сужена, краевых костных разрастаний не выявлено.',
  ].join('\n'));
  expect(await copy(page, 'заключение')).toBe('Рентгенологических признаков патологических изменений левого плечевого сустава не выявлено.');
  await expect(page.getByLabel('Текст заключения')).toBeHidden();

  await page.getByRole('tab', { name: 'Артроз' }).click();
  await expect(page).toHaveURL(arthrosis);
  await page.getByRole('tab', { name: 'Норма' }).click();
  await expect(page).toHaveURL(normal);
  await expect(side).toHaveAccessibleName('левого');
  await button(page, 'Сбросить').click();
  await expect(page).toHaveURL(normal);
  await expect(side).toHaveAccessibleName('Выбрать: сторона');
  await expect(projections).toHaveAccessibleName('Выбрать: проекции');
  await button(page, 'Скопировать заключение').click();
  await expect(page.locator('#toast')).toContainText('сторона');
});

test('Норма позволяет описать ограничение и заменяет вывод при патологической находке', async ({ page }) => {
  await open(page, normal, 'Норма');
  await toggle(page, 'сторона').click();
  await toggle(page, 'проекции').click();
  await page.locator('summary[data-update-target="details:Дополнить описание АКС"]').click();
  const ac = select(page, 'оценка акс');
  await ac.selectOption('Оценка ограничена');
  const limitation = page.getByRole('button', { name: 'Оценка акромиально-ключичного сочленения ограничена.', exact: true });
  await limitation.click();
  await page.locator('.ln input:visible').fill('представлена одна проекция');
  expect(await copy(page, 'протокол')).toContain('Оценка акромиально-ключичного сочленения ограничена (представлена одна проекция).');

  await ac.selectOption('Патологические изменения');
  await page.getByLabel('Описание изменений АКС').fill('Суставная щель АКС сужена.');
  const conclusion = page.getByLabel('Текст заключения');
  await expect(conclusion).toBeVisible();
  await expect(page.getByText(/^Рентгенологических признаков патологических изменений/)).toBeHidden();
  await conclusion.fill('Рентгенологические признаки артроза правого АКС.\nРекомендовано сопоставление с клиническими данными.');
  expect(await copy(page, 'заключение')).toBe(await conclusion.inputValue());
  expect(await copy(page, 'протокол')).toContain('Суставная щель АКС сужена.');

  await ac.selectOption('Не описывать');
  await expect(conclusion).toBeHidden();
  const findings = page.getByLabel('Дополнительные находки');
  await findings.fill('В мягких тканях определяется обызвествление 3 × 5 мм.');
  await expect(conclusion).toBeVisible();
  expect(await copy(page, 'протокол')).toContain('обызвествление 3 x 5 мм.');
  await findings.clear();
  await expect(conclusion).toBeHidden();

  await page.getByRole('button', { name: /^Суставные поверхности конгруэнтны\. Суставная щель/ }).click();
  await page.getByLabel('Описание плечевого сустава').fill('Конгруэнтность суставных поверхностей нарушена.');
  const description = await copy(page, 'протокол');
  expect(description).toContain('Конгруэнтность суставных поверхностей нарушена.');
  expect(description).not.toContain('Суставные поверхности конгруэнтны.');
  await expect(conclusion).toBeVisible();
  await button(page, 'Вернуть нормальное описание плеча').click();
  await expect(conclusion).toBeHidden();
  expect(await copy(page, 'протокол')).toContain('Суставные поверхности конгруэнтны.');
});

test('Степени 0–4 по Buscayret синхронизируют описание и заключение', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
  await open(page, arthrosis, 'Артроз');
  const grade = toggle(page, 'степень артроза');
  await expect(grade).toHaveClass(/update-highlight/);
  await expect(grade).toHaveAccessibleDescription('Обновлено');
  await expect(grade.locator('.update-badge')).toBeHidden();
  await expect(page.locator('.tpl').getByText(/^(Норма по шаблону|Вручную|Новое)$/)).toHaveCount(0);
  await expect(page.locator('.study-hints')).toHaveJSProperty('open', false);
  await page.getByText('Подсказки', { exact: true }).click();
  await expect(page.getByText('Артроз плечевого сустава по Buscayret', { exact: true })).toBeVisible();

  const side = toggle(page, 'сторона');
  await side.click();
  await side.click();
  const projections = toggle(page, 'проекции');
  for (const projection of [
    'в прямой проекции', 'в прямой и боковой проекциях', 'в прямой и аксиальной проекциях',
    'в прямой и косой проекциях', 'в прямой, боковой и аксиальной проекциях',
    'в косой проекции', 'в аксиальной проекции', 'в мультипозиционных проекциях',
  ]) {
    await projections.click();
    await expect(projections).toHaveAccessibleName(projection);
  }
  const findings = [
    'Краевых остеофитов и субхондрального склероза не выявлено.',
    'Максимальный размер менее 3 мм.',
    'Максимальный размер 3–7 мм. Контуры суставных поверхностей слегка неровные.',
    'Максимальный размер более 7 мм. Суставная щель плечевого сустава сужена. Определяется субхондральный склероз суставных поверхностей.',
    'Суставная щель плечевого сустава полностью облитерирована.',
  ];
  for (const [degree, finding] of findings.entries()) {
    if (degree) await grade.press('Enter');
    await expect(grade).toContainText(finding, { useInnerText: true });
    const report = await copy(page, 'протокол');
    expect(report).toContain('Рентгенограммы левого плечевого сустава выполнены в мультипозиционных проекциях.');
    expect(report).toContain(finding);
    for (const other of findings.filter(text => text !== finding)) expect(report).not.toContain(other);
    const conclusion = await copy(page, 'заключение');
    expect(conclusion).toBe(degree
      ? `Рентгенологические признаки остеоартроза левого плечевого сустава ${degree}-й степени по Buscayret.`
      : 'Рентгенологических признаков остеоартроза левого плечевого сустава не выявлено.');
  }
  await button(page, '+ остеофиты при облитерации щели').click();
  await button(page, 'Краевые остеофиты определяются.').click();
  expect(await copy(page, 'протокол')).toContain('Краевых остеофитов не выявлено.');
  expect(await copy(page, 'заключение')).toContain('4-й степени');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await grade.press('Enter');
  expect(await copy(page, 'протокол')).not.toContain('облитерирована');
  await expect(grade).toHaveAccessibleName(/^Суставная щель плечевого сустава не сужена/);
  await button(page, 'Сбросить').click();
  await expect(page).toHaveURL(arthrosis);
  await expect(side).toHaveAccessibleName('Выбрать: сторона');
  await expect(projections).toHaveAccessibleName('Выбрать: проекции');
  await expect(grade).toHaveAccessibleName(/^Суставная щель плечевого сустава не сужена/);
});

test('Артроз открывается напрямую и выводит только выбранные локализации', async ({ page }) => {
  await open(page, arthrosis, 'Артроз');
  await toggle(page, 'сторона').click();
  await toggle(page, 'сторона').click();
  await toggle(page, 'проекции').click();
  const site = select(page, 'область оценки');
  const grade = toggle(page, 'степень артроза');
  const acSpace = select(page, 'суставная щель акс');
  await expect(site).toHaveValue('Плечевой сустав');
  await expect(acSpace).toBeHidden();
  await grade.press('Enter');
  await grade.press('Enter');
  await grade.press('Enter');
  await button(page, 'По нижнему краю головки плечевой кости').click();
  await page.getByRole('button', { name: '+ субхондральные кисты', exact: true }).click();
  await page.getByRole('button', { name: '+ деформация суставных поверхностей', exact: true }).click();
  await page.locator('.ln input:visible').fill('с уплощением');
  await page.getByRole('button', { name: 'Суставные поверхности конгруэнтны.', exact: true }).click();
  await expect(select(page, 'направление смещения')).toBeVisible();
  const description = await copy(page, 'протокол');
  expect(description).toContain('Суставная щель плечевого сустава сужена.');
  expect(description).toContain('По нижнему краю суставной впадины лопатки определяются краевые остеофиты. Максимальный размер более 7 мм.');
  expect(description).toContain('Субхондральные кисты в головке плечевой кости.');
  expect(description).toContain('Деформация головки плечевой кости с уплощением.');
  expect(description).toContain('Головка плечевой кости смещена кзади относительно суставной впадины лопатки.');
  expect(description).not.toContain('акромиально-ключичного сочленения');
  const shoulderConclusion = 'Рентгенологические признаки остеоартроза левого плечевого сустава 3-й степени по Buscayret.';
  const acConclusion = 'Рентгенологические признаки остеоартроза левого акромиально-ключичного сочленения.';
  expect(await copy(page, 'заключение')).toBe(shoulderConclusion);

  await site.selectOption('АКС');
  await expect(grade).toBeHidden();
  await acSpace.selectOption('умеренно сужена');
  const acDescription = await copy(page, 'протокол');
  expect(acDescription).toContain('Суставная щель акромиально-ключичного сочленения умеренно сужена.');
  expect(acDescription).not.toMatch(/щель плечевого сустава|с уплощением|более 7 мм/);
  expect(await copy(page, 'заключение')).toBe(acConclusion);

  await site.selectOption('Плечевой сустав и АКС');
  await expect(grade).toHaveAccessibleName(/Максимальный размер более 7 мм/);
  await expect(acSpace).toHaveValue('умеренно сужена');
  expect(await copy(page, 'заключение')).toBe([shoulderConclusion, acConclusion].join('\n'));
  await grade.press('Enter');
  await grade.press('Enter');
  expect(await copy(page, 'заключение')).toBe([
    'Рентгенологических признаков остеоартроза левого плечевого сустава не выявлено.',
    acConclusion,
  ].join('\n'));
  await button(page, 'Редактировать заключение').click();
  await page.getByLabel('Текст заключения').fill('Дегенеративные изменения левого плечевого сустава и АКС.');
  expect(await copy(page, 'заключение')).toBe('Дегенеративные изменения левого плечевого сустава и АКС.');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('выбор АКС без дегенеративных признаков не формирует заключение об артрозе', async ({ page }) => {
  await open(page, arthrosis, 'Артроз');
  await toggle(page, 'сторона').click();
  await toggle(page, 'проекции').click();
  const site = select(page, 'область оценки');
  const acSpace = select(page, 'суставная щель акс');
  const conclusion = page.getByRole('region', { name: 'Заключение' });
  const acArthrosis = 'Рентгенологические признаки остеоартроза правого акромиально-ключичного сочленения.';
  const shoulderArthrosis = 'Рентгенологические признаки остеоартроза правого плечевого сустава 1-й степени по Buscayret.';

  await site.selectOption('АКС');
  await expect(acSpace).toHaveValue('не оценена');
  await expect(conclusion).not.toContainText(acArthrosis, { useInnerText: true });
  await acSpace.selectOption('не сужена');
  await expect(conclusion).not.toContainText(acArthrosis, { useInnerText: true });
  expect(await copy(page, 'протокол')).toContain('Суставная щель акромиально-ключичного сочленения не сужена.');

  for (const narrowing of ['сужена', 'умеренно сужена', 'резко сужена']) {
    await acSpace.selectOption(narrowing);
    expect(await copy(page, 'протокол')).toContain('Суставная щель акромиально-ключичного сочленения ' + narrowing + '.');
    expect(await copy(page, 'заключение')).toBe(acArthrosis);
  }
  await acSpace.selectOption('не сужена');

  await site.selectOption('Плечевой сустав и АКС');
  await toggle(page, 'степень артроза').click();
  expect(await copy(page, 'заключение')).toBe(shoulderArthrosis);
  const osteophytes = toggle(page, 'краевые костные разрастания АКС');
  await osteophytes.press('Enter');
  expect(await copy(page, 'заключение')).toBe([shoulderArthrosis, acArthrosis].join('\n'));
  await osteophytes.press('Enter');
  await osteophytes.press('Enter');
  expect(await copy(page, 'заключение')).toBe(shoulderArthrosis);

  const sclerosis = toggle(page, 'субхондральный склероз АКС');
  await sclerosis.press('Enter');
  expect(await copy(page, 'заключение')).toBe([shoulderArthrosis, acArthrosis].join('\n'));
  await sclerosis.press('Enter');
  await sclerosis.press('Enter');
  const cysts = toggle(page, 'субхондральные кисты АКС');
  await cysts.press('Enter');
  await page.locator('.ln input:visible').fill('до 3 мм');
  expect(await copy(page, 'заключение')).toBe([shoulderArthrosis, acArthrosis].join('\n'));
  await cysts.press('Enter');
  expect(await copy(page, 'заключение')).toBe(shoulderArthrosis);

  await site.selectOption('АКС');
  await expect(conclusion).not.toContainText(shoulderArthrosis, { useInnerText: true });
  await expect(conclusion).not.toContainText(acArthrosis, { useInnerText: true });
  await button(page, 'Редактировать заключение').click();
  await page.getByLabel('Текст заключения').fill('Суставная щель АКС сохранена.');
  expect(await copy(page, 'заключение')).toBe('Суставная щель АКС сохранена.');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});
