const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } = require('node:fs');
const { dirname, join, relative, resolve } = require('node:path');

const root = resolve(__dirname, '../..');
const git = (args, input) => execFileSync('git', args, { cwd: root, encoding: 'utf8', input });
const sha256 = bytes => createHash('sha256').update(bytes).digest('base64');

function publishedFiles() {
  const files = [...new Set(git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .split('\0').filter(file => file && existsSync(join(root, file))))];
  const paths = new Set(files);
  // Match archive exclusions for both individual files and entire directories.
  for (const file of files) {
    for (let parent = dirname(file); parent !== '.'; parent = dirname(parent)) {
      paths.add(parent);
      paths.add(parent + '/');
    }
  }
  const attributes = git(['check-attr', '-z', '--stdin', 'export-ignore'], [...paths].join('\0') + '\0').split('\0');
  const excluded = new Set();
  for (let i = 0; i + 2 < attributes.length; i += 3) {
    if (attributes[i + 2] === 'set') excluded.add(attributes[i]);
  }
  return files.filter(file => {
    if (excluded.has(file)) return false;
    for (let parent = dirname(file); parent !== '.'; parent = dirname(parent)) {
      if (excluded.has(parent) || excluded.has(parent + '/')) return false;
    }
    return true;
  });
}

function assemble(output) {
  const files = publishedFiles();
  mkdirSync(output);
  for (const file of files) {
    const target = join(output, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(root, file), target);
  }
  for (const entry of ['index.html', 'radhelper-workflow/index.html']) {
    const path = join(output, entry);
    const prefix = relative(dirname(path), output) || '.';
    const tags = '<link rel="manifest" href="' + prefix + '/manifest.webmanifest">\n' +
      '<script defer src="' + prefix + '/assets/js/offline.js"></script>\n';
    const html = readFileSync(path, 'utf8');
    if (!html.includes('</head>')) throw new Error('В странице отсутствует </head>: ' + entry);
    writeFileSync(path, html.replace('</head>', tags + '</head>'));
  }
}

function writeWorker(output) {
  const files = readdirSync(output, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => relative(output, join(entry.parentPath, entry.name)))
    .filter(file => /^(assets|content|lab|pages|radhelper-workflow)\//.test(file) ||
      /^(index\.html|manifest\.webmanifest|updates\.json|LICENSE)$/.test(file))
    .sort();
  const resources = files.map(file => [
    file.split('/').map(encodeURIComponent).join('/'),
    sha256(readFileSync(join(output, file))),
  ]);
  const worker = readFileSync(join(__dirname, 'sw.js'), 'utf8');
  const inventory = JSON.stringify(resources);
  const version = createHash('sha256').update(worker).update(inventory).digest('base64url');
  writeFileSync(join(output, 'sw.js'),
    'const VERSION = ' + JSON.stringify(version) + ';\n' +
    'const RESOURCES = ' + inventory + ';\n\n' + worker);
  return version;
}

if (require.main === module) {
  const output = resolve(process.argv[2] || '_site');
  assemble(output);
  const version = writeWorker(output);
  console.log('GitHub Pages: ' + output + ' (' + version + ')');
}

module.exports = { assemble, writeWorker };
