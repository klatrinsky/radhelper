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
  return require('./public-pages.cjs').writePublicPages(output);
}

function writeWorker(output) {
  const files = readdirSync(output, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => relative(output, join(entry.parentPath, entry.name)))
    .filter(file => /^(assets|content|lab|pages|protocols|findings|guides|radhelper-workflow)\//.test(file) ||
      /^(index\.html|manifest\.webmanifest|updates\.json|LICENSE)$/.test(file))
    .sort();
  const byDigest = new Map();
  for (const file of files) {
    const path = file.split('/').map(encodeURIComponent).join('/');
    const bytes = readFileSync(join(output, file));
    const digest = sha256(bytes);
    // Keep path-dependent documents and modules at their own response URL.
    const imageType = file.match(/\.(png|jpe?g|webp|svg)$/i)?.[1].toLowerCase().replace('jpeg', 'jpg');
    const shareable = imageType && (imageType !== 'svg' || !/href\s*=|url\s*\(/i.test(bytes.toString()));
    const identity = shareable ? imageType + ':' + digest : path;
    const copies = byDigest.get(identity);
    if (copies) copies.push(path);
    else byDigest.set(identity, [path, digest]);
  }
  const resources = [...byDigest.values()];
  const worker = readFileSync(join(__dirname, 'sw.js'), 'utf8');
  const inventory = JSON.stringify(resources);
  const version = createHash('sha256').update(worker).update(inventory).digest('base64url');
  writeFileSync(join(output, 'sw.js'),
    'const VERSION = ' + JSON.stringify(version) + ';\n' +
    'const RESOURCES = ' + inventory + ';\n\n' + worker);
  return version;
}

async function build(output) {
  const cards = assemble(output);
  await require('./open-graph.cjs').renderCards(output, cards);
  return writeWorker(output);
}

if (require.main === module) {
  const output = resolve(process.argv[2] || '_site');
  build(output).then(version => console.log('GitHub Pages: ' + output + ' (' + version + ')'))
    .catch(error => {
      console.error(error);
      process.exitCode = 1;
    });
}

module.exports = { assemble, build, writeWorker };
