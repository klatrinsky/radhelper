const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { JSDOM } = require('jsdom');
const { assemble, writeWorker } = require('../scripts/pages/build.cjs');

test('Pages публикует весь открытый каталог и сохраняет старые маршруты', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'radhelper-public-pages-'));
  try {
    const output = join(temp, 'site');
    assemble(output);
    writeWorker(output);
    const read = path => readFileSync(join(output, path), 'utf8');
    const order = dir => read(dir + '/order.txt').split(/\r?\n/).map(line => line.trim())
      .filter(line => line && !line.startsWith('#')).map(file => file.slice(0, -3));
    const separate = new Set(['ct-chest-ldct', 'ct-abdomen-obstruction']);
    const groups = new Map();
    const tools = new Map();
    const studyDirectory = 'content/templates';
    for (const id of order(studyDirectory)) {
      const markdown = read(studyDirectory + '/' + id + '.md');
      const heading = markdown.match(/^Исследование:\s*(.+)$/m)[1].trim();
      const page = markdown.match(/^Страница:\s*([^\s]+)$/m)?.[1];
      if (!groups.has(heading) && !separate.has(id)) groups.set(heading, id);
      const primary = separate.has(id) ? id : groups.get(heading);
      tools.set(id, page ? ['pages/' + page, ''] :
        ['protocols/' + primary + '/', id === primary ? '' : '?protocol=' + id]);
    }
    for (const id of order('content/findings')) tools.set(id, ['findings/' + id + '/', '']);

    const guides = order('content/guides').map(id => {
      const user = read('content/guides/' + id + '.md').match(/^Для:\s*(.+)$/m)?.[1].trim() || 'врач';
      return { id, user, path: (user === 'лаборант' ? 'lab/tools/' : 'guides/') + id + '/' };
    });
    const { catalog } = await import('../radhelper-workflow/js/catalog.mjs');
    const cards = catalog.map(({ id }) => 'radhelper-workflow/cards/' + id + '/');
    const expected = new Set(['', 'lab/', 'radhelper-workflow/', ...Array.from(tools.values(), ([path]) => path),
      ...guides.map(guide => guide.path), ...cards]);

    const origin = 'https://' + read('CNAME').trim();
    const xml = new JSDOM(read('sitemap.xml'), { contentType: 'text/xml' });
    const urls = Array.from(xml.window.document.querySelectorAll('url > loc'), item => item.textContent);
    assert.deepEqual(new Set(urls), new Set([...expected].map(path => origin + '/' + path)));
    assert.equal(urls.length, expected.size);
    assert.equal(xml.window.document.documentElement.namespaceURI, 'http://www.sitemaps.org/schemas/sitemap/0.9');
    assert.equal(read('robots.txt'), 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml\n');
    xml.window.close();

    const worker = read('sw.js');
    const metadata = { title: new Set(), description: new Set(), heading: new Set() };
    const catalogLinks = new Map();
    for (const url of urls) {
      const path = new URL(url).pathname.slice(1);
      const file = path.endsWith('.html') ? path : path + 'index.html';
      const { window } = new JSDOM(read(file), { url });
      const { document } = window;
      const canonical = document.querySelectorAll('link[rel=canonical]');
      const h1 = document.querySelectorAll('h1');
      assert.equal(canonical.length, 1, url);
      assert.equal(canonical[0].href, url);
      assert.equal(h1.length, 1, url);
      const values = { title: document.title, heading: h1[0].textContent.trim(),
        description: document.querySelector('[name=description]').content };
      for (const [key, value] of Object.entries(values)) {
        assert.ok(value && !metadata[key].has(value), key + ': ' + url);
        metadata[key].add(value);
      }
      assert.ok(!document.querySelector('[name=robots][content*=noindex]'), url);
      assert.ok(worker.includes(JSON.stringify(file)), url);
      if (['', 'lab/', 'radhelper-workflow/'].includes(path)) {
        catalogLinks.set(path, new Set(Array.from(document.querySelectorAll('a[href]'), link => link.href)));
      } else {
        const main = document.querySelector('main');
        assert.ok(main.textContent.replace(/\s+/g, ' ').trim().length > values.heading.length + 20, url);
      }
      for (const item of document.querySelectorAll('img[src], image[href], script[src], link[rel=stylesheet], link[rel=manifest]')) {
        const asset = new URL(item.getAttribute('src') || item.getAttribute('href'), document.baseURI);
        if (asset.origin !== origin || !asset.pathname) continue;
        assert.ok(existsSync(join(output, decodeURIComponent(asset.pathname).slice(1))), url + ' → ' + asset.href);
      }
      window.close();
    }

    for (const [path] of tools.values()) assert.ok(catalogLinks.get('').has(origin + '/' + path), path);
    for (const { path, user } of guides) {
      if (user !== 'лаборант') assert.ok(catalogLinks.get('').has(origin + '/' + path), path);
      if (user !== 'врач') assert.ok(catalogLinks.get('lab/').has(origin + '/' + path), path);
    }
    for (const path of cards) assert.ok(catalogLinks.get('radhelper-workflow/').has(origin + '/' + path), path);
    for (const id of ['disc-location', 'leg-arteries', 'lung-segments']) {
      assert.match(read('pages/' + id + '.html'), /<meta name="robots" content="noindex">/);
    }
    assert.ok(!existsSync(join(output, 'radhelper-workflow/prototypes')));

    const root = 'https://preview.example/repo/';
    const registry = { window: {} };
    runInNewContext(read('assets/js/public-registry.js'), registry);
    const routes = read('assets/js/public-routes.js');
    function redirected(entry, path) {
      const location = new URL(path, root);
      let destination;
      location.replace = url => { destination = url.href; };
      const document = { currentScript: { src: root + 'assets/js/public-routes.js', dataset: { entry } },
        querySelector: () => null };
      runInNewContext(routes, { window: registry.window, document, location, URL, URLSearchParams });
      return destination;
    }
    for (const [id, [path, query]] of tools) {
      for (const home of ['', 'index.html']) {
        assert.equal(redirected('rad', home + '?protocol=' + id + '#anchor'), root + path + query + '#anchor');
      }
    }
    for (const { id, user, path } of guides) {
      if (user !== 'лаборант') assert.equal(redirected('rad', '#' + id), root + path + '#' + id);
      if (user !== 'врач') {
        const target = root + path + (user === 'оба' ? '?lab=' : '') + '#' + id;
        assert.equal(redirected('rad', '?lab#' + id), target);
        assert.equal(redirected('lab', 'lab/#' + id), target);
      }
    }
    for (const { id } of catalog) {
      for (const key of ['study', 'protocol']) {
        assert.equal(redirected('workflow', 'radhelper-workflow/?' + key + '=' + id + '#before'),
          root + 'radhelper-workflow/cards/' + id + '/#before');
      }
    }
    for (const path of ['?protocol=missing', '#unknown', '?lab&updates#release']) {
      assert.equal(redirected('rad', path), undefined);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
