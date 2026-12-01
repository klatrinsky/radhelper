const { test, expect } = require('@playwright/test');

const protocol = '/?protocol=xr-shoulder';

async function readClipboard(page) {
  return page.evaluate(() => navigator.clipboard.readText());
}

async function copy(page, name) {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name, exact: true }).click();
  await expect.poll(() => readClipboard(page)).not.toBe('');
  return readClipboard(page);
}

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(protocol);
  await expect(page.getByRole('heading', { name: 'Рентгенография плечевого сустава' })).toBeVisible();
});

async function selectNormal(page) {
  for (const label of [
    'Суставные взаимоотношения', 'Дегенеративные изменения плечевого сустава', 'Свежие переломы',
    'Взаимоотношения в АКС', 'Суставная щель АКС', 'Дегенеративные изменения АКС'
  ]) {
    await page.getByRole('combobox', { name: label, exact: true }).selectOption('normal');
  }
}

test('Прямая ссылка, обязательная оценка, описание нормы и сброс', async ({ page }) => {
  const button = page.getByRole('button', { name: 'Скопировать протокол', exact: true });
  const result = page.getByRole('region', { name: 'Заключение' });
  await expect(result).not.toContainText('не выявлено');
  await expect(page.getByRole('combobox', { name: 'Сторона', exact: true })).toHaveValue('');
  await expect(page.getByRole('group', { name: 'Выполненные проекции' }).locator('label')).toHaveText([
    'Прямая', 'Косая', 'Мультипозиционные проекции'
  ]);
  await page.evaluate(() => navigator.clipboard.writeText('исходный буфер'));
  await button.click();
  await button.click();
  await expect(page.locator('#toast')).toContainText('Сторона');
  expect(await readClipboard(page)).toBe('исходный буфер');

  await page.getByRole('combobox', { name: 'Сторона', exact: true }).selectOption('right');
  await page.getByLabel('Прямая', { exact: true }).check();
  await page.getByLabel('Косая', { exact: true }).check();
  await selectNormal(page);
  expect(await copy(page, 'Скопировать протокол')).toBe([
    'Рентгенография правого плечевого сустава выполнена в прямой проекции и в косой проекции.',
    'Суставные поверхности головки плечевой кости и суставной впадины лопатки конгруэнтны.',
    'Суставная щель плечевого сустава не сужена.',
    'Краевых костных разрастаний, субхондрального склероза и кистовидной перестройки не выявлено.',
    'На представленных снимках признаков свежих переломов в пределах исследуемой области не выявлено.',
    'Суставные поверхности акромиально-ключичного сочленения конгруэнтны.',
    'Суставная щель акромиально-ключичного сочленения не изменена.',
    'Рентгенологических признаков остеоартроза акромиально-ключичного сочленения не выявлено.'
  ].join('\n'));
  expect(await copy(page, 'Скопировать заключение')).toBe(
    'На представленных рентгенограммах патологических изменений правого плечевого сустава и правого акромиально-ключичного сочленения не выявлено.'
  );
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(protocol.replace('?', '\\?') + '$'));
  await expect(page.getByRole('combobox', { name: 'Сторона', exact: true })).toHaveValue('');
});

test('Сочетание вывиха, нескольких переломов и изменений АКС', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Сторона', exact: true }).selectOption('left');
  await page.getByLabel('Мультипозиционные проекции', { exact: true }).check();
  await selectNormal(page);
  const alignment = page.getByRole('combobox', { name: 'Суставные взаимоотношения', exact: true });
  await alignment.selectOption('dislocation');
  await page.getByRole('group', { name: 'Плечевой сустав', exact: true }).getByRole('combobox', { name: 'Направление смещения', exact: true }).selectOption('posterior');
  await page.getByRole('combobox', { name: 'Дегенеративные изменения плечевого сустава', exact: true }).selectOption('signs');
  await page.getByRole('combobox', { name: 'Краевые костные разрастания', exact: true }).selectOption('head');
  await page.getByLabel('Включить остеоартроз плечевого сустава в заключение').check();
  await expect(page.getByLabel('Суставная щель плечевого сустава')).toBeHidden();

  await page.getByRole('combobox', { name: 'Свежие переломы', exact: true }).selectOption('findings');
  const first = page.getByRole('group', { name: 'Перелом 1' });
  await first.getByRole('combobox', { name: 'Локализация перелома', exact: true }).selectOption('greater');
  await first.getByRole('combobox', { name: 'Смещение отломков', exact: true }).selectOption('present');
  await first.getByLabel('Величина смещения, мм').fill('4,5');
  await page.getByRole('button', { name: 'Добавить перелом' }).click();
  const second = page.getByRole('group', { name: 'Перелом 2' });
  await second.getByRole('combobox', { name: 'Характер находки', exact: true }).selectOption('suspected');
  await second.getByRole('combobox', { name: 'Локализация перелома', exact: true }).selectOption('glenoid');
  await expect(second.getByLabel('Смещение отломков', { exact: true })).toBeHidden();

  const ac = page.getByRole('group', { name: 'Акромиально-ключичное сочленение' });
  await ac.getByRole('combobox', { name: 'Взаимоотношения в АКС', exact: true }).selectOption('subluxation');
  await ac.getByRole('combobox', { name: 'Направление смещения', exact: true }).selectOption('superior');
  await ac.getByRole('combobox', { name: 'Суставная щель АКС', exact: true }).selectOption('widened');
  await ac.getByLabel('Клювовидно-ключичное расстояние на исследуемой стороне, мм').fill('12');
  await ac.getByLabel('Клювовидно-ключичное расстояние на противоположной стороне, мм').fill('8');
  await ac.getByRole('combobox', { name: 'Дегенеративные изменения АКС', exact: true }).selectOption('signs');
  await ac.getByLabel('Краевые костные разрастания АКС').check();
  await ac.getByLabel('Включить остеоартроз АКС в заключение').check();
  await page.getByLabel('Дополнение к протоколу').fill('Размеры 3 × 5 мм.');

  const description = await copy(page, 'Скопировать протокол');
  expect(description).toContain('левого плечевого сустава выполнена в мультипозиционных проекциях');
  expect(description).toContain('Со смещением отломков (4,5 мм).');
  expect(description).toContain('Клювовидно-ключичное расстояние слева — 12 мм.\nНа противоположной стороне — 8 мм.');
  expect(description).toContain('Размеры 3 x 5 мм.');
  expect(description).not.toMatch(/Суставная щель плечевого|свежих переломов|×|ЗАКЛЮЧЕНИЕ/);
  expect(await copy(page, 'Скопировать заключение')).toBe([
    'Задний вывих головки левой плечевой кости.',
    'Перелом большого бугорка левой плечевой кости со смещением отломков.',
    'Рентгенологическое подозрение на перелом суставной впадины левой лопатки.',
    'Подвывих акромиального конца левой ключицы.',
    'Рентгенологические признаки остеоартроза левого плечевого сустава.',
    'Рентгенологические признаки остеоартроза левого акромиально-ключичного сочленения.'
  ].join('\n'));
  await second.getByRole('button', { name: 'Удалить перелом' }).click();
  await expect(page.getByRole('region', { name: 'Заключение' })).not.toContainText('подозрение на перелом');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('Ограниченная оценка и ручное заключение', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Сторона', exact: true }).selectOption('right');
  await page.getByLabel('Прямая', { exact: true }).check();
  await selectNormal(page);
  await page.getByRole('combobox', { name: 'Суставные взаимоотношения', exact: true }).selectOption('limited');
  await page.getByLabel('Причина ограничения оценки суставных взаимоотношений').fill('представлена одна проекция');
  await page.getByLabel('Включить ограничения оценки в заключение').check();
  const limit = 'Оценка суставных взаимоотношений плечевого сустава ограничена (представлена одна проекция).';
  expect(await copy(page, 'Скопировать заключение')).toBe(limit);
  expect(await copy(page, 'Скопировать протокол')).toContain(limit);

  await page.getByLabel('Включить ограничения оценки в заключение').uncheck();
  await page.getByRole('combobox', { name: 'Дегенеративные изменения плечевого сустава', exact: true }).selectOption('signs');
  await page.getByLabel('Субхондральный склероз', { exact: true }).check();
  await page.getByLabel('Дополнение к заключению').fill('Субхондральный склероз суставных поверхностей.');
  expect(await copy(page, 'Скопировать заключение')).toBe('Субхондральный склероз суставных поверхностей.');
});
