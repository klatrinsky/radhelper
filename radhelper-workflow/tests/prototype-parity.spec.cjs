const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { expect, test } = require('@playwright/test');

const originals = process.env.WORKFLOW_PROTOTYPES;
const brainInOriginals = originals && path.join(originals, 'workflow-ct-brain.html');
const brainOriginal = process.env.WORKFLOW_BRAIN_PROTOTYPE ||
  (brainInOriginals && fs.existsSync(brainInOriginals)
    ? brainInOriginals
    : path.join(__dirname, '../prototypes/workflow-ct-brain.html'));
const prototypes = [
  ['cta-legs', originals && path.join(originals, 'workflow-v4.html')],
  ['cta-pulmonary', originals && path.join(originals, 'workflow-cta-pulmonary.html')],
  ['ct-brain', brainOriginal],
];

const text = (page, locator) => page.locator(locator).first().innerText();

async function fillBoth(pages, locator, value, method = 'fill') {
  await Promise.all(pages.map(page => page.locator(locator).first()[method](value)));
}

async function assertText(pages, locator) {
  const [ported, original] = await Promise.all(pages.map(page => text(page, locator)));
  expect(ported).toBe(original);
}

async function assertContrast(pages) {
  for (const field of ['contrast-volume', 'injection-flow', 'saline-volume', 'contrast-time',
    'saline-time', 'total-time']) {
    await assertText(pages, '#' + field);
  }
}

async function checkCta(pages, isLegs) {
  // Для ног прототип сохраняет скорость при смене концентрации. Действующие
  // расчёты и предупреждения сравниваются с LabHelper в contrast-parity.spec.cjs.
  for (const concentration of isLegs ? ['350'] : ['300', '320', '350', '370', '400']) {
    await fillBoth(pages, '#concentration', concentration, 'selectOption');
    if (isLegs) await fillBoth(pages, '#weight', '70,5');
    await assertContrast(pages);
  }
  if (isLegs) {
    for (const kg of ['19', '20', '55', '130', '140', '300', '301', 'ошибка']) {
      await fillBoth(pages, '#concentration', '350', 'selectOption');
      await fillBoth(pages, '#weight', kg);
      await assertContrast(pages);
    }
  }

  for (const [age, sex, creatinine] of [['60', 'male', '88,4'], ['67', 'female', '200'], ['21', 'female', '0'], ['17', 'male', '100']]) {
    await fillBoth(pages, '[data-age]', age);
    await fillBoth(pages, '[data-sex]', sex, 'selectOption');
    await fillBoth(pages, '[data-creatinine]', creatinine);
    const [ported, original] = await Promise.all(pages.map(page => text(page, '#egfr-widget .w-out')));
    expect(ported).toBe(original.replaceAll('м²', 'кв.м'));
  }

  for (const hu of ['199', '200', '209', '210', '249', '250', '1001', 'ошибка']) {
    await fillBoth(pages, '#quality-hu', hu);
    if (isLegs) {
      for (const value of ['no', 'yes']) {
        await Promise.all(pages.map(p => p.locator('input[name="quality-shins"][value="' + value + '"]').check()));
        await assertText(pages, '#quality-verdict');
      }
    } else {
      await fillBoth(pages, '#quality-aorta', '260');
      await assertText(pages, '#quality-verdict');
    }
  }

  const rows = '#dose-widget .w-dlp';
  for (const dlp of ['0,1', '500', '1000,5', '20001']) {
    await fillBoth(pages, rows, dlp);
    await assertText(pages, '#dose-widget .w-out');
  }
  await fillBoth(pages, rows, '650');
  await Promise.all(pages.map(p => p.locator('#dose-widget .w-add').click()));
  if (isLegs) await Promise.all(pages.map(p => p.locator('#dose-widget .w-sel').last().selectOption({ label: 'КТ стопы (Body 32)' })));
  await Promise.all(pages.map(p => p.locator(rows).last().fill('12,5')));
  await assertText(pages, '#dose-widget .w-out');
  if (isLegs) await assertText(pages, '#dose-widget .w-sum');
}

async function checkBrain(pages) {
  const originalConfirmation = pages[1].locator('#dose-phantom');
  if (await originalConfirmation.count()) await originalConfirmation.check();
  await assertText(pages, '#dose-result');
  for (const dlp of ['750', '249,5', '20001', '0,01']) {
    await fillBoth(pages, '#dose-rows input', dlp);
    await assertText(pages, '#dose-result');
  }
  await Promise.all(pages.map(p => p.locator('#dose-add').click()));
  await assertText(pages, '#dose-result');
  await Promise.all(pages.map(p => p.locator('#dose-rows input').last().fill('750')));
  await assertText(pages, '#dose-result');
  await Promise.all(pages.map(p => p.locator('#quality-checks input').first().check()));
  await assertText(pages, '#quality-status');
}

const normalize = text => text.replace(/\s+/g, ' ').trim();

const removedWorkflowText = /Рассчитать СКФ|Спираль Артериальная фаза Другие фазы · по решению врача Верхнюю границу сверить с клинической задачей\.|В отчёте указан фантом 16 см/g;

async function compareIllustrations(page, original) {
  const imagePaths = p => p.locator('main .phase figure :is(img, canvas, svg image)').evaluateAll(images =>
    images.map(image => image.getAttribute('src') || image.getAttribute('data-illustration') || image.getAttribute('href')));
  const local = await imagePaths(page);
  const embedded = await imagePaths(original);
  expect(local).toHaveLength(embedded.length);
  for (const [index, relative] of local.entries()) {
    const file = await page.request.get(new URL(relative, page.url()).href);
    expect(file.ok()).toBe(true);
    const encoded = embedded[index].split(';base64,')[1];
    expect((await file.body()).equals(Buffer.from(encoded, 'base64'))).toBe(true);
  }

  const canvasLayers = p => p.locator('main .phase canvas').evaluateAll(layers => layers.map(canvas => canvas.toDataURL()));
  for (const p of [page, original]) {
    await expect.poll(() => p.locator('main .phase canvas').evaluateAll(layers => layers.every(canvas =>
      canvas.getContext('2d').getImageData(0, 0, 1, 1).data[3] > 0))).toBe(true);
  }
  expect(await canvasLayers(page)).toEqual(await canvasLayers(original));
}


for (const [id, file] of prototypes) {
  test(id + ' соответствует актуальному прототипу по содержанию, оформлению и расчётам', async ({ page, context }) => {
    const missing = !file || !fs.existsSync(file);
    if (process.env.WORKFLOW_REQUIRE_PROTOTYPES === '1') {
      expect(missing, 'Отсутствует оригинал ' + id + '. Укажите путь по README.').toBe(false);
    } else {
      test.skip(missing, 'Укажите путь к исходным HTML по README.');
    }
    const original = await context.newPage();
    const pages = [page, original];
    const errors = [];
    for (const p of pages) p.on('pageerror', error => errors.push(error.message));
    await Promise.all([page.goto('./?study=' + id), original.goto(pathToFileURL(file).href)]);
    await expect(page.locator('#steps .phase')).toHaveCount(4);
    const phaseText = p => id === 'ct-brain' ? p.locator('main .phase').allInnerTexts()
      : p.locator('main .phase').evaluateAll(phases => phases.map(phase => {
        const contrast = phase.querySelector('#contrast');
        if (!contrast) return phase.innerText;
        const display = contrast.style.display;
        contrast.style.display = 'none';
        const text = phase.innerText;
        contrast.style.display = display;
        return text;
      }));
    const [portedText, originalText] = await Promise.all(pages.map(phaseText));
    expect(portedText.map(normalize)).toEqual(originalText.map(text =>
      normalize(normalize(text).replace(removedWorkflowText, '').replaceAll('м²', 'кв.м'))));
    for (const section of ['#sources', '#protocol-review']) {
      const snapshot = p => p.locator(section).evaluateAll(items => items.map(item => ({
        paragraphs: [...item.querySelectorAll('summary, li')].map(node => node.textContent.replace(/\s+/g, ' ').trim()),
        links: [...item.querySelectorAll('a')].map(link => link.href),
      })));
      expect(await snapshot(page)).toEqual(await snapshot(original));
    }
    for (const theme of ['dark', 'light']) {
      await Promise.all(pages.map(p => p.emulateMedia({ colorScheme: theme })));
      const originalTheme = original.locator('#theme');
      if (await originalTheme.count()) await originalTheme.selectOption(theme);
      const layout = p => p.locator('.phase-title').first().evaluate(element => {
        const { fontSize, paddingLeft } = getComputedStyle(element);
        return { fontSize, paddingLeft, width: element.getBoundingClientRect().width };
      });
      expect(await layout(page)).toEqual(await layout(original));
    }

    await compareIllustrations(page, original);
    if (id === 'ct-brain') await checkBrain(pages);
    else await checkCta(pages, id === 'cta-legs');
    expect(errors).toEqual([]);
  });
}
