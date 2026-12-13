const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
let server;
const port = 42000 + Math.floor(Math.random() * 10000), base = `http://127.0.0.1:${port}`;
before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, 'serve.cjs')], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Owned static server did not start')), 10000);
    server.stdout.once('data', () => { clearTimeout(timer); resolve(); });
    server.once('error', reject); server.once('exit', code => { clearTimeout(timer); reject(new Error(`Owned server exited ${code}`)); });
  });
});
after(() => { server?.kill(); });
test('ready HTML and a deep link work without application dependencies', async () => {
  const response = await fetch(base + '/'); assert.equal(response.status, 200); assert.match(await response.text(), /KiriNet/);
  assert.match(response.headers.get('content-security-policy'), /connect-src 'self' blob: data:/);
  assert.equal((await fetch(base + '/chat/fictional')).status, 200);
  assert.equal((await fetch(base + '/api/auth/login')).status, 404);
  assert.equal((await fetch(base + '/', { method: 'POST' })).status, 405);
});
test('public fixture supports 200/206/416, suffix bytes, HEAD and traversal rejection', async () => {
  const full = await fetch(base + '/demo/motion-sketch.mp4'); assert.equal(full.status, 200);
  const all = new Uint8Array(await full.arrayBuffer()); assert.equal(all.byteLength, 80555);
  const partial = await fetch(base + '/demo/motion-sketch.mp4', { headers: { Range: 'bytes=0-15' } }); assert.equal(partial.status, 206);
  assert.equal(partial.headers.get('content-range'), 'bytes 0-15/80555'); assert.deepEqual(new Uint8Array(await partial.arrayBuffer()), all.slice(0, 16));
  const suffix = await fetch(base + '/demo/motion-sketch.mp4', { headers: { Range: 'bytes=-8' } }); assert.equal(suffix.status, 206);
  assert.deepEqual(new Uint8Array(await suffix.arrayBuffer()), all.slice(-8));
  assert.equal((await fetch(base + '/demo/motion-sketch.mp4', { headers: { Range: 'bytes=999999999-' } })).status, 416);
  const head = await fetch(base + '/demo/motion-sketch.mp4', { method: 'HEAD', headers: { Range: 'bytes=0-15' } }); assert.equal(head.status, 206); assert.equal(await head.text(), '');
  assert.equal((await fetch(base + '/..%2fAGENTS.md')).status, 403);
});
