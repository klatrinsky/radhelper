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
  expect(originalReport).toMatch(/^Дуга аорты/);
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

test('строение дуги и положение каждой бифуркации копируются с корректной пунктуацией', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=cta-bca-stenosis');
  const study = page.locator('#study');
  const toggle = name => study.locator('[data-update-target="toggle:' + name + '"]');
  const clarification = study.getByRole('textbox', { name: 'уточнение строения дуги аорты' });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await expect(clarification).toBeHidden();
  await study.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(clipboard).toMatch(/^Дуга аорты типичного строения, без аневризмы\./);
  expect((await clipboard()).match(/Бифуркация ОСА: положение без особенностей\./g)).toHaveLength(2);

  await toggle('дуга').click();
  await clarification.fill('с общим устьем БЦС и левой ОСА');
  for (const [side, other] of [['справа', 'слева'], ['слева', 'справа']]) {
    const bifurcation = toggle(side === 'справа' ? 'бифуркация П' : 'бифуркация Л');
    await bifurcation.press('Enter');
    await study.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
    await expect.poll(clipboard).toMatch(/^Дуга аорты антипичного строения с общим устьем БЦС и левой ОСА\./);
    const [right, left] = (await clipboard()).split('Слева:');
    const [high, usual] = side === 'справа' ? [right, left] : [left, right];
    expect(high).toContain('Бифуркация ОСА: отмечается высокое положение БОСА.\nВ зоне бифуркации');
    expect(usual).toContain('Бифуркация ОСА: положение без особенностей.\nВ зоне бифуркации');
    await study.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
    await expect.poll(clipboard).toContain('Высокое положение БОСА ' + side + '.');
    expect(await clipboard()).not.toContain('Высокое положение БОСА ' + other);
    await bifurcation.press('Enter');
  }
  await toggle('дуга').click();
  await expect(clarification).toBeHidden();
});

test('методы стеноза устья ВСА независимы, при смене метода и окклюзии копируется актуальный текст', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=cta-bca-stenosis');
  const study = page.locator('#study');
  const toggle = name => study.locator('[data-update-target="toggle:' + name + '"]');
  const right = toggle('ВСА П');
  const left = toggle('ВСА Л');
  const method = side => study.getByRole('combobox', { name: new RegExp('метод стеноза устья вса ' + side, 'i') });
  const measure = name => study.locator('input[data-name="' + name + '"]');
  const copy = async section => {
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await study.getByRole('button', { name: 'Скопировать ' + section, exact: true }).click();
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    await expect.poll(clipboard).toContain('Слева:');
    return (await clipboard()).split('Слева:');
  };
  const plaqueLength = toggle => toggle.locator('input[placeholder="__"]:visible');
  await expect(method('справа')).toBeHidden();
  await expect(method('слева')).toBeHidden();
  await right.press('Enter');
  await left.press('Enter');
  await plaqueLength(right).fill('12');
  await plaqueLength(left).fill('14');
  await expect(method('справа')).toHaveValue('NASCET');
  await method('слева').selectOption('ECST');
  await expect(measure('Dдист П')).toBeVisible();
  await expect(measure('Dлук П')).toBeHidden();
  await expect(measure('Dдист Л')).toBeHidden();
  await expect(measure('Dлук Л')).toBeVisible();
  await measure('Dмин П').fill('1,75');
  await measure('Dдист П').fill('5');
  await measure('Dмин Л').fill('2');
  await measure('Dлук Л').fill('8');

  for (const section of ['протокол', 'заключение']) {
    const [rightText, leftText] = await copy(section);
    expect(rightText).toContain('65% по NASCET');
    expect(rightText).not.toContain('ECST');
    expect(leftText).toContain('75% по ECST');
    expect(leftText).not.toContain('NASCET');
    for (const text of [rightText, leftText]) {
      expect(text).not.toMatch(/минимальный просвет|расчётный исходный диаметр луковицы|диаметр дистальной ВСА| +\./);
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await method('справа').selectOption('ECST');
  await expect(measure('Dдист П')).toBeHidden();
  await expect(measure('Dлук П')).toBeVisible();
  for (const section of ['протокол', 'заключение']) {
    const [rightText, leftText] = await copy(section);
    expect(rightText).toContain('без количественной оценки');
    expect(rightText).not.toMatch(/%|NASCET|ECST|\[__\]/);
    expect(leftText).toContain('75% по ECST');
  }

  await measure('Dлук П').fill('7');
  expect((await copy('заключение'))[0]).toContain('Стеноз устья правой ВСА — 75% по ECST.');
  await method('справа').selectOption('NASCET');
  expect((await copy('заключение'))[0]).toContain('Умеренный стеноз устья правой ВСА — 65% по NASCET.');
  await measure('Dмин П').fill('3');
  expect((await copy('протокол'))[0]).toContain('Стеноз устья ВСА 40% по NASCET');
  expect((await copy('заключение'))[0]).toMatch(/^Стеноз устья правой ВСА — 40% по NASCET\.$/m);
  await method('слева').selectOption('NASCET');
  await measure('Dдист Л').fill('5 мм');
  expect((await copy('заключение'))[1]).toContain('Стеноз устья левой ВСА без количественной оценки.');
  await measure('Dдист Л').fill('5');
  expect((await copy('заключение'))[1]).toContain('60% по NASCET');

  await right.press('Enter');
  await plaqueLength(right).fill('1,2');
  await right.getByRole('button', { name: 'с частичным спадением', exact: true }).press('Enter');
  await left.press('Enter');
  await left.press('Enter');
  await expect(method('справа')).toBeHidden();
  await expect(method('слева')).toBeHidden();
  for (const section of ['протокол', 'заключение']) {
    const [rightText, leftText] = await copy(section);
    expect(rightText).toMatch(/Почти полная окклюзия (правой )?ВСА с полным спадением дистального сегмента/);
    expect(leftText).toMatch(/Окклюзия (левой )?ВСА от устья\./);
    expect(rightText + leftText).not.toMatch(/%|NASCET|ECST|количественной оценки/);
  }
  expect((await copy('протокол'))[0]).toContain('диаметр 1,2 мм.');
});

test('процент по площади копируется только для активной ветки стеноза', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=cta-bca-stenosis');
  const study = page.locator('#study');
  const right = study.locator('[data-update-target="toggle:ОСА П"]');
  const left = study.locator('[data-update-target="toggle:ОСА Л"]');
  const field = group => group.getByRole('textbox', { name: 'Степень стеноза по площади, %', exact: true });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await expect(field(right)).toBeHidden();
  await right.press('Enter');
  await left.press('Enter');
  await field(right).fill('64.5');
  await field(left).fill('37');

  await study.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(clipboard).toContain('стеноз в средней трети до 64,5% по площади.');
  expect((await clipboard()).split('Слева:')[1]).toContain('стеноз в средней трети до 37% по площади.');
  await study.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect.poll(clipboard).toContain('Стеноз правой ОСА до 64,5% по площади.');
  expect(await clipboard()).toContain('Стеноз левой ОСА до 37% по площади.');
  expect(await clipboard()).not.toContain('по диаметру');

  await right.press('Enter');
  await expect(field(right)).toBeHidden();
  await study.getByRole('button', { name: 'Скопировать заключение', exact: true }).click();
  await expect.poll(clipboard).toContain('Окклюзия правой ОСА.');
  expect(await clipboard()).not.toContain('64,5%');
  expect(await clipboard()).toContain('Стеноз левой ОСА до 37% по площади.');
});
