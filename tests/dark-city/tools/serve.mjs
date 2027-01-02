// Static server for development: node tests/dark-city/tools/serve.mjs [port]
// Serves the repo root, so /games/dark-city/ and /tests/dark-city/<owner>/dev.html both work.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
const port = +(process.argv[2] || 8400);
http.createServer((q, s) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.startsWith('/sdk/')) p = '/srv' + p;
  let f = path.join(root, p);
  if (!f.startsWith(root)) { s.writeHead(403); return s.end(); }
  if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, d) => {
    if (e) { s.writeHead(404); return s.end('not found'); }
    s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(d);
  });
}).listen(port, () => console.log(`http://localhost:${port}/games/dark-city/`));
