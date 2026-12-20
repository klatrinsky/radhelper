const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { JSDOM } = require('jsdom');
const { build } = require('../scripts/pages/build.cjs');

test('Pages публикует весь открытый каталог и сохраняет старые маршруты', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'radhelper-public-pages-'));
  try {
    const output = join(temp, 'site');
    await build(output);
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
    const expected = new Set(['', 'lab/', 'radhelper-workflow/', 'pages/tasks.html', ...Array.from(tools.values(), ([path]) => path),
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
    const positionPath = 'lab/tools/patient-positioning/';
    const labPage = new JSDOM(read('lab/index.html'));
    const positionLink = labPage.window.document.querySelector(`#labLinks a[href="${positionPath}"]`);
    assert.equal(positionLink.textContent, 'Трудности укладки');
    assert.equal(positionLink.closest('details').querySelector('summary').textContent, 'Памятки и контроль качества');
    labPage.window.close();

    const positionPage = new JSDOM(read(positionPath + 'index.html'));
    const situation = positionPage.window.document.querySelector('#patient-positioning .study-hints');
    assert.equal(situation.open, false);
    assert.equal(situation.querySelector('summary + p').textContent,
      'Положение рук и текст к схеме согласуем для конкретного исследования.');
    const illustration = situation.querySelector('summary + p + figure.guide-illustration > a');
    const schemePath = 'assets/img/patient-positioning/ct-positioning-two-views';
    assert.equal(illustration.getAttribute('href'), schemePath + '.svg');
    assert.equal(illustration.getAttribute('data-image-dark'), schemePath + '-dark.svg');
    const scheme = illustration.querySelector('img');
    assert.equal(scheme.getAttribute('src'), schemePath + '.svg');
    assert.equal(scheme.alt, 'Укладка для КТ при невозможности поднять руки над головой. Вид сбоку и сравнение положения рук на аксиальной схеме');
    for (const asset of [schemePath + '.svg', schemePath + '-dark.svg']) {
      assert.ok(worker.includes(JSON.stringify(asset)), asset);
    }
    positionPage.window.close();

    const metadata = { title: new Set(), description: new Set(), heading: new Set() };
    const shareImages = new Set();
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
      const fields = {
        'og:title': values.title, 'og:description': values.description, 'og:url': url,
        'og:image:width': '1200', 'og:image:height': '630',
        'og:type': 'website', 'og:locale': 'ru_RU',
        'og:site_name': path.startsWith('lab/') ? 'LabHelper'
          : path.startsWith('radhelper-workflow/') ? 'RadHelper Workflow' : 'RadHelper'
      };
      for (const [key, value] of Object.entries(fields)) {
        const tags = document.head.querySelectorAll('meta[property="' + key + '"]');
        assert.equal(tags.length, 1, key + ': ' + url);
        assert.equal(tags[0].content, value, key + ': ' + url);
      }
      const images = document.head.querySelectorAll('meta[property="og:image"]');
      const twitter = document.head.querySelectorAll('meta[name="twitter:card"]');
      assert.equal(twitter.length, 1, url);
      assert.equal(twitter[0].content, 'summary_large_image', url);
      assert.equal(images.length, 1, url);
      const image = new URL(images[0].content);
      assert.equal(image.origin, origin);
      assert.match(image.pathname, /^\/og\/.+\.png$/);
      assert.ok(!shareImages.has(image.href), image.href);
      shareImages.add(image.href);
      const imagePath = image.pathname.slice(1);
      const bytes = readFileSync(join(output, imagePath));
      assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', imagePath);
      assert.equal(bytes.readUInt32BE(16), 1200, imagePath);
      assert.equal(bytes.readUInt32BE(20), 630, imagePath);
      assert.ok(!worker.includes(JSON.stringify(imagePath)), imagePath);
      assert.ok(!document.querySelector('[src^="/og/"], [href^="/og/"]'), url);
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
      if (user !== 'врач') assert.ok(catalogLinks.get('lab/').has(origin + '/' + path + (user === 'оба' ? '?lab' : '')), path);
    }
    for (const path of cards) assert.ok(catalogLinks.get('radhelper-workflow/').has(origin + '/' + path), path);
    for (const home of ['', 'lab/']) assert.ok(catalogLinks.get(home).has(origin + '/pages/tasks.html'));
    assert.match(read('pages/tasks.html'), /<div id="project-tasks" class="task-list">/);
    assert.match(read('pages/tasks.html'), /src="[^"]*project-tasks\.js"/);
    assert.doesNotMatch(read('pages/tasks.html'), /src="[^"]*publication\.js"/);
    assert.match(read('pages/tasks.html'), /src="\.\.\/assets\/js\/feedback\.js" data-feedback-form-only/);
    assert.ok(existsSync(join(output, 'assets/js/project-tasks.js')));
    assert.ok(existsSync(join(output, 'assets/js/feedback.js')));
    for (const id of ['disc-location', 'leg-arteries', 'lung-segments']) {
      assert.match(read('pages/' + id + '.html'), /<meta name="robots" content="noindex">/);
      assert.doesNotMatch(read('pages/' + id + '.html'), /<meta property="og:/);
    }
    assert.ok(!existsSync(join(output, 'radhelper-workflow/prototypes')));
    assert.ok(!existsSync(join(output, 'radhelper-workflow/drafts')));
    assert.ok(!existsSync(join(output, 'radhelper-workflow/cards/ct-perfusion')));
    assert.doesNotMatch(read('assets/js/workflow-registry.js'), /card:ct-perfusion/);
    assert.doesNotMatch(read('content/news_lab.md'), /radhelper-workflow\/\?study=ct-perfusion/);
    assert.doesNotMatch(worker, /radhelper-workflow\/(?:drafts\/|[^"]*ct-perfusion)/);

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
    for (const key of ['study', 'protocol']) {
      assert.equal(redirected('workflow', 'radhelper-workflow/?' + key + '=ct-perfusion'), undefined);
    }
    for (const path of ['?protocol=missing', '#unknown', '?lab&updates#release']) {
      assert.equal(redirected('rad', path), undefined);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
