const { test, expect } = require('@playwright/test');

const tools = page => page.getByRole('region', { name: 'Все инструменты', exact: true });
const quick = page => page.getByRole('navigation', { name: 'Быстрый доступ' });
const labNav = page => page.getByRole('navigation', { name: 'Инструменты LabHelper' });
const heading = page => page.locator('.home-headline');
const archive = page => page.getByRole('link', { name: 'История обновлений', exact: true });

for (const lab of [false, true]) {
  const name = lab ? 'LabHelper' : 'RadHelper';
  const home = lab ? '/?lab' : '/?rad';
  test(`${name}: адаптивная главная, поиск и сохранение темы`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(home);
    const search = page.getByRole('searchbox');
    async function checkPlaceholder() {
      await expect(search).toHaveAttribute('placeholder', lab ? 'Контраст, СКФ' : 'КТ, рентген');
      if (page.viewportSize().width !== 320) return;
      await expect(search).toBeInViewport({ ratio: 1 });
      expect(await search.evaluate(async input => {
        await document.fonts.ready;
        const style = getComputedStyle(input);
        const placeholder = getComputedStyle(input, '::placeholder');
        const canvas = document.createElement('canvas').getContext('2d');
        canvas.font = placeholder.font;
        return canvas.measureText(input.placeholder).width <=
          input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      })).toBe(true);
    }
    await checkPlaceholder();
    await expect(heading(page)).toBeVisible();
    await expect(tools(page)).toBeVisible();
    if (lab) {
      await expect(quick(page)).toBeHidden();
      await expect(page.getByText('Быстрый доступ', { exact: true })).toBeHidden();
      await expect(labNav(page).getByRole('link')).toHaveText(['Карты КТ', 'Объём контраста', 'Расчёт СКФ', 'Доза КТ']);
      await expect(labNav(page).locator('[aria-current]')).toHaveCount(0);
      if (page.viewportSize().width === 320) {
        const logo = await page.locator('#labHomeLink').boundingBox();
        const actions = await page.locator('.home-actions').boundingBox();
        const nav = await labNav(page).boundingBox();
        expect(actions.x).toBeGreaterThanOrEqual(logo.x + logo.width);
        expect(nav.y).toBeGreaterThanOrEqual(actions.y + actions.height);
      }
    } else {
      await expect(quick(page).getByRole('link')).toHaveCount(4);
      await expect(labNav(page)).toBeHidden();
    }
    await expect(page.locator('#news')).toHaveCount(0);
    const grid = page.locator(lab ? '#labLinks' : '#catalog .home-categories');
    await expect(grid.locator(':scope > details')).toHaveCount(lab ? 3 : 7);
    const viewport = page.viewportSize();
    for (const [width, columns] of [[viewport.width, viewport.width === 320 ? 1 : 3], [768, 2]]) {
      await page.setViewportSize({ width, height: viewport.height });
      expect(await grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(columns);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await page.setViewportSize(viewport);

    const category = grid.locator('details').filter({ has: page.getByText(lab ? 'Калькуляторы' : 'Справочники и схемы', { exact: true }) }).first();
    await expect(category).toHaveJSProperty('open', false);
    await category.locator(':scope > summary').click();
    await expect(category).toHaveJSProperty('open', true);
    await category.locator(':scope > summary').click();
    await expect(category).toHaveJSProperty('open', false);

    await search.fill(lab ? 'расчет скф' : 'денситометрия');
    await expect(page.getByRole('heading', { name: 'Результаты поиска' })).toBeVisible();
    const result = lab ? page.locator('#egfr > summary') : page.locator('#study h2');
    await expect(result).toBeVisible();
    await page.getByRole('button', { name: 'Найти' }).click();
    await expect(result).toBeFocused();
    await expect(tools(page)).toBeHidden();
    await search.fill('запросбезсовпадений');
    await expect(page.getByText('Ничего не найдено.')).toBeVisible();
    await search.press('Escape');
    await expect(search).toHaveValue('');
    await expect(tools(page)).toBeVisible();

    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 247, 245)');
    await expect(page.locator('.home-hero')).toHaveCSS('background-color', 'rgb(238, 241, 244)');
    await expect(page.locator('.home-submit')).toHaveCSS('background-color', 'rgb(29, 95, 168)');
    await page.getByRole('button', { name: 'Включить тёмную тему' }).click();
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 20, 23)');
    await expect(page.locator('.home-hero')).toHaveCSS('background-color', 'rgb(35, 39, 45)');
    await expect(page.locator('.home-submit')).toHaveCSS('background-color', 'rgb(127, 178, 238)');
    await checkPlaceholder();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Включить светлую тему' })).toBeVisible();
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 20, 23)');
    await page.locator(lab ? '#radWorkspace' : '#labWorkspace').click();
    await expect(page).toHaveURL(lab ? '/?rad' : '/?lab');
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 20, 23)');
    await page.locator(lab ? '#labWorkspace' : '#radWorkspace').click();
    await page.getByRole('button', { name: 'Включить светлую тему' }).click();
    await page.reload();
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(247, 247, 245)');
    await archive(page).click();
    await expect(page).toHaveURL(lab ? '/?lab&updates' : '/?updates');
    await expect(page.getByRole('heading', { name: 'История обновлений ' + name })).toBeVisible();
  });
}

test('главная ведёт к шаблонам, справочникам, инструментам, SOS и Workflow', async ({ page }) => {
  await page.goto('/#radhelper');
  for (const [label, id] of [
    ['КТ ОГК', 'ct-chest'], ['КТ при ОНМК', 'ct-brain-stroke'],
    ['КТ при ТЭЛА', 'cta-pulmonary-pe'], ['Рентгенография ОГК', 'xr-chest']
  ]) {
    await quick(page).getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL('/?protocol=' + id);
    await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/' + id + '.md');
    await page.locator('#homeBtn').click();
  }
  await tools(page).getByText('Шкалы и калькуляторы', { exact: true }).click();
  await tools(page).getByText('Оценка риска', { exact: true }).click();
  await tools(page).getByRole('link', { name: /Bosniak 2019/ }).click();
  await expect(page).toHaveURL('/#bosniak');
  await expect(page.locator('#bosniak .body')).toBeVisible();

  await page.goto('/?lab');
  for (const [label, id] of [['Объём контраста', 'contrast-volume'], ['Расчёт СКФ', 'egfr'], ['Доза КТ', 'dose-dlp']]) {
    await labNav(page).getByRole('link', { name: label }).click();
    await expect(page).toHaveURL('/?lab#' + id);
    await expect(page.locator('#' + id + ' .widget')).toBeVisible();
    await page.locator('#labHomeLink').click();
  }
  for (const [label, id] of [['Анафилаксия', 'sos-anaphylaxis'], ['Экстравазация', 'sos-extravasation']]) {
    const link = tools(page).getByRole('button', { name: label, exact: true });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page.locator('#' + id + ' .body')).toBeVisible();
    await page.locator('#labHomeLink').click();
  }
  await tools(page).getByText('Технологические карты КТ', { exact: true }).click();
  await tools(page).getByRole('link', { name: 'КТ головного мозга без контрастирования' }).click();
  await expect(page).toHaveURL('/radhelper-workflow/?study=ct-brain');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('КТ головного мозга без контрастирования');
  await page.getByRole('link', { name: 'LabHelper — на главную' }).click();
  await expect(page).toHaveURL('/?lab');
  await labNav(page).getByRole('link', { name: 'Карты КТ', exact: true }).click();
  await expect(page).toHaveURL('/radhelper-workflow/');
  await page.getByRole('link', { name: 'LabHelper — на главную' }).click();
  await expect(tools(page)).toBeVisible();
});

test('общая навигация LabHelper открывает калькуляторы напрямую с калькулятора, памятки и карты', async ({ page }) => {
  const links = labNav(page).getByRole('link');
  const current = labNav(page).locator('[aria-current="page"]');
  async function checkLayout() {
    const logo = await page.getByRole('link', { name: 'LabHelper — на главную' }).boundingBox();
    const nav = await labNav(page).boundingBox();
    if (page.viewportSize().width === 320) expect(nav.y).toBeGreaterThanOrEqual(logo.y + logo.height);
    else expect(nav.x).toBeGreaterThanOrEqual(logo.x + logo.width);
    for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 1 });
  }
  await page.goto('/?lab#egfr');
  await expect(page.locator('#egfr .widget')).toBeVisible();
  await expect(current).toHaveText('Расчёт СКФ');
  await checkLayout();
  await labNav(page).getByRole('link', { name: 'Доза КТ' }).click();
  await expect(page).toHaveURL('/?lab#dose-dlp');
  await expect(page.locator('#dose-dlp .widget')).toBeVisible();
  await expect(current).toHaveText('Доза КТ');
  await labNav(page).getByRole('link', { name: 'Расчёт СКФ' }).click();
  await expect(page).toHaveURL('/?lab#egfr');
  await expect(page.locator('#egfr .widget')).toBeVisible();
  await expect(current).toHaveText('Расчёт СКФ');

  await page.goto('/?lab#patient-positioning');
  await expect(page.locator('#patient-positioning .body')).toBeVisible();
  await expect(links).toHaveCount(4);
  await expect(current).toHaveCount(0);

  await page.goto('/radhelper-workflow/?study=ct-brain');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('КТ головного мозга без контрастирования');
  await expect(current).toHaveText('Карты КТ');
  await checkLayout();
  await labNav(page).getByRole('link', { name: 'Объём контраста' }).click();
  await expect(page).toHaveURL('/?lab#contrast-volume');
  await expect(page.locator('#contrast-volume .widget')).toBeVisible();
  await expect(current).toHaveText('Объём контраста');
});

test('выбор пространства, повторный вход и прямые ссылки', async ({ page }) => {
  const picker = page.locator('.workspace-picker');
  await page.goto('/');
  await expect(picker).toBeVisible();
  await expect(page.getByRole('searchbox')).toBeHidden();
  await picker.getByRole('link', { name: /RadHelper/ }).click();
  await expect(page.locator('#radWorkspace')).toHaveAttribute('aria-current', 'page');
  await page.goto('/');
  await expect(page.locator('#radWorkspace')).toBeVisible();
  await page.locator('#labWorkspace').click();
  await expect(page.locator('#labWorkspace')).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page.locator('#radWorkspace')).toBeVisible();
  await page.goForward();
  await expect(page.locator('#labWorkspace')).toBeVisible();

  await page.goto('/?protocol=ct-chest');
  await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/ct-chest.md');
  await expect(picker).toBeHidden();
  await page.goto('/');
  await expect(page.locator('#labWorkspace')).toHaveAttribute('aria-current', 'page');
  await page.getByRole('link', { name: 'Выбор раздела' }).click();
  await expect(picker).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.goto('/');
  await expect(picker).toBeVisible();
  await page.goto('/lab/');
  await expect(page.locator('#labWorkspace')).toHaveAttribute('aria-current', 'page');
});

test('выбор доступен без локального хранилища', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() { throw new DOMException('Storage unavailable', 'SecurityError'); },
    });
  });
  await page.goto('/');
  await page.locator('.workspace-card').first().click();
  await expect(page.getByRole('searchbox')).toBeEditable();
  await page.locator('#labWorkspace').click();
  await expect(page.getByRole('searchbox')).toHaveAttribute('placeholder', 'Контраст, СКФ');
  await page.goto('/');
  await expect(page.locator('.workspace-picker')).toBeVisible();
});

test('широкие шрифты помещаются в шапке на экране 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const [url, logo] of [['/?rad', '#homeBtn'], ['/?lab', '#labHomeLink']]) {
    await page.goto(url);
    await page.addStyleTag({
      content: '.home-nav .rh-wordmark, .workspace-choice-link, .workspace-switch strong { letter-spacing: 2px; }',
    });
    const theme = page.locator('#homeTheme');
    await expect(theme).toBeVisible();
    const [brand, actions] = await Promise.all([
      page.locator(logo).boundingBox(),
      page.locator('.home-actions').boundingBox(),
    ]);
    expect(actions.x).toBeGreaterThanOrEqual(brand.x + brand.width);
    expect(actions.x + actions.width).toBeLessThanOrEqual(320);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});
