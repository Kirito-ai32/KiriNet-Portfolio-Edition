const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const pages = process.argv.includes('--pages'), root = path.resolve(__dirname, '..'), site = path.join(root, pages ? 'pages-site' : 'site');
const receipt = JSON.parse(fs.readFileSync(path.join(root, pages ? 'PAGES_BUILD_RECEIPT.json' : 'BUILD_RECEIPT.json'), 'utf8'));
const findings = [];
for (const row of receipt.files) {
  const file = path.resolve(site, row.path);
  if (!file.startsWith(site + path.sep) || !fs.existsSync(file) || !fs.lstatSync(file).isFile()) { findings.push(row.path); continue; }
  const bytes = fs.readFileSync(file);
  if (bytes.length !== row.bytes || crypto.createHash('sha256').update(bytes).digest('hex') !== row.sha256) findings.push(row.path);
}
function count(folder) { return fs.readdirSync(folder, { withFileTypes: true }).reduce((n, row) => n + (row.isDirectory() ? count(path.join(folder, row.name)) : 1), 0); }
if (count(site) !== receipt.files.length) findings.push('unexpected_build_files');
console.log(JSON.stringify({ verified: findings.length === 0, files: receipt.files.length, bytes: receipt.files.reduce((n, row) => n + row.bytes, 0), cache: receipt.cache, findings }));
if (findings.length) process.exitCode = 1;
