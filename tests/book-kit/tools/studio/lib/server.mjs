// Static server laid out like the live site: /games/ from the checkout, the rest from srv/.
// /__studio/ serves the page runtime and the adapter folder and receives raw frames.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { HOME, KIT } from './util.mjs';

export const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.jsonl': 'application/x-ndjson', '.map': 'application/json', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.oga': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.flac': 'audio/flac', '.weba': 'audio/webm',
  '.webm': 'video/webm', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.ktx2': 'image/ktx2',
};

const inside = (dir, rel) => { const f = path.resolve(dir, '.' + path.posix.normalize('/' + rel)); return f === dir || f.startsWith(dir + path.sep) ? f : null; };

export async function serve({ root, mounts = {}, port = 0, files = {} } = {}) {
  root = root && path.resolve(root);
  const table = { '/__studio/page/': path.join(HOME, 'page'), '/__studio/shared/': path.join(HOME, 'shared'), '/lib/': process.env.KIT_LIB || path.join(KIT, 'lib'), ...mounts };
  const sinks = new Map(), served = [], missing = [];
  let inflight = 0, last = 0;

  const locate = u => {
    for (const [m, d] of Object.entries(table)) if (u.startsWith(m)) return inside(path.resolve(d), u.slice(m.length));
    if (!root) return null;
    if (u.startsWith('/games/') || u.startsWith('/tests/')) return inside(root, u);
    const f = inside(path.join(root, 'srv'), u);
    return f && fs.existsSync(f) ? f : inside(root, u);
  };

  const srv = http.createServer(async (req, res) => {
    let u;
    try { u = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (req.method === 'POST' && u.startsWith('/__studio/sink/')) {
      const sink = sinks.get(u.slice(15));
      const parts = []; for await (const c of req) parts.push(c);
      if (!sink) { res.writeHead(404).end(); return; }
      try { await sink(Buffer.concat(parts), req.headers); res.writeHead(200).end('ok'); } catch (e) { res.writeHead(500).end(String(e.message)); }
      return;
    }
    if (files[u] !== undefined) { const v = typeof files[u] === 'function' ? await files[u]() : files[u]; res.writeHead(200, { 'content-type': MIME[path.extname(u)] || 'text/html', 'cache-control': 'no-store' }).end(v); return; }
    if (u.startsWith('/realtime/')) { res.writeHead(503).end(); return; }
    let f = locate(u);
    inflight++;
    try {
      if (!f) throw new Error('nope');
      let st = await fs.promises.stat(f);
      if (st.isDirectory()) {
        if (!u.endsWith('/')) { res.writeHead(301, { location: u + '/' }).end(); return; }
        f = path.join(f, 'index.html'); st = await fs.promises.stat(f);
      }
      const head = { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
      let a = 0, b = st.size - 1, code = 200;
      const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (r && st.size) {
        if (r[1] === '') a = Math.max(0, st.size - +r[2]); else { a = +r[1]; if (r[2] !== '') b = Math.min(b, +r[2]); }
        if (a > b) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }).end(); return; }
        code = 206; head['content-range'] = `bytes ${a}-${b}/${st.size}`;
      }
      head['content-length'] = st.size ? b - a + 1 : 0;
      if (!u.startsWith('/__studio/')) served.push({ path: u, bytes: head['content-length'], t: Date.now(), session: req.headers['x-studio-session'] || '' });
      res.writeHead(code, head);
      if (req.method === 'HEAD' || !st.size) { res.end(); return; }
      await new Promise(done => { const s = fs.createReadStream(f, { start: a, end: b }); s.on('error', () => { res.destroy(); done(); }); res.on('close', done); s.pipe(res); });
    } catch {
      if (!res.headersSent) { missing.push(u); res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); }
    } finally { inflight--; last = Date.now(); }
  });
  srv.keepAliveTimeout = 60000; srv.requestTimeout = 0; srv.headersTimeout = 120000;
  await new Promise((ok, no) => { srv.once('error', no); srv.listen(port, '127.0.0.1', ok); });
  const origin = `http://127.0.0.1:${srv.address().port}`;
  return {
    origin, served, missing, sinks, mounts: table, files,
    get inflight() { return inflight; }, get idleMs() { return inflight ? 0 : Date.now() - last; },
    sink(fn) { const id = Math.random().toString(36).slice(2); sinks.set(id, fn); return { url: `/__studio/sink/${id}`, close: () => sinks.delete(id) }; },
    close() { srv.closeAllConnections?.(); return new Promise(r => srv.close(() => r())); },
  };
}
