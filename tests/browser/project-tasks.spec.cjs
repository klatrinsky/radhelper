const { test, expect } = require('@playwright/test');

const pageUrl = '/pages/tasks.html';
const title = 'Задачи и предложения';
const taskTitle = 'Внедрение PE-RADS';
const taskUrl = pageUrl + '#task-pe-rads';

test('к задачам можно перейти из подвала обеих главных и из блока партнёров', async ({ page }) => {
  for (const route of ['/', '/lab/']) {
    await page.goto(route);
    const footer = page.getByRole('contentinfo');
    const history = footer.getByRole('link', { name: 'История обновлений' });
    await expect(history).toBeVisible();
    await footer.getByRole('link', { name: title }).click();
    await expect(page).toHaveURL(pageUrl);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
  }
  await page.goto('/pages/about.html');
  await page.getByRole('region', { name: 'Партнёры проекта' }).getByRole('link', { name: title }).click();
  await expect(page).toHaveURL(pageUrl);
  await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
});

test('выполненные задачи уходят вниз и сохраняют прямые ссылки', async ({ page }) => {
  let source = [
    '## Более ранняя задача {id=previous-task status="В работе" date=2026-12-17}',
    '## Завершённая задача {id=finished-task status="Готово" date=2026-12-18}\n\nКороткое пояснение.',
    '## Задача на проверке {id=review-task status="На проверке" date=2026-12-18}',
    '## Внедрение PE-RADS {id=pe-rads status="В работе" date=2026-12-19}',
  ].join('\n\n');
  await page.route('**/content/tasks.md', route => route.fulfill({
    contentType: 'text/markdown; charset=utf-8',
    body: source,
  }));
  await page.goto(pageUrl);
  const task = page.locator('#task-pe-rads');
  const permalink = task.getByRole('link', { name: taskTitle });
  const cards = page.getByRole('article');
  await expect(cards.getByRole('heading', { level: 2 })).toHaveText([
    taskTitle, 'Задача на проверке', 'Более ранняя задача', 'Завершённая задача',
  ]);
  await expect(task.locator('strong')).toHaveText('В работе');
  await expect(task.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
  await permalink.click();
  await expect(page).toHaveURL(taskUrl);

  source = source.replace('id=pe-rads status="В работе"', 'id=pe-rads status="Выполнено"');
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    await page.reload();
    await expect(cards.getByRole('heading', { level: 2 })).toHaveText([
      'Задача на проверке', 'Более ранняя задача', taskTitle, 'Завершённая задача',
    ]);
    const statuses = cards.locator('strong');
    await expect(statuses).toHaveText(['На проверке', 'В работе', 'Выполнено', 'Выполнено']);
    const colors = await statuses.evaluateAll(items => items.map(item => getComputedStyle(item).color));
    expect(new Set(colors).size).toBe(3);
    await expect(cards.getByText('Короткое пояснение.')).toBeVisible();
    await expect(page).toHaveURL(taskUrl);
    await expect(task).toHaveClass(/\btask-target\b/);
    await expect(task).toBeInViewport();
    await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);
  }
});

for (const colorScheme of ['light', 'dark']) {
  test(`приёмка задачи сохраняется локально и передаёт ссылку в Source (${colorScheme})`, async ({ page, context }) => {
    await page.emulateMedia({ colorScheme });
    await page.route('**/content/tasks.md', route => route.fulfill({
      contentType: 'text/markdown; charset=utf-8',
      body: [
        '## Первая проверка {id=first status="На проверке" date=2026-12-19}',
        '## Вторая проверка {id=second status="На проверке" date=2026-12-19}',
        '## В работе {id=progress status="В работе" date=2026-12-19}',
        '## Завершена {id=done status="Выполнено" date=2026-12-19}',
      ].join('\n\n'),
    }));
    await context.route('https://forms.yandex.ru/**', route => route.fulfill({ body: 'Форма замечаний' }));
    await page.goto(pageUrl + '#task-second');

    const first = page.locator('#task-first');
    const second = page.locator('#task-second');
    const accept = first.getByRole('button', { name: 'Замечаний нет' });
    const feedback = first.getByRole('button', { name: 'Есть замечания' });
    await expect(page.locator('#task-progress, #task-done').getByRole('button')).toHaveCount(0);
    const palette = colorScheme === 'light'
      ? ['rgb(30, 122, 60)', 'rgb(122, 82, 0)']
      : ['rgb(111, 207, 138)', 'rgb(233, 196, 106)'];
    await expect(accept).toHaveCSS('color', palette[0]);
    await expect(feedback).toHaveCSS('color', palette[1]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize().width);

    await accept.click();
    await expect(first.getByRole('status')).toHaveText('Принято · сохранено в этом браузере');
    await page.reload();
    await expect(first.getByRole('status')).toHaveText('Принято · сохранено в этом браузере');
    await expect(accept).toBeHidden();
    await expect(second.getByRole('button', { name: 'Замечаний нет' })).toBeVisible();
    await expect(first.getByText('На проверке', { exact: true })).toBeVisible();

    const opened = context.waitForEvent('page');
    await feedback.click();
    const form = await opened;
    await form.waitForURL('https://forms.yandex.ru/**');
    const url = new URL(form.url());
    expect(url.pathname).toBe('/u/6af97c1c28697b37675d7d79/');
    expect(url.searchParams.get('Source')).toBe(new URL(pageUrl + '#task-first', page.url()).href);
    expect(url.searchParams.has('Fragment')).toBe(false);
  });
}

test('контакты идут под всем списком и доступны в обеих темах', async ({ page }) => {
  const links = [
    ['Открыть Яндекс Форму', 'https://forms.yandex.ru/u/6af97c1c28697b37675d7d79/'],
    ['Написать на почту', 'mailto:klatrinsky@gmail.com'],
    ['Написать в Telegram', 'https://t.me/klatrinsky'],
  ];
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    for (const empty of [false, true]) {
      if (empty) {
        await page.route('**/content/tasks.md', route => route.fulfill({ body: '# Задачи и предложения' }));
      }
      await page.goto(pageUrl);
      const contacts = page.getByRole('region', { name: 'Хотите добавить свою задачу и внести предложение?' });
      await expect(contacts).toHaveCount(1);
      await expect(page.locator('#project-tasks + .task-contacts')).toBeVisible();
      if (empty) await expect(page.getByText('Пока нет задач.')).toBeVisible();
      await expect(contacts.getByRole('link')).toHaveText(links.map(([name]) => name));
      for (const [name, href] of links) {
        const link = contacts.getByRole('link', { name });
        await expect(link).toHaveAttribute('href', href);
        await expect(link).toBeVisible();
        const bounds = await link.boundingBox();
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize().width);
      }
      if (empty) await page.unroute('**/content/tasks.md');
    }
  }
});
