const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../site'), port = Number(process.env.PORT || 4173);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf', '.woff': 'font/woff', '.wav': 'audio/wav', '.mp4': 'video/mp4' };
http.createServer((request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
  let relative;
  try { relative = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/+/, ''); } catch { response.writeHead(400).end(); return; }
  if (relative.startsWith('api/')) { response.writeHead(404).end(); return; }
  let file = path.resolve(root, relative || 'index.html');
  if (!file.startsWith(root + path.sep) || relative.split(/[\\/]/).includes('..')) { response.writeHead(403).end(); return; }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) file = path.join(root, 'index.html');
  const stat = fs.statSync(file), range = request.headers.range;
  const headers = { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob: data:; connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'" };
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range); let start, end;
    if (match) { start = match[1] ? Number(match[1]) : Math.max(0, stat.size - Number(match[2])); end = match[1] && match[2] ? Number(match[2]) : stat.size - 1; }
    if (!match || start > end || start >= stat.size) { response.writeHead(416, { ...headers, 'Content-Range': `bytes */${stat.size}` }).end(); return; }
    end = Math.min(end, stat.size - 1); response.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 }); if (request.method === 'HEAD') response.end(); else fs.createReadStream(file, { start, end }).pipe(response); return;
  }
  response.writeHead(200, { ...headers, 'Content-Length': stat.size }); if (request.method === 'HEAD') response.end(); else fs.createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => console.log(`KiriNet Portfolio: http://127.0.0.1:${port} (local files only)`));
