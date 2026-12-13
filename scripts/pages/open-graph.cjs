const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { dirname, join } = require('node:path');
const drawAspects = require('../../assets/js/aspects.js');
const { screenshotCards } = require('./card-browser.cjs');

const width = 1200;
const height = 630;
const escape = text => String(text).replace(/[&<>"]/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);

function describeCard(id, page) {
  const section = page.path.startsWith('radhelper-workflow/') ? 'workflow'
    : page.path.startsWith('lab/') ? 'lab' : 'rad';
  const siteName = { rad: 'RadHelper', lab: 'LabHelper', workflow: 'RadHelper Workflow' }[section];
  return {
    id, section, siteName,
    path: 'og/' + (page.path || 'index/').replace(/\/$/, '') + '.png',
    heading: page.heading,
    coverage: page.card?.content.coverage,
  };
}

function openGraphMarkup(card, page, canonical) {
  const fields = {
    title: page.title, description: page.description, image: canonical(card.path),
    'image:width': width, 'image:height': height, url: canonical(page.path),
    type: 'website', site_name: card.siteName, locale: 'ru_RU',
  };
  return Object.entries(fields).map(([key, value]) =>
    '<meta property="og:' + key + '" content="' + escape(value) + '">')
    .concat('<meta name="twitter:card" content="summary_large_image">').join('\n');
}

async function renderCards(output, cards) {
  const dataUrls = new Map();
  function asset(file, type) {
    if (!dataUrls.has(file)) {
      dataUrls.set(file, 'data:image/' + type + ';base64,' + readFileSync(join(output, file)).toString('base64'));
    }
    return dataUrls.get(file);
  }
  const brand = name => asset(name === 'cat'
    ? 'radhelper-workflow/illustrations/brand-cat.png'
    : 'assets/img/brand-' + name + '.png', 'png');
  const sketch = file => asset('radhelper-workflow/illustrations/' + file, 'webp');
  const layout = readFileSync(join(__dirname, 'open-graph.css'), 'utf8');
  const aspectsCss = readFileSync(join(output, 'assets/css/stroke.css'), 'utf8');

  function design(card) {
    const { id, section } = card;
    const logo = section === 'workflow'
      ? '<strong>Rad<span>Helper</span></strong><small>Workflow</small>'
      : '<div class="wordmark" style="--prefix:url(' + brand(section) +
        ');--helper:url(' + brand('helper') + ')"><i></i><i></i></div>';
    const mascot = brand(section === 'lab' ? 'cat' : 'slice');
    const coverage = card.coverage?.match(/(?:href|src|data-illustration)="\.\/illustrations\/([a-z0-9/-]+\/scan\.webp)"/)?.[1];
    const isAspects = id === 'protocol:ct-brain';
    const file = id === 'protocol:cta-bca' ? 'head-neck/scan.webp' : coverage;
    const art = isAspects ? drawAspects()
      : '<img class="' + (file ? 'scout' : 'mascot') + '" src="' + (file ? sketch(file) : mascot) + '">';
    const label = section === 'workflow' ? 'Технологическая карта'
      : section === 'lab' ? 'Инструменты и памятки по КТ'
      : 'Шаблоны и калькуляторы';
    const home = { rad: 'Помощник рентгенолога', lab: 'Помощник рентгенолаборанта' };
    const heading = (home[id] || card.heading).replace(/ — технологическая карта$/, '');
    const subtitle = isAspects ? 'Шаблон и калькулятор ASPECTS'
      : id === 'lab' ? 'Контраст, доза и памятки по КТ'
      : id.startsWith('protocol:') ? 'Шаблон описания и заключения'
      : id.startsWith('finding:') ? 'Интерактивный конструктор'
      : id.startsWith('guide:') ? '' : label;
    return '<!doctype html><html lang="ru"><meta charset="utf-8"><style>' +
      (isAspects ? aspectsCss : '') + layout + '</style><body class="' + section +
      (file ? ' with-scout' : '') + (isAspects ? ' with-aspects' : '') + '">' +
      '<div class="copy"><div class="brand">' + logo +
      '</div><div class="message"><h1>' + escape(heading) + '</h1>' +
      (subtitle ? '<p>' + escape(subtitle) + '</p>' : '') +
      '</div></div><div class="art">' + art + '</div></body></html>';
  }

  await screenshotCards(cards.values(), design, { width, height }, (card, image) => {
    const file = join(output, card.path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, image);
  });
}

module.exports = { describeCard, openGraphMarkup, renderCards };
