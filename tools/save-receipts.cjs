const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), target = path.join(root, 'qa/receipts');
const sanitize = value => value.replaceAll(root, '<portfolio-root>').replaceAll(root.replaceAll('\\', '/'), '<portfolio-root>').replace(/\x1b\[[0-9;]*m/g, '');
const logs = Object.fromEntries(['unit', 'core', 'static', 'lint', 'typecheck', 'build', 'browser'].map(name => [name, sanitize(fs.readFileSync(path.join(root, name === 'browser' ? 'browser-final.log' : name + '-final.log'), 'utf8'))]));
const raw = JSON.parse(fs.readFileSync(path.join(root, 'qa/browser-results.json'), 'utf8'));
const normalize = value => typeof value === 'string' ? sanitize(value) : Array.isArray(value) ? value.map(normalize) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalize(item)])) : value;
const result = normalize(raw), tests = name => ({ tests: Number(logs[name].match(/tests (\d+)/)?.[1]), passed: Number(logs[name].match(/pass (\d+)/)?.[1]), failed: Number(logs[name].match(/fail (\d+)/)?.[1]) });
const summary = { edition: 'portfolio', node: process.version, unit: tests('unit'), original_core: tests('core'), static_http: tests('static'), browser: result.stats,
  typescript: /tsc --noEmit/.test(logs.typecheck) && !/error TS\d+/.test(logs.typecheck),
  eslint: { errors: Number(logs.lint.match(/(\d+) errors?/)?.[1] || 0), warnings: Number(logs.lint.match(/(\d+) warnings?/)?.[1] || 0) },
  physical_android_tested: false, production_contacted: false, customization_new_work_percent: 0 };
const pass = [summary.unit, summary.original_core, summary.static_http].every(row => row.tests > 0 && row.passed === row.tests && row.failed === 0) && summary.typescript && summary.eslint.errors === 0 && result.stats.expected > 0 && !result.stats.unexpected && !result.stats.flaky && logs.browser.includes(`${result.stats.expected} passed`);
if (!pass) throw new Error('Final receipts are incomplete, stale or failing; publication remains blocked');
fs.mkdirSync(target, { recursive: true });
for (const [name, log] of Object.entries(logs)) fs.writeFileSync(path.join(target, name + '.txt'), log);
fs.writeFileSync(path.join(root, 'qa/browser-results.json'), JSON.stringify(result, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'qa/verification-summary.json'), JSON.stringify({ ...summary, verified: true }, null, 2) + '\n');
console.log(JSON.stringify({ verified: true, unit: summary.unit, core: summary.original_core, static: summary.static_http, browser: result.stats.expected }));
