const { test, expect } = require('@playwright/test');

test('КТА БЦА переносит выбранную извитость каждой ВСА в протокол и заключение', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const url = '/?protocol=cta-bca-stenosis';
  await page.goto(url);

  const study = page.locator('#study');
  await expect(study).toHaveAttribute('data-src', 'content/templates/cta-bca-stenosis.md');
  const right = study.locator('[data-update-target="toggle:извитость ВСА справа"]');
  const left = study.locator('[data-update-target="toggle:извитость ВСА слева"]');
  const types = ['С-образная извитость', 'S-образная извитость', 'Кинкинг', 'Койлинг'];
  const expectEmpty = async () => {
    await expect(right).toHaveAccessibleName('+ извитость ВСА справа');
    await expect(left).toHaveAccessibleName('+ извитость ВСА слева');
  };
  await expectEmpty();

  const copy = async name => {
    await study.getByRole('button', { name, exact: true }).click();
    return page.evaluate(() => navigator.clipboard.readText());
  };
  const report = () => copy('Скопировать протокол');
  const conclusion = () => copy('Скопировать заключение');
  const originalReport = await report();
  const originalConclusion = await conclusion();
  expect(originalReport).toContain('Справа:');
  expect(originalConclusion).toMatch(/^МСКТ картина справа:/);
  for (const text of [originalReport, originalConclusion]) {
    expect(text).toContain('Слева:');
    expect(text).not.toMatch(/извитость|кинкинг|койлинг|не выбрана|\[__\]/i);
  }

  for (const [index, type] of types.entries()) {
    const otherType = types[(index + 1) % types.length];
    await right.press('Enter');
    await left.press('Enter');
    if (index === 0 || index === types.length - 1) await left.press('Enter');
    for (const text of [await report(), await conclusion()]) {
      const [rightText, leftText] = text.split('Слева:');
      expect(rightText).toContain(type + ' правой ВСА.');
      expect(leftText).toContain(otherType + ' левой ВСА.');
      expect(rightText).not.toContain(otherType + ' правой ВСА.');
      expect(leftText).not.toContain(type + ' левой ВСА.');
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await right.press('Enter');
  await expect(left).toHaveAccessibleName(types[0] + " левой ВСА.");
  for (const text of [await report(), await conclusion()]) {
    expect(text).not.toContain('Койлинг правой ВСА.');
    expect(text).toContain(types[0] + ' левой ВСА.');
  }

  await right.press('Enter');
  await study.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expectEmpty();
  await expect(page).toHaveURL(url);
  expect(await report()).toBe(originalReport);
  expect(await conclusion()).toBe(originalConclusion);
});
