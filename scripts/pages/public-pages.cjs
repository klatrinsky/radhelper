const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { dirname, join, relative } = require('node:path');
const { runInNewContext } = require('node:vm');
const components = require('../../assets/js/components.js');
const labToolNav = require('../../radhelper-workflow/js/lab-tool-nav.js');
const footerLinks = require('../../radhelper-workflow/js/footer-links.js');
const projectTasks = require('../../assets/js/project-tasks.js');
const { catalog } = require('../../radhelper-workflow/js/catalog.mjs');
const { studyMarkup } = require('../../radhelper-workflow/js/study-markup.mjs');
const { validateStudy } = require('../../radhelper-workflow/js/validate-study.mjs');
const { widgets } = require('../../radhelper-workflow/js/widgets/index.mjs');
const venousAccessScripts = [
  'radhelper-workflow/js/calculators/contrast-core.js',
  'radhelper-workflow/js/widgets/venous-access.js'
];
const { describeCard, openGraphMarkup } = require('./open-graph.cjs');

const escape = text => String(text).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const scriptJson = data => JSON.stringify(data).replace(/</g, '\\u003c');

// These variants retain their tabs but have a distinct clinical purpose.
const separateProtocols = {
  'ct-chest-ldct': 'Низкодозная КТ для скрининга рака лёгкого',
  'ct-abdomen-obstruction': 'КТ при кишечной непроходимости'
};
const demos = ['disc-location', 'leg-arteries', 'lung-segments'];

function replace(html, marker, value) {
  if (!html.includes(marker)) throw new Error('В HTML отсутствует ' + marker);
  return html.replace(marker, () => value);
}

function writePublicPages(output) {
  const read = path => readFileSync(join(output, path), 'utf8');
  function write(path, value) {
    if (path.endsWith('.html') && value.includes(footerLinks.marker)) {
      const script = /<script defer src="([^"]*)js\/footer-links\.js"><\/script>\n/;
      const [, workflowPath] = value.match(script);
      value = replace(value, footerLinks.marker, footerLinks.render(workflowPath)).replace(script, '');
    }
    const file = join(output, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, value);
  }

  const browser = {};
  browser.window = browser;
  for (const script of ['assets/js/loader.js', 'assets/js/markdown.js', 'assets/js/findings.js', 'assets/js/publication.js',
    ...venousAccessScripts, 'assets/js/widgets.js', 'assets/js/renal-mass.js', 'assets/js/feedback.js']) {
    runInNewContext(read(script), browser, { filename: script });
  }
  const { orderFiles, readTemplate, readTool } = browser.RH_LOADER;
  const { parse } = browser.RH_MARKDOWN;
  function entries(dir, parseEntry) {
    return orderFiles(read(dir + '/order.txt')).map(file => {
      if (!/^[a-z0-9_-]+\.md$/.test(file)) throw new Error('Некорректная запись каталога: ' + dir + '/' + file);
      const data = parseEntry(file, read(dir + '/' + file));
      if (!data) throw new Error('Не удалось прочитать запись каталога: ' + dir + '/' + file);
      return { id: file.slice(0, -3), ...data };
    });
  }

  const templates = entries('content/templates', readTemplate);
  const findings = entries('content/findings', readTool);
  const guides = entries('content/guides', (_, text) => parse(text));
  const updates = JSON.parse(read('updates.json'));
  const groups = new Map();
  for (const item of templates) {
    if (!groups.has(item.study)) groups.set(item.study, []);
    groups.get(item.study).push(item);
  }

  const pages = {
    rad: { path: '', heading: 'RadHelper', title: 'Помощник рентгенолога — RadHelper',
      description: 'Шаблоны описаний и заключений, классификации и калькуляторы для рентгенологов.' },
    lab: { path: 'lab/', heading: 'LabHelper', title: 'Помощник рентгенолаборанта — LabHelper',
      description: 'Расчёт объёма контраста и дозы, технологические карты КТ и памятки для рентгенолаборантов.' },
    workflow: { path: 'radhelper-workflow/', heading: 'Технологические карты', title: 'Технологические карты КТ — RadHelper Workflow',
      description: 'Каталог экспериментальных технологических карт КТ с этапами исследования, схемами и калькуляторами.' },
    'html:tasks': { path: 'pages/tasks.html', heading: 'Задачи и предложения', title: 'Задачи и предложения — RadHelper',
      description: 'Задачи по итогам обратной связи о RadHelper и их текущий статус.' },
  };
  const protocols = Object.create(null);
  function addTools(items, group = items) {
    const first = items[0];
    const separateTitle = Object.hasOwn(separateProtocols, first.id) ? separateProtocols[first.id] : null;
    const heading = separateTitle || first.study;
    const kind = { page: 'html', tool: 'finding', template: 'protocol' }[first.kind];
    const key = kind + ':' + first.id;
    const path = first.page || (kind === 'finding' ? 'findings/' : 'protocols/') + first.id + '/';
    const intro = first.tool?.intro;
    const description = kind === 'html' ? first.text
      : intro || `${heading}. Интерактивный шаблон описания и заключения${items.length > 1 ? ' с выбором варианта исследования' : ''}.`;
    pages[key] = { path, heading, title: heading + (kind === 'protocol' ? ' — шаблон описания и заключения' : '') + ' · RadHelper',
      description, item: first, group, hints: [...new Set(items.flatMap(item => item.hints))] };
    for (const item of items) protocols[item.id] = key;
  }
  for (const group of groups.values()) {
    const isSeparate = item => item.kind === 'page' || Object.hasOwn(separateProtocols, item.id);
    const templates = group.filter(item => item.kind !== 'page');
    const main = group.filter(item => !isSeparate(item));
    if (main.length) addTools(main, templates);
    for (const item of group.filter(isSeparate)) addTools([item], templates);
  }
  for (const item of findings) addTools([item]);

  const labBrand = 'LabHelper';
  for (const guide of guides) {
    if (!guide.title) throw new Error('Нет названия памятки: ' + guide.id);
    const lab = guide.who === 'лаборант';
    const heading = guide.title === 'Расчет СКФ' ? 'Расчёт СКФ' : guide.title;
    pages['guide:' + guide.id] = { path: (lab ? 'lab/tools/' : 'guides/') + guide.id + '/',
      heading, title: heading + ' — ' + (lab ? labBrand : 'RadHelper'),
      description: guide.sub || `${heading}. Справочный материал ${lab ? 'для рентгенолаборантов' : 'для рентгенологов'}.`,
      audience: guide.who, guide };
  }

  for (const record of catalog) {
    const card = require('../../radhelper-workflow/studies/' + record.id + '.mjs').default;
    validateStudy(card, record.id, widgets);
    const duplicateHeading = Object.values(pages).some(page => page.heading === card.title);
    pages['card:' + record.id] = {
      path: 'radhelper-workflow/cards/' + record.id + '/', heading: card.title + (duplicateHeading ? ' — технологическая карта' : ''),
      title: card.title + ' · RadHelper Workflow',
      description: `${card.title}. Экспериментальная технологическая карта КТ с этапами исследования, контролем качества и источниками.`,
      card
    };
  }

  for (const field of ['path', 'heading', 'title', 'description']) {
    const used = new Set();
    for (const page of Object.values(pages)) {
      if (used.has(page[field])) throw new Error('Повторяется ' + field + ': ' + page[field]);
      used.add(page[field]);
    }
  }

  const origin = new URL('https://' + read('CNAME').trim() + '/').href;
  const canonical = path => new URL(path, origin).href;
  const openGraph = new Map(Object.entries(pages).map(([id, page]) => [id, describeCard(id, page)]));
  const registry = Object.fromEntries(Object.entries(pages).map(([key, { path, heading, title, description, audience }]) =>
    [key, { path, heading, title, description, audience }]));
  write('assets/js/public-registry.js', 'window.RH_PUBLIC_REGISTRY = ' + JSON.stringify({ origin, pages: registry, protocols }) + ';\n');
  const widgetType = html => /class="widget" data-widget="([^"]+)"/.exec(html)?.[1];
  const textFromHtml = html => html.replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const guideData = guides.map(({ html, ...guide }) => ({
    ...guide, ...(guide.sos ? { html } : {}), widget: widgetType(html),
    searchText: textFromHtml(html + (widgetType(html) ? widgetMarkup(widgetType(html)) : ''))
  }));
  write('assets/js/guide-index.js', 'window.RH_GUIDE_INDEX = ' +
    JSON.stringify(guideData.map(({ searchText, ...guide }) => guide)) + ';\n');
  const templateData = [...templates, ...findings].map(({ text, tool, ...item }) => item);
  write('assets/js/template-index.js', 'window.RH_TEMPLATE_INDEX = ' +
    JSON.stringify(templateData.map(({ searchText, ...item }) => item)) + ';\n');
  const index = entries => Object.fromEntries(entries.map(({ id, searchText }) => [id, searchText]));
  write('assets/js/search-index.json', JSON.stringify({ guides: index(guideData), templates: index(templateData) }) + '\n');

  const workflowRegistry = Object.fromEntries(Object.entries(registry).filter(([id]) => id === 'workflow' || id.startsWith('card:')));
  write('assets/js/workflow-registry.js', 'window.RH_PUBLIC_REGISTRY = ' +
    JSON.stringify({ origin, pages: workflowRegistry, protocols: {} }) + ';\n');
  const radSource = read('index.html');
  const cardPrefix = pages.workflow.path;
  const workflow = read(cardPrefix + 'index.html').replaceAll('../?lab', '../lab/')
    .replace('Для отображения технологических карт и работы калькуляторов включите JavaScript в браузере.',
      'Для работы калькуляторов и интерактивных схем включите JavaScript в браузере.');
  const link = (href, text) => `<a href="${escape(href)}">${escape(text)}</a>`;
  const list = links => '<ul>' + links.map(value => '<li>' + value + '</li>').join('') + '</ul>';
  const category = (title, links) => '<details class="search-group"><summary><strong>' + escape(title) + '</strong></summary>' + list(links) + '</details>';
  const listMarker = '<div id="list"><p class="empty">Загрузка…</p></div>';

  function decorate(html, id, { base = '', prefix = './', runtime = true } = {}) {
    const page = pages[id];
    html = html.replace(/<title>[^<]*<\/title>/, '<title>' + escape(page.title) + '</title>')
      .replace(/<meta name="description"[^>]*>\s*/, '')
      .replace(/<link rel="canonical"[^>]*>\s*/, '');
    if (base) html = replace(html, '<head>', '<head>\n<base href="' + base + '">');
    const scripts = runtime ? `
<script defer src="${prefix}assets/js/${prefix === '../' ? 'workflow-registry' : 'public-registry'}.js"></script>
<script defer src="${prefix}assets/js/public-routes.js" data-entry="${escape(id)}"></script>` : '';
    const offline = `<link rel="manifest" href="${prefix}manifest.webmanifest">
<script defer src="${prefix}assets/js/offline.js"></script>`;
    if (scripts) html = replace(html, '</title>', '</title>' + scripts);
    return replace(html, '</head>', `<meta name="description" content="${escape(page.description)}">
<link rel="canonical" href="${canonical(page.path)}">
${openGraphMarkup(openGraph.get(id), page, canonical)}
${offline}
</head>`);
  }

  function widgetMarkup(id) {
    const widget = { dataset: {} };
    browser.RH_WIDGETS[id](widget, { markupOnly: true, bosniakHref: pages['guide:bosniak'].path });
    return '<fieldset class="widget static-widget" disabled>' + widget.innerHTML + '</fieldset>';
  }

  function readableGuide(guide, showWidgets = true) {
    return guide.html.replaceAll('data-hint-src=', 'src=').replace(
      /<div class="widget" data-widget="([a-z0-9-]+)"><\/div>/g,
      (_, id) => showWidgets ? widgetMarkup(id) : '');
  }

  function staticHints(hints) {
    return hints.map(id => {
      const key = 'guide:' + id;
      if (pages[key]) return '<p>' + link(pages[key].path, pages[key].heading) + '</p>';
      if (id.endsWith('-draft')) return '';
      const file = 'content/guides/' + id + '.md';
      if (!existsSync(join(output, file))) return '';
      const hint = parse(read(file));
      return '<details class="sec"><summary>' + escape(hint.title || id) + '</summary>' +
        (hint.sub ? '<p>' + browser.RH_MARKDOWN.inline(hint.sub) + '</p>' : '') + readableGuide(hint, false) + '</details>';
    }).join('');
  }

  function staticStudy(page) {
    const { item } = page;
    const hints = staticHints(page.hints);
    let body;
    if (item.tool) {
      const tool = item.tool;
      const references = tool.ddx.filter(item => item.url).map(item => link(item.url, item.name));
      body = '<p>' + browser.RH_MARKDOWN.inline(tool.intro) + '</p>' +
        list(tool.params.map(param => escape(param.label))) +
        (tool.src ? '<p class="src">' + browser.RH_MARKDOWN.inline(tool.src) + '</p>' : '') +
        (references.length ? '<details><summary>Дифференциальный ряд</summary>' + list(references) + '</details>' : '');
    } else {
      const variants = page.group.map(variant => {
        const key = protocols[variant.id];
        const target = pages[key].path + (key === 'protocol:' + variant.id ? '' : '?protocol=' + encodeURIComponent(variant.id));
        return link(target, variant.variant);
      });
      const excerpt = item.text.split('\n').filter(line => line.trim() && !/[\[\]{}]/.test(line) &&
        !/^[>?#]|^<</.test(line)).map(line => '<p>' + escape(line) + '</p>').join('');
      body = (variants.length > 1 ? '<p>' + variants.join(' · ') + '</p>' : '') +
        (item.alert ? '<p class="alert">' + escape(item.alert) + '</p>' : '') +
        (excerpt ? '<div class="sheet"><div class="sheet-bar">Фрагмент шаблона</div><div class="tpl">' + excerpt + '</div></div>'
          : '<p>' + escape(page.description) + '</p>');
    }
    return `<section class="study" id="study" data-preview><h1>${escape(page.heading)}</h1>${body}
${hints ? '<div class="study-hints">' + hints + '</div>' : ''}</section>`;
  }

  function radPage(id, page) {
    const selected = page.item || page.guide;
    const lab = id === 'lab' || page.audience === 'лаборант';
    const state = lab ? (selected ? 'lab' : 'home lab') : (page.item ? 'protocol-view' : selected ? '' : 'home');
    let html = replace(radSource, '<body>', '<body class="' + state + '">')
      .replaceAll('href="./?lab"', 'href="./lab/"')
      .replace('<h1 id="workspaceTitle">Выберите рабочее пространство</h1>', '<h2 id="workspaceTitle">Выберите рабочее пространство</h2>')
      .replace('<h1>История обновлений</h1>', '<h2 class="news-archive-title">История обновлений</h2>');
    if (id !== 'rad') {
      html = html.replace('<script src="assets/js/workspace-entry.js"></script>\n', '')
        .replace(/<main class="home-wrap workspace-picker"[\s\S]*?<\/main>\n\n/, '');
    }
    if (selected) {
      html = html.replace(/<h1 class="home-headline">(.*?)<\/h1>/, '<h2 class="home-headline">$1</h2>');
    } else {
      const other = lab ? 'rad' : 'lab';
      const unused = new RegExp('<span class="' + other + '-copy">[^<]*</span>');
      html = html.replace(/<h1 class="home-headline">.*?<\/h1>/, heading => heading.replace(unused, ''));
    }
    for (const id of ['ct-chest', 'ct-brain-stroke', 'cta-pulmonary-pe', 'xr-chest']) {
      const key = protocols[id];
      if (key) {
        const path = pages[key].path + (key === 'protocol:' + id ? '' : '?protocol=' + id);
        html = html.replace('href="./?protocol=' + id + '"', 'href="' + path + '"');
      }
    }
    html = withLabToolNav(html, '', page.guide?.id);
    if (lab) {
      html = replace(html, 'class="home-history" href="./?updates"', 'class="home-history" href="./?lab&amp;updates"');
      html = replace(html, 'placeholder="КТ, рентген"', 'placeholder="Контраст, СКФ"');
      html = replace(html, 'Справочный материал для врачей и ординаторов, не клиническая рекомендация.',
        'Справочный материал для рентгенолаборантов, не клиническая рекомендация. Решения о введении контраста принимает врач.');
    }
    const secondaryLogo = lab ? 'brand-slice.png' : 'brand-cat.png';
    html = html.replace(/src="((?:assets\/img\/|radhelper-workflow\/illustrations\/)(brand-cat|brand-slice)\.png)"/g, (_, src, name) => {
      const [, width, height] = name === 'brand-cat' ? [name, 328, 370] : [name, 164, 185];
      return `src="${src}" width="${width}" height="${height}"${src.endsWith(secondaryLogo) ? ' loading="lazy"' : ''}`;
    });
    if (page.item) {
      html = replace(html, '<section class="study" id="study" hidden></section>', staticStudy(page));
    } else if (page.guide) {
      const guide = page.guide;
      html = replace(html, listMarker, `<div id="list"><details class="sec${guide.sos ? ' sos' : ''}" id="${guide.id}" open>
<summary><h1 class="t">${escape(page.heading)}</h1><span class="s">${browser.RH_MARKDOWN.inline(guide.sub)}</span></summary>
<div class="body">${readableGuide(guide)}</div></details></div>`);
    } else if (lab) {
      const labGuides = guides.filter(guide => guide.who !== 'врач');
      const guideLinks = list => list.map(guide => {
        const entry = pages['guide:' + guide.id];
        return link(entry.path + (guide.who === 'оба' ? '?lab' : ''),
          guide.id === 'sos-anaphylaxis' ? 'Анафилаксия' : entry.heading);
      });
      html = replace(html, 'aria-label="Экстренные ситуации" hidden></nav>',
        'aria-label="Экстренные ситуации">' + guideLinks(labGuides.filter(guide => guide.sos)).join('') + '</nav>');
      const calculators = new Set(['contrast-volume', 'egfr', 'dose-dlp']);
      const regularGuides = labGuides.filter(guide => !guide.sos);
      html = replace(html, 'id="labLinks" hidden></div>',
        'id="labLinks">' +
        category('Технологические карты КТ', [link(cardPrefix, 'Все технологические карты'),
          ...catalog.map(card => link(pages['card:' + card.id].path, card.title))]) +
        category('Калькуляторы', guideLinks(regularGuides.filter(guide => calculators.has(guide.id)))) +
        category('Памятки и контроль качества', guideLinks(regularGuides.filter(guide => !calculators.has(guide.id)))) + '</div>');
    } else {
      const links = Object.values(pages).filter(entry => entry.item || entry.audience && entry.audience !== 'лаборант');
      html = replace(html, 'id="catalog" open hidden>', 'id="catalog" open>');
      html = replace(html, '<div class="search-groups home-categories"></div>',
        '<div class="search-groups home-categories">' + category('Каталог RadHelper', links.map(entry => link(entry.path, entry.heading))) + '</div>');
    }
    html = html.replace(listMarker, '<div id="list"></div>');
    if (browser.RH_FEEDBACK_HELP) html = replace(html, '<p class="empty" id="none"',
      '<p class="feedback-help">' + escape(browser.RH_FEEDBACK_HELP) + '</p>\n  <p class="empty" id="none"');
    const base = page.path ? relative(dirname(page.path + 'index.html'), '.') + '/' : '';
    const featureFiles = new Set(components.template(page.item?.text || ''));
    if (page.item?.kind === 'tool') featureFiles.add('js/findings.js');
    const widget = page.guide && widgetType(page.guide.html);
    const optional = new Set([...components.optional, 'js/findings.js', 'js/widgets.js', 'js/renal-mass.js']);
    const ordered = [];
    html = html.replace(/<script src="([^"]+)"><\/script>\n/g, (tag, src) => {
      if (src === 'radhelper-workflow/js/theme.js' || src === 'assets/js/workspace-entry.js') return tag;
      const file = src.replace(/^assets\//, '');
      if (optional.has(file) || venousAccessScripts.includes(src) || (selected && file === 'js/news.js')) return '';
      ordered.push(src);
      return '';
    });
    for (const file of components.optional.filter(file => file.endsWith('.css') && !featureFiles.has(file))) {
      html = html.replace('<link rel="stylesheet" href="assets/' + file + '">\n', '');
    }
    ordered.push(...[...featureFiles].filter(file => file.endsWith('.js')).map(file => 'assets/' + file));
    if (widget) {
      const files = widget === 'contrast-volume' ? venousAccessScripts : [];
      ordered.push(...files, widget === 'renal-mass' ? 'assets/js/renal-mass.js' : 'assets/js/widgets.js');
    }
    const indexes = page.item ? [] : ['assets/js/guide-index.js', ...(!lab ? ['assets/js/template-index.js'] : [])];
    const boot = [...indexes, 'assets/js/components.js', ...ordered, 'assets/js/start.js'];
    const scripts = boot.map(src => '<script defer src="' + src + '"></script>').join('\n');
    const primary = page.item ? scriptJson({
      item: page.item,
      group: page.group.map(({ text, tool, searchText, ...item }) => item)
    }) : '';
    const data = primary ? '<script id="initial-tool" type="application/json">' + primary + '</script>\n' : '';
    const updateKeys = page.item?.kind === 'template' ? page.group.map(item => 'protocol:' + item.id) : [];
    const initialUpdates = Object.fromEntries(updateKeys.filter(key => Object.hasOwn(updates, key))
      .map(key => [key, updates[key]]));
    const updateData = Object.keys(initialUpdates).length
      ? '<script id="initial-updates" type="application/json">' + scriptJson(initialUpdates) + '</script>\n' : '';
    html = html.replace(/<script>\s*if \(document.getElementById\("newsArchive"\).hidden\) \{[\s\S]*?<\/script>/, '');
    html = replace(html, '</head>', data + updateData + scripts + '\n</head>');
    return decorate(html, id, { base });
  }

  function withLabToolNav(html, prefix, active) {
    const links = labToolNav.renderLinks(id => prefix +
      pages[id === 'workflow' ? id : 'guide:' + id].path, active, active !== 'workflow');
    return replace(html, labToolNav.marker, labToolNav.marker.replace('</nav>', links + '</nav>'))
      .replace(/<script defer src="[^"]*js\/lab-tool-nav\.js"(?: data-workflow)?><\/script>\n/, '');
  }

  function workflowPage(id, page) {
    const listing = list(catalog.map(record => {
      const entry = pages['card:' + record.id];
      return link(entry.path.slice(cardPrefix.length), record.title);
    })).replace('<ul>', '<ul class="catalog" id="catalog">');
    const html = withLabToolNav(replace(workflow, '<ul class="catalog" id="catalog"></ul>', listing), '../', 'workflow');
    if (!page.card) {
      const home = replace(html, '<div id="catalog-page" hidden>', '<div id="catalog-page">');
      return decorate(replace(home, '<h1 id="study-title"></h1>', '<h2 id="study-title"></h2>'), id, { prefix: '../' });
    }
    const cardPath = page.path.slice(cardPrefix.length);
    const markup = studyMarkup(page.card, cardPath);
    let tool = replace(html, '<div id="study" hidden>', '<div id="study">');
    tool = replace(tool, '<h1 data-update-item="tool:radhelper-workflow">Технологические карты</h1>',
      '<h2 data-update-item="tool:radhelper-workflow">Технологические карты</h2>');
    tool = replace(tool, '<h1 id="study-title"></h1>', '<h1 id="study-title">' + escape(page.heading) + '</h1>' + markup.subtitle);
    tool = replace(tool, '<ul id="navigation"></ul>', '<ul id="navigation">' + markup.navigation + '</ul>');
    tool = replace(tool, '<div id="steps"></div>', '<div id="steps">' + markup.steps.replace(
      /(<section id="(?:during|after)"[\s\S]*$)/, tail => tail.replaceAll('<img ', '<img loading="lazy" decoding="async" ')
    ) + '</div>' + markup.sources);
    tool = tool.replace('href="#workflow"', 'href="' + cardPath + '#workflow"');
    return decorate(tool, id, { prefix: '../', base: '../../' });
  }

  for (const [id, page] of Object.entries(pages)) {
    if (id === 'html:tasks') {
      const html = replace(read(page.path), projectTasks.marker,
        projectTasks.render(read('content/tasks.md'), browser.RH_PUBLICATION.startOf))
        .replace('<script defer src="../assets/js/publication.js"></script>\n', '');
      write(page.path, decorate(html, id, { runtime: false, prefix: '../' }));
    } else if (id.startsWith('html:')) write(page.path, decorate(read(page.path), id, { runtime: false, prefix: '../' }));
    else write(page.path + 'index.html', id === 'workflow' || page.card ? workflowPage(id, page) : radPage(id, page));
  }
  for (const id of demos) {
    const file = 'pages/' + id + '.html';
    write(file, replace(read(file), '</head>', '<meta name="robots" content="noindex">\n</head>'));
  }
  for (const file of ['pages/hand-oa.html', 'pages/terms.html', 'pages/about.html']) write(file, read(file));

  write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    Object.values(pages).map(page => '  <url><loc>' + escape(canonical(page.path)) + '</loc></url>').join('\n') + '\n</urlset>\n');
  write('robots.txt', 'User-agent: *\nAllow: /\nSitemap: ' + canonical('sitemap.xml') + '\n');
  return openGraph;
}

module.exports = { writePublicPages };
