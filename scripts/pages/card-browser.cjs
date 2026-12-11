const { spawn } = require('node:child_process');
const { accessSync, constants, mkdtempSync } = require('node:fs');
const { rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { delimiter, join } = require('node:path');

function executable() {
  if (process.env.RADHELPER_CARD_BROWSER) return process.env.RADHELPER_CARD_BROWSER;
  // The local test environment already has Playwright; the Pages runner also has Chrome on PATH.
  try {
    const path = require('playwright').chromium.executablePath();
    accessSync(path, constants.X_OK);
    return path;
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND' && error.code !== 'ENOENT' && error.code !== 'EACCES') throw error;
  }
  for (const name of ['google-chrome', 'chromium', 'chromium-browser']) {
    for (const directory of (process.env.PATH || '').split(delimiter).filter(Boolean)) {
      const path = join(directory, name);
      try {
        accessSync(path, constants.X_OK);
        return path;
      } catch { /* Check the next location. */ }
    }
  }
  throw new Error('Для карточек Open Graph нужен Chromium или Chrome. Укажите RADHELPER_CARD_BROWSER.');
}

// The DevTools pipe keeps the build local and works without npm packages on the news-only runner.
function devTools(process) {
  const pending = new Map();
  let nextId = 0;
  let buffer = '';
  let failure;
  function rejectPending(error) {
    failure = error;
    for (const { reject } of pending.values()) reject(error);
  }
  process.once('error', rejectPending);
  process.once('exit', (code, signal) => rejectPending(new Error('Chromium завершился: ' + (signal || code))));
  process.stdio[3].on('error', rejectPending);
  process.stdio[4].setEncoding('utf8').on('data', chunk => {
    const messages = (buffer + chunk).split('\0');
    buffer = messages.pop();
    for (const raw of messages) {
      const message = JSON.parse(raw);
      const request = pending.get(message.id);
      if (!request) continue;
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    }
  });
  return async function send(method, params = {}, sessionId) {
    if (failure) throw failure;
    const id = ++nextId;
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        timer = setTimeout(() => reject(new Error('Chromium не ответил: ' + method)), 20_000);
        process.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
      });
    } finally {
      clearTimeout(timer);
      pending.delete(id);
    }
  };
}

async function screenshotCards(cards, design, { width, height }, save) {
  const browser = executable();
  const profile = mkdtempSync(join(tmpdir(), 'radhelper-graph-'));
  const child = spawn(browser, [
    '--headless', '--no-sandbox', '--no-first-run', '--disable-background-networking',
    '--remote-debugging-pipe', '--user-data-dir=' + profile,
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const closed = new Promise(resolve => child.once('close', resolve));
  const send = devTools(child);
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const page = (method, params) => send(method, params, sessionId);
    const { frameTree } = await page('Page.getFrameTree');
    await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });

    for (const card of cards) {
      await page('Page.setDocumentContent', { frameId: frameTree.frame.id, html: design(card) });
      const result = await page('Runtime.evaluate', { awaitPromise: true, expression: `(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(image => image.decode()));
        const heading = document.querySelector('h1');
        const message = heading.parentElement;
        const tooLarge = () => heading.scrollWidth > heading.clientWidth || message.offsetHeight > 365;
        for (let size = 69; tooLarge() && size > 36; size -= 3) {
          heading.style.fontSize = (size - 3) + 'px';
        }
        heading.style.overflowWrap = 'anywhere';
        if (message.offsetHeight > 365) {
          Object.assign(heading.style, { display: '-webkit-box', webkitBoxOrient: 'vertical',
            webkitLineClamp: '7', overflow: 'hidden' });
        }
      })()` });
      if (result.exceptionDetails) throw new Error('Ошибка рендера ' + card.path + ': ' + result.exceptionDetails.exception.description);
      const { data } = await page('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      save(card, Buffer.from(data, 'base64'));
    }
    await send('Browser.close');
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
    // Chromium subprocesses can still write to the profile after the browser exits.
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

module.exports = { screenshotCards };
