// Serves this checkout's games/ folder for capture, with caching off.
import { createServer } from 'node:http';
import { readFileSync, createReadStream, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

export const STAGE = readFileSync(new URL('./stage.js', import.meta.url), 'utf8');
const ROOT = process.env.ROOT || fileURLToPath(new URL('../../../', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };

export function serve(port = 0) {
  const s = createServer((req, res) => {
    let f = join(ROOT, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    try { if (statSync(f).isDirectory()) f = join(f, 'index.html'); const st = statSync(f); res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store' }); createReadStream(f).pipe(res); }
    catch { res.writeHead(404); res.end(); }
  });
  return new Promise(ok => s.listen(port, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/games/stormlight/`, close: () => { s.closeAllConnections(); s.close(); } })));
}
