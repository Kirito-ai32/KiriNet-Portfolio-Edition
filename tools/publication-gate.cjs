const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const staged = execFileSync('git', ['ls-files', '--stage', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const findings = [], files = [];
const checks = [
  ['private_key', /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/],
  ['github_token', /\b(?:gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[a-zA-Z0-9_]{30,})\b/],
  ['aws_access_key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['slack_token', /\bxox[baprs]-[a-zA-Z0-9-]{20,}\b/],
  ['mongo_credential', /mongodb(?:\+srv)?:\/\/[^\s"'<>]*@/],
  ['production_host', /api\.kirinet\.uk|kirinet\.xnjdxfa\.mongodb\.net/],
];
for (const entry of staged) {
  const [meta, name] = entry.split('\t'), mode = meta.split(' ')[0], file = path.resolve(root, name);
  if (mode !== '100644' && mode !== '100755') findings.push({ path: name, category: 'gitlink_or_special_file' });
  if (!file.startsWith(root + path.sep) || fs.lstatSync(file).isSymbolicLink()) throw new Error('Unexpected staged path');
  if (/(^|\/)(node_modules|backend|\.git|legacy-source|\.profiles)(\/|$)|(^|\/)\.env(?!\.example$)|KIRINET_STATUS\.md$|\.(?:jks|keystore|p12|pfx|pem|key|knbk|archive\.gz)$/i.test(name)) findings.push({ path: name, category: 'excluded_material' });
  const bytes = fs.readFileSync(file);
  if (bytes.length > 100 * 1024 * 1024) findings.push({ path: name, category: 'oversize' });
  if (!bytes.includes(0)) for (const [category, pattern] of checks) if (pattern.test(bytes.toString('utf8'))) findings.push({ path: name, category });
  files.push({ path: name, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
}
const result = { edition: 'portfolio', checked: files.length, bytes: files.reduce((n, row) => n + row.bytes, 0), gitlinks: staged.filter(row => row.startsWith('160000')).length, findings, verified: findings.length === 0 };
fs.mkdirSync(path.join(root, 'qa'), { recursive: true });
fs.writeFileSync(path.join(root, 'qa/publication-gate.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
if (findings.length) process.exitCode = 1;
