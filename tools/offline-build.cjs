const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const dist = path.resolve(__dirname, '../frontend/dist');
function walk(root) { return fs.readdirSync(root, { withFileTypes: true }).flatMap(row => row.isDirectory() ? walk(path.join(root, row.name)) : [path.join(root, row.name)]); }
const index = path.join(dist, 'index.html'); let html = fs.readFileSync(index, 'utf8');
html = html.replace('</head>', `<meta name="description" content="KiriNet Portfolio Edition: an offline-first React Native Web messenger demonstration. Fictional data only."><meta name="theme-color" content="#0a0a0f"></head>`);
fs.writeFileSync(index, html);
const files = walk(dist).filter(file => !file.endsWith('.map') && !file.endsWith('service-worker.js')).sort();
const paths = files.map(file => '/' + path.relative(dist, file).replaceAll('\\', '/'));
const digest = crypto.createHash('sha256'); files.forEach(file => digest.update(fs.readFileSync(file))); const version = digest.digest('hex').slice(0, 16);
const cache = `kirinet-portfolio-${version}`;
fs.writeFileSync(path.join(dist, 'service-worker.js'), fs.readFileSync(path.join(__dirname, 'service-worker.template.js'), 'utf8').replace('__KIRINET_CACHE__', JSON.stringify(cache)).replace('__KIRINET_FILES__', JSON.stringify(paths)));
const site = path.resolve(__dirname, '../site'); fs.mkdirSync(site, { recursive: true });
const receiptPath = path.resolve(__dirname, '../BUILD_RECEIPT.json');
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
fs.writeFileSync(path.resolve(__dirname, '../BUILD_RECEIPT.json'), JSON.stringify({ format: 1, edition: 'portfolio', cache, precached_files: paths.length, no_backend: true, files: walk(site).map(file => ({ path: path.relative(site, file).replaceAll('\\', '/'), bytes: fs.statSync(file).size, sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') })) }, null, 2));
console.log(`Offline build ready: ${paths.length} precached files; cache ${cache}.`);
