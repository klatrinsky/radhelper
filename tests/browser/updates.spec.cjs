const { test, expect } = require('@playwright/test');
const updates = require('../../updates.json');

const date = new Date('2026-12-02T12:00:00Z');
const legsInEarlyDecember = {
  type: 'updated',
  date: '2026-12-03',
  note: 'На схеме и в протоколе можно отдельно оценить чревный ствол, брыжеечные и обе почечные артерии.',
  elements: {
    'toggle:ТПС П': '2026-12-01',
    'toggle:ТПС Л': '2026-12-01',
    'toggle:Почечная П': '2026-12-03',
    'artery-diagram': '2026-11-26',
    'artery-export': '2026-12-01',
  },
};
const under = (page, selector, id) => page.locator(`${selector}[data-update-item~="${id}"]`);
const badge = locator => locator.locator('.update-badge');
const catalog = page => page.locator('#catalog');
const study = page => page.locator('#study');

async function openCatalog(page, category) {
  const box = catalog(page);
  if (!await box.evaluate(el => el.open)) await box.locator(':scope > summary').click();
  const toggle = box.getByText(category, { exact: true });
  await toggle.click();
  return toggle;
}

test('плашки в каталоге, одиночном и групповом поиске, вкладках и инструменте', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
  await page.route('**/updates.json', async route => {
    const upstream = await route.fetch();
    const entries = await upstream.json();
    entries['guide:knee-jsw'] = { type: 'new', date: '2026-12-01' };
    entries['protocol:ct-kidneys-short'] = { type: 'updated', date: '2026-12-07' };
    entries['protocol:cta-legs'] = legsInEarlyDecember;
    await route.fulfill({ json: entries });
  });
  await page.goto('/#radhelper');
  await openCatalog(page, 'Рентгенография');
  await catalog(page).getByText('Верхние конечности', { exact: true }).click();
  const shoulder = under(page, '#catalog a', 'protocol:xr-shoulder');
  await expect(badge(shoulder)).toHaveText('Обновлено');
  await expect(shoulder).toHaveAccessibleName('Рентгенография плечевого сустава');

  await openCatalog(page, 'КТ и ангиография');
  const ct = catalog(page).locator('.search-group', {
    has: page.getByText('КТ и ангиография', { exact: true })
  });
  for (const zone of ['КТ-ангиография', 'Голова', 'Грудная клетка', 'Живот и малый таз']) {
    await ct.getByText(zone, { exact: true }).click();
  }
  await expect(badge(under(page, '#catalog a', 'protocol:cta-legs'))).toHaveText('Обновлено');
  await expect(badge(under(page, '#catalog a', 'protocol:ct-brain-stroke'))).toHaveText('Обновлено');
  await expect(badge(under(page, '#catalog a', 'protocol:ct-coronary-calcium'))).toHaveText('Обновлено');
  await expect(badge(under(page, '#catalog a', 'protocol:ct-kidneys-short'))).toHaveText('Обновлено');

  const references = await openCatalog(page, 'Справочники и схемы');
  await catalog(page).getByText('Оценка суставов', { exact: true }).click();
  await expect(badge(under(page, '#catalog a', 'guide:knee-jsw'))).toHaveText('Новое');
  await references.click();

  const search = page.getByRole('searchbox', { name: 'Поиск' });
  await search.fill('рентген плечевого сустава');
  await expect(badge(study(page).getByRole('heading', { name: 'Рентгенография плечевого сустава', exact: true }))).toHaveText('Обновлено');
  await search.fill('ангиография');
  const wide = study(page).locator('.search-group', { has: under(page, '.pick', 'protocol:cta-legs') });
  await wide.locator('summary').click();
  await expect(badge(under(page, '#study .pick', 'protocol:cta-legs'))).toHaveText('Обновлено');

  await search.fill('коленный сустав');
  const guide = under(page, '#list .t', 'guide:knee-jsw');
  await expect(guide).toBeVisible();
  await expect(badge(guide)).toHaveText('Новое');
  await search.fill('Новое');
  await expect(guide).toBeHidden();

  await search.fill('онмк');
  const tab = study(page).getByRole('tab', { name: 'ОНМК', exact: true });
  await expect(badge(tab)).toHaveText('Обновлено');
  await expect(tab).toHaveAccessibleDescription('Обновлено');

  await page.clock.setFixedTime(new Date('2026-12-09T12:00:00Z'));
  await page.goto('/?protocol=cta-legs-short');
  const detailed = study(page).getByRole('tab', { name: 'Подробно', exact: true });
  const heading = study(page).locator('h2[data-update-item]');
  await expect(badge(detailed)).toHaveText('Обновлено');
  await expect(badge(heading)).toHaveCount(0);
  await detailed.click();
  await expect(badge(heading)).toHaveText('Обновлено');
  await study(page).getByRole('tab', { name: 'Кратко', exact: true }).click();
  await expect(badge(heading)).toHaveCount(0);
});

test('выделение ленивого элемента в обеих темах и снятие по таймеру при открытом шаблоне', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.clock.install({ time: new Date('2026-12-07T20:55:00Z') });
  await page.route('**/updates.json', route => route.fulfill({ json: { 'protocol:cta-legs': legsInEarlyDecember } }));
  await page.goto('/?protocol=cta-legs');
  const heading = study(page).locator('h2[data-update-item]');
  await expect(badge(heading)).toHaveText('Обновлено');
  const note = study(page).locator('.update-note');
  await expect(note).toContainText('брыжеечные и обе почечные артерии');
  const switchers = study(page).locator('[data-update-target^="toggle:ТПС"]');
  await expect(switchers).toHaveCount(2);
  for (const control of await switchers.all()) await expect(control).toHaveClass(/update-highlight/);
  const summary = study(page).locator('[data-update-target="artery-diagram"]');
  await expect(summary).not.toHaveClass(/update-highlight/);
  const renal = study(page).locator('[data-update-target="toggle:Почечная П"]');
  await expect(renal).toHaveClass(/update-highlight/);
  const toggle = page.getByText('Схема артерий', { exact: true });
  await toggle.click();
  const control = page.getByRole('button', { name: 'Сделать скриншот', exact: true });
  await expect(control).toHaveClass(/update-highlight/);
  const mark = badge(control);
  await expect(mark).toBeVisible();
  await expect(control).toHaveAccessibleDescription('Новое');
  const colors = async theme => {
    await page.emulateMedia({ colorScheme: theme });
    return mark.evaluate(el => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  };
  expect(await colors('light')).not.toEqual(await colors('dark'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await page.clock.fastForward(5 * 60 * 1000);
  await expect(badge(heading)).toHaveText('Обновлено');
  await expect(mark).toHaveCount(0);
  await expect(note).toBeVisible();
  await expect(renal).not.toHaveClass(/update-highlight/);
  await expect(summary).not.toHaveClass(/update-highlight/);
  for (const switcher of await switchers.all()) await expect(switcher).not.toHaveClass(/update-highlight/);
  await expect(control).toBeVisible();
  await expect(control).not.toHaveClass(/update-highlight/);
  await expect(control).not.toHaveAttribute('aria-describedby', /rh-update-badge-/);
  await page.clock.fastForward(2 * 24 * 60 * 60 * 1000);
  await expect(badge(heading)).toHaveCount(0);
  await expect(note).toBeHidden();
  await expect(renal).not.toHaveClass(/update-highlight/);
});

test('«Обновлено» и «Новое» истекают в начале восьмого дня от своих дат по Москве', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T20:55:00Z') });
  await page.clock.pauseAt(new Date('2026-11-30T20:59:59.999Z'));
  const loaded = page.waitForResponse('**/updates.json');
  await page.route('**/updates.json', route =>
    route.fulfill({ json: {
      'protocol:ct-brain-stroke': {
        type: 'updated', date: '2026-12-01',
        elements: { 'stroke-confirm-normal': '2026-12-02' }
      },
      'protocol:ct-brain': { type: 'new', date: '2026-11-31' }
    } }));
  await page.goto('/?protocol=ct-brain-stroke');
  const heading = study(page).locator('h2[data-update-item]');
  const quick = page.getByRole('button', { name: 'Подтвердить норму по нативной КТ', exact: true });
  await expect(quick).toBeVisible();
  await loaded;
  await expect(badge(heading)).toHaveCount(0);
  await expect(badge(quick)).toHaveCount(0);
  await page.clock.runFor(1);
  await expect(badge(heading)).toHaveText('Обновлено');
  await expect(badge(quick)).toHaveCount(0);
  const end = new Date('2026-12-07T21:00:00Z').getTime();
  await page.clock.fastForward(end - new Date('2026-11-30T21:00:00Z').getTime() - 1);
  await expect(badge(heading)).toHaveText('Обновлено');
  await expect(badge(quick)).toHaveText('Новое');
  await page.clock.runFor(1);
  await expect(badge(heading)).toHaveCount(0);
  await expect(badge(quick)).toHaveText('Новое');
  await page.clock.fastForward(24 * 60 * 60 * 1000 - 1);
  await expect(badge(quick)).toHaveText('Новое');
  await page.clock.runFor(1);
  await expect(badge(quick)).toHaveCount(0);
  await expect(badge(study(page).getByRole('tab', { name: 'Подробно', exact: true }))).toHaveCount(0);
});

test('LabHelper: плашки инструмента действуют семь дней от даты публикации', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-23T20:55:00Z') });
  await page.clock.pauseAt(new Date('2026-11-23T20:59:59.999Z'));
  await page.goto('/?lab');
  await page.locator('#labLinks').getByText('Калькуляторы', { exact: true }).click();
  const button = page.getByRole('button', { name: 'Расчет СКФ', exact: true });
  const section = under(page, '#egfr .t', 'guide:egfr');
  await expect(button).toBeVisible();
  await expect(section).toBeAttached();
  await expect(badge(button)).toHaveCount(0);
  await expect(badge(section)).toHaveCount(0);

  await page.clock.runFor(1);
  await expect(badge(button)).toHaveText('Новое');
  await expect(button).toHaveAccessibleName('Расчет СКФ');
  await expect(button).toHaveAccessibleDescription('Новое');
  await expect(badge(section)).toHaveText('Новое');
  const day = 24 * 60 * 60 * 1000;
  await page.clock.fastForward(7 * day - 1);
  await expect(badge(button)).toBeVisible();
  await page.clock.runFor(1);
  await expect(badge(button)).toHaveCount(0);
  await expect(badge(section)).toHaveCount(0);
  await button.click();
  await expect(page).toHaveURL('/?lab#egfr');
  await expect(section).toBeVisible();
});

test('опубликованные метки используют даты изменений, а не даты оформления', async ({ page }) => {
  const cta = updates['protocol:cta-legs'];
  const schemePublished = new Date(`${cta.elements['artery-diagram']}T00:00:00+03:00`);
  const templatePublished = new Date(`${cta.date}T00:00:00+03:00`);
  const templateExpired = new Date(templatePublished.getTime() + 7 * 24 * 60 * 60 * 1000);
  await page.clock.setFixedTime(schemePublished);
  await page.goto('/?protocol=cta-legs');
  const scheme = study(page).locator('[data-update-target="artery-diagram"]');
  await expect(badge(scheme)).toHaveText('Новое');
  await expect(badge(study(page).locator('h2[data-update-item]'))).toHaveCount(0);
  await page.clock.setFixedTime(templatePublished);
  await page.reload();
  await expect(badge(study(page).locator('h2[data-update-item]'))).toHaveText('Обновлено');
  await expect(badge(scheme)).toHaveCount(0);
  await page.clock.setFixedTime(templateExpired);
  await page.reload();
  await expect(badge(study(page).locator('h2[data-update-item]'))).toHaveCount(0);
  await expect(badge(scheme)).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2026-12-11T12:00:00Z'));
  await page.goto('/?lab');
  await expect(badge(under(page, '#labLinks button', 'guide:dose-dlp'))).toHaveCount(0);
  await expect(badge(under(page, '.lab-workflow-entry', 'tool:radhelper-workflow'))).toHaveCount(0);
  await expect(page.locator('#news').getByText('Котик в логотипе LabHelper', { exact: false })).toBeHidden();
  await page.getByRole('link', { name: 'История обновлений' }).click();
  await expect(page.locator('#newsArchive')).toContainText('Котик в логотипе LabHelper');
  await page.clock.setFixedTime(new Date('2026-12-05T12:00:00Z'));
  await page.goto('/?lab');
  await expect(badge(under(page, '#labLinks button', 'guide:dose-dlp'))).toHaveCount(0);
  await expect(badge(under(page, '.lab-workflow-entry', 'tool:radhelper-workflow'))).toHaveText('Новое');
  await page.clock.setFixedTime(new Date('2026-12-19T12:00:00Z'));
  await page.reload();
  await expect(badge(under(page, '#labLinks button', 'guide:dose-dlp'))).toHaveText('Обновлено');
});

test('самостоятельные инструменты используют те же даты и сохраняют имена заголовков', async ({ page }) => {
  for (const [url, key, title, label, activeAt = date] of [
    ['/pages/disc-location.html', 'tool:disc-location', 'Локализация выпячивания диска', 'Новое'],
    ['/pages/lung-segments.html', 'tool:lung-segments', 'Рентгенография ОГК', 'Новое'],
    ['/pages/leg-arteries.html', 'tool:leg-arteries', 'Артерии нижних конечностей', 'Новое'],
    ['/radhelper-workflow/', 'tool:radhelper-workflow', 'Технологические карты', 'Новое'],
    ['/pages/fractures.html', 'protocol:xr-fractures', 'Конструктор переломов', 'Обновлено', new Date('2026-11-27T12:00:00Z')],
  ]) {
    await page.clock.setFixedTime(activeAt);
    await page.goto(url);
    const heading = under(page, 'h1', key);
    await expect(badge(heading)).toHaveText(label);
    await expect(heading).toHaveAccessibleName(title);
  }
});

for (const failure of ['404', 'сетевая ошибка', 'некорректный JSON', 'задержка']) {
  test(`при сбое загрузки (${failure}) шаблон и копирование работают`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.clock.setFixedTime(date);
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route('**/updates.json', async route => {
      if (failure === '404') return route.fulfill({ status: 404 });
      if (failure === 'сетевая ошибка') return route.abort();
      if (failure === 'некорректный JSON') return route.fulfill({ body: 'invalid' });
      await pending;
      return route.continue();
    });

    try {
      await page.goto('/?protocol=ct-brain-stroke');
      const control = page.getByRole('button', { name: 'Подтвердить норму по нативной КТ', exact: true });
      await expect(control).toBeVisible();
      await expect(badge(control)).toHaveCount(0);
      await control.click();
      await study(page).getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(
        'МСКТ картина: Внутричерепное кровоизлияние и ранние КТ-признаки ишемии в бассейнах средних мозговых артерий не выявлены.'
      );
      if (failure === 'задержка') {
        release();
        await expect(badge(control)).toHaveText('Новое');
        await study(page).getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
        expect(await page.evaluate(() => navigator.clipboard.readText())).not.toContain('Новое');
      }
    } finally {
      release();
    }
  });
}

test('архив сохраняет новость об экспорте схемы артерий', async ({ page }) => {
  await page.goto('/#radhelper');
  await expect(page.locator('#news')).toHaveCount(0);
  await page.getByRole('link', { name: 'История обновлений' }).click();
  const archive = page.locator('#newsArchive');
  await expect(archive.locator('#release-2026-12-06')).toContainText('схему с отметками можно сохранить в PNG');
  await expect(archive.getByText(/Откроется сохранение PNG с отметками, легендой и подписью RadHelper.ru/)).toBeVisible();
  await expect(archive.getByRole('img', { name: 'Схема артерий в PNG' })).toBeVisible();
});

test('рамка обновления в калькуляторе LabHelper исчезает через пять секунд', async ({ page }) => {
  const now = new Date('2026-12-15T12:00:00Z');
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now);
  await page.goto('/?lab#contrast-volume');
  const calculator = page.locator('#contrast-volume');
  await calculator.getByRole('tab', { name: 'Ангиография', exact: true }).click();
  await calculator.getByRole('button', { name: 'ТЭЛА', exact: true }).click();
  await calculator.getByRole('button', { name: '350', exact: true }).click();
  const summary = calculator.locator('[data-update-target="angio-calculation"]');
  await expect(summary).toHaveClass(/update-highlight/);
  await expect(summary).not.toHaveCSS('box-shadow', 'none');

  await page.clock.runFor(4999);
  await expect(summary).toHaveClass(/update-highlight/);
  await page.clock.runFor(1);
  await expect(summary).toHaveCSS('box-shadow', 'none', { timeout: 500 });
  await expect(badge(summary)).toHaveText('Обновлено');
  await expect(calculator.locator('.w-a-out')).toContainText('50 мл');

  await calculator.getByRole('button', { name: '300', exact: true }).click();
  await expect(badge(summary)).toHaveText('Обновлено');
  await expect(summary).not.toHaveClass(/update-highlight/);
  await expect(calculator.locator('.w-a-out')).toContainText('58 мл');
});

for (const colorScheme of ['light', 'dark']) {
  test(`подсветка протокола исчезает через пять секунд в теме ${colorScheme}`, async ({ page, context }) => {
    await page.emulateMedia({ colorScheme });
    await page.clock.install({ time: new Date('2026-12-07T12:00:00Z') });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.clock.pauseAt(new Date('2026-12-07T12:00:00Z'));
    await page.goto('/?protocol=xr-pelvis');
    const template = study(page).locator('.tpl');
    const phrase = template.locator('[data-update-target="toggle:стадия справа"]');
    await expect(phrase).toHaveClass(/update-highlight/);
    const field = phrase.getByRole('textbox').first();
    const copy = async section => {
      await page.evaluate(() => navigator.clipboard.writeText(''));
      await study(page).getByRole('button', { name: 'Скопировать ' + section, exact: true }).click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).not.toBe('');
      return page.evaluate(() => navigator.clipboard.readText());
    };
    await phrase.press('Enter');
    await field.fill('сомнительно сужена в верхнем отделе');
    const protocol = await copy('протокол');
    const conclusion = await copy('заключение');
    await page.clock.runFor(4999);
    await expect(phrase).toHaveClass(/update-highlight/);
    await page.clock.runFor(1);
    await expect(template.locator('.update-highlight')).toHaveCount(0);
    await expect(field).toHaveValue('сомнительно сужена в верхнем отделе');
    expect(await copy('протокол')).toBe(protocol);
    expect(await copy('заключение')).toBe(conclusion);
    await phrase.press('Enter');
    await expect(phrase).not.toHaveClass(/update-highlight/);
    await expect(badge(study(page).locator('h2[data-update-item]'))).toHaveText('Обновлено');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });
}
