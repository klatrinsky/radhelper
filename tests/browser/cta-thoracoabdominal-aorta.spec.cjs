const { test, expect } = require('@playwright/test');

const id = 'cta-thoracoabdominal-aorta';
const url = '/?protocol=' + id;
const title = 'МСКТ-ангиография грудной и брюшной аорты';
const mark = 'protocol:' + id;

test('объединённая КТА открывается по прямой ссылке, копирует только внесённую оценку и сбрасывается', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(url);

  const study = page.locator('#study');
  const copyReport = study.getByRole('button', { name: 'Скопировать протокол', exact: true });
  const copyConclusion = study.getByRole('button', { name: 'Скопировать заключение', exact: true });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const switcher = name => study.locator('[data-update-target="toggle:' + name + '"]');
  const field = name => switcher(name).locator('input:visible');

  await expect(study).toHaveAttribute('data-src', 'content/templates/' + id + '.md');
  await expect(study.getByRole('heading', { name: title, exact: true })).toBeVisible();
  const thickness = study.locator('input.fld:visible').first();
  await expect(thickness).toHaveValue('0,8');
  await copyReport.click();
  await expect.poll(clipboard).toContain('Толщина реконструированных срезов 0,8 мм.');
  expect(await clipboard()).not.toMatch(/\[__\]|не выявлено|проходим|без стенозов|получено|реакций/);

  await thickness.fill('1');
  for (const section of ['Измерения грудной аорты', 'Измерения брюшной аорты']) {
    const summary = page.locator(`summary[data-update-target="details:${section}"]`);
    await expect(summary.locator('..')).toHaveJSProperty('open', false);
    await summary.click();
  }
  for (const [level, size] of [['синусы Вальсальвы', '34,5'], ['аорта ниже почечных артерий', '19']]) {
    await switcher(level).click();
    await expect(field(level)).toHaveValue('');
    const measurements = switcher(level).locator('xpath=ancestor::details');
    await measurements.locator('summary').click();
    await copyReport.click();
    await expect(measurements).toHaveJSProperty('open', true);
    await expect(field(level)).toBeFocused();
    await field(level).fill(size);
    await study.getByRole('button', { name: 'Всё равно скопировать', exact: true }).click();
  }
  await switcher('грудной отдел').click();
  const normal = 'КТ-признаков аневризматического расширения и расслоения грудной аорты не выявлено.';
  await expect(switcher('грудной отдел')).toHaveAccessibleName(normal);
  await copyReport.click();
  await expect.poll(clipboard).toContain(normal);
  expect(await clipboard()).toContain('Толщина реконструированных срезов 1 мм.');
  expect(await clipboard()).toContain('Диаметр синусов Вальсальвы 34,5 мм.');
  expect(await clipboard()).toContain('Ниже почечных артерий диаметр аорты 19 мм.');

  await switcher('грудной отдел').click();
  const aortaFinding = 'Кальцинированная бляшка в дистальном отделе дуги аорты толщиной 4 мм.';
  await field('грудной отдел').fill(aortaFinding);
  const iliac = switcher('левые подвздошные артерии');
  await iliac.click();
  await expect(iliac).toHaveAccessibleName(/Левая общая, наружная и внутренняя подвздошные артерии проходимы/);
  await iliac.click();
  const iliacFinding = 'стеноз устья левой общей подвздошной артерии до 40%';
  await field('левые подвздошные артерии').fill(iliacFinding);

  await copyConclusion.click();
  await expect.poll(clipboard).toBe(aortaFinding + '\nПодвздошные артерии слева: ' + iliacFinding + '.');
  await copyReport.click();
  await expect.poll(clipboard).toContain('Слева: ' + iliacFinding + '.');
  expect(await clipboard()).toContain(aortaFinding);
  expect(await clipboard()).not.toMatch(/не выявлено|\[__\]|×/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  const hint = study.getByText('Выберите плоскость двойной косой реконструкции', { exact: false });
  await expect(hint).toBeHidden();
  await study.getByText('Подсказки', { exact: true }).click();
  await expect(hint).toBeVisible();
  await study.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(thickness).toHaveValue('0,8');
  await expect(field('синусы Вальсальвы')).toHaveCount(0);
  await expect(field('грудной отдел')).toHaveCount(0);
  await expect(page).toHaveURL(url);
});

test('обновлённый шаблон виден в каталоге, поиске и новостях отдельно от КТА грудной аорты', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-07T12:00:00+03:00'));
  await page.goto('/?updates#release-2026-12-04');
  const release = page.locator('#newsArchive #release-2026-12-04');
  await expect(release.locator('.news-badge')).toBeVisible();
  await release.locator('a[href="./' + url.slice(1) + '"]').first().click();
  await expect(page).toHaveURL(url);
  await expect(page.locator('#study h2 .update-badge')).toHaveText('Обновлено');
  await page.goto('/');

  const catalog = page.locator('#catalog');
  await catalog.getByText('Все инструменты', { exact: true }).click();
  await catalog.getByText('Компьютерная томография и ангиография', { exact: true }).click();
  await expect(catalog.locator('a[data-update-item="' + mark + '"] .update-badge')).toHaveText('Обновлено');
  await expect(catalog.getByRole('link', { name: 'КТ-ангиография грудной аорты', exact: true })).toBeVisible();

  await page.getByRole('searchbox').fill(title);
  await expect(page.locator('#study h2 .update-badge')).toHaveText('Обновлено');
  await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/' + id + '.md');
});
