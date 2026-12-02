const { join } = require('node:path');
const { test, expect } = require('@playwright/test');
const { captureNewsScreenshot } = require('../../scripts/news-screenshot.cjs');

const existingImage = 'assets/img/news/feature-updates.png';
const thumbnail = '.news-thumbnail';
const feed = page => page.locator('#news');
const newsDate = '# 1 декабря 2026 {date=2026-12-01}';
const publicationDay = new Date('2026-12-01T12:00:00Z');

function mockNews(page, lab, body) {
  return page.route('**/content/' + (lab ? 'news_lab.md' : 'news.md'), route =>
    route.fulfill({ contentType: 'text/plain; charset=utf-8', body }));
}

for (const lab of [false, true]) {
  const name = lab ? 'LabHelper' : 'RadHelper';
  const home = lab ? '/?lab' : '/';

  test(`${name}: до пяти анонсов со снимками, увеличение и архив в обеих темах`, async ({ page }) => {
    const full = 'Полный текст новости. ' + 'Подробности для архива. '.repeat(12);
    const description = 'Начало **проверяемого текста**. ' + 'Пример длинного описания. '.repeat(12);
    const data = [
      newsDate,
      '- ' + full,
      '  > **Проверка отображения** ' + description + '[Ссылка](' + (lab ? '?lab#dose-dlp' : '?protocol=xr-shoulder') + ')',
      '  ![Демонстрационная схема](' + existingImage + ')',
      ...Array.from({ length: 5 }, (_, i) => [
        '- Полная запись ' + (i + 2),
        '  > **Заголовок ' + (i + 2) + '** Краткий текст.',
        '  ![Другая схема](' + existingImage + ')'
      ]).flat()
    ].join('\n');
    await mockNews(page, lab, data);
    await page.clock.setFixedTime(publicationDay);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(home);
    const news = feed(page);
    const entries = news.getByRole('listitem');
    await expect(entries).toHaveCount(5);
    await expect(news.locator('.news-badge:visible')).toHaveText(Array(5).fill('Новое'));
    await expect(entries.first().locator('.news-title')).toHaveText('Проверка отображения');
    const summary = entries.first().locator('.news-summary');
    await expect(summary.getByRole('link', { name: 'Ссылка' })).toBeVisible();
    const length = await summary.evaluate(el => {
      const copy = el.cloneNode(true);
      copy.querySelector('a').remove();
      return Array.from(copy.textContent.trim()).length;
    });
    expect(length).toBeLessThanOrEqual(160);
    await expect(summary).toContainText('…');

    const trigger = news.getByRole('link', { name: 'Увеличить изображение. Демонстрационная схема' });
    await expect(news.locator(thumbnail)).toHaveCount(5);
    await expect(trigger.getByRole('img', { name: 'Демонстрационная схема' })).toBeVisible();
    await expect.poll(() => trigger.getByRole('img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    const original = await trigger.getByRole('img').boundingBox();
    const textBox = await entries.first().locator('.news-copy').boundingBox();
    expect(original.x).toBeGreaterThan(textBox.x + textBox.width);
    expect(Math.abs(original.y - textBox.y)).toBeLessThan(2);
    expect(original.x + original.width).toBeLessThanOrEqual(page.viewportSize().width);
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Скриншот новости' });
    await expect(dialog).toBeVisible();
    const zoomImage = dialog.getByRole('img', { name: 'Демонстрационная схема' });
    await expect(zoomImage).toBeVisible();
    const bounds = await zoomImage.boundingBox();
    expect(bounds.width).toBeGreaterThan(original.width);
    const viewport = page.viewportSize();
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

    await news.getByRole('link', { name: 'Увеличить изображение. Другая схема' }).first().click();
    await expect(dialog.getByRole('img', { name: 'Другая схема' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Закрыть' }).click();

    await news.getByRole('link', { name: 'Что нового' }).click();
    const archive = page.getByRole('dialog', { name: 'Архив новостей' });
    await expect(archive.getByRole('listitem')).toHaveCount(6);
    await expect(archive.getByRole('listitem').first()).toHaveText(full.trim());
    await expect(archive.locator(thumbnail)).toHaveCount(0);
  });

  test(`${name}: новости работают без изображения и при ошибке его загрузки`, async ({ page }) => {
    const prefix = newsDate + '\n- Полная версия.\n  > **Заголовок** Текст анонса.\n';
    await mockNews(page, lab, prefix);
    await page.goto(home);
    await expect(feed(page).locator('.news-summary')).toHaveText('Текст анонса.');
    await expect(feed(page).locator('.news-thumbnail-link')).toHaveCount(0);
    await page.unrouteAll();
    await mockNews(page, lab, prefix + '  ![Недоступный снимок](assets/img/news/missing.webp)\n');
    const response = page.waitForResponse('**/assets/img/news/missing.webp');
    await page.reload();
    expect((await response).status()).toBe(404);
    await expect(feed(page).locator('.news-thumbnail-link')).toHaveCount(0);
    await expect(feed(page).locator('.news-summary')).toHaveText('Текст анонса.');
  });

  test(`${name}: срок плашки начинается и заканчивается в полночь по Москве`, async ({ page }) => {
    const before = new Date('2026-11-30T20:59:59.999Z');
    await page.clock.install({ time: new Date('2026-11-30T20:55:00Z') });
    await page.clock.pauseAt(before);
    await mockNews(page, lab, [
      newsDate,
      '- Новый инструмент.',
      '  > **Инструмент** Новый инструмент.',
      '- Косметическая правка логотипа.',
      '# Некорректная дата {date=2026-11-31}',
      '- Полная запись.',
      '  > **Недатированный анонс** Этот анонс не получает плашку.',
    ].join('\n'));
    await page.goto(home);
    const news = feed(page);
    const mark = news.locator('.news-badge');
    await expect(news.locator('.news-title')).toHaveText(['Инструмент', 'Недатированный анонс']);
    await expect(mark).toHaveCount(1);
    await expect(mark).toBeHidden();
    await page.clock.runFor(1);
    await expect(mark).toBeVisible();
    await page.clock.fastForward(14 * 24 * 60 * 60 * 1000 - 1);
    await expect(mark).toBeVisible();
    await page.clock.runFor(1);
    await expect(mark).toBeHidden();
    await expect(news.locator('.news-title').first()).toHaveText('Инструмент');
    await news.getByRole('link', { name: 'Что нового' }).click();
    await expect(page.getByRole('dialog', { name: 'Архив новостей' })).toContainText('Косметическая правка логотипа');
  });
}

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
    newsDate,
    '- Полная версия.',
    '  > **Заголовок** Текст анонса.',
    '  ![Две темы](' + existingImage + ') {dark=' + alternate + '}',
    '- Вторая новость.',
    '  > **Второй анонс** Текст.',
    '  ![Одна тема](' + existingImage + ')'
  ].join('\n'));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const normal = feed(page).getByRole('img', { name: 'Две темы' });
  const fallback = feed(page).getByRole('img', { name: 'Одна тема' });
  await expect(normal).toHaveAttribute('src', existingImage);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(normal).toHaveAttribute('src', alternate);
  await expect(fallback).toHaveAttribute('src', existingImage);
  await normal.click();
  const full = page.getByRole('dialog', { name: 'Скриншот новости' }).getByRole('img');
  await expect(full).toHaveAttribute('src', new RegExp(alternate + '$'));
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await expect(full).toHaveAttribute('src', existingImage);
});
