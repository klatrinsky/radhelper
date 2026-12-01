const { test, expect } = require('@playwright/test');

const date = new Date('2026-12-01T12:00:00Z');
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
  await page.clock.setFixedTime(date);
  await page.route('**/updates.json', async route => {
    const upstream = await route.fetch();
    const entries = await upstream.json();
    entries['guide:knee-jsw'] = { type: 'new', date: '2026-12-01' };
    await route.fulfill({ json: entries });
  });
  await page.goto('/');
  await openCatalog(page, 'Рентгенография');
  const shoulder = under(page, '#catalog a', 'protocol:xr-shoulder');
  await expect(badge(shoulder)).toHaveText('Новое');
  await expect(shoulder).toHaveAccessibleName('Рентгенография плечевого сустава');

  await openCatalog(page, 'Компьютерная томография и ангиография');
  await expect(badge(under(page, '#catalog a', 'protocol:cta-legs'))).toHaveText('Обновлено');
  await expect(badge(under(page, '#catalog a', 'protocol:ct-brain-stroke'))).toHaveText('Новое');
  await expect(badge(under(page, '#catalog a', 'protocol:ct-coronary-calcium'))).toHaveText('Новое');

  const references = await openCatalog(page, 'Справочники и памятки');
  await expect(badge(under(page, '#catalog a', 'guide:knee-jsw'))).toHaveText('Новое');
  await references.click();

  const search = page.getByRole('searchbox', { name: 'Поиск' });
  await search.fill('рентген плечевого сустава');
  await expect(badge(study(page).getByRole('heading', { name: 'Рентгенография плечевого сустава', exact: true }))).toHaveText('Новое');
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
  await expect(badge(tab)).toHaveText('Новое');
  await expect(tab).toHaveAccessibleDescription('Новое');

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
  await page.clock.install({ time: new Date('2026-12-14T20:55:00Z') });
  await page.goto('/?protocol=cta-legs');
  const heading = study(page).locator('h2[data-update-item]');
  await expect(badge(heading)).toHaveText('Обновлено');
  const note = study(page).locator('.update-note');
  await expect(note).toContainText('тибиоперонеальных стволов справа и слева');
  const switchers = study(page).locator('[data-update-target^="toggle:ТПС"]');
  await expect(switchers).toHaveCount(2);
  for (const control of await switchers.all()) await expect(control).toHaveClass(/update-highlight/);
  const summary = study(page).locator('[data-update-target="artery-diagram"]');
  await expect(summary).toHaveClass(/update-highlight/);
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
  await expect(badge(heading)).toHaveCount(0);
  await expect(mark).toHaveCount(0);
  await expect(note).toBeHidden();
  await expect(summary).not.toHaveClass(/update-highlight/);
  for (const switcher of await switchers.all()) await expect(switcher).not.toHaveClass(/update-highlight/);
  await expect(control).toBeVisible();
  await expect(control).not.toHaveClass(/update-highlight/);
  await expect(control).not.toHaveAttribute('aria-describedby', /rh-update-badge-/);
});

test('будущая дата и независимый срок для внутреннего элемента', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T20:55:00Z') });
  const loaded = page.waitForResponse('**/updates.json');
  await page.route('**/updates.json', route =>
    route.fulfill({ json: {
      'protocol:ct-brain-stroke': {
        type: 'new', date: '2026-12-01',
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
  await page.clock.fastForward(5 * 60 * 1000);
  await expect(badge(heading)).toHaveText('Новое');
  await expect(badge(quick)).toHaveCount(0);
  await page.clock.fastForward(14 * 24 * 60 * 60 * 1000);
  await expect(badge(heading)).toHaveCount(0);
  await expect(badge(quick)).toHaveText('Новое');
  await expect(badge(study(page).getByRole('tab', { name: 'Подробно', exact: true }))).toHaveCount(0);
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
        'Внутричерепное кровоизлияние и ранние КТ-признаки ишемии в бассейнах средних мозговых артерий не выявлены.'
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

test('лента и архив сохраняют новость об экспорте схемы артерий', async ({ page }) => {
  await page.goto('/');
  const news = page.locator('#news');
  await expect(news.getByText('Схема артерий в PNG', { exact: true })).toBeVisible();
  await expect(news.getByText('Метки новых функций', { exact: true })).toHaveCount(0);
  await news.getByRole('link', { name: 'Что нового' }).click();
  const archive = page.getByRole('dialog', { name: 'Архив новостей' });
  await expect(archive).toContainText('Откроется сохранение PNG с отметками, легендой и подписью RadHelper.ru.');
  await expect(archive.locator('.news-thumbnail')).toHaveCount(0);
});
