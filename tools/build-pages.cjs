const path = require('node:path'), { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), frontend = path.join(root, 'frontend');
const env = { ...process.env, KIRINET_BASE_PATH: '/KiriNet-Portfolio-Edition', EXPO_NO_TELEMETRY: '1', EXPO_OFFLINE: '1' };
execFileSync(process.execPath, [path.join(frontend, 'node_modules/expo/bin/cli'), 'export', '--platform', 'web'], { cwd: frontend, env, stdio: 'inherit' });
execFileSync(process.execPath, [path.join(__dirname, 'offline-build.cjs')], { cwd: root, env, stdio: 'inherit' });
