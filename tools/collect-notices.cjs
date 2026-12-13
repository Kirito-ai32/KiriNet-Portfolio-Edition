const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.resolve(__dirname, '..'), frontend = path.join(root, 'frontend');
const lock = JSON.parse(fs.readFileSync(path.join(frontend, 'package-lock.json'), 'utf8')), groups = new Map(), absent = [];
for (const [location, entry] of Object.entries(lock.packages)) {
  if (!location.startsWith('node_modules/') || entry.dev) continue;
  const folder = path.resolve(frontend, location); if (!folder.startsWith(frontend + path.sep)) throw new Error('Invalid package path');
  const metadata = path.join(folder, 'package.json'); if (!fs.existsSync(metadata)) continue;
  const pkg = JSON.parse(fs.readFileSync(metadata, 'utf8')), label = `${pkg.name}@${pkg.version}`;
  const licenses = fs.readdirSync(folder).filter(name => /^(?:licen[cs]e|copying|notice)(?:\.(?:md|txt))?$/i.test(name) && fs.lstatSync(path.join(folder, name)).isFile());
  if (!licenses.length) { absent.push(`${label}: ${typeof pkg.license === 'string' ? pkg.license : 'see package metadata'}`); continue; }
  const text = licenses.map(name => fs.readFileSync(path.join(folder, name), 'utf8')).join('\n\n');
  const hash = crypto.createHash('sha256').update(text).digest('hex');
  if (!groups.has(hash)) groups.set(hash, { text, packages: [] }); groups.get(hash).packages.push(label);
}
let output = '# Third-Party Notices\n\nGenerated from the locked installed production dependency tree. Identical license texts are grouped. This is attribution for dependencies, not a license grant for KiriNet source/design. Development-only packages are not bundled by this document. Consult each upstream package for complete terms.\n';
for (const group of groups.values()) output += '\n## ' + group.packages.sort().join(', ') + '\n\n```text\n' + group.text.trim() + '\n```\n';
if (absent.length) output += '\n## Packages With Metadata-Only License Declarations\n\n' + absent.sort().map(name => '- ' + name).join('\n') + '\n';
fs.writeFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), output);
console.log(JSON.stringify({ license_groups: groups.size, metadata_only: absent.length, bytes: Buffer.byteLength(output) }));
