const { test, expect } = require('@playwright/test');
const { readFile } = require('node:fs/promises');

const detailed = '/?protocol=cta-legs';
const short = '/?protocol=cta-legs-short';
const findings = 'Дополнительные находки';
const confirmedNormal = 'Без гемодинамически значимых стенозов';
const imageFooter = 'Изображение сформировано в Radhelper. Схематическое представление результатов исследования. Не для самостоятельной диагностики';

function diagram(page) {
  const toggle = page.getByText('Схема артерий', { exact: true });
  const editor = page.getByRole('dialog', { name: /артерия|аорты|ствол/i });
  const vessel = id => page.locator('[data-vessel="' + id + '"]');
  return {
    toggle, editor, vessel,
    async select(id, mode) {
      await vessel(id).locator('.vessel-chip').click();
      const control = editor.getByLabel('Состояние');
      if (mode) await control.selectOption(mode);
      return control;
    },
    async close() {
      await editor.getByRole('button', { name: 'Готово' }).click();
      await expect(editor).toBeHidden();
    }
  };
}

test('окклюзия ПБА сохраняет выбранные трети и отдельный выбор всего сосуда', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(detailed);
  const d = diagram(page);
  const study = page.locator('#study');
  const right = study.locator('[data-update-target="multiselect:уровень ПБА П"]');
  const otherSide = study.locator('[data-update-target="multiselect:уровень ПБА Л"]');
  const upper = 'в верхней трети';
  const middle = 'в средней трети';
  const lower = 'в нижней трети (гунтеров канал)';

  async function copy(section) {
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await study.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    await expect.poll(clipboard).not.toBe('');
    return clipboard();
  }

  async function verify(rightSite, leftSite) {
    const rightText = `${rightSite} протяжённостью 54 мм, коллатерали из ГБА выражены`;
    await expect(right.locator('span').first()).toHaveText(rightSite);
    const summary = study.getByRole('region', { name: 'Заключение' });
    await expect(summary).toContainText(`Окклюзия ПБА справа ${rightSite}`, { useInnerText: true });
    await expect(summary.getByRole('textbox', { name: 'ПБА П мм', exact: true })).toHaveValue('54');
    const protocol = await copy('протокол');
    const conclusion = await copy('заключение');
    expect(protocol).toContain(`ПБА — окклюзия ${rightText};`);
    expect(conclusion).toContain(`Окклюзия ПБА справа ${rightText}.`);
    if (leftSite) {
      const leftText = `${leftSite} протяжённостью 28 мм, коллатерали не выражены`;
      await expect(otherSide.locator('span').first()).toHaveText(leftSite);
      await expect(summary).toContainText(`Окклюзия ПБА слева ${leftSite}`, { useInnerText: true });
      await expect(summary.getByRole('textbox', { name: 'ПБА Л мм', exact: true })).toHaveValue('28');
      expect(protocol).toContain(`ПБА — окклюзия ${leftText};`);
      expect(conclusion).toContain(`Окклюзия ПБА слева ${leftText}.`);
    } else {
      expect(conclusion).not.toContain('Окклюзия ПБА слева');
    }
  }

  await d.toggle.click();
  await d.select('right-superficial-femoral', 'occlusion');
  await d.editor.getByLabel('Протяжённость, мм').fill('54');
  await expect(d.editor.getByRole('button', { name: 'Верхняя треть' })).toHaveAttribute('aria-pressed', 'true');
  await d.close();
  await verify(upper);

  await d.select('right-superficial-femoral');
  const middleOnDiagram = d.editor.getByRole('button', { name: 'Средняя треть' });
  await middleOnDiagram.focus();
  await expect(middleOnDiagram).toBeFocused();
  await page.keyboard.press('Space');
  await expect(middleOnDiagram).toHaveAttribute('aria-pressed', 'true');
  await d.close();
  await verify(`${upper}, ${middle}`);

  await right.press('Enter');
  await right.getByRole('button', { name: upper, exact: true }).click();
  await right.getByRole('button', { name: middle, exact: true }).click();
  await right.getByRole('button', { name: lower, exact: true }).click();
  await right.getByRole('button', { name: upper, exact: true }).click();
  await expect(right.getByRole('button', { name: middle, exact: true })).toHaveAttribute('aria-pressed', 'false');
  await right.getByRole('button', { name: 'готово' }).click();
  await verify(`${upper}, ${lower}`);

  await d.select('left-superficial-femoral', 'occlusion');
  await d.editor.getByLabel('Протяжённость, мм').fill('28');
  await d.editor.getByRole('button', { name: 'Средняя треть' }).click();
  await d.editor.getByRole('button', { name: 'Нижняя треть (гунтеров канал)' }).click();
  await d.editor.getByRole('button', { name: 'Верхняя треть' }).click();
  await d.close();
  await study.locator('[data-update-target="toggle:коллатерали ПБА Л"]').click();
  await verify(`${upper}, ${lower}`, `${middle}, ${lower}`);

  await d.select('right-superficial-femoral');
  await expect(d.editor.getByRole('button', { name: 'Верхняя треть' })).toHaveAttribute('aria-pressed', 'true');
  await expect(middleOnDiagram).toHaveAttribute('aria-pressed', 'false');
  await expect(d.editor.getByRole('button', { name: 'Нижняя треть (гунтеров канал)' })).toHaveAttribute('aria-pressed', 'true');
  const whole = d.editor.getByRole('button', { name: 'На всём протяжении' });
  await whole.click();
  await expect(whole).toHaveAttribute('aria-pressed', 'true');
  await expect(d.editor.getByRole('button', { name: /треть/, pressed: true })).toHaveCount(0);
  await d.close();
  await verify('на всём протяжении', `${middle}, ${lower}`);

  await right.press('Enter');
  await right.getByRole('button', { name: lower, exact: true }).click();
  await expect(right.getByRole('button', { name: 'на всём протяжении', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await right.getByRole('button', { name: middle, exact: true }).click();
  await right.getByRole('button', { name: upper, exact: true }).click();
  await right.getByRole('button', { name: 'готово' }).click();
  await verify(`${upper}, ${middle}, ${lower}`, `${middle}, ${lower}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('подробная КТА синхронизирует схему и поля и копирует каждый результат один раз', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(detailed);
  const d = diagram(page);
  await expect(d.toggle).toBeVisible();
  await expect(page.locator('#artery-diagram')).toHaveCount(0);
  const description = page.getByRole('button', { name: 'Скопировать протокол', exact: true });
  const conclusion = page.getByRole('button', { name: 'Скопировать заключение', exact: true });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await description.click();
  await expect.poll(clipboard).toContain('ОПА проходима, без гемодинамически значимых стенозов');

  await d.toggle.click();
  await expect(page.locator('#artery-diagram [data-visual="template-normal"]')).toHaveCount(27);
  await expect(page.locator('#artery-diagram [data-visual="unassessed"]')).toHaveCount(1);
  await d.select('right-common-iliac', 'stenosis');
  await d.editor.getByLabel('Стеноз, %').fill('55');
  await d.editor.getByLabel('Протяжённость, мм').fill('16');
  await d.editor.getByLabel('Характер бляшки').selectOption('mixed');
  await d.close();
  await expect(d.vessel('right-common-iliac')).toHaveAttribute('data-visual', 'stenosis-middle');
  await expect(d.vessel('left-common-iliac')).toHaveAttribute('data-visual', 'template-normal');

  const rightIliac = page.locator('.tpl .ln').filter({ hasText: /^Подвздошные артерии — ОПА/ }).first();
  const rightOpa = rightIliac.locator(':scope > .tg').first();
  const measurements = rightOpa.locator('input:visible');
  await expect(measurements.nth(0)).toHaveValue('55');
  await expect(measurements.nth(1)).toHaveValue('16');
  await d.toggle.click();
  await measurements.nth(0).fill('70,5');
  await measurements.nth(1).fill('18');
  await rightOpa.getByText('комбинированной', { exact: true }).filter({ visible: true }).click();
  await d.toggle.click();
  await expect(d.vessel('right-common-iliac')).toHaveAttribute('data-visual', 'stenosis-high');
  await d.select('right-common-iliac');
  await expect(d.editor.getByLabel('Стеноз, %')).toHaveValue('70,5');
  await expect(d.editor.getByLabel('Протяжённость, мм')).toHaveValue('18');
  await expect(d.editor.getByLabel('Характер бляшки')).toHaveValue('calcified');
  await d.close();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);

  await description.click();
  await expect.poll(clipboard).toContain('ОПА — стеноз до 70,5% за счёт кальцинированной бляшки, протяжённость 18 мм');
  expect((await clipboard()).match(/стеноз до 70,5%/g)).toHaveLength(1);
  await conclusion.click();
  await expect.poll(clipboard).toContain('Стеноз ОПА справа до 70,5%.');
  expect((await clipboard()).match(/Стеноз ОПА справа до 70,5%/g)).toHaveLength(1);
});

test('пять висцеральных ветвей оцениваются отдельно и попадают в обе копии текста', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(detailed);
  const d = diagram(page);
  await d.toggle.click();
  await expect(d.vessel('inferior-mesenteric')).toHaveAttribute('data-visual', 'unassessed');

  const branches = [
    ['celiac', 'Чревный ствол — стеноз до 45%.', 'Стеноз чревного ствола до 45%.', 'stenosis', '45'],
    ['superior-mesenteric', 'Верхняя брыжеечная артерия — окклюзия.', 'Окклюзия верхней брыжеечной артерии.', 'occlusion'],
    ['right-renal', 'Правая почечная артерия — стеноз до 65,5%.', 'Стеноз правой почечной артерии до 65,5%.', 'stenosis', '65,5'],
    ['left-renal', 'Левая почечная артерия — окклюзия.', 'Окклюзия левой почечной артерии.', 'occlusion'],
    ['inferior-mesenteric', 'Нижняя брыжеечная артерия — стеноз до 75%.', 'Стеноз нижней брыжеечной артерии до 75%.', 'stenosis', '75'],
  ];
  for (const [id, , , mode, percent] of branches) {
    const status = await d.select(id, mode);
    await expect(status).toHaveValue(mode);
    if (percent) await d.editor.getByLabel('Стеноз, %').fill(percent);
    await d.close();
  }
  await expect(d.vessel('right-renal')).toHaveAttribute('data-visual', 'stenosis-middle');
  await expect(d.vessel('left-renal')).toHaveAttribute('data-visual', 'occlusion');
  await expect(d.vessel('inferior-mesenteric')).toHaveAttribute('data-visual', 'stenosis-high');

  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  for (const [button, index] of [['Скопировать протокол', 1], ['Скопировать заключение', 2]]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await expect.poll(clipboard).toContain(branches.at(-1)[index]);
    const text = await clipboard();
    const leftLeg = text.indexOf('Справа:');
    expect(leftLeg).toBeGreaterThan(0);
    for (const branch of branches) {
      expect(text.slice(0, leftLeg)).toContain(branch[index]);
      expect(text.split(branch[index])).toHaveLength(2);
    }
    expect(text).not.toContain('Аорта и оценённые висцеральные ветви: без');
  }

  const renalToggle = page.locator('[data-update-target="toggle:Почечная П"]');
  await renalToggle.locator('input:visible').first().fill('28');
  await expect(d.vessel('right-renal')).toHaveAttribute('data-visual', 'stenosis-low');
  await d.select('inferior-mesenteric', 'normal');
  await d.close();
  await page.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(clipboard).toContain('Нижняя брыжеечная артерия проходима');
  await page.getByRole('button', { name: 'Сбросить схему', exact: true }).click();
  await expect(d.vessel('inferior-mesenteric')).toHaveAttribute('data-visual', 'unassessed');
  await expect(d.vessel('right-renal')).toHaveAttribute('data-visual', 'template-normal');
  await page.getByRole('button', { name: 'Скопировать протокол', exact: true }).click();
  await expect.poll(clipboard).not.toMatch(/Нижняя брыжеечная артерия|окклюзия|стеноз до/i);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('ТПС рассчитывается отдельно для каждой стороны и копируется в текст', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(detailed);
  const d = diagram(page);
  await d.toggle.click();
  await expect(d.vessel('right-tibioperoneal')).toHaveAttribute('data-visual', 'template-normal');
  await d.select('right-tibioperoneal', 'stenosis');
  const minimum = d.editor.getByLabel('Минимальный диаметр просвета, мм');
  const reference = d.editor.getByLabel('Референсный диаметр просвета ТПС, мм');
  await minimum.fill('1,18');
  await expect(d.editor.getByRole('status')).toContainText('Степень не определена');
  await reference.fill('4');
  await expect(d.editor.getByRole('status')).toHaveText('Стеноз до 70,5% по диаметру.');
  await d.close();
  await expect(d.vessel('right-tibioperoneal')).toHaveAttribute('data-visual', 'stenosis-high');
  await d.select('left-tibioperoneal', 'occlusion');
  await d.editor.getByLabel('Протяжённость, мм').fill('12');
  await d.close();
  await expect(d.vessel('left-tibioperoneal')).toHaveAttribute('data-visual', 'occlusion');

  const description = page.getByRole('button', { name: 'Скопировать протокол', exact: true });
  const conclusion = page.getByRole('button', { name: 'Скопировать заключение', exact: true });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await description.click();
  await expect.poll(clipboard).toContain('Тибиоперонеальный ствол — стеноз до 70,5% по диаметру.');
  expect(await clipboard()).not.toContain('референсный просвет');
  await conclusion.click();
  await expect.poll(clipboard).toContain('Окклюзия тибиоперонеального ствола слева протяжённостью 12 мм.');
  expect((await clipboard()).match(/Стеноз тибиоперонеального ствола справа до 70,5% по диаметру\./g)).toHaveLength(1);

  const input = page.locator('input[data-name="ТПС П Dмин"]');
  await input.fill('4');
  await expect(d.vessel('right-tibioperoneal')).toHaveAttribute('data-visual', 'stenosis-pending');
  await conclusion.click();
  await expect.poll(clipboard).toContain('Стеноз тибиоперонеального ствола справа без количественной оценки.');
  expect(await clipboard()).not.toMatch(/70,5%|100%|\[__\]/);
  await input.fill('2');
  await expect(d.vessel('right-tibioperoneal')).toHaveAttribute('data-visual', 'stenosis-middle');
  await d.select('right-tibioperoneal');
  await expect(minimum).toHaveValue('2');
  await d.editor.getByRole('button', { name: 'Сбросить сосуд' }).click();
  await d.close();
  await expect(d.vessel('right-tibioperoneal')).toHaveAttribute('data-visual', 'template-normal');
  await conclusion.click();
  await expect.poll(clipboard).not.toContain('ствола справа');
  expect(await clipboard()).toContain('ствола слева протяжённостью 12 мм');
});

for (const colorScheme of ['light', 'dark']) {
  test(`JPG схемы сохраняет отметки, легенду и подпись в теме ${colorScheme}`, async ({ page }, testInfo) => {
    await page.emulateMedia({ colorScheme });
    await page.goto(detailed);
    await page.getByLabel(findings).fill('Текст протокола вне схемы');
    const d = diagram(page);
    await d.toggle.click();
    const templateStroke = colorScheme === 'light' ? 'rgb(204, 127, 137)' : 'rgb(166, 97, 105)';
    for (const side of ['right', 'left']) {
      const trunk = d.vessel(side + '-tibioperoneal');
      await expect(trunk).toHaveAccessibleName(/Норма по шаблону, не подтверждена/);
      await expect(trunk.locator('.vessel-line')).toHaveCSS('stroke', templateStroke);
      await expect(d.vessel(side + '-popliteal').locator('.vessel-line')).toHaveCSS('stroke', templateStroke);
    }
    await d.select('right-tibioperoneal', 'stenosis');
    await d.editor.getByLabel('Минимальный диаметр просвета, мм').fill('1,4');
    await d.editor.getByLabel('Референсный диаметр просвета ТПС, мм').fill('4');
    await d.close();
    await d.select('left-popliteal', 'occlusion');
    await d.editor.getByLabel('Протяжённость, мм').fill('18');
    await d.close();
    await d.select('celiac', 'stenosis');
    await d.editor.getByLabel('Стеноз, %').fill('58');
    await d.close();
    await d.select('left-renal', 'occlusion');
    await d.close();
    await page.getByRole('button', { name: 'Подтвердить норму по шаблону' }).click();
    const confirmedVessel = d.vessel('right-superficial-femoral');
    await expect(confirmedVessel).toHaveAttribute('data-visual', 'normal');
    await expect(confirmedVessel).toHaveAccessibleName(new RegExp(confirmedNormal));
    await confirmedVessel.focus();
    const caption = page.locator('#vessel-caption');
    const legend = page.locator('.legend li').filter({ hasText: confirmedNormal });
    const green = colorScheme === 'light' ? 'rgb(30, 122, 60)' : 'rgb(111, 207, 138)';
    const ink = colorScheme === 'light' ? 'rgb(31, 35, 40)' : 'rgb(230, 232, 235)';
    await expect(caption).toContainText(confirmedNormal);
    await expect(caption).toHaveCSS('color', ink);
    await expect(legend).toHaveCSS('color', ink);
    await expect(legend.locator('.swatch')).toHaveCSS('border-top-color', green);
    await expect(confirmedVessel.locator('.vessel-line')).toHaveCSS('stroke', green);
    expect(await caption.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const text = range.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return text.left >= box.left && text.right <= box.right && text.top >= box.top
        && text.bottom <= box.bottom && box.bottom <= element.nextElementSibling.getBoundingClientRect().top;
    })).toBe(true);
    const colors = await d.vessel('right-tibioperoneal').evaluate(vessel => ({
      line: getComputedStyle(vessel.querySelector('.vessel-line')).stroke,
      background: getComputedStyle(vessel.closest('figure')).backgroundColor,
    }));
    await page.evaluate(() => {
      const original = CanvasRenderingContext2D.prototype.fillText;
      window.exportedLabels = [];
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y) {
        const { a: scale } = this.getTransform();
        const metrics = this.measureText(text);
        window.exportedLabels.push({
          text, x: x * scale, y: y * scale,
          right: (x + metrics.width) * scale, bottom: (y + metrics.actualBoundingBoxDescent) * scale,
        });
        return original.call(this, text, x, y);
      };
    });
    const downloadReady = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Сделать скриншот' }).click();
    const download = await downloadReady;
    expect(download.suggestedFilename()).toBe('radhelper-cta-legs.jpg');
    const path = testInfo.outputPath(download.suggestedFilename());
    await download.saveAs(path);
    const jpg = await readFile(path);
    expect([...jpg.subarray(0, 3)]).toEqual([255, 216, 255]);
    expect([...jpg.subarray(-2)]).toEqual([255, 217]);
    const pixels = await page.evaluate(async ({ base64, colors, green }) => {
      const rgb = color => color.match(/\d+/g).slice(0, 3).map(Number);
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), char => char.charCodeAt(0))], { type: 'image/jpeg' }));
      const canvas = new OffscreenCanvas(image.width, image.height);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, image.width, image.height);
      const palette = [colors.line, green].map(rgb);
      const strokes = [false, false];
      let opaque = true;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] !== 255) opaque = false;
        if ((i / 4) % image.width >= image.width / 2) continue;
        for (const [index, [r, g, b]] of palette.entries()) {
          if (Math.max(Math.abs(data[i] - r), Math.abs(data[i + 1] - g), Math.abs(data[i + 2] - b)) <= 12) {
            strokes[index] = true;
          }
        }
      }
      return { width: image.width, height: image.height, opaque, strokes, background: [...data.slice(0, 3)], expected: rgb(colors.background) };
    }, { base64: jpg.toString('base64'), colors, green });
    expect(pixels.width).toBeGreaterThanOrEqual(2000);
    expect(pixels.height).toBeGreaterThanOrEqual(1800);
    expect(pixels.opaque).toBe(true);
    expect(pixels.strokes).toEqual([true, true]);
    expect(pixels.background.map((channel, i) => Math.abs(channel - pixels.expected[i])).every(delta => delta <= 3)).toBe(true);
    const labels = await page.evaluate(() => window.exportedLabels);
    const text = labels.map(label => label.text).join(' ');
    expect(text).toContain('Условные обозначения');
    expect(text).toContain('Тибиоперонеальный ствол · справа — Стеноз до 65%');
    expect(text).toContain('Подколенная артерия · слева — Окклюзия, протяжённость 18 мм');
    expect(text).toContain('Чревный ствол — Стеноз 58%');
    expect(text).toContain('Левая почечная артерия — Окклюзия');
    expect(text).toContain(confirmedNormal);
    expect(text).not.toContain('Текст протокола вне схемы');
    const footer = labels.slice(labels.findIndex(label => label.text.startsWith('Изображение сформировано')));
    expect(footer.map(label => label.text).join(' ')).toBe(imageFooter);
    for (const { x, y, right, bottom } of footer) {
      expect(x).toBeGreaterThan(0);
      expect(y).toBeGreaterThan(pixels.height * 0.8);
      expect(right).toBeLessThan(pixels.width);
      expect(bottom).toBeLessThan(pixels.height);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });
}

test('подтверждение нормы сохраняет формулировки оценки артерий голени', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(detailed);
  const d = diagram(page);
  await d.toggle.click();
  const confirm = page.getByRole('button', { name: 'Подтвердить норму по шаблону' });
  const reset = page.getByRole('button', { name: 'Сбросить схему' });
  const rightTibial = d.vessel('right-anterior-tibial');
  const leftTibial = d.vessel('left-anterior-tibial');
  const leftFibular = d.vessel('left-fibular');
  const trunk = d.vessel('left-tibioperoneal');
  const calf = page.locator('.tpl .ln').filter({ hasText: /^Артерии голени/ });
  const rightStatus = calf.first().locator(':scope > .tg').first();
  const leftStatus = calf.last().locator(':scope > .tg').first();
  const lines = visual => page.locator('#artery-diagram [data-visual="' + visual + '"]');
  const copyProtocol = page.getByRole('button', { name: 'Скопировать протокол', exact: true });
  const copyConclusion = page.getByRole('button', { name: 'Скопировать заключение', exact: true });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await expect(leftFibular).toHaveAccessibleName(/Норма по шаблону, не подтверждена/);
  await expect(leftFibular.locator('.vessel-line')).toHaveCSS('stroke', 'rgb(204, 127, 137)');
  await expect(confirm).toBeEnabled();
  await expect(reset).toBeDisabled();
  await copyProtocol.click();
  await expect.poll(clipboard).toContain('ПББА прослеживается до стопы');
  const initialProtocol = await clipboard();
  expect(initialProtocol.match(/Тибиоперонеальный ствол проходим, стеноза нет\./g)).toHaveLength(2);
  await copyConclusion.click();
  await expect.poll(clipboard).toContain('Аорта и оценённые висцеральные ветви: без гемодинамически значимых стенозов и окклюзий.');
  const initialConclusion = await clipboard();

  await rightStatus.click();
  await expect(rightTibial).toHaveAttribute('data-visual', 'limited');
  await expect(rightTibial.locator('.vessel-line')).toHaveCSS('stroke-dasharray', '8px, 6px');
  const rightEditorStatus = await d.select('right-anterior-tibial');
  await expect(rightEditorStatus).toHaveValue('limited');
  await d.close();
  const leftEditorStatus = await d.select('left-anterior-tibial');
  await expect(leftEditorStatus).toHaveValue('template-normal');
  await leftEditorStatus.selectOption('unassessed');
  await d.close();
  await expect(leftStatus.locator(':scope > span:visible')).toHaveText('не контрастируется');
  await expect(leftTibial).toHaveAttribute('data-visual', 'unassessed');
  for (const vessel of [rightTibial, leftTibial]) {
    await expect(vessel.locator('.vessel-line')).toHaveCSS('stroke', 'rgb(116, 124, 134)');
  }
  await expect(trunk).toHaveAttribute('data-visual', 'template-normal');

  await d.select('left-popliteal', 'stenosis');
  await d.editor.getByLabel('Стеноз, %').fill('55');
  await d.close();
  await copyProtocol.click();
  await expect.poll(clipboard).toContain('ПББА прослеживается фрагментарно');
  const protocol = await clipboard();
  expect(protocol).toContain('ПББА не контрастируется');
  await copyConclusion.click();
  await expect.poll(clipboard).toContain('Справа до стопы прослеживаются ЗББА, МБА.');
  const conclusion = await clipboard();
  expect(conclusion).toContain('Слева до стопы прослеживаются ЗББА, МБА.');
  expect(conclusion).toContain('Стеноз подколенной артерии слева до 55%.');

  await d.select('left-fibular', 'normal');
  await d.close();
  await expect(leftFibular.locator('.vessel-line')).toHaveCSS('stroke', 'rgb(30, 122, 60)');
  await confirm.click();
  await expect(confirm).toBeDisabled();
  await expect(lines('normal')).toHaveCount(24);
  await expect(lines('template-normal')).toHaveCount(0);
  await expect(rightTibial).toHaveAttribute('data-visual', 'limited');
  await expect(leftTibial).toHaveAttribute('data-visual', 'unassessed');
  await expect(trunk).toHaveAttribute('data-visual', 'normal');
  await expect(d.vessel('left-popliteal')).toHaveAttribute('data-visual', 'stenosis-middle');
  await copyProtocol.click();
  await expect.poll(clipboard).toBe(protocol);
  await copyConclusion.click();
  await expect.poll(clipboard).toBe(conclusion);

  await reset.click();
  await expect(lines('template-normal')).toHaveCount(27);
  await expect(lines('unassessed')).toHaveCount(1);
  await expect(confirm).toBeEnabled();
  await expect(reset).toBeDisabled();
  await copyProtocol.click();
  await expect.poll(clipboard).toBe(initialProtocol);
  await copyConclusion.click();
  await expect.poll(clipboard).toBe(initialConclusion);
});

test('поля без эквивалента, сброс, вкладки и прямые ссылки остаются согласованными', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(short);
  await expect(page.getByRole('tab', { name: 'Кратко', selected: true })).toBeVisible();
  const d = diagram(page);
  await expect(d.toggle).toHaveCount(0);
  await page.getByLabel(findings).fill('Заметка краткого варианта.');
  await page.getByRole('tab', { name: 'Подробно' }).click();
  await expect(page).toHaveURL(/\?protocol=cta-legs$/);
  await page.getByLabel(findings).fill('Заметка подробного варианта.');
  await d.toggle.click();

  await d.select('aorta', 'aneurysm');
  await d.editor.getByLabel('Максимальный диаметр, мм').fill('42');
  await d.editor.getByLabel('Протяжённость, мм').fill('47');
  await d.close();
  const location = page.getByLabel(/^локализация ааа$/i).filter({ visible: true }).first();
  await location.selectOption({ index: 1 });
  await expect(d.vessel('aorta')).toHaveAccessibleName(/Юкстаренальная аневризма/);

  const trunkStatus = await d.select('left-tibioperoneal');
  await expect(trunkStatus).toBeEnabled();
  await expect(trunkStatus).toHaveValue('template-normal');
  await d.close();
  await d.select('left-anterior-tibial', 'occlusion');
  await d.editor.getByRole('button', { name: 'Средняя треть' }).click();
  await d.close();
  const leftCalf = page.locator('.tpl .ln').filter({ hasText: /^Артерии голени/ }).last();
  await expect(leftCalf.locator('input:visible')).toHaveValue('средней трети голени');
  await leftCalf.locator('input:visible').fill('дистального отдела');
  await d.select('left-anterior-tibial');
  await expect(d.editor.getByText('Начало окклюзии по шаблону — от дистального отдела.')).toBeVisible();
  await d.close();

  await d.select('right-superficial-femoral', 'multiple-stenosis');
  await d.editor.getByRole('button', { name: 'Нижняя треть' }).click();
  await d.editor.getByLabel('Стеноз, %').fill('60');
  await d.close();
  const copyConclusion = page.getByRole('button', { name: 'Скопировать заключение', exact: true });
  await copyConclusion.click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Множественные стенозы ПБА справа в нижней трети до 60%.');

  await page.getByRole('tab', { name: 'Кратко' }).click();
  await expect(page).toHaveURL(/\?protocol=cta-legs-short$/);
  await expect(page.getByLabel(findings)).toHaveValue('Заметка краткого варианта.');
  await page.getByRole('tab', { name: 'Подробно' }).click();
  await expect(d.vessel('right-superficial-femoral')).toHaveAccessibleName(/Множественные стенозы 60%/);
  await d.select('right-superficial-femoral');
  await d.editor.getByRole('button', { name: 'Сбросить сосуд' }).click();
  await d.close();
  await expect(d.vessel('right-superficial-femoral')).toHaveAttribute('data-visual', 'template-normal');
  await expect(d.vessel('left-anterior-tibial')).toHaveAttribute('data-visual', 'occlusion');
  await page.getByRole('button', { name: 'Сбросить схему' }).click();
  await expect(d.vessel('left-anterior-tibial')).toHaveAttribute('data-visual', 'template-normal');
  await expect(d.vessel('aorta')).toHaveAccessibleName(/Юкстаренальная аневризма/);
  await expect(page.getByLabel(findings)).toHaveValue('Заметка подробного варианта.');
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await expect(page.getByLabel(findings)).toHaveValue('');
  await expect(page.locator('#artery-diagram')).toHaveCount(0);
  await expect(page).toHaveURL(/\?protocol=cta-legs$/);
  await d.toggle.click();
  await expect(page.locator('#artery-diagram [data-visual="template-normal"]')).toHaveCount(27);
  await expect(page.locator('#artery-diagram [data-visual="unassessed"]')).toHaveCount(1);
});
