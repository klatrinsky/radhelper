const { test, expect } = require('@playwright/test');

const route = '/?protocol=ct-active-bleeding';

const clipboard = page => page.evaluate(() => navigator.clipboard.readText());

test('многофазная КТ описывает гематомы и сосудистые осложнения, копирует и сбрасывает данные', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(route);
  const study = page.locator('#study');
  const conclusion = study.getByRole('region', { name: 'Заключение' });
  const control = key => study.locator('[name="' + key + '"]');
  const add = study.getByRole('button', { name: '+ Гематома' });

  await expect(study.getByRole('heading', { name: /Многофазная КТ/ })).toBeVisible();
  await expect(conclusion).toContainText('Выберите результат оценки');
  await expect(study.getByText('Отсутствие экстравазации', { exact: false })).toBeHidden();
  await study.getByText('Подсказки', { exact: true }).click();
  await expect(study.getByRole('link', { name: /Tonolini/ })).toHaveAttribute('href', 'https://doi.org/10.1007/s13244-018-0613-6');

  await control('context').selectOption('access');
  await control('intervention').fill('После катетеризации правой общей бедренной артерии');
  for (const name of ['native', 'arterial', 'venous', 'delayed']) await control(name).check();
  await add.click();
  const first = study.getByRole('group', { name: 'Гематома', exact: true }).first();
  await first.getByRole('combobox', { name: 'Локализация', exact: true }).selectOption('retroperitoneal');
  await first.getByLabel('Уточнение локализации').fill('справа');
  await first.getByLabel('Переднезадний размер, мм').fill('50,0');
  await first.getByLabel('Поперечный размер, мм').fill('40');
  await first.getByLabel('Краниокаудальный размер, мм').fill('30');
  await first.getByLabel('Плотность, HU').fill('45–60');
  await first.getByLabel('Компрессия', { exact: true }).fill('правого мочеточника');
  await expect(first.getByRole('status')).toHaveText('ориентировочный объём 31,4 мл');

  await add.click();
  const second = study.getByRole('group', { name: 'Гематома', exact: true }).nth(1);
  await second.getByRole('combobox', { name: 'Локализация', exact: true }).selectOption('groin');
  await second.getByLabel('Уточнение локализации').fill('слева');
  await second.getByLabel('Переднезадний размер, мм').fill('8');
  await expect(second.getByRole('status')).toBeEmpty();

  await control('assessment').selectOption('positive');
  await control('focus').fill('у задней стенки правой общей бедренной артерии');
  await control('first-phase').selectOption('arterial');
  await control('first-size').fill('3 × 2');
  await control('venous-change').selectOption('larger');
  await control('venous-size').fill('7 × 4');
  await control('delayed-change').selectOption('invisible');
  await expect(control('delayed-size')).toBeHidden();
  await control('source').fill('ветвь правой общей бедренной артерии');
  await study.getByText('Псевдоаневризма', { exact: true }).click();
  await control('pseudo').selectOption('yes');
  await control('pseudo-size').fill('12 x 11');
  await control('neck').fill('2');
  await control('feeding').fill('правая общая бедренная артерия');
  await control('thrombus').selectOption('частичное');
  await study.getByText('Артериовенозная фистула', { exact: true }).click();
  await control('avf').selectOption('yes');
  await control('avf-detail').fill('между правыми общими бедренными артерией и веной');
  await study.getByText('Стенты, шунты и анастомозы', { exact: true }).click();
  await control('stent').fill('стент правой наружной подвздошной артерии проходим');
  await control('graft').fill('левый бедренно-подколенный шунт проходим');
  await control('anastomosis').fill('сужение проксимального анастомоза');
  await study.getByText('Сравнение с предыдущим исследованием', { exact: true }).click();
  await control('comparison').fill('по сравнению с КТ от 15.12.2026 забрюшинная гематома увеличилась');

  await expect(conclusion).toContainText('Признаки продолжающегося кровотечения выявлены.');
  await conclusion.getByRole('button', { name: 'Скопировать заключение' }).click();
  await expect.poll(() => clipboard(page)).toContain('Предполагаемый сосуд-источник — ветвь правой общей бедренной артерии.');
  const result = await clipboard(page);
  expect(result).toContain('Гематома в паховой области (слева).');
  expect(result).toContain('Псевдоаневризма, размеры 12 x 11 мм, ширина шейки 2 мм, питающий сосуд — правая общая бедренная артерия, частичное тромбирование.');
  expect(result).toContain('Артериовенозная фистула — между правыми общими бедренными артерией и веной.');
  expect(result).toContain('Сосудистые анастомозы — сужение проксимального анастомоза.');
  expect(result).toContain('забрюшинная гематома увеличилась.');

  await conclusion.getByRole('button', { name: 'Скопировать протокол' }).click();
  await expect.poll(() => clipboard(page)).toContain('50,0 x 40 x 30 мм, плотность 45–60 HU, ориентировочный объём 31,4 мл');
  const protocol = await clipboard(page);
  expect(protocol).toContain('Гематома в паховой области (слева), переднезадний размер 8 мм.');
  expect(protocol).toContain('В венозной фазе очаг экстравазации увеличивается, размеры очага 7 x 4 мм.');
  expect(protocol).toContain('В отсроченной фазе очаг экстравазации не прослеживается.');
  expect(protocol).toContain('Компрессия прилежащих структур — правого мочеточника.');
  expect(protocol).toContain('Стенты — стент правой наружной подвздошной артерии проходим.');
  expect(protocol).toContain('Шунты — левый бедренно-подколенный шунт проходим.');
  expect(protocol).not.toMatch(/×|Технические ограничения|Подсказки/);
  await study.getByText('Описание', { exact: true }).click();
  await expect(study.locator('[data-description]')).toHaveText(protocol);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await second.getByRole('button', { name: 'Удалить гематому' }).click();
  await expect(study.getByRole('group', { name: 'Гематома', exact: true })).toHaveCount(1);
  await expect(conclusion).not.toContainText('слева');
  await study.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Сбросить форму', exact: true }).click();
  await expect(control('assessment')).toHaveValue('');
  await expect(control('native')).not.toBeChecked();
  await expect(study.getByRole('group', { name: 'Гематома', exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(route);
});

test('выбор фаз и проверка полей защищают от противоречивого заключения', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(route);
  const study = page.locator('#study');
  const control = key => study.locator('[name="' + key + '"]');
  const conclusion = study.getByRole('region', { name: 'Заключение' });
  const copy = conclusion.getByRole('button', { name: 'Скопировать заключение' });
  const toast = page.locator('#toast');
  const previous = 'Прежний текст';
  await page.evaluate(text => navigator.clipboard.writeText(text), previous);

  await copy.click();
  await expect(toast).toHaveText('Отметьте выполненные фазы КТ.');
  expect(await clipboard(page)).toBe(previous);
  await control('native').check();
  await expect(control('assessment').locator('option[value="negative"]')).toBeDisabled();
  await expect(control('assessment').locator('option[value="positive"]')).toBeDisabled();
  await control('assessment').selectOption('limited');
  await copy.click();
  await expect.poll(() => clipboard(page)).toBe(
    'Оценка активного кровотечения ограничена техническими особенностями исследования — выполнена только нативная фаза.');

  await control('venous').check();
  await copy.click();
  await expect(toast).toHaveText('Укажите техническое ограничение оценки.');
  await control('limit').fill('выраженные артефакты от металла');
  await copy.click();
  await expect.poll(() => clipboard(page)).toContain('выраженные артефакты от металла');
  await control('assessment').selectOption('positive');
  await copy.click();
  await expect(toast).toHaveText('Укажите локализацию экстравазации.');
  await control('focus').fill('в правой подвздошно-поясничной мышце');
  await expect(control('first-phase').locator('option[value="arterial"]')).toBeDisabled();
  await copy.click();
  await expect(toast).toHaveText('Укажите фазу первого выявления экстравазации.');
  await control('first-phase').selectOption('venous');
  await copy.click();
  await expect.poll(() => clipboard(page)).toBe(
    'Признаки продолжающегося кровотечения выявлены.\nЛокализация экстравазации: в правой подвздошно-поясничной мышце.');
  await expect(control('delayed-change')).toBeHidden();

  await control('assessment').selectOption('negative');
  await copy.click();
  await expect.poll(() => clipboard(page)).toBe(
    'Признаки активной экстравазации на момент исследования в выполненных контрастных фазах не выявлены.');
  await control('venous').uncheck();
  await expect(control('assessment')).toHaveValue('');
  await expect(conclusion).not.toContainText('не выявлены');
  await control('delayed').check();
  await control('assessment').selectOption('positive');
  await expect(control('first-phase')).toHaveValue('');

  await control('assessment').selectOption('negative');
  await study.getByRole('button', { name: '+ Гематома' }).click();
  await control('location').selectOption('other');
  await copy.click();
  await expect(toast).toHaveText('Уточните локализацию гематомы.');
  await control('detail').fill('в верхней части грудной стенки');
  await control('ap').fill('-1');
  await control('transverse').fill('1');
  await control('cc').fill('1');
  await copy.click();
  await expect(toast).toHaveText('Введите положительный размер гематомы в миллиметрах.');
  await control('ap').fill('1');
  await expect(study.getByRole('status').filter({ hasText: 'ориентировочный объём' })).toHaveText('ориентировочный объём менее 0,1 мл');
  await copy.click();
  await expect.poll(() => clipboard(page)).toContain('Гематома: в верхней части грудной стенки.');
});
