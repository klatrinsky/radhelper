const { writeFile } = require('node:fs/promises');
const { extname, resolve } = require('node:path');
const { chromium } = require('@playwright/test');

async function captureNewsScreenshot(page, { url, selector, prepare }) {
  await page.goto(url);
  if (prepare) await prepare(page);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const png = await page.locator(selector).screenshot({ scale: 'css', animations: 'disabled', timeout: 10000 });
  const result = await page.evaluate(async pngBase64 => {
    const source = await fetch('data:image/png;base64,' + pngBase64).then(response => response.blob());
    const bitmap = await createImageBitmap(source);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL('image/webp', 0.88);
  }, png.toString('base64'));
  if (!result.startsWith('data:image/webp;base64,')) throw new Error('Chromium не закодировал снимок в WebP.');
  return Buffer.from(result.split(',')[1], 'base64');
}

async function main([url, selector, output, scenario]) {
  if (!url || !selector || !output || extname(output).toLowerCase() !== '.webp') {
    throw new Error('npm run news:screenshot -- <локальный URL> <селектор> <файл.webp> [сценарий.cjs]');
  }
  const address = new URL(url);
  if (address.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(address.hostname)) {
    throw new Error('Для снимка откройте локальную копию RadHelper.');
  }
  const prepare = scenario && require(resolve(scenario));
  if (scenario && typeof prepare !== 'function') throw new Error('Сценарий должен экспортировать функцию async (page).');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, colorScheme: 'light' });
    const data = await captureNewsScreenshot(page, { url, selector, prepare });
    await writeFile(output, data);
    console.log(`${resolve(output)} (${data.length} Б)`);
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { captureNewsScreenshot };
