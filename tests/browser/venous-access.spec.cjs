const { expect, test } = require('@playwright/test');

test('LabHelper и Workflow одинаково оценивают доступ при КТА БЦА', async ({ page, context }) => {
  const workflow = await context.newPage();
  await Promise.all([page.goto('/?lab#contrast-volume'), workflow.goto('/radhelper-workflow/?study=cta-bca#access')]);
  const lab = page.locator('#contrast-volume');
  await lab.getByRole('tab', { name: 'Ангиография', exact: true }).click();
  await lab.getByRole('button', { name: 'БЦА', exact: true }).click();
  await lab.getByRole('button', { name: '350', exact: true }).click();
  await lab.locator('#w-a-weight').fill('80');
  await workflow.locator('#weight').fill('80');
  await workflow.locator('#concentration').selectOption('350');
  await expect(workflow.locator('#injection-flow')).toHaveText('4,5 мл/с');

  await expect(workflow.locator('.venous-access')).toHaveCount(1);
  for (const access of [lab.locator('.venous-access'), workflow.locator('#access .venous-access')]) {
    const result = access.locator('.venous-result');
    const catheter = name => access.getByRole('button', { name, exact: true });
    const site = access.getByLabel('Место установки');
    await expect(result).toHaveAttribute('data-status', 'neutral');
    await catheter('18G').click();
    await site.selectOption('elbow');
    await expect(result).toHaveAttribute('data-status', 'green');
    await catheter('20G').click();
    await expect(result).toHaveAttribute('data-status', 'yellow');
    await site.selectOption('hand');
    await expect(result).toHaveAttribute('data-status', 'red');
    await expect(result).toContainText('Обеспечьте подходящий венозный доступ или обратитесь к врачу.');
    await expect(result).toContainText('катетер 18G, локтевая ямка');
    await expect(result).not.toContainText(/рабочий ориентир:|верхний протокольный ориентир:|снизи|адаптац/i);
    await expect(access.locator('.venous-hand')).toBeVisible();

    await expect(access.locator('[data-catheter]')).toHaveText(['24G', '22G', '20G', '18G', '16G']);
  }
  expect(await workflow.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});

test('оценка следует за рассчитанной скоростью КТА ног', async ({ page, context }) => {
  const workflow = await context.newPage();
  await Promise.all([page.goto('/?lab#contrast-volume'), workflow.goto('/radhelper-workflow/?study=cta-legs#access')]);
  const lab = page.locator('#contrast-volume');
  await lab.getByRole('tab', { name: 'Ангиография', exact: true }).click();
  await lab.getByRole('button', { name: 'Ноги', exact: true }).click();
  const labResult = lab.locator('.venous-result');
  const workflowResult = workflow.locator('.venous-result');
  for (const access of [lab.locator('.venous-access'), workflow.locator('.venous-access')]) {
    await access.getByRole('button', { name: '20G' }).click();
    await access.getByLabel('Место установки').selectOption('forearm');
  }

  for (const [weight, concentration, status, warning] of [
    ['55', '350', 'green', false], ['55', '400', 'yellow', true],
    ['55', '300', 'yellow', false], ['130', '300', 'red', true], ['', '300', 'neutral', false]
  ]) {
    await lab.locator('#w-a-weight').fill(weight);
    await lab.getByRole('button', { name: concentration, exact: true }).click();
    await workflow.locator('#weight').fill(weight);
    await workflow.locator('#concentration').selectOption(concentration);
    await expect(labResult).toHaveAttribute('data-status', status);
    await expect(workflowResult).toHaveAttribute('data-status', status);
    for (const root of [lab.locator('.w-a-more'), workflow.locator('#contrast-warnings')]) {
      await expect(root.locator('.w-warn, li').filter({ hasText: /Индивидуальная скорость до округления вне штатного диапазона/ })).toHaveCount(warning ? 1 : 0);
    }
    if (weight === '55' && concentration === '400') {
      await expect(labResult).toContainText('2,6 мл/с');
      await expect(workflow.locator('#injection-flow')).toHaveText('2,6 мл/с');
      await expect(workflowResult).toContainText('Согласуйте параметры с врачом до введения.');
    }
  }

  await lab.getByRole('button', { name: 'ТЭЛА', exact: true }).click();
  await expect(labResult).toHaveAttribute('data-status', 'red');
  await expect(labResult).toContainText('КТА лёгочных артерий · 4,5 мл/с');
});

test('удалённые шаблоны инжектора недоступны по старой ссылке, в поиске и новостях', async ({ page }) => {
  await page.goto('/?lab#injector', { waitUntil: 'networkidle' });
  await expect(page.locator('#injector, a[href$="#injector"]')).toHaveCount(0);
  await page.goto('/?lab');
  await expect(page.locator('#labLinks')).toBeVisible();
  await expect(page.locator('#labLinks a[href$="#injector"]')).toHaveCount(0);
  await page.getByRole('searchbox').fill('шаблоны инжектора');
  await expect(page.getByText('Шаблоны инжектора', { exact: true })).toHaveCount(0);

  await page.goto('/?lab&updates');
  await expect(page.locator('#newsArchive')).toContainText('Оглавление и калькуляторы');
  await expect(page.locator('#newsArchive a[href$="#injector"]')).toHaveCount(0);
});
