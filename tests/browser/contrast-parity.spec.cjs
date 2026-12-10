const { expect, test } = require('@playwright/test');

const concentrations = ['300', '320', '350', '370', '400'];
const cases = {
  'cta-pulmonary': ['pe', [
    ['', ''], ['20', '120'], ['300', '220'], ['97,19', '180'], ['97,2', '180'], ['100', '180'],
    ['80', ''], ['', '170'], ['19', '180', false], ['301', '180', false], ['', '119', false], ['80', '221', false],
  ]],
  'cta-aorta-full': ['aorta-full', [
    ['20', ''], ['60', '190'], ['80', '175'], ['83', ''], ['100', '160'], ['300', '221'],
    ['', '120'], ['', '160'], ['', '175'], ['', '190'], ['', '220'],
    ['', '', false], ['abc', '170', false], ['', '119', false], ['', '221', false],
  ]],
  'cta-legs': ['legs', [
    ['20'], ['55'], ['92,5'], ['112'], ['130'], ['300'],
    ['', '', false], ['19', '', false], ['301', '', false], ['1e2', '', false],
  ]],
};

async function openCalculator(page, zone) {
  await page.goto('/?lab#contrast-volume');
  const calculator = page.locator('#contrast-volume');
  const plain = zone === 'plain';
  await calculator.getByRole('tab', { name: plain ? 'Не ангиография' : 'Ангиография', exact: true }).click();
  if (!plain) await calculator.locator('[data-z="' + zone + '"]').click();
  return calculator;
}

for (const [study, [zone, inputs]] of Object.entries(cases)) {
  test(study + ' совпадает с LabHelper по программе инжектора и предупреждениям', async ({ context, page }) => {
    const workflow = await context.newPage();
    const [lab] = await Promise.all([
      openCalculator(page, zone),
      workflow.goto('/radhelper-workflow/?study=' + study + '#contrast'),
    ]);
    const form = workflow.locator('#contrast-form');
    await expect(form.locator('#concentration option')).toHaveCount(6);
    const scenarios = concentrations.flatMap(concentration => inputs.map(([kg, cm = '', valid = true]) =>
      ({ concentration, kg, cm, valid })));
    const [labResults, workflowResults] = await Promise.all([
      lab.evaluate((root, inputs) => {
        function write(selector, value) {
          const field = root.querySelector(selector);
          field.value = value;
          field.dispatchEvent(new Event('input'));
        }
        const text = selector => root.querySelector(selector)?.textContent || '';
        const list = (selector, read) => Array.from(root.querySelectorAll(selector), read);
        const contents = node => node.textContent;
        return inputs.map(({ concentration, kg, cm }) => {
          root.querySelector('[data-c="' + concentration + '"]').click();
          write('#w-a-weight', kg);
          write('#w-a-height', cm);
          const volume = text('.w-a-out .w-num').replace(/^1 флакон /, '');
          const [, saline = '—', salineFlow = '—'] = text('.w-a-more .w-line:nth-child(2)').match(/Физраствор: (\d+ мл), (.*)/) || [];
          return {
            volume: /мл/.test(volume) ? volume : '—',
            flow: text('.w-a-more .w-line:first-child').replace(/^Скорость: /, '') || '—',
            saline,
            salineFlow,
            contrastTime: text('.w-a-more details ul:first-of-type li:last-child').replace(/^Продолжительность введения РКП /, '') || '—',
            bmiAndNotices: list('.w-a-more > .w-hint', contents).join(' '),
            warnings: list('.w-a-more > .w-warn', contents),
            metrics: list('.w-a-more details ul:first-of-type li', contents),
            sources: list('.w-a-more details a', node => node.href),
            explanation: text('.w-a-more details ul:first-of-type + p'),
          };
        });
      }, scenarios),
      form.evaluate((root, inputs) => {
        function write(selector, value) {
          const field = root.querySelector(selector);
          if (!field) return;
          field.value = value;
          field.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const text = selector => root.querySelector(selector)?.textContent || '';
        const list = (selector, read) => Array.from(root.querySelectorAll(selector), read);
        const contents = node => node.textContent;
        return inputs.map(({ concentration, kg, cm }) => {
          write('#concentration', concentration);
          write('#weight', kg);
          write('#height', cm);
          return {
            volume: text('#contrast-volume'),
            flow: text('#injection-flow'),
            saline: text('#saline-volume'),
            salineFlow: root.querySelector('#injection-flow').rowSpan === 2 ? text('#injection-flow') : '',
            contrastTime: text('#contrast-time'),
            bmiAndNotices: [text('#contrast-bmi'), text('#contrast-notice')].filter(Boolean).join(' '),
            warnings: list('#contrast-warnings li', contents),
            metrics: list('[data-metrics] li', contents),
            sources: root.querySelector('#contrast-calculation').hidden ? [] : list('[data-sources] a', node => node.href),
            explanation: text('[data-explanation]'),
          };
        });
      }, scenarios),
    ]);
    for (const [index, scenario] of scenarios.entries()) {
      const label = JSON.stringify(scenario);
      expect(workflowResults[index], label).toEqual(labResults[index]);
      expect(workflowResults[index].volume !== '—', label).toBe(scenario.valid);
      if (scenario.valid) {
        expect(workflowResults[index].saline, label).toBe('50 мл');
        expect(workflowResults[index].metrics, label).toHaveLength(4);
        expect(workflowResults[index].sources.length, label).toBeGreaterThan(0);
      }
    }

    await form.locator('#concentration').selectOption('350');
    await form.locator('#weight').fill('80');
    if (await form.locator('#height').count()) await form.locator('#height').clear();
    await form.locator('#contrast-calculation summary').click();
    await expect(form.locator('[data-metrics]')).toBeVisible();
    expect(await workflow.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });
}

test('БЦА, грудная и брюшная аорта и КТ шеи сохраняют совпадающие расчёты объёма', async ({ context, page }) => {
  const workflow = await context.newPage();
  const inputs = concentrations.flatMap(concentration => ['20', '80', '300'].map(weight => [concentration, weight]));
  for (const [study, mode] of [['cta-bca', 'bca'], ['cta-aorta-thoracic', 'aorta-part'],
    ['cta-aorta-abdominal', 'aorta-part'], ['ct-neck', 'plain']]) {
    const [lab] = await Promise.all([
      openCalculator(page, mode),
      workflow.goto('/radhelper-workflow/?study=' + study + '#contrast'),
    ]);
    if (mode === 'plain') await workflow.locator('#contrast-mode').selectOption('enhanced');
    const form = workflow.locator('#contrast-form');
    await expect(form.locator('#concentration option')).toHaveCount(6);
    const [labVolumes, programs] = await Promise.all([
      lab.evaluate((root, { inputs, plain }) => {
        const mass = root.querySelector(plain ? '#w-weight' : '#w-a-weight');
        return inputs.map(([concentration, weight]) => {
          root.querySelector('[data-c="' + concentration + '"]').click();
          mass.value = weight;
          mass.dispatchEvent(new Event('input'));
          return root.querySelector(plain ? '[data-pane="plain"] .w-num' : '.w-a-out .w-num').textContent;
        });
      }, { inputs, plain: mode === 'plain' }),
      form.evaluate((root, inputs) => {
        const selector = root.querySelector('#concentration');
        const mass = root.querySelector('#weight');
        return inputs.map(([concentration, weight]) => {
          selector.value = concentration;
          mass.value = weight;
          mass.dispatchEvent(new Event('input', { bubbles: true }));
          const text = id => root.querySelector('#' + id)?.textContent;
          return [text('contrast-volume'), text('injection-flow'), text('saline-volume')];
        });
      }, inputs),
    ]);
    for (const [index, [volume, flow, saline]] of programs.entries()) {
      expect(volume, study + ' ' + inputs[index].join(' / ')).toBe(labVolumes[index]);
      expect(volume).toMatch(/^\d+ мл$/);
      if (mode !== 'plain') expect([flow, saline]).toEqual(['4,5 мл/с', '50 мл']);
    }
  }
});
