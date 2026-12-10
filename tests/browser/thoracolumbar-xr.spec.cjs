const { test, expect } = require('@playwright/test');

async function copy(page, section) {
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: `Скопировать ${section}`, exact: true }).click();
  await expect.poll(clipboard).not.toBe('');
  return clipboard();
}

for (const [variant, id] of [
  ['Подробно', 'xr-spine-thoracolumbar'],
  ['Кратко', 'xr-spine-thoracolumbar-short'],
]) {
  test(`${variant}: положение пациента и локализация находок в заключении`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(`/?protocol=${id}`);
    const study = page.locator('#study');
    await expect(study).toHaveAttribute('data-src', `content/templates/${id}.md`);
    await expect(page.getByRole('tab', { name: variant, selected: true })).toBeVisible();
    const position = study.locator('[data-update-target="toggle:положение"]');
    await expect(position).toHaveAccessibleName('стоя');

    for (const fractures of [false, true]) {
      if (fractures) {
        for (const [region, index] of [['ГОП', 1], ['ПОП', 4]]) {
          await study.getByRole('button', { name: /^Высота тел позвонков сохранена/ })
            .and(study.locator(`[data-update-target="toggle:перелом ${region}"]`)).click();
          await study.locator(`input[data-name="h ${index}"]`).fill('14');
          await study.locator(`input[data-name="H ${index}"]`).fill('20');
        }
      }

      for (const value of ['стоя', 'лежа']) {
        await expect(position).toHaveAccessibleName(value);
        const protocol = await copy(page, 'протокол');
        const conclusion = await copy(page, 'заключение');
        expect(protocol).toContain(`На рентгенограммах грудного и поясничного отдела позвоночника, выполненных в положении ${value}, определяются следующие изменения:`);
        expect(protocol).toContain('Грудной отдел позвоночника.');
        expect(protocol).toContain('Поясничный отдел позвоночника.');
        expect(protocol).not.toContain('Оба отдела исследованы');
        expect(conclusion).not.toMatch(/Грудной отдел:|Поясничный отдел:/);

        if (fractures) {
          for (const level of ['Th12', 'L1']) {
            expect(protocol).toContain(`Снижение высоты тела ${level} позвонка`);
            expect(conclusion).toContain(`Компрессионный перелом тела ${level} позвонка, 2 степень по Genant.`);
          }
          expect(conclusion).not.toMatch(/не выявлено/);
        } else {
          expect(protocol.match(/Высота тел позвонков сохранена/g)).toHaveLength(2);
          const negatives = variant === 'Кратко'
            ? ['Травматических и деструктивных изменений грудного отдела позвоночника не выявлено.',
              'Травматических и деструктивных изменений поясничного отдела позвоночника не выявлено.']
            : ['Рентгенологических признаков компрессионных переломов тел грудных позвонков не выявлено.',
              'Рентгенологических признаков компрессионных переломов тел поясничных позвонков не выявлено.'];
          for (const sentence of negatives) expect(conclusion).toContain(sentence);
        }

        await position.click();
      }
    }

    if (variant === 'Подробно') {
      await study.getByRole('button', { name: 'Структура костной ткани не изменена.', exact: true }).first().click();
      await study.getByRole('button', { name: 'Структура костной ткани не изменена.', exact: true }).click();
      await study.getByRole('button', { name: 'Поясничный лордоз сохранён.', exact: true }).click();
      await study.getByRole('button', { name: 'Поясничный лордоз сглажен.', exact: true }).click();
      const conclusion = await copy(page, 'заключение');
      expect(conclusion).toContain('Рентгенологические признаки остеопении тел грудных позвонков.');
      expect(conclusion).toContain('Рентгенологические признаки остеопении тел поясничных позвонков.');
      expect(conclusion).toContain('Гиперлордоз поясничного отдела позвоночника.');
    }

    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });
}
