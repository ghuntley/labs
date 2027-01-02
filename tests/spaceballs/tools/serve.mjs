// Static server for the repo root. node tests/spaceballs/tools/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../../', import.meta.url));
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain', '.glb': 'model/gltf-binary' };
export function serve(port = 8400) {
  const s = createServer(async (q, r) => {
    try {
      let p = join(root, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)));
      if ((await stat(p)).isDirectory()) p = join(p, 'index.html');
      const b = await readFile(p); r.writeHead(200, { 'content-type': T[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b);
    } catch { r.writeHead(404); r.end('not found'); }
  });
  return new Promise(res => s.listen(port, '127.0.0.1', () => res(s)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { writeAll } = await import('./compile.mjs'); const fresh = () => { try { writeAll(); } catch (e) { console.error(e.message); } }; fresh(); setInterval(fresh, 3000).unref(); const p = +process.argv[2] || 8400; await serve(p); console.log(`http://127.0.0.1:${p}/games/spaceballs/`); }
