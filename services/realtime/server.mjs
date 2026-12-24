import { createServer } from 'node:http';
import { isIP } from 'node:net';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openDatabase, prune } from './db.mjs';
import { check, fail, limiter, Problem, slug } from './protocol.mjs';
import { integer, registry } from './registry.mjs';
import { authenticate, bootstrap, codeRoute } from './sessions.mjs';
import { saves } from './saves.mjs';
import { selection, submit, views } from './boards.mjs';
import { createHub } from './rooms.mjs';

const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
  'Cloudflare-CDN-Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

async function bodyOf(req) {
  const json = req.method === 'POST' || req.method === 'PUT';
  const type = req.headers['content-type'] ?? '';
  check(!req.headers['content-encoding'] && (!json || /^application\/json(?:;\s*charset=utf-8)?$/i.test(type)), 415, 'unsupported_media');
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    check(size <= 4096, 413, 'too_large');
    chunks.push(chunk);
  }
  if (!json) return check(!size, 400);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch { fail(400, 'malformed'); }
}

function route(ctx, req, parts, query, body) {
  const { db, playerId, now } = ctx;
  const [resource, id, sub] = parts;
  const method = (...allowed) => check(allowed.includes(req.method), 405, 'method');
  if (query !== undefined) check(resource === 'boards' && id && !sub && req.method === 'GET', 400);
  if (resource === 'session' && !id) {
    method('POST');
    return bootstrap(ctx, body);
  }
  check(playerId, 401, 'unauthorized');
  check(req.headers['x-labs-player'] === playerId, 409, 'player_changed');
  if (resource === 'ws' && !id) {
    method('GET');
    fail(426, 'upgrade_required');
  }
  if (['device-codes', 'recovery-codes'].includes(resource) && !sub && (!id || id === 'claim')) {
    method('POST');
    return codeRoute(ctx, resource === 'device-codes' ? 'device' : 'recovery', !!id, body);
  }
  if (resource === 'saves' && !sub) {
    if (id) method('GET', 'PUT', 'DELETE'); else method('GET');
    return saves(ctx, req, id, body);
  }
  if (resource === 'boards' && id) {
    if (sub === 'scores') {
      method('POST');
      return submit(ctx, id, body);
    }
    check(!sub, 404, 'not_found');
    method('GET');
    const params = new URLSearchParams(query);
    for (const [k] of params) check(['limit', 'period'].includes(k) && params.getAll(k).length === 1, 400);
    const limit = params.get('limit') ?? '10';
    check(/^[1-9]\d?$/.test(limit));
    const opts = selection(ctx, id, params.get('period') ?? undefined, Number(limit));
    return views(db, now(), opts, [playerId])(playerId, opts.limit);
  }
  fail(404, 'not_found');
}

// The harness alone enables a localhost cookie/origin and serves static files.
export function createService({ path = ':memory:', now = Date.now, local = false, staticHandler, games = registry } = {}) {
  for (const [game, rules] of games) {
    for (const [mode, live] of Object.entries(rules.liveModes ?? {})) {
      if (!slug(mode) || !integer(live.max, 1, 8) || typeof live.validate !== 'function' ||
          (live.validateEvent !== undefined && typeof live.validateEvent !== 'function')) {
        throw new Error('Invalid live mode');
      }
    }
    const slots = Object.keys(rules.slots ?? {});
    if (!slug(game) || slots.length > 3 || slots.some(k => !['auto', 'slot-1', 'slot-2'].includes(k))) {
      throw new Error('Invalid game registry');
    }
  }
  const db = openDatabase(path);
  const take = limiter(now);
  const write = () => take('writes', 10, 1000);
  let ready = true, rejected = 0, faults = 0;
  function report() { faults++; }
  const hub = createHub({ now, db, take, report });
  function validate(req, upgrade = false) {
    check(ready, 503, 'unavailable');
    const host = local ? `localhost:${req.socket.localPort}` : 'labs.ghuntley.com';
    const origin = `${local ? 'http' : 'https'}://${host}`;
    const h = req.headers;
    check(h.host === host && (h.origin === origin || (!upgrade && req.method === 'GET' && h.origin === undefined)), 403, 'origin');
    const peer = req.socket.remoteAddress;
    const ip = !local && peer === '127.0.0.1' && isIP(h['x-real-ip']) ? h['x-real-ip'] : peer;
    if (!upgrade) take(`http:${ip}`, 120);
    return { db, now, take, ip, local, write, hub };
  }
  function parse(ctx, req) {
    const [path, query, ...extra] = req.url.split('?');
    const [, prefix, version, gamesPath, game, ...parts] = path.split('/');
    check(path.startsWith('/') && prefix === 'realtime' && version === 'v1' && gamesPath === 'games' &&
      slug(game) && games.has(game) && parts.length > 0 && parts.length <= 3 && parts.every(slug) && !extra.length, 404, 'not_found');
    Object.assign(ctx, { game, rules: games.get(game) });
    return { parts, query };
  }
  function problem(err) {
    rejected++;
    if (err instanceof Problem) return err;
    report();
    return new Problem(503, 'unavailable');
  }
  const server = createServer({ requestTimeout: 10_000, headersTimeout: 10_000 }, async (req, res) => {
    try {
      if (local && staticHandler && !req.url.startsWith('/realtime/')) return await staticHandler(req, res);
      const ctx = validate(req);
      if (req.url === '/realtime/v1/health') {
        check(req.method === 'GET', 405, 'method');
        db.prepare('SELECT 1 FROM sessions LIMIT 1').get();
        return res.writeHead(200, headers).end('{"ok":true,"v":1}');
      }
      const { parts, query } = parse(ctx, req);
      const body = await bodyOf(req);
      check(ready, 503, 'unavailable');
      authenticate(ctx, req);
      const result = route(ctx, req, parts, query, body);
      if (ctx.cookie) res.setHeader('Set-Cookie', ctx.cookie);
      res.writeHead(200, headers).end(JSON.stringify(result));
    } catch (err) {
      req.resume();
      const { status, code, retryAfterMs, current } = problem(err);
      if (retryAfterMs) res.setHeader('Retry-After', Math.ceil(retryAfterMs / 1000));
      res.writeHead(status, headers).end(JSON.stringify({ error: { code, retryAfterMs }, current }));
    }
  });
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    try {
      const ctx = validate(req, true);
      const { parts, query } = parse(ctx, req);
      check(parts.length === 1 && parts[0] === 'ws' && query === undefined && !req.headers['sec-websocket-protocol'], 404, 'not_found');
      authenticate(ctx, req);
      check(ctx.playerId, 401, 'unauthorized');
      hub.upgrade(req, socket, head, ctx);
    } catch (err) {
      const { status } = problem(err);
      socket.end(`HTTP/1.1 ${status} Rejected\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n`);
    }
  });
  const tick = setInterval(() => { try { hub.tick(); } catch { report(); } }, 50);
  const maintenance = setInterval(() => {
    take.prune();
    try { prune(db, now()); } catch { report(); }
    console.log('realtime', { ...hub.counts(), rejected, faults });
    rejected = faults = 0;
  }, 60_000);
  async function close() {
    if (!ready) return;
    ready = false;
    clearInterval(tick);
    clearInterval(maintenance);
    hub.shutdown();
    const force = setTimeout(() => { hub.terminate(); server.closeAllConnections(); }, 2000);
    await new Promise(resolve => server.close(resolve));
    clearTimeout(force);
    db.close();
  }
  return { server, db, hub, close };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = createService({ path: join(process.env.STATE_DIRECTORY, 'labs.sqlite') });
  app.server.listen(8787, '127.0.0.1', () => console.log('labs-realtime ready, schema 1'));
  process.once('SIGTERM', app.close);
  process.once('SIGINT', app.close);
}
