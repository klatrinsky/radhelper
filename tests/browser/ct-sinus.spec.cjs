const { test, expect } = require('@playwright/test');

const normalDescription = 'Верхнечелюстные, лобные, клиновидная пазухи и ячейки решётчатого лабиринта воздушны, пристеночных утолщений слизистой и уровней жидкости нет.';
const normalConclusion = 'МСКТ картина без признаков экссудативных изменений со стороны околоносовых пазух.';

async function copy(page, section) {
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
  await expect.poll(clipboard).not.toBe('');
  return clipboard();
}

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=ct-sinus');
});

test('КТ пазух в норме копирует описание и уточнённое заключение раздельно', async ({ page }) => {
  const conclusion = page.getByRole('region', { name: 'Заключение', exact: true });
  await expect(conclusion.getByText(normalConclusion, { exact: true })).toBeVisible();
  const report = await copy(page, 'протокол');
  expect(report).toContain(normalDescription);
  expect(report).not.toContain(normalConclusion);
  expect(await copy(page, 'заключение')).toBe(normalConclusion);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('Изменения пазух и другие находки независимо попадают в заключение', async ({ page }) => {
  const toggle = name => page.locator(`[data-update-target="toggle:${name}"]`);
  const sinuses = toggle('пазухи');
  const conclusion = page.getByRole('region', { name: 'Заключение', exact: true });
  await toggle('ОМК').click();
  await toggle('ОМК').getByRole('textbox').fill('отёка слизистой');
  await toggle('перегородка').click();
  await toggle('перегородка').getByRole('textbox').fill('3');
  await toggle('раковины').click();

  const otherFindings = [
    'Блок остеомеатального комплекса справа.',
    'Искривление носовой перегородки вправо.',
    'Гипертрофия носовых раковин.',
  ];
  expect(await copy(page, 'заключение')).toBe([normalConclusion, ...otherFindings].join('\n'));

  for (const [location, content, description, impression] of [
    [
      'правой верхнечелюстной пазухе', '',
      'Пристеночное утолщение слизистой в правой верхнечелюстной пазухе.',
      'Пристеночное утолщение слизистой в правой верхнечелюстной пазухе.',
    ],
    [
      'левой лобной пазухе', '',
      'Горизонтальный уровень жидкости в левой лобной пазухе.',
      'Уровень жидкости в левой лобной пазухе.',
    ],
    [
      'клиновидной пазухе', 'неоднородное содержимое',
      'В клиновидной пазухе определяется неоднородное содержимое.',
      'В клиновидной пазухе определяется неоднородное содержимое.',
    ],
  ]) {
    await sinuses.click();
    await sinuses.getByRole('textbox', { name: 'локализация изменений пазух', exact: true }).fill(location);
    if (content) await sinuses.getByRole('textbox', { name: 'содержимое пазух', exact: true }).fill(content);
    await expect(conclusion.getByText(normalConclusion, { exact: true })).toBeHidden();
    await expect(conclusion.getByRole('textbox', { name: 'локализация изменений пазух', exact: true })).toHaveValue(location);
    expect(await copy(page, 'заключение')).toBe(['МСКТ картина: ' + impression, ...otherFindings].join('\n'));
    const report = await copy(page, 'протокол');
    expect(report).toContain(description);
    expect(report).not.toContain(normalDescription);
    expect(report).toContain('Остеомеатальный комплекс блокирован справа за счёт отёка слизистой.');
    expect(report).toContain('Носовая перегородка искривлена вправо до 3 мм');
    expect(report).toContain('Гипертрофия нижних носовых раковин.');
  }

  await sinuses.click();
  expect(await copy(page, 'заключение')).toBe([normalConclusion, ...otherFindings].join('\n'));
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  expect(await copy(page, 'заключение')).toBe(normalConclusion);
  expect(await copy(page, 'протокол')).toContain(normalDescription);
});
