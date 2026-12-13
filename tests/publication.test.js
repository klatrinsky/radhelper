const test = require('node:test');
const assert = require('node:assert/strict');
const { runInNewContext } = require('node:vm');
const { read } = require('./env');

const window = {};
runInNewContext(read('assets/js/publication.js'), { window });
const { startOf, isActive } = window.RH_PUBLICATION;

test('публикация начинается в полночь по Москве и заканчивается перед пятнадцатым днём', () => {
  const start = startOf('2026-12-25');
  assert.equal(start, Date.parse('2026-12-24T21:00:00Z'));
  const end = Date.parse('2027-01-07T21:00:00Z');
  for (const [instant, active] of [[start - 1, false], [start, true], [end - 1, true], [end, false], [end + 1, false]]) {
    assert.equal(isActive(start, instant), active, new Date(instant).toISOString());
  }
});

test('дата публикации должна существовать и быть записана в формате ISO', () => {
  for (const value of [undefined, '', 20261201, '2026-12-1', '2026-02-29', '2026-11-31', '2026-12-01T00:00:00Z']) {
    assert.equal(startOf(value), null);
    assert.equal(isActive(startOf(value), Date.parse('2026-12-02')), false);
  }
  assert.equal(startOf('2028-02-29'), Date.parse('2028-02-28T21:00:00Z'));
});

test('опубликованные метки имеют даты и ведут к существующим инструментам', () => {
  const { existsSync } = require('node:fs');
  const { join } = require('node:path');
  const { ROOT } = require('./env');
  for (const [key, record] of Object.entries(JSON.parse(read('updates.json')))) {
    const [kind, id] = key.split(':');
    const paths = {
      protocol: [`content/templates/${id}.md`, `content/findings/${id}.md`],
      guide: [`content/guides/${id}.md`],
      tool: [`pages/${id}.html`, `${id}/index.html`],
    };
    assert.ok(paths[kind]?.some(file => existsSync(join(ROOT, file))), key);
    if (record.type) assert.notEqual(startOf(record.date), null, key);
    for (const date of Object.values(record.elements ?? {})) assert.notEqual(startOf(date), null, key);
  }
});

test('записи и выпуски датированы, имеют уникальные адреса и укладываются в редакционный лимит', () => {
  for (const source of ['content/news.md', 'content/news_lab.md']) {
    const ids = new Set();
    const releases = read(source).split(/^# /m).slice(1);
    assert.ok(releases.length > 0, source);
    let firstRelease = true;
    for (const release of releases) {
      const [heading, ...lines] = release.split(/\r?\n/);
      if (/^\d{4}-\d{2}-\d{2}$/.test(heading)) {
        assert.notEqual(startOf(heading), null, heading);
        const id = 'news-' + heading;
        assert.equal(ids.has(id), false, heading);
        ids.add(id);
        assert.match(lines.find(line => line.trim()) ?? '', /^[-*] /, heading);
        continue;
      }
      const match = heading.match(/\{date=([^ ]+) week=([^ }]+)(?: id=([a-z0-9-]+))?\}$/);
      assert.ok(match, heading);
      const [, date, week, releaseId = date] = match;
      const id = 'release-' + releaseId;
      assert.notEqual(startOf(date), null, heading);
      assert.notEqual(startOf(week), null, heading);
      assert.equal(new Date(week).getUTCDay(), 1, heading);
      assert.equal(ids.has(id), false, heading);
      ids.add(id);
      const editorial = lines.join('\n').split(/^## /m)[0].split('\n')
        .filter(line => line.trim() && !/^(?:!\[|> |[-*] )/.test(line));
      if (firstRelease || editorial.length) {
        assert.ok(editorial.length, heading);
        assert.ok(Array.from(editorial.join('\n\n')).length <= 5000, heading);
        assert.match(editorial.join('\n'), /\]\((?:\?|\.\/)/, heading);
      } else {
        assert.ok(lines.some(line => /^[-*] /.test(line)), heading);
      }
      assert.ok(lines.filter(line => line.startsWith('![')).length <= 1, heading);
      firstRelease = false;
    }
  }
});
