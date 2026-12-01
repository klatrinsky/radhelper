const { test, expect } = require('@playwright/test');

const url = '/tests/manual/lung-axial/';
const slice = (page, id) => page.locator(`[data-slice="${id}"]`);
const segment = (container, id) => container.locator(`[data-segment="${id}"]`);

test('осевые уровни используют анатомические зоны обеих сторон и рентгенологическую ориентацию', async ({ page }) => {
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Сегменты лёгких на аксиальных срезах');
  const poster = page.locator('svg#axial-slices');
  await expect(page.locator('.axial-viewer svg')).toHaveCount(1);
  await expect(poster.locator(':scope > [data-slice]:visible')).toHaveCount(7);
  const narrow = page.viewportSize().width <= 700;
  await expect(poster).toHaveAttribute('viewBox', narrow ? '0 0 640 3024' : '0 0 1280 1728');
  await expect(slice(page, 'arch')).toHaveAttribute('transform', narrow ? 'translate(0 432)' : 'translate(640 0)');
  const review = await poster.evaluate(gallery => {
    const present = new Set();
    const errors = [];
    for (const figure of gallery.children) {
      const marker = name => figure.querySelector(`[data-orientation="${name}"]`);
      if (+marker('right').getAttribute('x') >= +marker('left').getAttribute('x')) errors.push('стороны');
      if (+marker('anterior').getAttribute('y') >= +marker('posterior').getAttribute('y')) errors.push('перед/зад');
      for (const zone of figure.querySelectorAll('[data-segment]')) {
        const { segment } = zone.dataset;
        present.add(segment);
        const label = zone.querySelector('text');
        const x = +label.getAttribute('x');
        const y = +label.getAttribute('y');
        if ((x < 320) !== segment.startsWith('right-') ||
          !zone.querySelector('path').isPointInFill(new DOMPoint(x, y))) {
          errors.push(`${figure.dataset.slice}: ${segment}`);
        }
      }
    }
    return {
      errors,
      missing: window.RH_LUNG_LOCATION.segments.filter(segment => !present.has(segment.id)).map(segment => segment.id),
      total: present.size
    };
  });
  expect(review).toEqual({ errors: [], missing: [], total: 18 });
  await expect(slice(page, 'apices').locator('[data-segment]')).toHaveCount(2);
  await expect(segment(slice(page, 'bases'), 'right-s7')).toBeVisible();
  await expect(segment(slice(page, 'bases'), 'left-s7+8')).toBeVisible();
});

test('общий выбор повторяется во всех группах SVG и в списке, тема и сброс работают', async ({ page, hasTouch }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(url);
  const selected = page.locator('#axial-selection');
  const reset = page.getByRole('button', { name: 'Сбросить', exact: true });
  await expect(selected).toHaveText('Сегменты не выбраны.');
  await expect(reset).toBeDisabled();

  const rightApex = segment(slice(page, 'apices'), 'right-s1');
  const leftApex = segment(slice(page, 'apices'), 'left-s1+2');
  if (hasTouch) await rightApex.locator('path').tap();
  else await rightApex.press('Enter');
  await leftApex.press('Space');
  await expect(rightApex).toHaveAttribute('aria-pressed', 'true');
  await expect(leftApex).toHaveAttribute('aria-pressed', 'true');
  await expect(selected.getByRole('listitem')).toHaveCount(2);

  await expect(segment(slice(page, 'arch'), 'right-s1')).toHaveAttribute('aria-pressed', 'true');
  await expect(segment(slice(page, 'arch'), 'left-s1+2')).toHaveAttribute('aria-pressed', 'true');
  await segment(slice(page, 'arch'), 'right-s3').press('Enter');
  await expect(selected.getByText('S3 · Передний', { exact: true })).toBeVisible();

  await expect(segment(slice(page, 'carina'), 'right-s3')).toHaveAttribute('aria-pressed', 'true');
  await expect(segment(slice(page, 'hila'), 'left-s3')).toHaveAttribute('aria-pressed', 'false');
  await page.getByText('Выбрать из списка', { exact: true }).click();
  const catalogRight = segment(page.locator('#axial-catalog'), 'right-s3');
  await expect(catalogRight).toHaveAttribute('aria-pressed', 'true');
  await catalogRight.click();
  await expect(segment(slice(page, 'arch'), 'right-s3')).toHaveAttribute('aria-pressed', 'false');
  await expect(segment(slice(page, 'carina'), 'right-s3')).toHaveAttribute('aria-pressed', 'false');

  const theme = page.getByRole('combobox', { name: 'Тема', exact: true });
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(243, 246, 246)');
  await theme.selectOption('dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 28, 32)');
  await expect(page.locator('#axial-slices [data-segment][aria-pressed="true"]')).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await reset.click();
  await expect(selected).toHaveText('Сегменты не выбраны.');
  await expect(page.locator('[data-segment][aria-pressed="true"]')).toHaveCount(0);
  await expect(reset).toBeDisabled();
});
