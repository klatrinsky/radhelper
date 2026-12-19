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
