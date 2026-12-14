const { test, expect } = require('@playwright/test');

const kidneyFinding = (page, name) => page.locator('[data-update-target="toggle:' + name + '"]');
const clipboard = page => page.evaluate(() => navigator.clipboard.readText());
const copyProtocol = page => page.getByRole('button', { name: 'Скопировать протокол', exact: true });
const copyConclusion = page => page.getByRole('button', { name: 'Скопировать заключение', exact: true });

async function fillLesion(block, name, side, location, size, hu) {
  await block.getByRole('textbox', { name: 'локализация ' + name + ' ' + side, exact: true }).fill(location);
  await block.getByRole('textbox', { name: 'Размер ' + name + ' ' + side + ', мм', exact: true }).fill(size);
  if (hu !== undefined) {
    await block.getByRole('textbox', { name: 'плотность ' + name + ' ' + side, exact: true }).fill(hu);
  }
}

for (const [id, benignHu] of [['ct-kidneys', '-9'], ['ct-kidneys-short', '70']]) {
  test(id + ' описывает образования по сторонам и присваивает Bosniak II только при явном выборе', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/?protocol=' + id);
    const right = kidneyFinding(page, 'образование справа');
    const left = kidneyFinding(page, 'образование слева');
    const summary = page.getByRole('region', { name: 'Заключение', exact: true });
    const clip = () => clipboard(page);
    const rightText = 'Гиподенсивное образование правой почки, верхний сегмент, размером 17 мм, плотность 8 HU.';
    const leftText = 'Гиперденсивное образование левой почки, средний сегмент, размером 23 мм, плотность 76 HU.';

    await copyProtocol(page).click();
    await expect.poll(clip).toContain('Левая почка обычных размеров');
    expect(await clip()).toContain('Правая почка обычных размеров');
    expect(await clip()).not.toMatch(/Bosniak|кортикомедуллярн/i);

    await right.click();
    const rightType = right.getByRole('combobox', { name: 'характер образования справа' });
    await expect(rightType).toHaveValue('Гиподенсивное образование');
    await fillLesion(right, 'образования', 'справа', 'верхний сегмент', '17', '8');
    await expect(page.getByText('Очаговых образований левой почки не выявлено.')).toBeVisible();
    await expect(page.getByText('Очаговых образований правой почки не выявлено.')).toBeHidden();
    await left.click();
    await left.getByRole('combobox', { name: 'характер образования слева' }).selectOption('Гиперденсивное образование');
    await fillLesion(left, 'образования', 'слева', 'средний сегмент', '23', '76');

    if (id === 'ct-kidneys') {
      const septa = kidneyFinding(page, 'перегородки образования справа');
      await septa.click();
      await septa.getByRole('textbox').fill('две тонкие');
    }

    await copyProtocol(page).click();
    await expect.poll(clip).toContain(rightText);
    expect(await clip()).toContain(leftText);
    expect(await clip()).not.toMatch(/Bosniak|сложная киста|усиление отсутствует/i);
    if (id === 'ct-kidneys') expect(await clip()).toContain('Определяются перегородки (две тонкие).');
    await copyConclusion(page).click();
    await expect.poll(clip).toContain('ЧЛС не расширены.');
    expect(await clip()).toContain(rightText);
    expect(await clip()).toContain(leftText);
    expect(await clip()).not.toMatch(/Bosniak|сложная киста/i);

    await left.press('Enter');
    const benign = kidneyFinding(page, 'доброкачественная киста слева');
    await benign.click();
    await fillLesion(benign, 'доброкачественной кисты', 'слева', 'нижний сегмент', '21', benignHu);
    const benignText = 'Доброкачественная киста левой почки, нижний сегмент, размером 21 мм, плотность ' + benignHu + ' HU (Bosniak II по нативным критериям).';
    await copyProtocol(page).click();
    await expect.poll(clip).toContain(benignText);
    expect(await clip()).toContain(rightText);
    expect(await clip()).not.toMatch(/76 HU|Только для однородного образования/);
    await copyConclusion(page).click();
    await expect.poll(clip).toContain('ЧЛС не расширены.');
    expect(await clip()).toContain(benignText);
    expect(await clip()).toContain(rightText);
    await expect(summary.getByRole('textbox', { name: 'плотность доброкачественной кисты слева', exact: true })).toHaveValue(benignHu);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

    await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
    await copyProtocol(page).click();
    await expect.poll(clip).toContain('Очаговых образований левой почки не выявлено.');
    expect(await clip()).toContain('Очаговых образований правой почки не выявлено.');
    expect(await clip()).not.toMatch(/Bosniak|17 мм|21 мм/);
  });

  test(id + ' проверяет нативную плотность кисты перед копированием', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/?protocol=' + id);
    const side = id === 'ct-kidneys' ? 'справа' : 'слева';
    const name = 'плотность доброкачественной кисты ' + side;
    const cyst = kidneyFinding(page, 'доброкачественная киста ' + side);
    const protocolDensity = cyst.getByRole('textbox', { name, exact: true });
    const summary = page.getByRole('region', { name: 'Заключение', exact: true });
    const conclusionDensity = summary.getByRole('textbox', { name, exact: true });
    const copies = [
      [copyProtocol(page), protocolDensity, /^Исследование выполнено без внутривенного контрастирования/],
      [copyConclusion(page), conclusionDensity, /^МСКТ картина: (Конкременты в почках не выявлены|ЧЛС не расширены)\./],
    ];
    const clip = () => clipboard(page);
    const toast = page.locator('#toast');

    await cyst.click();
    await fillLesion(cyst, 'доброкачественной кисты', side, 'верхний сегмент', '15');
    await page.evaluate(() => navigator.clipboard.writeText('Прежний текст'));

    for (const [index, [invalid, valid]] of [['-10', '−9'], ['21', '20'], ['69', '70'], ['20,1', '19,5']].entries()) {
      await protocolDensity.fill(invalid);
      const previous = await clip();
      await expect(page.getByText('(Bosniak II по нативным критериям)', { exact: true })).toHaveCount(0);
      for (const [button, density] of copies) {
        await button.click();
        await expect(toast).toContainText(name);
        await expect(toast).toContainText('от −9 до 20 HU включительно или не менее 70 HU');
        await expect(density).toBeFocused();
        await expect(density).toHaveValue(invalid);
        expect(await clip()).toBe(previous);
      }
      await copyConclusion(page).click();
      expect(await clip()).toBe(previous);

      const editedDensity = index % 2 ? conclusionDensity : protocolDensity;
      await editedDensity.fill(valid);
      await expect(protocolDensity).toHaveValue(valid);
      await expect(conclusionDensity).toHaveValue(valid);
      for (const [button, , start] of copies) {
        await button.click();
        await expect.poll(clip).toMatch(start);
        await expect.poll(clip).toContain(valid + ' HU (Bosniak II по нативным критериям).');
      }
    }

    for (const invalid of ['', '70 HU']) {
      await protocolDensity.fill(invalid);
      const previous = await clip();
      for (const [button] of copies) {
        await button.click();
        await expect(toast).toContainText('Введите числовую плотность в HU.');
        expect(await clip()).toBe(previous);
      }
    }
    await page.getByRole('button', { name: 'Редактировать заключение', exact: true }).click();
    await summary.getByRole('textbox').fill('Заключение врача.');
    await copyConclusion(page).click();
    await expect.poll(clip).toBe('Заключение врача.');
    await copyProtocol(page).click();
    await expect(toast).toContainText(name);
    expect(await clip()).toBe('Заключение врача.');
  });
}

test('контрастная КТ ведёт независимые категории и возвращает находки после ручного заключения', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=ct-kidneys-contrast');
  const right = kidneyFinding(page, 'кистозное образование справа');
  const left = kidneyFinding(page, 'кистозное образование слева');
  const clip = () => clipboard(page);
  const rightText = 'Кистозное образование правой почки, верхний сегмент, размером 26 мм, категория по Bosniak — IIF.';
  const leftText = 'Кистозное образование левой почки, нижний сегмент, размером 31 мм, категория по Bosniak — IV.';

  await right.click();
  await left.click();
  await fillLesion(right, 'кистозного образования', 'справа', 'верхний сегмент', '26');
  await fillLesion(left, 'кистозного образования', 'слева', 'нижний сегмент', '31');
  const rightClass = right.getByRole('combobox', { name: 'категория bosniak справа' });
  const leftClass = left.getByRole('combobox', { name: 'категория bosniak слева' });
  await expect(rightClass).toHaveValue('');
  await expect(leftClass).toHaveValue('');
  await copyProtocol(page).click();
  await expect(page.locator('#toast')).toContainText('категория bosniak');
  await expect(rightClass).toBeFocused();
  await rightClass.selectOption('IIF');
  await leftClass.selectOption('IV');

  await copyProtocol(page).click();
  await expect.poll(clip).toContain('В кортикомедуллярную фазу');
  expect(await clip()).toContain(rightText);
  expect(await clip()).toContain(leftText);
  const pelvis = kidneyFinding(page, 'дилатация ЧЛС слева');
  await pelvis.click();
  await pelvis.getByRole('combobox', { name: 'локализация дилатации члс слева' }).selectOption('лоханочно-мочеточникового сегмента');
  await pelvis.getByRole('textbox', { name: 'описание дилатации слева' }).fill('до 11 мм');
  await copyConclusion(page).click();
  await expect.poll(clip).toContain('Расширение лоханочно-мочеточникового сегмента левой почки, до 11 мм.');
  expect(await clip()).toContain(rightText);
  expect(await clip()).toContain(leftText);
  expect(await clip()).not.toMatch(/ЧЛС не расширены|Объёмные образования почек не выявлены/);

  await leftClass.selectOption('не определена');
  await copyConclusion(page).click();
  const unspecified = leftText.replace('— IV', '— не определена');
  await expect.poll(clip).toContain(unspecified);
  expect(await clip()).toContain(rightText);
  expect(await clip()).not.toContain(leftText);

  await page.getByRole('button', { name: 'Редактировать заключение', exact: true }).click();
  const summary = page.getByRole('region', { name: 'Заключение', exact: true });
  await summary.getByRole('textbox').fill('Заключение врача.');
  await copyConclusion(page).click();
  await expect.poll(clip).toBe('Заключение врача.');
  await page.getByRole('button', { name: 'Вернуть автоматическое заключение', exact: true }).click();
  await copyConclusion(page).click();
  await expect.poll(clip).toContain(unspecified);
  expect(await clip()).toContain(rightText);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});
