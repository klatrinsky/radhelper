const { test, expect } = require('@playwright/test');

const toolUrl = '/pages/hand-oa.html';
const title = 'Остеоартроз суставов кистей';
const normalDescription = 'В оцениваемых суставах обеих кистей суставные щели сохранены. Краевых остеофитов и субхондрального склероза не выявлено.';
const normalConclusion = 'Рентгенологических признаков остеоартроза в оцениваемых суставах обеих кистей не выявлено.';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

function joint(page, side, name) {
  const hand = page.getByRole('region', { name: side, exact: true });
  return {
    toggle: hand.getByRole('button', { name, exact: true }),
    grade: hand.locator('select').and(page.getByLabel(`Степень · ${side} · ${name}`, { exact: true })),
  };
}

async function choose(page, side, name, value) {
  const { toggle, grade } = joint(page, side, name);
  await toggle.click();
  await grade.selectOption(value);
}

async function expectCopy(page, section, expected) {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
}

test('шаблон открывается из каталога, поиска и по прямой ссылке', async ({ page }) => {
  const heading = page.getByRole('heading', { name: title, exact: true });
  const openTool = page.getByRole('link', { name: 'Открыть шаблон остеоартроза кистей →', exact: true });
  await page.goto('/#radhelper');
  const catalog = page.getByRole('region', { name: 'Все инструменты', exact: true });
  await catalog.getByText('Интерактивные конструкторы', { exact: true }).click();
  await catalog.getByText('Описание суставов', { exact: true }).click();
  await catalog.getByRole('link', { name: title, exact: true }).click();
  await expect(page).toHaveURL(toolUrl);
  await expect(heading).toBeVisible();
  await expect(page.locator('#protocol')).toHaveText(normalDescription);

  await page.getByRole('link', { name: 'На главную RadHelper', exact: true }).click();
  await expect(page).toHaveURL('/#radhelper');
  await page.getByRole('searchbox').fill(title);
  await expect(page.locator('#study')).toHaveAttribute('data-src', 'content/templates/xr-hand-oa-joints.md');
  await expect(openTool).toHaveAttribute('href', 'pages/hand-oa.html');
  await openTool.click();
  await expect(page).toHaveURL(toolUrl);
  await expect(heading).toBeVisible();

  await page.goto('/?protocol=xr-hand-oa-joints');
  await expect(openTool).toBeVisible();
  await openTool.click();
  await expect(page).toHaveURL(toolUrl);
  await expect(page.locator('#conclusion')).toHaveText(normalConclusion);
});

test('норма, выбор степени для одного сустава и раздельное копирование', async ({ page }) => {
  await page.goto(toolUrl);
  const protocol = page.locator('#protocol');
  const conclusion = page.locator('#conclusion');
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByRole('button', { pressed: false }).and(page.locator('.ms-chip'))).toHaveCount(20);
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(protocol).toHaveText(normalDescription);
  await expect(conclusion).toHaveText(normalConclusion);
  await expectCopy(page, 'протокол', normalDescription);
  await expectCopy(page, 'заключение', normalConclusion);

  const { toggle, grade } = joint(page, 'Правая кисть', 'ДМФС II');
  await toggle.press('Enter');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('combobox')).toHaveCount(1);
  await expect(grade).toHaveValue('');
  await expect(page.locator('#pending')).toBeVisible();
  await expect(protocol).toBeEmpty();
  await expect(conclusion).toBeEmpty();
  await page.getByRole('button', { name: 'Скопировать протокол' }).press('Enter');
  await expect(page.locator('#toast')).toContainText('Не заполнено');
  await expect(grade).toBeFocused();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(normalConclusion);

  await grade.selectOption('I');
  await expect(conclusion).toHaveText('Сомнительные рентгенологические признаки остеоартроза (I степень по Kellgren–Lawrence) в дистальном межфаланговом суставе II пальца правой кисти.');
  await grade.selectOption('II');
  const description = 'В дистальном межфаланговом суставе II пальца правой кисти отмечаются краевые остеофиты без сужения суставной щели.';
  const diagnosis = 'Рентгенологические признаки остеоартроза II степени по Kellgren–Lawrence в дистальном межфаланговом суставе II пальца правой кисти.';
  await expect(protocol).toHaveText(description);
  await expect(conclusion).toHaveText(diagnosis);
  await expectCopy(page, 'протокол', description);
  await expectCopy(page, 'заключение', diagnosis);

  await toggle.click();
  await expect(grade).toBeHidden();
  await expect(protocol).toHaveText(normalDescription);
  await expect(conclusion).toHaveText(normalConclusion);
  await toggle.click();
  await expect(grade).toHaveValue('');
});

for (const [colorScheme, accent, card, border, warning, header] of [
  ['light', 'rgb(29, 95, 168)', 'rgb(255, 255, 255)', 'rgb(134, 139, 145)', 'rgb(255, 246, 224)', 'rgb(238, 241, 244)'],
  ['dark', 'rgb(127, 178, 238)', 'rgb(27, 30, 34)', 'rgb(118, 124, 132)', 'rgb(46, 39, 21)', 'rgb(35, 39, 45)'],
]) {
  test(`состояния кнопок и клавиатурный фокус в теме ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto(toolUrl);
    const reset = page.getByRole('button', { name: 'Сбросить', exact: true });
    const copyProtocol = page.getByRole('button', { name: 'Скопировать протокол', exact: true });
    const copyConclusion = page.getByRole('button', { name: 'Скопировать заключение', exact: true });
    const right = joint(page, 'Правая кисть', 'ДМФС II');
    const left = joint(page, 'Левая кисть', 'ДМФС II');

    await expect(reset).toBeDisabled();
    await expect(reset).toHaveCSS('background-color', header);
    await expect(copyProtocol).toHaveCSS('background-color', accent);
    await expect(copyConclusion).toHaveCSS('border-top-color', accent);
    await expect(right.toggle).toHaveCSS('background-color', card);
    await expect(right.toggle).toHaveCSS('border-top-color', border);

    await copyProtocol.focus();
    await page.keyboard.press('Tab');
    await expect(right.toggle).toBeFocused();
    await expect(right.toggle).toHaveCSS('outline-color', accent);
    await expect(right.toggle).toHaveCSS('outline-width', '2px');
    await page.keyboard.press('Space');
    await expect(right.toggle).toHaveCSS('background-color', accent);
    await expect(right.grade).toHaveCSS('background-color', warning);
    await expect(reset).toBeEnabled();
    await expect(copyProtocol).toBeDisabled();
    await expect(copyConclusion).toBeDisabled();
    await expect(copyProtocol).toHaveCSS('background-color', header);
    await expect(copyConclusion).toHaveCSS('background-color', header);

    await page.keyboard.press('Shift+Tab');
    await expect(copyProtocol).toBeFocused();
    await expect(copyProtocol).toHaveCSS('outline-color', accent);
    await expect(copyProtocol).toHaveCSS('outline-width', '2px');
    await page.keyboard.press('Shift+Tab');
    await expect(reset).toBeFocused();
    await expect(reset).toHaveCSS('outline-color', accent);
    await expect(reset).toHaveCSS('outline-width', '2px');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(right.grade).toBeFocused();
    await expect(right.grade).toHaveCSS('outline-color', accent);
    await right.grade.selectOption('II');
    await expect(right.toggle).toHaveCSS('background-color', accent);
    await expect(right.grade).toHaveCSS('background-color', header);
    await left.toggle.click();
    await expect(left.toggle).toHaveCSS('background-color', accent);
    await expect(left.grade).toHaveCSS('background-color', warning);
    await expect(right.grade).toHaveCSS('background-color', header);

    await page.locator('.study-hints summary').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(copyConclusion).toBeFocused();
    await expect(copyConclusion).toHaveCSS('outline-color', accent);
    await expect(copyConclusion).toHaveCSS('outline-width', '2px');
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await page.keyboard.press('Enter');
    await expect(left.grade).toBeFocused();
    await expect(page.locator('#toast')).toContainText('Не заполнено');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('');

    await left.grade.selectOption('II');
    await expect(left.toggle).toHaveCSS('background-color', accent);
    await expect(copyProtocol).toBeEnabled();
    await expect(copyConclusion).toBeEnabled();
    await expectCopy(page, 'протокол', 'В дистальных межфаланговых суставах II пальцев обеих кистей отмечаются краевые остеофиты без сужения суставных щелей.');
    await expectCopy(page, 'заключение', 'Рентгенологические признаки остеоартроза II степени по Kellgren–Lawrence в дистальных межфаланговых суставах II пальцев обеих кистей.');

    await reset.press('Enter');
    await expect(reset).toBeDisabled();
    await expect(right.toggle).toBeFocused();
    await expect(right.toggle).toHaveCSS('background-color', card);
    await expect(left.toggle).toHaveCSS('background-color', card);
    await expect(page.getByRole('combobox')).toHaveCount(0);
    await expect(copyProtocol).toBeEnabled();
    await expect(copyConclusion).toBeEnabled();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });
}

test('шаблон использует сохранённую тему RadHelper', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('rh-theme', 'dark'));
  await page.goto(toolUrl);
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect(page.getByRole('button', { name: 'Скопировать протокол', exact: true })).toHaveCSS('background-color', 'rgb(127, 178, 238)');
});

test('группировка по суставам, сторонам и степеням, снятие выбора и сброс', async ({ page }) => {
  await page.goto(toolUrl);
  const protocol = page.locator('#protocol');
  const conclusion = page.locator('#conclusion');
  await choose(page, 'Правая кисть', 'ДМФС II', 'III');
  await choose(page, 'Правая кисть', 'ДМФС III', 'III');
  await choose(page, 'Правая кисть', 'ПМФС IV', 'III');
  await expect(protocol).toHaveText('В дистальных межфаланговых суставах II и III пальцев правой кисти и в проксимальном межфаланговом суставе IV пальца правой кисти отмечается умеренное сужение суставных щелей.');

  await choose(page, 'Левая кисть', 'ДМФС II', 'III');
  await choose(page, 'Левая кисть', 'ДМФС III', 'II');
  await choose(page, 'Правая кисть', 'Межфаланговый сустав большого пальца', 'IV');
  await choose(page, 'Левая кисть', 'I запястно-пястный сустав', 'IV');
  const copiedProtocol = [
    'В межфаланговом суставе большого пальца правой кисти и в первом запястно-пястном суставе левой кисти отмечаются выраженное сужение суставных щелей и субхондральный склероз.',
    'В дистальном межфаланговом суставе III пальца правой кисти, в проксимальном межфаланговом суставе IV пальца правой кисти и в дистальных межфаланговых суставах II пальцев обеих кистей отмечается умеренное сужение суставных щелей.',
    'В дистальном межфаланговом суставе III пальца левой кисти отмечаются краевые остеофиты без сужения суставной щели.',
  ].join('\n');
  const copiedConclusion = [
    'Рентгенологические признаки остеоартроза IV степени по Kellgren–Lawrence в межфаланговом суставе большого пальца правой кисти и в первом запястно-пястном суставе левой кисти.',
    'Рентгенологические признаки остеоартроза III степени по Kellgren–Lawrence в дистальном межфаланговом суставе III пальца правой кисти, в проксимальном межфаланговом суставе IV пальца правой кисти и в дистальных межфаланговых суставах II пальцев обеих кистей.',
    'Рентгенологические признаки остеоартроза II степени по Kellgren–Lawrence в дистальном межфаланговом суставе III пальца левой кисти.',
  ].join('\n');
  await expectCopy(page, 'протокол', copiedProtocol);
  await expectCopy(page, 'заключение', copiedConclusion);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  const rightDip2 = joint(page, 'Правая кисть', 'ДМФС II');
  await rightDip2.toggle.click();
  await expect(rightDip2.grade).toBeHidden();
  await expect(protocol).toContainText('в дистальном межфаланговом суставе II пальца левой кисти');
  await expect(conclusion).toContainText('в дистальном межфаланговом суставе II пальца левой кисти');
  await expect(conclusion).not.toContainText('обеих кистей');
  await expect(joint(page, 'Левая кисть', 'ДМФС II').grade).toHaveValue('III');

  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page.getByRole('combobox')).toHaveCount(0);
  await expect(page.getByRole('button', { pressed: true })).toHaveCount(0);
  await expect(page.locator('#pending')).toBeHidden();
  await expect(protocol).toHaveText(normalDescription);
  await expect(conclusion).toHaveText(normalConclusion);
  await expectCopy(page, 'протокол', normalDescription);
  await expectCopy(page, 'заключение', normalConclusion);
});
