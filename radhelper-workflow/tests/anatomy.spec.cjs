const { expect, test } = require('@playwright/test');

const areas = [
  ['Голова', ['ct-brain', 'ct-sinus', 'ct-perfusion']],
  ['Шея', ['ct-neck', 'cta-bca']],
  ['Грудная клетка', ['cta-pulmonary', 'cta-aorta-thoracic']],
  ['Живот', ['ct-abdomen', 'ct-enterography', 'cta-aorta-abdominal']],
  ['Грудь + живот', ['cta-aorta-full']],
  ['Нижние конечности', ['cta-legs']],
];

async function activate(locator, hasTouch) {
  if (hasTouch) await locator.tap();
  else await locator.click();
}

test('схема открывает все карты через выбор зоны мышью или касанием', async ({ page, baseURL, hasTouch }) => {
  const { loadCatalog } = await import('../js/catalog.mjs');
  const catalog = await loadCatalog({ includeDrafts: true });
  const origin = new URL(baseURL).origin;
  const external = [];
  await page.route('**/*', route => {
    const url = route.request().url();
    if (new URL(url).origin === origin) return route.continue();
    external.push(url);
    return route.abort();
  });
  expect(areas.flatMap(([, ids]) => ids).sort()).toEqual(catalog.map(study => study.id).sort());
  const panel = page.locator('#anatomy-panel');
  const map = page.getByRole('group', { name: 'Анатомические области' });

  for (const [name, ids] of areas) {
    for (const id of ids) {
      await page.goto('./');
      await expect(panel).toBeHidden();
      const zone = map.getByRole('button', { name, exact: true });
      await expect(zone).toHaveAttribute('aria-expanded', 'false');
      await activate(zone.locator('.anatomy-label'), hasTouch);
      await expect(page).toHaveURL(baseURL);
      await expect(zone).toHaveAttribute('aria-expanded', 'true');
      await expect(panel.getByRole('heading', { name })).toBeVisible();
      await expect(panel.getByRole('link')).toHaveCount(ids.length);
      const { title } = catalog.find(study => study.id === id);
      await activate(panel.getByRole('link', { name: title, exact: true }), hasTouch);
      await expect(page).toHaveURL(baseURL + '?study=' + id);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    }
  }
  expect(external).toEqual([]);
});

test('наведение, выбор и закрытие карточки работают в обеих темах', async ({ page, hasTouch }) => {
  await page.goto('./');
  const map = page.locator('.anatomy-map');
  const head = map.getByRole('button', { name: 'Голова' });
  const shape = head.locator('.anatomy-region');
  const torso = map.getByRole('button', { name: 'Грудь + живот' });
  const chest = map.getByRole('button', { name: 'Грудная клетка' }).locator('.anatomy-region');
  const abdomen = map.getByRole('button', { name: 'Живот', exact: true }).locator('.anatomy-region');
  const panel = page.locator('#anatomy-panel');

  const palette = new Set();
  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme });
    const fill = () => shape.evaluate(element => getComputedStyle(element).fill);
    const neutral = await fill();
    expect(palette.has(neutral)).toBe(false);
    palette.add(neutral);
    let hover;
    if (!hasTouch) {
      await shape.hover();
      hover = await fill();
      expect(hover).not.toBe(neutral);
      await expect(panel).toBeHidden();
    }
    await activate(shape, hasTouch);
    const selected = await fill();
    expect(selected).not.toBe(neutral);
    if (!hasTouch) expect(selected).not.toBe(hover);

    await activate(torso.locator('.anatomy-label'), hasTouch);
    await expect(head).toHaveAttribute('aria-expanded', 'false');
    await expect(torso).toHaveAttribute('aria-expanded', 'true');
    await expect(chest).toHaveCSS('fill', selected);
    await expect(abdomen).toHaveCSS('fill', selected);
    const mapBox = await map.boundingBox();
    const panelBox = await panel.boundingBox();
    if (page.viewportSize().width >= 981) {
      expect(panelBox.x).toBeGreaterThanOrEqual(mapBox.x + mapBox.width);
    } else {
      expect(panelBox.y).toBeGreaterThanOrEqual(mapBox.y + mapBox.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(page.viewportSize().width);

    await activate(torso.locator('.anatomy-label'), hasTouch);
    await expect(panel).toBeHidden();
    await activate(shape, hasTouch);
    await activate(page.getByText('Выберите область на схеме'), hasTouch);
    await expect(panel).toBeHidden();
    await activate(shape, hasTouch);
    await activate(panel.getByRole('button', { name: 'Закрыть' }), hasTouch);
    await expect(panel).toBeHidden();
    await expect(head).toHaveAttribute('aria-expanded', 'false');
    await expect(head).toBeFocused();
  }
});

test('Tab, Enter, пробел и Escape управляют схемой и ссылками', async ({ page }) => {
  await page.goto('./');
  const map = page.locator('.anatomy-map');
  const head = map.getByRole('button', { name: 'Голова' });
  const neck = map.getByRole('button', { name: 'Шея' });
  const panel = page.locator('#anatomy-panel');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Перейти к содержанию' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'LabHelper — на главную' })).toBeFocused();
  const toolNav = page.getByRole('navigation', { name: 'Инструменты LabHelper' });
  for (const name of ['Карты КТ', 'Объём контраста', 'Расчёт СКФ', 'Доза КТ']) {
    await page.keyboard.press('Tab');
    await expect(toolNav.getByRole('link', { name, exact: true })).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(head).toBeFocused();
  await expect(head.locator('.anatomy-label')).toHaveCSS('stroke-dasharray', '4px, 2px');
  await expect(panel).toBeHidden();

  await page.keyboard.press('Space');
  await expect(panel.getByRole('heading', { name: 'Голова' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('button', { name: 'Закрыть' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(head).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(neck).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel.getByRole('heading', { name: 'Шея' })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('link', { name: 'КТ органов шеи' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\?study=ct-neck$/);
});
