const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { basePath, restoreScript, fallbackHtml } = require('./pages-routing.cjs');
const dist = path.resolve(__dirname, '../frontend/dist');
const deployment = process.env.KIRINET_BASE_PATH || '', base = basePath(deployment);
function walk(root) { return fs.readdirSync(root, { withFileTypes: true }).flatMap(row => row.isDirectory() ? walk(path.join(root, row.name)) : [path.join(root, row.name)]); }
const index = path.join(dist, 'index.html'); let html = fs.readFileSync(index, 'utf8');
html = html.replace('</head>', `<meta name="description" content="KiriNet Portfolio Edition: an offline-first React Native Web messenger demonstration. Fictional data only."><meta name="theme-color" content="#0a0a0f"></head>`);
if (deployment) html = html.replace('<head>', `<head><script>${restoreScript(base)}</script>`);
fs.writeFileSync(index, html);
if (deployment) fs.writeFileSync(path.join(dist, '404.html'), fallbackHtml(base));
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
const files = walk(dist).filter(file => !file.endsWith('.map') && !file.endsWith('service-worker.js') && path.basename(file) !== '.nojekyll').sort();
const paths = files.map(file => base + path.relative(dist, file).replaceAll('\\', '/'));
const worker = fs.readFileSync(path.join(__dirname, 'service-worker.template.js'), 'utf8');
const digest = crypto.createHash('sha256').update(base).update(worker); files.forEach(file => digest.update(fs.readFileSync(file))); const version = digest.digest('hex').slice(0, 16);
const prefix = `kirinet-portfolio:${base}:`, cache = prefix + version;
if (deployment) {
  fs.writeFileSync(path.join(dist, 'deployment.json'), JSON.stringify({ edition: 'portfolio', base_path: base, source_commit: process.env.GITHUB_SHA || null, cache }, null, 2));
  paths.push(base + 'deployment.json');
}
fs.writeFileSync(path.join(dist, 'service-worker.js'), worker.replace('__KIRINET_CACHE__', JSON.stringify(cache)).replace('__KIRINET_FILES__', JSON.stringify(paths)).replace('__KIRINET_BASE__', JSON.stringify(base)).replace('__KIRINET_PREFIX__', JSON.stringify(prefix)));
const site = path.resolve(__dirname, deployment ? '../pages-site' : '../site'); fs.mkdirSync(site, { recursive: true });
const receiptPath = path.resolve(__dirname, deployment ? '../PAGES_BUILD_RECEIPT.json' : '../BUILD_RECEIPT.json');
const current = new Set(walk(dist).map(file => path.relative(dist, file).replaceAll('\\', '/')));
if (fs.existsSync(receiptPath)) for (const row of JSON.parse(fs.readFileSync(receiptPath)).files) {
  const file = path.resolve(site, row.path);
  if (!file.startsWith(site + path.sep)) throw new Error('Invalid previous build receipt');
  if (!current.has(row.path) && fs.existsSync(file)) {
    if (!fs.lstatSync(file).isFile()) throw new Error('Refusing to remove a non-file build artifact');
    fs.unlinkSync(file);
  }
}
// Generated output has the same structure as Expo's current export. No credentials.
fs.cpSync(dist, site, { recursive: true });
fs.writeFileSync(receiptPath, JSON.stringify({ format: 1, edition: 'portfolio', base_path: base, cache, precached_files: paths.length, no_backend: true, files: walk(site).map(file => ({ path: path.relative(site, file).replaceAll('\\', '/'), bytes: fs.statSync(file).size, sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') })) }, null, 2));
console.log(`Offline build ready: ${paths.length} precached files; cache ${cache}.`);
