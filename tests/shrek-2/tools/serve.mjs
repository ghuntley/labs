// Static dev server. node tests/shrek-2/tools/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.webm': 'audio/webm', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
export function serve(port = 8420) {
  const s = createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); let f = resolve(root, (p.startsWith('/games/') || p.startsWith('/tests/') ? '.' : 'srv') + p);
    if (!f.startsWith(root)) return res.writeHead(403).end();
    try { if ((await stat(f)).isDirectory()) f += '/index.html'; const b = await readFile(f); res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(b); } catch { res.writeHead(404).end(); }
  });
  return new Promise(r => s.listen(port, '127.0.0.1', () => r(s)));
}
if (process.argv[1] === import.meta.filename) { const port = +process.argv[2] || 8420; await serve(port); console.log(`http://localhost:${port}/games/shrek-2/`); }
