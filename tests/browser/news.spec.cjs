const { join } = require('node:path');
const { test, expect } = require('@playwright/test');
const { captureNewsScreenshot } = require('../../scripts/news-screenshot.cjs');

const existingImage = 'assets/img/news/feature-updates.png';
const thumbnail = '.news-thumbnail';
const feed = page => page.locator('#news');
const release = (title, date, week, summary, contents, id = '') =>
  `# ${title} {date=${date} week=${week}${id ? ' id=' + id : ''}}\n${summary ? `> ${summary}\n` : ""}${contents}`;

function mockNews(page, lab, body) {
  return page.route('**/content/' + (lab ? 'news_lab.md' : 'news.md'), route =>
    route.fulfill({ contentType: 'text/plain; charset=utf-8', body }));
}

for (const lab of [false, true]) {
  const name = lab ? 'LabHelper' : 'RadHelper';
  const home = lab ? '/?lab' : '/';
  const history = lab ? '/?lab&updates' : '/?updates';
  const full = 'Полный текст выпуска. Подробности значимых изменений.';

  test(`${name}: один полный выпуск со ссылками, остальные в истории`, async ({ page }) => {
    const intro = 'Описание последнего выпуска. '.repeat(11).trim();
    const destination = lab ? '?lab#contrast-volume' : '?protocol=xr-shoulder';
    const data = [
      release('Второй выпуск', '2026-11-29', '2026-11-23', 'Содержание второго выпуска.', '- Вторая запись.'),
      release('Последний выпуск', '2026-12-01', '2026-11-30', '',
        `![Демонстрационная схема](${existingImage})\n\n${intro}\n\n${full} [К новинке](${destination})`),
      release('Четвёртый выпуск', '2026-11-08', '2026-11-02', 'Описание.', '- Четвёртая запись.'),
      release('Третий выпуск', '2026-11-22', '2026-11-16', 'Описание.', '- Третья запись.')
    ].join('\n\n');
    await mockNews(page, lab, data);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(home);
    const news = feed(page);
    const latest = news.locator('.news-latest');
    const titles = ['Последний выпуск', 'Второй выпуск', 'Третий выпуск', 'Четвёртый выпуск'];
    await expect(news.locator('.news-title')).toHaveText(titles.slice(0, 1));
    await expect(latest.locator('.news-period')).toContainText('30 ноября');
    await expect(latest.locator('.news-period')).toContainText('6 декабря');
    const teaser = latest.locator('.news-summary');
    await expect(teaser).toHaveText(intro);
    await expect(latest.getByText(full, { exact: false })).toBeVisible();
    await expect(latest.getByRole('link', { name: 'К новинке' })).toHaveAttribute('href', './' + destination);
    await expect(news.getByText('Вторая запись.')).toHaveCount(0);

    const trigger = latest.getByRole('link', { name: 'Увеличить изображение. Демонстрационная схема' });
    const thumbnailImage = trigger.getByRole('img');
    await expect(thumbnailImage).toBeVisible();
    await expect.poll(() => thumbnailImage.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    const original = await thumbnailImage.boundingBox();
    const textBox = await teaser.boundingBox();
    const viewport = page.viewportSize();
    expect(original.x).toBeGreaterThan(textBox.x + textBox.width);
    expect(original.x + original.width).toBeLessThanOrEqual(viewport.width);
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Скриншот новости' });
    const zoomImage = dialog.getByRole('img', { name: 'Демонстрационная схема' });
    await expect(zoomImage).toBeVisible();
    const bounds = await zoomImage.boundingBox();
    expect(bounds.width).toBeGreaterThan(original.width);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
    const light = await dialog.evaluate(el => getComputedStyle(el).backgroundColor);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.emulateMedia({ colorScheme: 'dark' });
    await trigger.click();
    expect(await dialog.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe(light);
    await dialog.getByRole('button', { name: 'Закрыть' }).click();
    await expect(dialog).toBeHidden();
    expect(await news.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(viewport.width);

    const previousUpdates = news.getByRole('link', { name: 'Предыдущие обновления', exact: true });
    await expect(previousUpdates).toHaveCSS('border-top-style', 'solid');
    await expect(previousUpdates).toHaveCSS('text-decoration-line', 'none');
    const buttonBounds = await previousUpdates.boundingBox();
    expect(buttonBounds.x + buttonBounds.width).toBeLessThanOrEqual(viewport.width);
    await previousUpdates.press('Enter');
    await expect(page).toHaveURL(history);
    const archive = page.getByRole('main');
    await expect(archive.getByRole('heading', { name: 'История обновлений ' + name })).toBeVisible();
    await expect(archive.locator('.news-title')).toHaveText(titles);
    await archive.getByText('Четвёртый выпуск', { exact: true }).click();
    await expect(archive.getByText('Четвёртая запись.')).toBeVisible();
    await archive.getByRole('link', { name: 'Ссылка на выпуск' }).click();
    await expect(page).toHaveURL(history + '#release-2026-11-08');
    await page.reload();
    await expect(archive.getByText('Четвёртая запись.')).toBeVisible();
    expect(await archive.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    const back = archive.getByRole('link', { name: lab ? '← На главную' : 'На главную RadHelper', exact: true });
    if (!lab) await expect(back.locator('img')).toHaveAttribute('src', 'assets/img/brand-slice.png');
    await back.click();
    await expect(page).toHaveURL(lab ? home : '/#radhelper');
    await expect(news).toBeVisible();
  });

  test(`${name}: новости работают без изображения и при ошибке его загрузки`, async ({ page }) => {
    const prefix = '# Заголовок {date=2026-12-01 week=2026-11-30}\n> Текст выпуска.\n';
    await mockNews(page, lab, prefix + '- Полная версия.');
    await page.goto(home);
    await expect(feed(page).locator('.news-summary')).toHaveText('Текст выпуска.');
    await expect(feed(page).locator(thumbnail)).toHaveCount(0);
    await page.unrouteAll();
    await mockNews(page, lab, prefix + '![Недоступный снимок](assets/img/news/missing.webp)\n- Полная версия.');
    const response = page.waitForResponse('**/assets/img/news/missing.webp');
    await page.reload();
    expect((await response).status()).toBe(404);
    await expect(feed(page).locator('.news-thumbnail-link')).toHaveCount(0);
    await expect(feed(page).locator('.news-summary')).toHaveText('Текст выпуска.');
  });

  test(`${name}: плашка активна семь дней от полуночи по Москве`, async ({ page }) => {
    const before = new Date('2026-11-30T20:59:59.999Z');
    await page.clock.install({ time: new Date('2026-11-30T20:55:00Z') });
    await page.clock.pauseAt(before);
    await mockNews(page, lab, release('Инструмент', '2026-12-01', '2026-11-30', 'Новый инструмент.', '- Описание.'));
    await page.goto(home);
    const mark = feed(page).locator('.news-badge');
    await expect(mark).toHaveCount(1);
    await expect(mark).toBeHidden();
    await page.clock.runFor(1);
    await expect(mark).toBeVisible();
    await page.clock.fastForward(7 * 24 * 60 * 60 * 1000 - 1);
    await expect(mark).toBeVisible();
    await page.clock.runFor(1);
    await expect(mark).toBeHidden();
    await expect(feed(page).locator('.news-title')).toHaveText('Инструмент');
  });
}

test('внеочередная публикация вместе с выпуском от той же даты и старый адрес архива', async ({ page }) => {
  await mockNews(page, false, [
    release('Внеочередной выпуск', '2026-12-06', '2026-11-30', 'Описание.', '- Материал внеочередного выпуска.', 'extra-2026-12-06'),
    release('Недельный выпуск', '2026-12-06', '2026-11-30', 'Описание.', '- Материал недельного выпуска.'),
    release('Пустой выпуск', '2026-11-29', '2026-11-23', 'Описание.', ''),
    release('Ошибочная дата', '2026-11-31', '2026-11-23', 'Описание.', '- Запись.')
  ].join('\n'));
  await page.goto('/#newsArchive');
  await expect(page).toHaveURL('/?updates');
  const archive = page.getByRole('main');
  await expect(archive.locator('.news-title')).toHaveText(['Внеочередной выпуск', 'Недельный выпуск']);
  await page.goto('/?updates#release-extra-2026-12-06');
  await expect(archive.getByText('Материал внеочередного выпуска.')).toBeVisible();
  await expect(archive.getByText('Материал недельного выпуска.')).toBeHidden();
});

test('Playwright обрезает снимок работающего калькулятора и кодирует WebP', async ({ page }) => {
  const selector = '#dose-dlp .widget';
  const webp = await captureNewsScreenshot(page, {
    url: '/?lab#dose-dlp', selector,
    async prepare(page) {
      await page.getByRole('combobox', { name: 'Исследование' })
        .selectOption({ label: 'КТ коленных суставов (Body 32)' });
      await page.getByRole('textbox', { name: 'DLP, мГр·см' }).fill('80,5');
      await expect(page.locator('#dose-dlp .w-out')).toHaveText('0,016 мЗв');
    }
  });
  expect(webp.toString('ascii', 0, 4)).toBe('RIFF');
  expect(webp.toString('ascii', 8, 12)).toBe('WEBP');
  const box = await page.locator(selector).boundingBox();
  const size = await page.evaluate(async data => {
    const img = new Image();
    img.src = 'data:image/webp;base64,' + data;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  }, webp.toString('base64'));
  expect(Math.abs(size.width - box.width)).toBeLessThanOrEqual(2);
  expect(Math.abs(size.height - box.height)).toBeLessThanOrEqual(2);
  expect(size.height).toBeLessThan(await page.evaluate(() => document.documentElement.scrollHeight));
});

test('новостной снимок и увеличенная версия следуют теме, при её отсутствии используется основной снимок', async ({ page }) => {
  const alternate = 'assets/img/news/example-dark.png';
  await page.route('**/assets/img/news/example-dark.png', route =>
    route.fulfill({ path: join(__dirname, '../../' + existingImage) }));
  await mockNews(page, false, [
    release('Заголовок', '2026-12-01', '2026-11-30', 'Текст выпуска.',
      `![Две темы](${existingImage}) {dark=${alternate}}\n- Полная версия.`),
    release('Второй выпуск', '2026-11-29', '2026-11-23', 'Текст.',
      `![Одна тема](${existingImage})\n- Вторая новость.`)
  ].join('\n'));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const normal = feed(page).getByRole('img', { name: 'Две темы' });
  const fallback = feed(page).getByRole('img', { name: 'Одна тема' });
  await expect(normal).toHaveAttribute('src', existingImage);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(normal).toHaveAttribute('src', alternate);
  await expect(fallback).toHaveCount(0);
  await normal.click();
  const full = page.getByRole('dialog', { name: 'Скриншот новости' }).getByRole('img');
  await expect(full).toHaveAttribute('src', new RegExp(alternate + '$'));
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await expect(full).toHaveAttribute('src', existingImage);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { delete document.documentElement.dataset.theme; });
  await feed(page).getByRole('link', { name: 'Предыдущие обновления' }).click();
  await page.getByText('Второй выпуск', { exact: true }).click();
  const archiveImage = page.locator('#newsArchive').getByRole('img', { name: 'Одна тема' });
  await expect(archiveImage).toBeVisible();
  await expect(archiveImage).toHaveAttribute('src', existingImage);
});

test('ссылка из истории LabHelper открывает калькулятор в соответствующем разделе', async ({ page }) => {
  await page.goto('/?lab&updates#release-2026-12-02');
  await page.getByRole('link', { name: 'Открыть калькулятор', exact: true }).first().click();
  await expect(page).toHaveURL('/?lab#contrast-volume');
  await expect(page.locator('#contrast-volume')).toBeVisible();
  await expect(page.locator('#newsArchive')).toBeHidden();
});
