const { test, expect } = require('@playwright/test');

test('рефлюкс и ГПОД независимо попадают в протокол и заключение', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/?protocol=xr-stomach');

  const study = page.locator('#study');
  const reflux = study.locator('[data-update-target="toggle:Гастроэзофагеальный рефлюкс"]');
  const hernia = study.locator('[data-update-target="toggle:ГПОД"]');
  const detail = study.getByRole('textbox', { name: 'Уточнение рефлюкса' });
  const absent = 'В ходе исследования гастроэзофагеальный рефлюкс не зарегистрирован.';
  const present = 'Гастроэзофагеальный рефлюкс зарегистрирован.';
  const noHernia = 'Рентгенологических признаков грыжи пищеводного отверстия диафрагмы не выявлено.';

  async function copy(section) {
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await study.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
    const readClipboard = () => page.evaluate(() => navigator.clipboard.readText());
    await expect.poll(readClipboard).toBeTruthy();
    return readClipboard();
  }

  await expect(reflux).toHaveAccessibleName('+ Гастроэзофагеальный рефлюкс');
  await expect(detail).toBeHidden();
  const initial = await copy('протокол');
  expect(initial).toContain('на всём протяжении.\nГрыжевого выпячивания');
  expect(initial).not.toMatch(/рефлюкс|\[__\]/i);
  expect(await copy('заключение')).toBe(noHernia);

  await reflux.click();
  await expect(detail).toBeHidden();
  expect(await copy('протокол')).toContain(absent);
  expect(await copy('заключение')).toBe(noHernia);

  await reflux.click();
  await expect(detail).toBeVisible();
  expect(await copy('протокол')).toBe(initial.replace('Грыжевого выпячивания', `${present}\nГрыжевого выпячивания`));
  expect(await copy('заключение')).toBe(`${noHernia}\n${present}`);

  await detail.fill('До средней трети пищевода.');
  await hernia.click();
  const sizes = hernia.locator('input:visible');
  await sizes.nth(0).fill('24');
  await sizes.nth(1).fill('18');
  const combined = await copy('протокол');
  const herniaFinding = 'Аксиальная кардиальная грыжа размерами 24 x 18 мм.';
  expect(combined).toContain(`${present}\nУточнение рефлюкса: До средней трети пищевода.\n${herniaFinding}`);
  const herniaConclusion = 'Рентгенологические признаки аксиальной кардиальной грыжи пищеводного отверстия диафрагмы (тип I).';
  expect(await copy('заключение')).toBe(`${herniaConclusion}\n${present}`);

  await reflux.click();
  await expect(detail).toBeHidden();
  const herniaOnly = await copy('протокол');
  expect(herniaOnly).toContain(herniaFinding);
  expect(herniaOnly).not.toMatch(/рефлюкс|до средней трети/i);
  expect(await copy('заключение')).toBe(herniaConclusion);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => innerWidth));
});
