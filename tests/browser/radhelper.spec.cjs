const { test, expect } = require('@playwright/test');

const brainProtocol = '/?protocol=ct-brain-short';
const communityUrl = 'https://t.me/Rentgenovich_Community';
const communityLinkName = 'Сообщество Рентгеновича в Telegram';
const findingsLabel = 'Дополнительные находки';
const ventricles = page => page.locator('[data-update-target="toggle:расширение желудочков"]');
const evansMeasurements = page => page.locator('summary[data-update-target="details:Измерения для индекса Эванса"]');

test('страницы загружаются и работают без запросов к сторонним доменам', async ({ page, context, baseURL }) => {
  const siteOrigin = new URL(baseURL).origin;
  const externalRequests = [];
  await context.route(url => ['http:', 'https:'].includes(url.protocol) && url.origin !== siteOrigin, route => {
    externalRequests.push(route.request().url());
    return route.abort();
  });

  await page.goto('/#radhelper');
  await expect(page.locator('#catalog')).toBeVisible();
  await page.goto('/lab/');
  await expect(page).toHaveURL('/?lab');
  await expect(page.locator('#labLinks')).toBeVisible();

  await page.goto(brainProtocol);
  await expect(page.getByRole('tab', { name: 'Кратко', selected: true })).toBeVisible();
  await page.getByLabel(findingsLabel).fill('Тестовая находка');
  await page.getByRole('searchbox').fill('денситометрия');
  await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/dxa.md');

  for (const slug of ['disc-location', 'fractures', 'leg-arteries', 'lung-segments', 'terms']) {
    await page.goto('/pages/' + slug + '.html');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }

  expect(externalRequests).toEqual([]);
});

test('На главной RadHelper логотип расположен в шапке над поиском', async ({ page }) => {
  const logo = page.getByRole('link', { name: 'На главную RadHelper', exact: true });
  const search = page.getByRole('searchbox', { name: 'Поиск' });
  await page.goto('/#radhelper');
  await expect(logo).toHaveCount(1);
  const homeLogo = await logo.boundingBox();
  const homeSearch = await search.boundingBox();
  expect(homeLogo.y + homeLogo.height).toBeLessThan(homeSearch.y);
  expect(homeLogo.x).toBeGreaterThanOrEqual(0);
  expect(homeLogo.x + homeLogo.width).toBeLessThanOrEqual(page.viewportSize().width);

  await search.fill('денситометрия');
  await expect(logo).toHaveCSS('height', '44px');
  expect((await logo.boundingBox()).width).toBe(homeLogo.width);
  await logo.click();
  await expect(page).toHaveURL('/#radhelper');
  await expect(search).toHaveValue('');
  await expect.poll(async () => (await logo.boundingBox()).width).toBe(homeLogo.width);
});

test('Логотип LabHelper ведёт на главную из памяток и Workflow', async ({ page }) => {
  const labLogo = page.getByRole('link', { name: 'LabHelper — на главную' });
  const radLogo = page.getByRole('link', { name: 'На главную RadHelper' });

  await page.goto('/#radhelper');
  await expect(radLogo).toBeVisible();
  await expect(radLogo.locator('img')).toHaveAttribute('src', 'assets/img/brand-slice.png');
  await expect(labLogo).toBeHidden();
  await page.locator('#labWorkspace').click();
  await expect(labLogo).toBeVisible();
  await expect(radLogo).toBeHidden();
  await expect(labLogo.locator('img')).toHaveAttribute('src', 'radhelper-workflow/illustrations/brand-cat.png');
  await expect(labLogo.locator('img')).toHaveJSProperty('naturalWidth', 328);
  await expect(labLogo).toHaveAttribute('href', './?lab');
  const { x, width } = await labLogo.boundingBox();
  expect(x).toBeGreaterThanOrEqual(0);
  expect(x + width).toBeLessThanOrEqual(page.viewportSize().width);

  await page.locator('#labLinks').getByText('Памятки и контроль качества', { exact: true }).click();
  await page.getByRole('button', { name: 'Как подтянуть старое исследование' }).click();
  await expect(page).toHaveURL('/?lab#retrieve');
  await expect(labLogo).toBeVisible();
  await expect(labLogo.locator('img')).toHaveAttribute('src', 'radhelper-workflow/illustrations/brand-cat.png');
  await expect(labLogo.locator('.rh-wordmark')).toHaveText('LabHelper');
  await expect(labLogo).toHaveAttribute('href', './?lab');
  await labLogo.click();
  await expect(page).toHaveURL('/?lab');

  await page.goto('/?lab#sos-anaphylaxis');
  await expect(page.locator('#sos-anaphylaxis')).toHaveJSProperty('open', true);
  await expect(labLogo).toBeVisible();
  await labLogo.click();
  await expect(page).toHaveURL('/?lab');
  await expect(page.locator('#labLinks')).toBeVisible();

  for (const route of ['/radhelper-workflow/', '/radhelper-workflow/?study=ct-brain']) {
    await page.goto(route);
    await expect(labLogo).toBeVisible();
    await expect(page.getByRole('link', { name: 'На главную LabHelper', exact: true })).toHaveCount(0);
    await expect(labLogo.locator('img')).toHaveJSProperty('naturalWidth', 328);
    await labLogo.press('Enter');
    await expect(page).toHaveURL('/?lab');
  }
});

test('подвал показывает условия и пять подписанных иконок в одном ряду', async ({ page }) => {
  const destinations = [
    ['Telegram автора проекта', 'https://t.me/klatrinsky'],
    ['Канал "Ретро-радиология"', 'https://t.me/retro_radiology'],
    ['Письмо автору', 'mailto:klatrinsky@gmail.com'],
    ['Угостить автора кофе', 'https://pay.cloudtips.ru/p/3ed27ea0'],
    [communityLinkName, communityUrl],
  ];
  const footer = page.getByRole('contentinfo');
  const contacts = footer.getByRole('navigation', { name: 'Контакты и поддержка проекта' });
  const terms = footer.getByRole('link', { name: 'Условия использования RadHelper' });
  const homePages = [
    [brainProtocol, 'Справочный материал для врачей и ординаторов, не клиническая рекомендация.'],
    ['/?lab#retrieve', 'Справочный материал для рентгенолаборантов, не клиническая рекомендация. Решения о введении контраста принимает врач.'],
  ];
  const supportsHover = await page.evaluate(() => matchMedia('(hover: hover)').matches);
  for (const [url, notice] of homePages) {
    await page.goto(url);
    await expect(contacts).toBeVisible();
    await expect(footer.locator('p')).toHaveText([
      notice,
      '© 2026 Е. А. Круглов · О проекте · Условия использования RadHelper',
    ]);
    await expect(footer.getByRole('link')).toHaveCount(7);
    await expect(contacts.locator('img').first()).toHaveJSProperty('naturalWidth', 108);

    const bounds = await contacts.getByRole('link').evaluateAll(links =>
      links.map(link => {
        const { left, right, top, width, height } = link.getBoundingClientRect();
        return { left, right, top, width, height };
      })
    );
    for (const box of bounds) {
      expect(box.top).toBe(bounds[0].top);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(page.viewportSize().width);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }

    await terms.focus();
    for (const [name, href] of destinations) {
      const icon = contacts.getByRole('link', { name, exact: true });
      const tooltipStyle = () => icon.evaluate(link => {
        const { content, visibility } = getComputedStyle(link, '::after');
        return { content, visibility };
      });
      await expect(icon).toHaveAttribute('href', href);
      expect((await tooltipStyle()).visibility).toBe('hidden');
      await page.keyboard.press('Tab');
      await expect(icon).toBeFocused();
      const tooltip = await tooltipStyle();
      expect(tooltip.visibility).toBe('visible');
      expect(JSON.parse(tooltip.content)).toBe(name);
      if (supportsHover) {
        await icon.blur();
        await icon.hover();
        expect((await tooltipStyle()).visibility).toBe('visible');
        await page.mouse.move(0, 0);
        await icon.focus();
      }
    }
  }
  await terms.click();
  await expect(page).toHaveURL('/pages/terms.html');
});

test('подвал центрирует ссылки и иконки в разделах', async ({ page }) => {
  const footer = page.getByRole('contentinfo');
  const contacts = footer.getByRole('navigation', { name: 'Контакты и поддержка проекта' });
  const termsLine = footer.locator('p').filter({ hasText: 'Условия использования RadHelper' });

  for (const url of [brainProtocol, '/?lab#retrieve', '/?lab#sos-anaphylaxis']) {
    await page.goto(url);
    if (url === brainProtocol) {
      await expect(page.getByRole('tab', { name: 'Кратко', selected: true })).toBeVisible();
    } else if (url.includes('#')) {
      await expect(page.locator('#' + url.split('#')[1])).toHaveJSProperty('open', true);
    }

    await expect(termsLine).toHaveCSS('text-align', 'center');
    const distanceFromCenter = await contacts.evaluate(element => {
      const { left, width } = element.getBoundingClientRect();
      return Math.abs(left + width / 2 - document.documentElement.clientWidth / 2);
    });
    expect(distanceFromCenter, url).toBeLessThan(1);

    const sosButton = page.locator('#sosFab');
    if (await sosButton.isVisible()) {
      await footer.evaluate(element => element.scrollIntoView({ block: 'end' }));
      const { x, y, width, height } = await contacts.boundingBox();
      const sos = await sosButton.boundingBox();
      expect(
        x + width <= sos.x || sos.x + sos.width <= x ||
        y + height <= sos.y || sos.y + sos.height <= y,
        url
      ).toBe(true);
    }
  }
});

test('страница «О проекте» открывается из обеих главных, вопросы раскрываются с клавиатуры', async ({ page }) => {
  for (const route of ['/#radhelper', '/lab/']) {
    await page.goto(route);
    const navigation = page.getByRole('contentinfo').getByRole('navigation', { name: 'Информация о проекте' });
    await expect(navigation.getByRole('link', { name: 'Условия использования', exact: true })).toBeVisible();
    await navigation.getByRole('link', { name: 'О проекте', exact: true }).click();
    await expect(page).toHaveURL('/pages/about.html');
    await expect(page.getByRole('heading', { level: 1, name: 'О проекте' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Команда проекта' })).toBeVisible();
    const partners = page.getByRole('region', { name: 'Партнёры проекта' });
    await expect(page.locator('section[aria-labelledby="team-title"] + section')).toHaveAttribute('aria-labelledby', 'partners-title');
    await expect(partners.getByRole('heading', { name: 'Сообщество Рентгеновича' })).toBeVisible();
    await expect(partners.locator('img')).toBeVisible();
    await expect(partners.locator('img')).toHaveJSProperty('naturalWidth', 640);
    await expect(partners.getByRole('link', { name: 'Перейти в Telegram' })).toHaveAttribute('href', communityUrl);
    const questions = page.locator('.faq details');
    await expect(questions).toHaveCount(11);
    await expect(page.locator('.faq details[open]')).toHaveCount(0);
    const principles = questions.filter({ hasText: 'Каким принципам следует RadHelper?' });
    await principles.locator('summary').press('Enter');
    await expect(principles.locator('p')).toBeVisible();
    await expect(principles.locator('p')).toContainText('Поддержка проекта носит исключительно добровольный характер.');
    await principles.locator('summary').press('Enter');
    await expect(principles).toHaveJSProperty('open', false);
    const clinicalUse = questions.filter({ hasText: 'Можно ли использовать шаблоны в клинической практике?' });
    await clinicalUse.locator('summary').press('Enter');
    await expect(clinicalUse).toHaveJSProperty('open', true);
    await expect(clinicalUse.getByRole('link')).toHaveAttribute('href', 'terms.html');
    await clinicalUse.locator('summary').press('Enter');
    await expect(clinicalUse).toHaveJSProperty('open', false);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);
  }
});

test('общие иконки подвала видны на главных, в архивах и отдельных инструментах', async ({ page }) => {
  const routes = [
    '/#radhelper', '/lab/', '/?updates', '/?lab&updates',
    '/pages/fractures.html', '/pages/hand-oa.html', '/pages/disc-location.html',
    '/pages/leg-arteries.html', '/pages/lung-segments.html', '/pages/terms.html', '/pages/about.html',
    '/radhelper-workflow/', '/radhelper-workflow/?study=ct-brain',
  ];
  const contacts = page.getByRole('contentinfo').getByRole('navigation', { name: 'Контакты и поддержка проекта' });
  const links = contacts.getByRole('link');
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    for (const route of routes) {
      await page.goto(route);
      await expect(contacts, route).toBeVisible();
      await expect(links).toHaveCount(5);
      const community = contacts.getByRole('link', { name: communityLinkName, exact: true });
      await expect(community).toHaveAttribute('href', communityUrl);
      await expect(community.locator('img')).toHaveJSProperty('naturalWidth', 640);
      await expect(contacts).toHaveCSS('gap', '8px');
      const bounds = await links.evaluateAll(items =>
        items.map(link => link.getBoundingClientRect().toJSON())
      );
      for (const box of bounds) {
        expect(box.top, route).toBe(bounds[0].top);
        expect(box.left, route).toBeGreaterThanOrEqual(0);
        expect(box.right, route).toBeLessThanOrEqual(page.viewportSize().width);
      }
      for (const link of await links.all()) {
        await expect(link).toHaveCSS('color', colorScheme === 'dark' ? 'rgb(127, 178, 238)' : 'rgb(29, 95, 168)');
        await expect(link).toHaveCSS('width', '44px');
        await expect(link.locator('svg, img')).toHaveCSS('width', '22px');
      }
    }
  }
});

test('ссылки из выпуска врача открывают нужные протоколы и поиск', async ({ page }) => {
  const url = '/?updates#release-2026-12-04';
  await page.goto(url);
  const links = page.locator('#release-2026-12-04 a[href^="./?protocol="]');
  const protocols = [
    'cta-bca-stenosis',
    'cta-legs',
    'cta-thoracoabdominal-aorta',
    'ct-spine-lumbar',
    'xr-pelvis',
    'xr-shoulder',
    'xr-shoulder-oa',
    'xr-spine-lumbar'
  ];
  const hrefs = protocols.map(protocol => `?protocol=${protocol}`);
  await expect.poll(() =>
    links.evaluateAll(items => [...new Set(items.map(item => item.search))].sort())
  ).toEqual([...hrefs].sort());
  for (const protocol of protocols) {
    const href = `?protocol=${protocol}`;
    await page.goto(url);
    await page.locator(`#release-2026-12-04 a[href="./${href}"]`).first().click();
    await expect(page).toHaveURL('/' + href);
    await expect(page.locator('#study')).toHaveAttribute('data-src', `content/templates/${protocol}.md`);
    await expect(page.locator('#news')).toBeHidden();
  }
  await page.goto('/?updates#release-2026-11-15');
  await page.getByRole('link', { name: '«денситометрии»', exact: true }).first().click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('searchbox')).toHaveValue('денситометрии');
  await expect(page.locator('#study')).toBeVisible();
});

test('каталог закрывает соседние группы, а поиск переносит каталог в шаблон', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/#radhelper');
  const catalog = page.locator('#catalog');
  await expect(catalog).toBeVisible();
  await expect(catalog).toHaveJSProperty('open', true);
  await expect(catalog.locator('.search-group > summary strong')).toHaveText([
    'КТ и ангиография',
    'Рентгенография',
    'Маммография',
    'Денситометрия',
    'Шкалы и калькуляторы',
    'Справочники и схемы',
    'Интерактивные конструкторы'
  ]);
  await expect(catalog.locator('.search-group[open]')).toHaveCount(0);
  await catalog.getByText('КТ и ангиография', { exact: true }).click();
  await catalog.locator('summary').getByText('Маммография', { exact: true }).click();
  await expect(catalog.locator('.search-group[open]')).toHaveCount(1);
  await expect(catalog.getByRole('link', { name: 'Маммография', exact: true })).toBeVisible();
  const ctCard = catalog.locator('.search-group', { has: page.getByText('КТ и ангиография', { exact: true }) });
  await expect(ctCard).toHaveJSProperty('open', false);
  await ctCard.locator(':scope > summary').click();
  const groups = ctCard.locator('.catalog-subgroup');
  await groups.nth(0).locator('summary').click();
  await expect(ctCard).toHaveJSProperty('open', true);
  await expect(groups.nth(0)).toHaveJSProperty('open', true);
  await groups.nth(1).locator('summary').click();
  await expect(groups.nth(0)).toHaveJSProperty('open', false);
  await expect(groups.nth(1)).toHaveJSProperty('open', true);
  await expect(ctCard).toHaveJSProperty('open', true);
  await groups.nth(1).locator('summary').click();
  for (const section of await catalog.locator('.search-group').all()) {
    if (await section.getAttribute('open') === null) {
      await section.locator(':scope > summary').click();
    }
    const subgroups = section.locator('.catalog-subgroup');
    if (await subgroups.count()) {
      await expect(subgroups.locator('summary').first()).toBeVisible();
      await expect(subgroups.filter({ has: page.locator('a') })).toHaveCount(await subgroups.count());
      await expect(section.locator('.catalog-subgroup[open]')).toHaveCount(0);
      await expect(section.locator('a:visible')).toHaveCount(0);
    } else {
      await expect(section.getByRole('link')).toHaveCount(await section.locator('a').count());
    }
  }
  const ct = catalog.locator('.search-group').filter({ hasText: 'КТ и ангиография' });
  await expect(ct.locator('.catalog-subgroup > summary')).toHaveCount(6);
  await ct.locator(':scope > summary').click();
  const head = ct.getByText('Голова', { exact: true });
  const brain = ct.locator('a[href$="?protocol=ct-brain"]');
  await expect(brain).toHaveCount(1);
  await expect(brain).toBeHidden();
  await head.press('Enter');
  await expect(brain).toBeVisible();
  const angiography = ct.getByText('КТ-ангиография', { exact: true });
  const angiographyLinks = ct.locator('a[href*="?protocol=cta-"]');
  await expect(angiographyLinks).not.toHaveCount(0);
  await expect(angiographyLinks.filter({ visible: true })).toHaveCount(0);
  await angiography.click();
  await expect(angiographyLinks.filter({ visible: true })).toHaveCount(await angiographyLinks.count());
  await expect(brain).toBeHidden();
  await angiography.click();
  await expect(angiographyLinks.filter({ visible: true })).toHaveCount(0);

  const xr = catalog.locator('.search-group', { has: page.getByText('Рентгенография', { exact: true }) });
  await xr.locator(':scope > summary').click();
  const xrHead = xr.getByText('Голова', { exact: true });
  await xrHead.click();
  await expect(xr.getByRole('link', { name: 'Рентгенография придаточных пазух носа', exact: true })).toBeVisible();
  await expect(xr.getByRole('link')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  const search = page.getByRole('searchbox');
  await catalog.evaluate(element => { element.dataset.catalogTest = 'home'; });
  await search.fill('денситометрия');
  await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/dxa.md');
  await expect(page.locator('#study #catalog')).toHaveAttribute('data-catalog-test', 'home');
  await expect(catalog).toHaveJSProperty('open', false);
  await search.clear();
  await expect(page.locator('.home-tools > #catalog')).toHaveAttribute('data-catalog-test', 'home');
  await ct.locator(':scope > summary').click();
  await head.click();
  await brain.click();
  await expect(page).toHaveURL(/\?protocol=ct-brain$/);
  await expect(page.getByRole('tab', { name: 'Подробно', selected: true })).toBeVisible();
});

test('каталог ведёт к справочным разделам и обоим типам конструкторов', async ({ page }) => {
  await page.goto('/#radhelper');
  const catalog = page.locator('#catalog');
  const constructors = catalog.locator('.search-group').filter({
    has: page.getByText('Интерактивные конструкторы', { exact: true })
  });
  await catalog.getByText('Шкалы и калькуляторы', { exact: true }).click();
  await catalog.getByText('Оценка риска', { exact: true }).click();
  await catalog.getByRole('link', { name: /Bosniak 2019/ }).click();
  await expect(page).toHaveURL(/#bosniak$/);
  await expect(page.locator('#bosniak')).toHaveJSProperty('open', true);
  await expect(page.locator('#bosniak .body')).toBeVisible();
  await expect(catalog).toBeHidden();
  await page.goBack();
  await expect(catalog).toBeVisible();
  await page.goForward();
  await expect(page.locator('#bosniak .body')).toBeVisible();
  await page.reload();
  await expect(page.locator('#bosniak .body')).toBeVisible();

  await page.getByRole('link', { name: 'На главную RadHelper', exact: true }).click();
  await expect(page).toHaveURL('/#radhelper');
  await constructors.getByText('Интерактивные конструкторы', { exact: true }).click();
  await constructors.getByText('Случайные находки', { exact: true }).click();
  await constructors.getByRole('link', { name: 'Образование печени', exact: true }).click();
  await expect(page).toHaveURL(/\?protocol=liver-mass$/);
  await expect(page.locator('#study .finding')).toBeVisible();

  await page.goto('/#radhelper');
  await constructors.getByText('Интерактивные конструкторы', { exact: true }).click();
  await constructors.getByText('Описание переломов', { exact: true }).click();
  await constructors.getByRole('link', { name: 'Конструктор переломов', exact: true }).click();
  await expect(page).toHaveURL(/\/pages\/fractures\.html$/);
});

test('отдельные страницы открываются напрямую и с них можно вернуться на главную', async ({ page }) => {
  const pages = {
    'disc-location': 'Локализация выпячивания диска',
    fractures: 'Конструктор переломов',
    'hand-oa': 'Остеоартроз суставов кистей',
    'leg-arteries': 'Артерии нижних конечностей',
    'lung-segments': 'Рентгенография ОГК',
    terms: 'Условия использования RadHelper',
    about: 'О проекте',
  };
  for (const [slug, title] of Object.entries(pages)) {
    await page.goto('/pages/' + slug + '.html');
    await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
    const logo = page.getByRole('link', { name: 'На главную RadHelper', exact: true });
    await expect(logo).toHaveCount(1);
    await expect(logo).toHaveJSProperty('href', new URL('/#radhelper', page.url()).href);
    await expect(logo).toHaveCSS('height', '44px');
    await expect(logo.locator('img')).toHaveAttribute('src', '../assets/img/brand-slice.png');
    const { x, width } = await logo.boundingBox();
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + width).toBeLessThanOrEqual(page.viewportSize().width);
    await logo.press('Enter');
    await expect(page).toHaveURL('/#radhelper');
    await expect(page.locator('#catalog')).toBeVisible();
  }
});

const radLogoPages = [
  '/#radhelper', brainProtocol, '/?updates',
  ...['about', 'disc-location', 'fractures', 'hand-oa', 'klkt-teeth', 'leg-arteries', 'lung-segments', 'tasks', 'terms']
    .map(slug => '/pages/' + slug + '.html'),
];
const labLogoPages = [
  '/?lab', '/?lab#egfr', '/?lab#retrieve', '/?lab&updates',
  '/radhelper-workflow/', '/radhelper-workflow/?study=ct-brain',
];

for (const colorScheme of ['light', 'dark']) {
  for (const [name, accessibleName, routes] of [
    ['RadHelper', 'На главную RadHelper', radLogoPages],
    ['LabHelper', 'LabHelper — на главную', labLogoPages],
  ]) {
    test(`цвет логотипа ${name} в теме ${colorScheme}`, async ({ page, hasTouch }) => {
      await page.emulateMedia({ colorScheme });
      const accent = colorScheme === 'light' ? 'rgb(0, 122, 128)' : 'rgb(77, 213, 206)';
      const logo = page.getByRole('link', { name: accessibleName, exact: true });
      const image = logo.locator('img');
      const wordmark = logo.locator('b');
      const helper = wordmark.locator('em');

      for (const path of routes) {
        await page.goto(path);
        const workflow = path.startsWith('/radhelper-workflow/');
        const letter = workflow
          ? (colorScheme === 'light' ? 'rgb(31, 35, 40)' : 'rgb(230, 232, 235)')
          : (colorScheme === 'light' ? 'rgb(0, 0, 0)' : 'rgb(244, 246, 247)');
        const imageName = name === 'RadHelper' ? 'brand-slice.png' : 'brand-cat.png';
        await expect(wordmark).toHaveText(name);
        await expect(image).toHaveAttribute('src', new RegExp(imageName.replace('.', '\\.')));
        await expect(logo).toHaveCSS('height', '44px');
        await expect(wordmark).toHaveCSS('color', letter);

        if (hasTouch) {
          await expect(image).toHaveCSS('filter', 'none');
          await expect(helper).toHaveCSS('color', accent);
          await logo.evaluate(link => link.addEventListener('click', event => event.preventDefault(), { once: true }));
          await image.tap();
          await expect(image).toHaveCSS('filter', 'none');
          await expect(helper).toHaveCSS('color', accent);
          continue;
        }

        await page.mouse.move(0, 0);
        await expect(image).toHaveCSS('filter', 'grayscale(1)');
        await expect(helper).toHaveCSS('color', letter);
        for (const [target, position] of [
          [image], [wordmark, { x: 2, y: 8 }], [helper], [logo, { x: 1, y: 1 }],
        ]) {
          await target.hover({ position });
          await expect(image).toHaveCSS('filter', 'grayscale(0)');
          await expect(helper).toHaveCSS('color', accent);
          await expect(wordmark).toHaveCSS('color', letter);
        }
        await page.mouse.move(0, 0);
        await expect(image).toHaveCSS('filter', 'grayscale(1)');
        await expect(helper).toHaveCSS('color', letter);
      }
    });
  }
}

for (const colorScheme of ['light', 'dark']) {
  test(`переломы и условия использования используют общую палитру в теме ${colorScheme}`, async ({ page }) => {
    const [bg, ink, line, accent] = colorScheme === 'light'
      ? ['rgb(247, 247, 245)', 'rgb(31, 35, 40)', 'rgb(220, 223, 227)', 'rgb(29, 95, 168)']
      : ['rgb(18, 20, 23)', 'rgb(230, 232, 235)', 'rgb(46, 51, 58)', 'rgb(127, 178, 238)'];
    await page.emulateMedia({ colorScheme: colorScheme === 'light' ? 'dark' : 'light' });
    await page.addInitScript(theme => localStorage.setItem('rh-theme', theme), colorScheme);
    for (const [path, header, link] of [
      ['fractures', '.topbar', 'footer a[href="../#radhelper"]'],
      ['terms', 'header', '#license-text a[href="https://radhelper.ru/"]'],
    ]) {
      await page.goto('/pages/' + path + '.html');
      await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme);
      await expect(page.locator('body')).toHaveCSS('background-color', bg);
      await expect(page.locator('main')).toHaveCSS('color', ink);
      await expect(page.locator(header)).toHaveCSS('border-bottom-color', line);
      await expect(page.locator(link)).toHaveCSS('color', accent);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
    }
  });
}

test('поиск открывает подходящий шаблон', async ({ page }) => {
  await page.goto('/#radhelper');
  const search = page.getByRole('searchbox', { name: 'Поиск' });
  await search.fill('денситометрия');

  await expect(page.getByRole('heading', { name: 'Рентгеновская денситометрия (DXA)' })).toBeVisible();
  await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/dxa.md');
  await expect(page.getByLabel(findingsLabel)).toBeEditable();
});

test('поиск по находкам и справочникам сохраняет исходное написание результатов', async ({ page }) => {
  await page.goto('/#radhelper');
  const search = page.getByRole('searchbox');
  for (const query of ['узел в лёгком', 'УЗЕЛ В ЛЕГКОМ']) {
    await search.fill(query);
    await expect(page.getByRole('heading', { name: 'Узел в лёгком', exact: true })).toBeVisible();
    await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/findings/lung-nodule.md');
  }

  const guide = page.locator('#birads-lexicon');
  for (const query of ['объёмная', 'объемная', 'обьёмная', 'обьемная', 'ОБЪЁМНАЯ']) {
    await search.fill(query + ' находка');
    await expect(guide).toHaveJSProperty('open', true);
    await expect(guide.getByText(/^Объёмная находка/)).toBeVisible();
    await expect(page.locator('#fleischner')).toBeHidden();
  }
});

test('подсказка «Поправить» видна под открытым шаблоном и в конструкторе переломов', async ({ page }) => {
  const help = page.locator('.feedback-help:visible');
  const message = 'Нашли ошибку или хотите предложить изменение? Выделите текст и нажмите «Поправить».';

  await page.goto(brainProtocol);
  const studyHelp = page.locator('#study + .feedback-help');
  await expect(studyHelp).toBeVisible();
  await expect(help).toHaveText([message]);
  await page.getByRole('tab', { name: 'Подробно', exact: true }).click();
  await expect(studyHelp).toBeVisible();

  const search = page.getByRole('searchbox');
  await search.fill('коронарный кальций');
  await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/ct-coronary-calcium.md');
  await expect(studyHelp).toBeVisible();
  await expect(help).toHaveText([message]);
  const helpBox = await studyHelp.boundingBox();
  expect(helpBox.x).toBeGreaterThanOrEqual(0);
  expect(helpBox.x + helpBox.width).toBeLessThanOrEqual(page.viewportSize().width);

  const fragment = await page.locator('#study .tpl').getByText('Сканирование выполнено с ЭКГ-синхронизацией.', { exact: true }).evaluate(line => {
    line.scrollIntoView({ block: 'center', behavior: 'instant' });
    const range = document.createRange();
    range.selectNodeContents(line);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return selection.toString().trim();
  });
  expect(fragment).toBeTruthy();
  await page.getByRole('button', { name: /Поправить/ }).click();
  await expect(page.getByLabel('Текст для Яндекс Формы')).toHaveValue(fragment);
  await page.getByRole('button', { name: 'Отмена', exact: true }).click();

  await search.fill('переломы');
  await expect(studyHelp).toBeVisible();
  await page.getByRole('link', { name: /Открыть конструктор переломов/ }).click();
  await expect(help).toHaveText([message]);
});

test('прямая ссылка открывает выбранную вкладку с доступными кнопками', async ({ page }) => {
  await page.goto(brainProtocol);
  await expect(page.getByRole('heading', { name: 'КТ головного мозга' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Кратко', selected: true })).toBeVisible();
  await expect(page).toHaveURL(/\?protocol=ct-brain-short$/);

  const reset = page.getByRole('button', { name: 'Сбросить', exact: true });
  const copy = page.getByRole('button', { name: 'Скопировать протокол', exact: true });
  await expect(reset).toBeVisible();
  await expect(copy).toBeVisible();

  const viewport = page.viewportSize();
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(viewport.width);

  const resetBox = await reset.boundingBox();
  const copyBox = await copy.boundingBox();
  const overlaps = resetBox.x < copyBox.x + copyBox.width && copyBox.x < resetBox.x + resetBox.width
    && resetBox.y < copyBox.y + copyBox.height && copyBox.y < resetBox.y + resetBox.height;
  expect(overlaps).toBe(false);
  for (const box of [resetBox, copyBox]) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  }
});

test('числовые поля краткой КТ мозга имеют подписи и отдельные области ввода', async ({ page, context, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(brainProtocol);
  const horns = page.getByRole('textbox', { name: 'Максимальная ширина передних рогов боковых желудочков, мм', exact: true });
  const skull = page.getByRole('textbox', { name: 'Максимальный внутренний поперечник черепа, мм', exact: true });
  const gca = page.getByRole('textbox', { name: 'Степень корковой атрофии по шкале GCA, 0–3 балла', exact: true });
  const fields = [horns, skull, gca];
  await expect(evansMeasurements(page)).toBeHidden();
  await expect(horns).toBeHidden();
  await ventricles(page).click();
  await evansMeasurements(page).click();
  for (const [index, field] of fields.entries()) {
    await expect(field).toHaveValue('');
    await expect(field).toHaveAttribute('placeholder', ['Рога', 'Череп', '__'][index]);
    expect(await field.evaluate(input => input.labels.length)).toBe(1);
    expect(await field.evaluate(input => input.closest('[role="button"]') === null)).toBe(true);
  }

  if (isMobile) {
    const boxes = await Promise.all(fields.map(field => field.boundingBox()));
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    const [a, b] = boxes;
    expect(Math.max(b.x - a.x - a.width, b.y - a.y - a.height)).toBeGreaterThanOrEqual(6);
    await horns.tap();
    await expect(horns).toBeFocused();
    await expect(ventricles(page)).toHaveAccessibleName('Боковые желудочки расширены, индекс Эванса __.');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }

  await evansMeasurements(page).focus();
  await page.keyboard.press('Tab');
  await expect(horns).toBeFocused();
  await page.keyboard.type('31');
  await page.keyboard.press('Tab');
  await expect(skull).toBeFocused();
  await page.keyboard.type('100');
  await expect(skull).toBeFocused();
  await expect(page.getByRole('button', { name: 'Боковые желудочки расширены, индекс Эванса 0,31.' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Как измерить индекс Эванса?' })).toBeFocused();
  await gca.focus();
  await page.keyboard.type('2');

  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await page.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(clipboard).toContain('Боковые желудочки расширены, индекс Эванса 0,31. Очагов ишемии');
  const report = await clipboard();
  expect(report).toContain('Костно-травматических изменений не выявлено. Атрофия по шкале GCA 2.');
  expect(report).toMatch(/^Внутричерепных кровоизлияний/);
  expect(report).not.toMatch(/передние рога|поперечник черепа|0–3 балла|Как измерить|ЗАКЛЮЧЕНИЕ/i);
  await page.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect.poll(clipboard).toContain('Вентрикуломегалия (индекс Эванса 0,31).');
  expect(await clipboard()).not.toContain('Атрофия по шкале GCA');

  await ventricles(page).click();
  await expect(evansMeasurements(page)).toBeHidden();
  await expect(horns).toBeHidden();
  await expect(skull).toBeHidden();
  await page.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(clipboard).toContain('Желудочки не расширены. Очагов ишемии');
  expect(await clipboard()).not.toMatch(/индекс Эванса|0,31/i);
  await page.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect.poll(clipboard).toContain('МСКТ картина без признаков острой интракраниальной патологии.');
  expect(await clipboard()).not.toMatch(/вентрикуломегалия|индекс Эванса|0,31/i);

  await ventricles(page).click();
  await expect(horns).toHaveValue('31');
  await expect(ventricles(page)).toHaveAccessibleName('Боковые желудочки расширены, индекс Эванса 0,31.');
});

test('индекс Эванса проверяет размеры и обновляет описание и заключение в подробной КТ мозга', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=ct-brain');
  await evansMeasurements(page).click();
  const horns = page.locator('#study input[data-name="Рога"]:visible');
  const skull = page.locator('#study input[data-name="Череп"]:visible');
  const template = page.locator('#study .tpl');
  const conclusion = template.locator('.tpl-conclusion');
  const protocolButton = page.locator('#study .copy');
  const conclusionButton = page.locator('#study .copy-conclusion');
  const copy = async (button, expected) => {
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await button.click();
    if (await button.innerText() === 'Всё равно скопировать') await button.click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(expected);
    return page.evaluate(() => navigator.clipboard.readText());
  };
  const missing = async () => {
    await expect(template).toContainText('Желудочки не расширены, индекс Эванса __', { useInnerText: true });
    await expect(conclusion).not.toContainText('Вентрикуломегалия', { useInnerText: true });
  };
  await expect(horns).toHaveValue('');
  await expect(skull).toHaveValue('');
  await missing();

  await skull.fill('100');
  for (const [width, index] of [['29,4', '0,29'], ['29,6', '0,30'], ['30', '0,30'], ['30,4', '0,30']]) {
    await horns.fill(width);
    await expect(template).toContainText(`Желудочки не расширены, индекс Эванса ${index}`, { useInnerText: true });
    await expect(conclusion).not.toContainText('Вентрикуломегалия', { useInnerText: true });
  }
  await horns.fill('30,6');
  await expect(template).toContainText('Боковые желудочки расширены, индекс Эванса 0,31', { useInnerText: true });
  await expect(conclusion).toContainText('Вентрикуломегалия (индекс Эванса 0,31).', { useInnerText: true });
  await copy(protocolButton, 'Боковые желудочки расширены, индекс Эванса 0,31');
  await copy(conclusionButton, 'Вентрикуломегалия (индекс Эванса 0,31).');

  await horns.clear();
  await missing();
  for (const [width, diameter] of [['180', '150'], ['32', '0'], ['0', '150'], ['-32', '150'], ['32мм', '100']]) {
    await skull.fill('100');
    await horns.fill('32');
    await expect(conclusion).toContainText('Вентрикуломегалия (индекс Эванса 0,32).', { useInnerText: true });
    await skull.fill(diameter);
    await horns.fill(width);
    await missing();
  }
  await copy(protocolButton, 'Желудочки не расширены, индекс Эванса [__]');
  expect(await copy(conclusionButton, 'МСКТ картина без признаков острой интракраниальной патологии.')).not.toContain('Вентрикуломегалия');
});

test('атлас GCA и схема Эванса загружаются при открытии своей подсказки', async ({ page }) => {
  const imageRequests = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (/^\/assets\/img\/(gca-ct\.webp|evans-index\.svg)$/.test(path)) imageRequests.push(path);
  });
  await page.goto(brainProtocol);
  const atlas = page.locator('.gca-panel img').first();
  const evans = page.locator('#evans-guide img');
  await expect(atlas).toHaveJSProperty('src', '');
  await expect(evans).toHaveJSProperty('src', '');
  expect(imageRequests).toEqual([]);

  const summary = page.getByText('Степени атрофии по GCA на КТ', { exact: true });
  await summary.click();
  await expect(atlas).toHaveJSProperty('naturalWidth', 1773);
  await expect(evans).toHaveJSProperty('src', '');
  await page.getByRole('button', { name: 'Увеличить рисунок GCA' }).click();
  const dialog = page.getByRole('dialog', { name: 'Увеличенный рисунок GCA на КТ' });
  await expect(dialog.locator('img')).toHaveJSProperty('naturalWidth', 1773);
  await dialog.getByRole('button', { name: 'Закрыть' }).click();
  await summary.click();
  await summary.click();
  await expect(atlas).toBeVisible();

  await ventricles(page).click();
  await evansMeasurements(page).click();
  await page.getByRole('button', { name: 'Как измерить индекс Эванса?' }).click();
  await expect.poll(() => evans.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  expect(imageRequests).toEqual(['/assets/img/gca-ct.webp', '/assets/img/evans-index.svg']);
});

test('памятка лаборанта загружает только свои иллюстрации при открытии', async ({ page }) => {
  const imageRequests = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (/^\/assets\/img\/(retrieve-|topo-|roi-)/.test(path)) imageRequests.push(path);
  });
  await page.goto('/?lab');
  await expect(page.locator('#catalog')).toBeHidden();
  const retrieve = page.locator('#retrieve img').first();
  const roi = page.locator('#roi img').first();
  await expect(retrieve).toHaveJSProperty('src', '');
  await expect(roi).toHaveJSProperty('src', '');
  expect(imageRequests).toEqual([]);

  await page.locator('#labLinks').getByText('Памятки и контроль качества', { exact: true }).click();
  await page.getByRole('button', { name: 'Как подтянуть старое исследование' }).click();
  await expect.poll(() => retrieve.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  await expect(roi).toHaveJSProperty('src', '');
  expect(imageRequests).toContain('/assets/img/retrieve-1.jpg');
  expect(imageRequests.every(path => path.startsWith('/assets/img/retrieve-'))).toBe(true);
});

test('SOS открывает памятки с клавиатуры и возвращает к заполненному калькулятору', async ({ page, isMobile }) => {
  await page.goto('/?lab#contrast-volume');
  const calculator = page.locator('#contrast-volume');
  const calculatorSummary = calculator.locator(':scope > summary');
  const weight = calculator.getByRole('textbox', { name: 'Вес пациента, кг', exact: true });
  await calculator.getByRole('button', { name: '350', exact: true }).click();
  await weight.fill('70');
  const result = calculator.locator('[data-pane="plain"] .w-num');
  await expect(result).toHaveText(/98/);

  const home = page.locator('#labHomeLink');
  const sos = page.getByRole('button', { name: /^SOS/ });
  if (isMobile) {
    await expect(sos).toHaveCSS('position', 'static');
    const logoBox = await home.boundingBox();
    const sosBox = await sos.boundingBox();
    const mainBox = await page.locator('main.wrap').boundingBox();
    expect(logoBox.x + logoBox.width).toBeLessThanOrEqual(sosBox.x);
    expect(sosBox.y + sosBox.height).toBeLessThanOrEqual(mainBox.y);
    expect(sosBox.x + sosBox.width).toBeLessThanOrEqual(page.viewportSize().width);
  }
  await home.focus();
  await page.keyboard.press('Tab');
  await expect(sos).toBeFocused();
  await page.keyboard.press('Enter');

  const anaphylaxis = page.locator('#sos-anaphylaxis > summary');
  const extravasation = page.locator('#sos-extravasation > summary');
  const navigation = page.getByRole('navigation', { name: 'Навигация по экстренным памяткам' });
  await expect(page).toHaveURL('/?lab#sos-anaphylaxis');
  await expect(anaphylaxis).toBeFocused();
  await expect(page.locator('#sos-anaphylaxis a[href^="tel:"]')).toHaveCount(0);
  await expect(sos).toBeHidden();
  await expect(extravasation).toBeHidden();
  await page.keyboard.press('Shift+Tab');
  await expect(navigation.getByRole('link', { name: 'Экстравазация' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(extravasation).toBeFocused();
  await expect(anaphylaxis).toBeHidden();
  await expect(page).toHaveURL('/?lab#sos-extravasation');
  await page.keyboard.press('Shift+Tab');
  await expect(navigation.getByRole('link', { name: 'Реакция на контраст' })).toBeFocused();
  // Воспроизводим запоздалый toggle прежней памятки между сменой якоря и hashchange.
  await page.evaluate(() => {
    const previousGuide = document.getElementById('sos-extravasation');
    window.addEventListener('popstate', () => {
      if (previousGuide.open) previousGuide.dispatchEvent(new Event('toggle'));
    }, { once: true });
  });
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/?lab#sos-anaphylaxis');
  await expect(anaphylaxis).toBeFocused();
  await expect(extravasation).toBeHidden();
  await page.keyboard.press('Shift+Tab');
  await expect(navigation.getByRole('link', { name: 'Экстравазация' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(navigation.getByRole('link', { name: /Расчёт объёма контраста/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/?lab#contrast-volume');
  await expect(calculatorSummary).toBeFocused();
  await expect(weight).toHaveValue('70');
  await expect(result).toHaveText(/98/);
  await expect(sos).toBeVisible();
  await expect(navigation).toBeHidden();

  // При переходе назад запоздалый toggle калькулятора не должен перезаписать адрес памятки.
  await calculator.evaluate(section => {
    window.addEventListener('popstate', () => {
      if (section.open) section.dispatchEvent(new Event('toggle'));
    }, { once: true });
  });
  await page.goBack();
  await expect(page).toHaveURL('/?lab#sos-anaphylaxis');
  await expect(anaphylaxis).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL('/?lab#contrast-volume');
  await expect(calculatorSummary).toBeFocused();
  await expect(weight).toHaveValue('70');
  await expect(result).toHaveText(/98/);

  await page.goto('/?lab#sos-extravasation');
  await page.reload();
  await expect(extravasation).toBeFocused();
  await expect(navigation.getByRole('link')).toHaveCount(1);
});

test('на обоих входах печатается выбранная экстренная памятка', async ({ page }) => {
  let printCalls = 0;
  await page.exposeFunction('recordPrint', () => { printCalls++; });
  await page.addInitScript(() => { window.print = () => window.recordPrint(); });

  for (const [url, id] of [
    ['/#sos-anaphylaxis', 'sos-anaphylaxis'],
    ['/?lab', 'sos-anaphylaxis'],
    ['/?lab', 'sos-extravasation'],
  ]) {
    await page.emulateMedia({ media: 'screen' });
    await page.goto(url);
    if (url === '/?lab') {
      await page.locator(`#sosLinks button[data-id="${id}"]`).click();
    }
    const guide = page.locator('#' + id);
    if (url === '/?lab') await expect(guide.locator('summary')).toBeFocused();
    const print = guide.getByRole('button', { name: /Распечатать на стену/ });
    const anaphylaxisText = id === 'sos-anaphylaxis' ? [
      'Памятка для взрослых и детей с подозрением на анафилаксию после введения контраста.',
      'Дети до 6 лет — 0,15 мг = 0,15 мл.',
      'Дети 6–12 лет — 0,3 мг = 0,3 мл.',
      'Взрослые — 0,5 мг = 0,5 мл.',
      'В КР 263_2 отдельный максимум для детей старше 12 лет не указан. Дозу определяет врач.',
    ] : [];
    for (const line of anaphylaxisText) await expect(guide.getByText(line, { exact: true })).toBeVisible();
    await expect(print).toBeVisible();
    const expectedCalls = printCalls + 1;
    await print.click();
    await expect.poll(() => printCalls).toBe(expectedCalls);
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('body')).toHaveClass(/\bprint-sos\b/);
    await expect(page.locator('.print-me')).toHaveCount(1);
    await expect(guide).toHaveClass(/\bprint-me\b/);
    await expect(guide.locator('.body')).toBeVisible();
    await expect(page.locator('header')).toBeHidden();
    await expect(page.locator('#sosSwitch')).toBeHidden();
    await expect(page.locator('#list + .feedback-help')).toBeHidden();
    await expect(page.locator('details.sec.sos:not(.print-me)')).toBeHidden();
    await expect(print).toBeHidden();
    for (const line of anaphylaxisText) await expect(guide.getByText(line, { exact: true })).toBeVisible();

    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(page.locator('body')).not.toHaveClass(/\bprint-sos\b/);
    await expect(page.locator('.print-me')).toHaveCount(0);
    await expect(print).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
    if (url === '/?lab') await expect(page.locator('#sosSwitch')).toBeVisible();
  }
});

test('вложенная подсказка ждёт открытия всех родительских разделов', async ({ page }) => {
  await page.route('**/content/guides/knee-jsw.md', route => route.fulfill({
    contentType: 'text/plain; charset=utf-8', body: '# Суставная щель\n\n![Схема суставной щели](img/evans-index.svg)',
  }));
  await page.route('**/content/guides/kellgren.md', route => route.fulfill({
    contentType: 'text/plain; charset=utf-8', body: '# Степени артроза\n\n![Рентгенограмма колена](assets/img/kellgren-knee/kl-1.jpg)',
  }));
  await page.goto('/?protocol=xr-knee');
  const hints = page.locator('.study-hints');
  const first = hints.getByAltText('Схема суставной щели');
  const second = hints.getByAltText('Рентгенограмма колена');
  await expect(first).toHaveJSProperty('src', '');
  await expect(second).toHaveJSProperty('src', '');
  await hints.locator(':scope > summary').click();
  await expect(first).toHaveAttribute('src', 'assets/img/evans-index.svg');
  await expect(second).toHaveJSProperty('src', '');
  await hints.getByText('Степени артроза', { exact: true }).click();
  await expect(second).toHaveAttribute('src', 'assets/img/kellgren-knee/kl-1.jpg');
});

test('плоскостопие для ВВК показывает критерии статьи 68 и копирует выбранную стадию артроза', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const stages = 'Артроз суставов стопы — стадии по Расписанию';
  const criteria = 'Для ВВК стадию определяют по пояснениям к статье 68 Расписания болезней.';

  await page.goto('/#flatfoot');
  const guide = page.locator('#flatfoot');
  await expect(guide.getByRole('heading', { name: stages })).toBeVisible();
  await expect(guide.getByText(criteria, { exact: true })).toBeVisible();

  await page.goto('/?protocol=xr-feet-flat');
  const hints = page.locator('.study-hints');
  await expect(hints).toHaveJSProperty('open', false);
  await hints.locator(':scope > summary').click();
  await expect(hints.getByRole('heading', { name: stages })).toBeVisible();
  await expect(hints.getByText(criteria, { exact: true })).toBeVisible();

  const form = page.locator('#study .tpl');
  const archHints = [
    ['Продольный свод · построение угла', 'flatfoot-longitudinal', /Угол 5.*Высота h/, 'рис. 2а'],
    ['Поперечный свод · построение углов', 'flatfoot-transverse', /α \(HVA\).*β \(IMA\)/, 'рис. 2а'],
  ];
  for (const [label, file, angles, source] of archHints) {
    const summary = form.locator(`summary[data-update-target="details:${label}"]`);
    await expect(summary).toContainText(label);
    const details = summary.locator('..');
    const image = details.getByRole('img', { includeHidden: true });
    await expect(details).toHaveJSProperty('open', false);
    await expect(image).not.toHaveAttribute('src', /./);
    await summary.click();
    await expect(image).toHaveAttribute('src', 'assets/img/' + file + '.jpg');
    await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
    await expect(details.getByText(angles)).toBeVisible();
    await expect(details.getByRole('link', { name: new RegExp(source) })).toBeVisible();
    await expect(details.getByRole('link', { name: 'CC BY 4.0' })).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  const conclusion = page.getByRole('region', { name: 'Заключение' });
  await expect(conclusion).not.toContainText('Деформирующий артроз', { useInnerText: true });
  await form.getByRole('button', { name: 'суставные щели прослеживаются на всём протяжении, не сужены, краевых костных разрастаний нет', exact: true }).click();
  await form.getByRole('button', { name: /^суставные щели сужены менее чем на 50%/ }).click();
  const arthritis = 'Деформирующий артроз суставов среднего отдела обеих стоп II стадии.';
  await expect(conclusion).toContainText(/Деформирующий артроз суставов среднего отдела\s+II стадии\./, { useInnerText: true });

  const fields = form.locator('input[placeholder="__"]:visible');
  const angles = ['130', '130', '8', '12', '8', '12'];
  await expect(fields).toHaveCount(angles.length);
  for (const [index, angle] of angles.entries()) await fields.nth(index).fill(angle);
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());

  await page.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(clipboard).toContain('суставные щели сужены более чем на 50%');
  expect(await clipboard()).toContain('по критериям пояснений к статье 68');
  expect(await clipboard()).not.toMatch(/Высота h|HVA|CC BY/);

  await page.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect.poll(clipboard).toContain(arthritis);
  expect(await clipboard()).not.toMatch(/косинск|koss?insk/i);
});

test('плоскостопие для ВВК пересчитывает заключение по каждой стопе', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=xr-feet-flat');
  const form = page.locator('#study .tpl');
  const conclusion = page.getByRole('region', { name: 'Заключение' });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const copyConclusion = page.getByRole('button', { name: 'Скопировать заключение', exact: true });
  const measurements = [
    ['Угол продольного свода правой стопы, градусы', '140,5'],
    ['Угол продольного свода левой стопы, градусы', '155.1'],
    ['Межплюсневый угол I–II правой стопы, градусы', '9'],
    ['Угол отклонения I пальца правой стопы, градусы', '25'],
    ['Межплюсневый угол I–II левой стопы, градусы', '15'],
    ['Угол отклонения I пальца левой стопы, градусы', '30'],
  ];
  const mismatch = 'Правая стопа: угол между I и II плюсневыми костями ниже порога I степени, угол отклонения I пальца — II степени поперечного плоскостопия.';
  const transverseLeft = 'Поперечное плоскостопие II степени левой стопы.';
  await expect(conclusion).not.toContainText(/не снижен|не выявлено|степени/, { useInnerText: true });
  for (const [label, value] of measurements) await form.getByRole('textbox', { name: label }).fill(value);
  await form.getByRole('button', { name: '+ высота справа', exact: true }).click();
  await form.getByRole('button', { name: /высота свода/ }).locator('input').fill('24');
  await form.getByRole('button', { name: 'суставные щели прослеживаются на всём протяжении, не сужены, краевых костных разрастаний нет', exact: true }).click();
  const arthritis = 'Деформирующий артроз суставов среднего отдела обеих стоп I стадии.';

  await copyConclusion.click();
  await expect.poll(clipboard).toContain(mismatch);
  let text = await clipboard();
  expect(text).toContain('Продольное плоскостопие II степени правой стопы.');
  expect(text).toContain('Продольное плоскостопие III степени левой стопы.');
  expect(text).toContain(transverseLeft);
  expect(text).toContain(arthritis);

  await page.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(clipboard).toContain('140,5°, высота свода 24 мм');
  expect(await clipboard()).toContain('155.1°');

  await form.getByRole('textbox', { name: measurements[2][0] }).clear();
  await copyConclusion.click();
  await expect.poll(clipboard).toContain(transverseLeft);
  text = await clipboard();
  expect(text).not.toContain(mismatch);
  expect(text).toContain(arthritis);

  await conclusion.getByRole('button', { name: 'Продольное плоскостопие II степени правой стопы.', exact: true }).click();
  await conclusion.getByRole('button', { name: 'Продольный свод правой стопы не снижен.', exact: true }).click();
  const manual = 'Продольное плоскостопие I степени правой стопы.';
  await form.getByRole('textbox', { name: measurements[0][0] }).fill('156');
  await expect(conclusion.getByRole('button', { name: manual, exact: true })).toBeVisible();

  await form.getByRole('button', { name: /^боковых проекциях/ }).click();
  await copyConclusion.click();
  await expect.poll(clipboard).toContain('Исследование выполнено без нагрузки, степень плоскостопия по нему не определяется.');
  text = await clipboard();
  expect(text).not.toMatch(/(?:Продольное|Поперечное) плоскостопие [IV]/);
  expect(text).toContain(arthritis);
  await form.getByRole('button', { name: 'боковых и прямых проекциях без нагрузки (лёжа)', exact: true }).click();
  await expect(conclusion.getByRole('button', { name: manual, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('плоскостопие для ВВК копирует HVA независимо для каждой стопы и очищает углы при сбросе', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=xr-feet-flat');
  const field = name => page.getByRole('textbox', { name, exact: true });
  const rightHVA = field('Угол отклонения I пальца правой стопы, градусы');
  const leftHVA = field('Угол отклонения I пальца левой стопы, градусы');
  const rightIMA = field('Межплюсневый угол I–II правой стопы, градусы');
  const leftIMA = field('Межплюсневый угол I–II левой стопы, градусы');
  const copy = page.getByRole('button', { name: 'Скопировать протокол', exact: true });
  const copyConclusion = page.getByRole('button', { name: 'Скопировать заключение', exact: true });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const right = 'справа — угол отклонения I пальца 19,5°';
  const left = 'слева — угол отклонения I пальца 25.5°';
  const transverseDegree = /[Пп]оперечно(?:е|го) плоскостопи|ниже порога/;

  for (const input of [rightHVA, leftHVA, rightIMA, leftIMA]) await expect(input).toHaveValue('');
  await field('Угол продольного свода правой стопы, градусы').fill('135');
  await field('Угол продольного свода левой стопы, градусы').fill('145');
  await rightHVA.fill('19,5');
  await copy.click();
  await expect.poll(clipboard).toContain(right + '.');
  expect(await clipboard()).not.toMatch(/слева — угол отклонения|угол между I и II плюсневыми|\[__\]/);

  await rightHVA.clear();
  await leftHVA.fill('25.5');
  await copy.click();
  await expect.poll(clipboard).toContain(left + '.');
  expect(await clipboard()).not.toMatch(/справа — угол отклонения|угол между I и II плюсневыми|\[__\]/);

  await rightHVA.fill('19,5');
  await copy.click();
  await expect.poll(clipboard).toContain(right + ';\n' + left + '.');
  expect(await clipboard()).not.toMatch(/угол между I и II плюсневыми|\[__\]/);
  await copyConclusion.click();
  await expect.poll(clipboard).toContain('Продольное плоскостопие II степени левой стопы.');
  expect(await clipboard()).not.toMatch(transverseDegree);

  await rightIMA.fill('12');
  await leftIMA.fill('15');
  await copy.click();
  await expect.poll(clipboard).toContain(
    'справа — угол между I и II плюсневыми костями 12°, угол отклонения I пальца 19,5°;\n' +
    'слева — угол между I и II плюсневыми костями 15°, угол отклонения I пальца 25.5°.'
  );
  await copyConclusion.click();
  await expect.poll(clipboard).toContain('Поперечное плоскостопие I степени правой стопы.');
  expect(await clipboard()).toContain('Поперечное плоскостопие II степени левой стопы.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  for (const input of [rightHVA, leftHVA, rightIMA, leftIMA]) await expect(input).toHaveValue('');
  await copy.click();
  await page.getByRole('button', { name: 'Всё равно скопировать', exact: true }).click();
  await expect.poll(clipboard).toContain('Костно-деструктивных и костно-травматических изменений не выявлено.');
  expect(await clipboard()).not.toMatch(/Поперечный свод|угол отклонения I пальца|угол между I и II плюсневыми/);
});

test('свободное описание конкрементов копируется по органам и сторонам и очищается при сбросе', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=ct-kidneys');
  const right = 'правой почки';
  const left = 'левой почки';
  const ureters = 'мочеточников';
  const mode = scope => page.locator(`[data-update-target="toggle:свободное описание конкрементов ${scope}"]`);
  const field = scope => page.getByRole('textbox', { name: 'Конкременты ' + scope, exact: true });
  const copy = page.getByRole('button', { name: 'Скопировать протокол', exact: true });
  const copyConclusion = page.getByRole('button', { name: 'Скопировать заключение', exact: true });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const rightNormal = 'Конкременты в чашечно-лоханочной системе правой почки не определяются.';
  const leftNormal = 'Конкременты в чашечно-лоханочной системе левой почки не определяются.';
  const uretersNormal = 'Конкременты в мочеточниках не определяются.';

  await expect(field(right)).toBeHidden();
  await mode(right).click();
  await expect(field(right)).toHaveValue('');
  await expect(field(left)).toBeHidden();
  await copy.click();
  await expect.poll(clipboard).toContain(leftNormal);
  expect(await clipboard()).not.toContain(rightNormal);
  expect(await clipboard()).not.toMatch(/^Конкременты:/m);

  await field(right).fill('Два конкремента до 7 мм в нижней чашечке.');
  await mode(left).click();
  await expect(field(left)).toHaveValue('');
  await field(left).fill('Конкремент 3 мм в средней чашечке.');
  await mode(ureters).click();
  await field(ureters).fill('Конкремент 4 мм в нижней трети левого мочеточника.');

  await copy.click();
  await expect.poll(clipboard).toContain('Конкременты: Конкремент 4 мм в нижней трети левого мочеточника.');
  const report = await clipboard();
  expect(report).toMatch(/Правая почка[\s\S]*Конкременты: Два конкремента до 7 мм в нижней чашечке\.[\s\S]*Левая почка[\s\S]*Конкременты: Конкремент 3 мм в средней чашечке\.[\s\S]*Мочеточники не расширены\.\nКонкременты: Конкремент 4 мм/);
  expect(report.match(/^Конкременты:/gm)).toHaveLength(3);
  for (const normal of [rightNormal, leftNormal, uretersNormal]) expect(report).not.toContain(normal);
  await copyConclusion.click();
  await expect.poll(clipboard).toContain('ЧЛС не расширены.');
  expect(await clipboard()).not.toMatch(/Конкременты в (?:почках|мочеточниках) не выявлены/);

  await mode(right).click();
  await copy.click();
  await expect.poll(clipboard).toContain(rightNormal);
  expect(await clipboard()).not.toContain('Два конкремента до 7 мм');
  expect(await clipboard()).toContain('Конкремент 3 мм в средней чашечке.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await copy.click();
  await expect.poll(clipboard).toContain(uretersNormal);
  expect(await clipboard()).toContain(leftNormal);
  expect(await clipboard()).not.toMatch(/^Конкременты:/m);
  for (const scope of [right, left, ureters]) {
    await expect(field(scope)).toBeHidden();
    await mode(scope).click();
    await expect(field(scope)).toHaveValue('');
  }
});

test('протокол и заключение копируются отдельно в буфер обмена', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=mmg-ds');
  const finding = 'Дополнительная находка для проверки копирования.';
  await page.getByLabel(findingsLabel).fill(finding);
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());

  await page.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(clipboard).toContain(finding);
  const protocol = await clipboard();
  expect(protocol).toContain('Рекомендации: контрольная маммография через 12 месяцев.');
  expect(protocol).not.toContain('Нашли ошибку');
  expect(protocol).not.toMatch(/заключение:/i);

  await page.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect.poll(clipboard).toBe('Левая молочная железа: BI-RADS 1.\nПравая молочная железа: BI-RADS 1.');
});

test('сброс очищает текущую вкладку и сохраняет ввод в соседней', async ({ page }) => {
  const guidesReady = Promise.withResolvers();
  await page.route('**/content/guides/order.txt', async route => {
    await guidesReady.promise;
    await route.continue();
  });

  await page.goto(brainProtocol);
  const hint = page.locator('#study .hints details').first();
  await expect(hint).toHaveAttribute('open', '');
  guidesReady.resolve();
  await expect(page.locator('#list > details.sec').first()).toBeAttached();

  // Открытие подсказки после загрузки справочников не меняет адрес шаблона.
  await hint.evaluate(async details => {
    for (const open of [false, true]) {
      await new Promise(resolve => {
        details.addEventListener('toggle', resolve, { once: true });
        details.open = open;
      });
    }
  });
  await expect(page).toHaveURL(brainProtocol);

  const horns = page.locator('#study input[data-name="Рога"]:visible');
  const findings = page.getByLabel(findingsLabel);
  const short = page.getByRole('tab', { name: 'Кратко' });
  const detailed = page.getByRole('tab', { name: 'Подробно' });

  await ventricles(page).click();
  await evansMeasurements(page).click();
  await horns.fill('23');
  await findings.fill('Ввод в кратком варианте.');
  await detailed.click();
  await evansMeasurements(page).click();
  await horns.fill('28');
  await findings.fill('Ввод в подробном варианте.');
  await short.click();

  await expect(horns).toHaveValue('23');
  await expect(findings).toHaveValue('Ввод в кратком варианте.');
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(evansMeasurements(page)).toBeHidden();
  await expect(evansMeasurements(page).locator('..')).toHaveJSProperty('open', false);
  await ventricles(page).click();
  await evansMeasurements(page).click();
  await expect(horns).toHaveValue('');
  await expect(findings).toHaveValue('');
  await expect(page).toHaveURL(/\?protocol=ct-brain-short$/);

  await detailed.click();
  await expect(horns).toHaveValue('28');
  await expect(findings).toHaveValue('Ввод в подробном варианте.');
});

test('CAC-DRS не занимает строку до расчёта и появляется в обеих копиях при четырёх нулях', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=ct-coronary-calcium');
  const study = page.locator('#study');
  const field = vessel => study.locator('input[data-name="CAC ' + vessel + '"]');
  const result = study.locator('.tpl > .ln').filter({ has: page.locator('.calc') });
  const conclusion = study.locator('.tpl-conclusion > .ln').filter({ has: page.locator('.calc') });
  const age = study.locator('.tpl > .ln').filter({ hasText: 'Коронарный возраст' });
  const ageGap = () => study.evaluate(study => {
    const row = name => study.querySelector('input[data-name="CAC ' + name + '"]').closest('.ln');
    const rca = row('RCA').getBoundingClientRect();
    const lcx = row('LCx').getBoundingClientRect();
    const age = [...study.querySelectorAll('.tpl > .ln')].find(row => row.textContent.includes('Коронарный возраст'));
    return age.getBoundingClientRect().top - rca.bottom - (rca.top - lcx.bottom);
  });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await expect(field('RCA')).toBeVisible();
  await expect(result).toHaveCount(1);
  await expect(result).toBeHidden();
  await expect(conclusion).toBeHidden();
  await expect.poll(ageGap).toBeLessThan(1);

  await age.getByRole('textbox').fill('64');
  for (const vessel of ['LM', 'LAD', 'LCx']) await field(vessel).fill('0');
  await expect(result).toBeHidden();
  await expect.poll(ageGap).toBeLessThan(1);

  await field('RCA').fill('0');
  const zero = 'Суммарный индекс Агатстона — 0. Коронарный кальциноз не выявлен (CAC-DRS A0).';
  await expect(result).toHaveText(zero);
  await expect(conclusion).toContainText(zero);
  await expect.poll(ageGap).toBeGreaterThan(1);
  await study.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(clipboard).toContain('Правая коронарная артерия (RCA) — 0.\n' + zero + '\nКоронарный возраст — 64.');
  await study.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect.poll(clipboard).toBe('МСКТ картина: ' + zero);

  await field('RCA').fill('12,5');
  await expect(result).toContainText('Суммарный индекс Агатстона — 12,5. Коронарный кальциноз (CAC-DRS A1/N1).');
  await expect(conclusion).toContainText('CAC-DRS A1/N1');
  await field('RCA').clear();
  await expect(result).toBeHidden();
  await expect(conclusion).toBeHidden();
  await expect.poll(ageGap).toBeLessThan(1);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});
