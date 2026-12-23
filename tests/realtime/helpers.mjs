import { createRequire } from 'node:module';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const root = process.env.REALTIME_ROOT ?? `${import.meta.dirname}/../../services/realtime`;
export const { createService } = await import(`${root}/server.mjs`);
export const { registry } = await import(`${root}/registry.mjs`);
export const { prune, openDatabase } = await import(`${root}/db.mjs`);
export const WebSocket = createRequire(`${root}/package.json`)('ws');
export const base = '/realtime/v1/games/realtime-demo';
export const slot = '/saves/auto', board = '/boards/steps-v1';
export const checkpoint = highestUnlocked => ({ schemaVersion: 1, data: { highestUnlocked } });
export const score = n => ({ runId: randomUUID(), score: n, stats: { left: Math.ceil(n / 2), right: Math.floor(n / 2) } });

export async function listen(app, port = 0) {
  app.server.listen(port, '127.0.0.1');
  await once(app.server, 'listening');
  return `http://localhost:${app.server.address().port}`;
}
export async function fixture(t, opts) {
  let time = Date.UTC(2026, 1, 1, 23, 59, 30); // Sunday
  const app = createService({ local: true, now: () => time, ...opts });
  const origin = await listen(app);
  t.after(app.close);
  return { ...app, origin, guest: (path, cookie) => guest(origin, path, cookie),
    advance(ms = 1000) { time += ms; app.hub.tick(); }, now: () => time };
}
export async function guest(origin, path = base, cookie = '') {
  const g = {
    cookie,
    async call(route, { method = 'GET', body, version, headers, raw } = {}) {
      const response = await fetch(origin + path + route, { method, headers: {
        origin, cookie: g.cookie, 'x-labs-player': g.playerId ?? '', 'content-type': 'application/json',
        ...version !== undefined && { 'x-save-version': String(version) }, ...headers,
      }, body: raw ?? JSON.stringify(body) });
      const json = await response.json();
      if (response.headers.has('set-cookie')) {
        g.setCookie = response.headers.get('set-cookie');
        g.cookie = g.setCookie.split(';')[0];
        g.playerId = json.playerId;
      }
      return { ...json, status: response.status, headers: response.headers };
    },
    post: (route, body = {}) => g.call(route, { method: 'POST', body }),
    put: (version, value) => g.call(slot, { method: 'PUT', body: checkpoint(value), version }),
    del: version => g.call(slot, { method: 'DELETE', version }),
    socket: (headers, suffix = '/ws') => socket(origin + path + suffix, { cookie: g.cookie, origin, ...headers }),
  };
  const profile = await g.post('/session');
  assert.equal(profile.status, 200);
  g.playerId = profile.playerId;
  return g;
}

export async function socket(url, headers) {
  const ws = new WebSocket(url.replace(/^http/, 'ws'), { headers });
  const queue = [], waiting = [];
  ws.on('message', raw => {
    const m = JSON.parse(raw);
    const waiter = waiting.find(w => w.match(m));
    if (waiter) waiter.resolve(m); else queue.push(m);
  });
  let id = 0;
  function next(type, filter = () => true) {
    const match = m => (!type || m.t === type) && filter(m);
    const index = queue.findIndex(match);
    if (index !== -1) return Promise.resolve(queue.splice(index, 1)[0]);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Missing ${type ?? 'reply'}`)), 2500);
      const waiter = { match, resolve(m) { clearTimeout(timer); waiting.splice(waiting.indexOf(waiter), 1); resolve(m); } };
      waiting.push(waiter);
    });
  }
  function send(message) { ws.send(JSON.stringify(message)); }
  function control(t, args = {}) {
    const tag = String(++id);
    send({ ...args, t, id: tag });
    return next(null, m => m.id === tag || m.t === 'board.snapshot' && m.watchId === tag);
  }
  await once(ws, 'open');
  const welcome = await next('welcome');
  return { ws, welcome, send, next, control, queue };
}
