const { test, expect } = require('@playwright/test');

const normal = '/?protocol=xr-shoulder';
const arthrosis = '/?protocol=xr-shoulder-oa';
const select = (page, name) => page.getByRole('combobox', { name, exact: true });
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
  const side = select(page, 'сторона').first();
  const projections = select(page, 'проекции');
  const copyProtocol = page.getByRole('button', { name: 'Скопировать протокол', exact: true });
  await expect(side).toHaveValue('');
  await expect(projections).toHaveValue('');
  await expect(select(page, 'оценка акс')).toHaveValue('Не описывать');
  await page.evaluate(() => navigator.clipboard.writeText('исходный буфер'));
  await copyProtocol.click();
  await copyProtocol.click();
  await expect(page.locator('#toast')).toContainText('сторона');
  expect(await clipboard(page)).toBe('исходный буфер');

  await side.selectOption('левого');
  await projections.selectOption('в прямой и аксиальной проекциях');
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
  await expect(side).toHaveValue('левого');
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page).toHaveURL(normal);
  await expect(side).toHaveValue('');
  await expect(projections).toHaveValue('');
});

test('Норма позволяет описать ограничение и заменяет вывод при патологической находке', async ({ page }) => {
  await open(page, normal, 'Норма');
  await select(page, 'сторона').first().selectOption('правого');
  await select(page, 'проекции').selectOption('в прямой проекции');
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

  await select(page, 'оценка плечевого сустава').selectOption('Вручную');
  await page.getByLabel('Описание плечевого сустава').fill('Конгруэнтность суставных поверхностей нарушена.');
  const description = await copy(page, 'протокол');
  expect(description).toContain('Конгруэнтность суставных поверхностей нарушена.');
  expect(description).not.toContain('Суставные поверхности конгруэнтны.');
  await expect(conclusion).toBeVisible();
});

test('Артроз открывается напрямую и выводит только выбранные локализации', async ({ page }) => {
  await open(page, arthrosis, 'Артроз');
  await select(page, 'сторона').first().selectOption('левого');
  await select(page, 'проекции').selectOption('в прямой, боковой и аксиальной проекциях');
  const site = select(page, 'локализация артроза');
  const shoulderSpace = select(page, 'суставная щель плечевого сустава');
  const acSpace = select(page, 'суставная щель акс');
  await expect(site).toHaveValue('Плечевой сустав');
  await expect(acSpace).toBeHidden();
  await shoulderSpace.selectOption('резко сужена');
  await page.getByRole('button', { name: '+ субхондральные кисты', exact: true }).click();
  await page.getByRole('button', { name: '+ деформация суставных поверхностей', exact: true }).click();
  await page.locator('.ln input:visible').fill('с уплощением');
  await page.getByRole('button', { name: 'Суставные поверхности конгруэнтны.', exact: true }).click();
  await expect(select(page, 'направление смещения')).toBeVisible();
  const description = await copy(page, 'протокол');
  expect(description).toContain('Суставная щель плечевого сустава резко сужена.');
  expect(description).toContain('Субхондральные кисты в головке плечевой кости.');
  expect(description).toContain('Деформация головки плечевой кости с уплощением.');
  expect(description).toContain('Головка плечевой кости смещена кзади относительно суставной впадины лопатки.');
  expect(description).not.toContain('акромиально-ключичного сочленения');
  expect(await copy(page, 'заключение')).toBe('Рентгенологические признаки остеоартроза левого плечевого сустава.');

  await site.selectOption('АКС');
  await expect(shoulderSpace).toBeHidden();
  await acSpace.selectOption('умеренно сужена');
  const acDescription = await copy(page, 'протокол');
  expect(acDescription).toContain('Суставная щель акромиально-ключичного сочленения умеренно сужена.');
  expect(acDescription).not.toMatch(/щель плечевого сустава|с уплощением/);
  expect(await copy(page, 'заключение')).toBe('Рентгенологические признаки остеоартроза левого акромиально-ключичного сочленения.');

  await site.selectOption('Плечевой сустав и АКС');
  await expect(shoulderSpace).toHaveValue('резко сужена');
  await expect(acSpace).toHaveValue('умеренно сужена');
  expect(await copy(page, 'заключение')).toBe('Рентгенологические признаки остеоартроза левого плечевого сустава и левого акромиально-ключичного сочленения.');
  await select(page, 'режим заключения').selectOption('Вручную');
  await page.getByLabel('Текст заключения').fill('Дегенеративные изменения левого плечевого сустава и АКС.');
  expect(await copy(page, 'заключение')).toBe('Дегенеративные изменения левого плечевого сустава и АКС.');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});
