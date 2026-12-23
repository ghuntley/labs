// Mirror the two static roots and mount the actual HTTP/upgrade handlers. All
// fixtures (including credentials) are ephemeral and bind only to loopback.
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { base, board, createService, guest, listen, score, slot } from './helpers.mjs';

const testing = process.argv.includes('--fixture');
const onlineGame = /^\/games\/(bunyip|esky|grind-the-rail|ibis|roo|skycat|surf|thongs|toward-the-sky|trash-panda|ute)\/(js\/main\.js)?$/;
const onlineFixture = file => readFile(`${import.meta.dirname}/../online/${file}`, 'utf8');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.md': 'text/markdown', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
let ownerCookie;
async function race(code) {
  const peer = await guest(origin);
  const { ws, control, send } = await peer.socket();
  const { view } = await control('room.join', { code, mode: 'dash-v1' });
  if (!view) return ws.close();
  let running, steps = 0;
  ws.on('message', async raw => {
    const m = JSON.parse(raw);
    if (!running && m.view?.phase === 'running') running = setInterval(() => {
      if (++steps <= 32) send({ t: 'room.state', roomId: view.roomId, seq: steps, state: { steps } });
    }, 300);
    if (m.t !== 'room.closed') return;
    if (m.reason === 'finished') await peer.post(`${board}/scores`, score(32));
    ws.close();
  });
  ws.on('close', () => clearInterval(running));
}
async function peerReset() {
  const source = await guest(origin, base, ownerCookie);
  const peer = await guest(origin);
  if ((await peer.call(slot)).version !== 0) throw new Error('Guest not isolated');
  const { code } = await source.post('/device-codes');
  if ((await peer.post('/device-codes/claim', { code })).status !== 200) throw new Error('Could not link');
  const { version } = await peer.call(slot);
  if (!version || (await peer.del(version)).status !== 200) throw new Error('Could not reset');
}
async function staticHandler(req, res) {
  const url = new URL(req.url, origin);
  const path = decodeURIComponent(url.pathname);
  if (testing && path.startsWith('/__fixture/')) {
    if (path === '/__fixture/game.js') {
      return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(await onlineFixture('fixture.js'));
    }
    if (path === '/__fixture/client.js') {
      return res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(await readFile(`${import.meta.dirname}/fixture.js`));
    }
    if (req.method !== 'POST' || req.headers.origin !== origin || req.headers.host !== url.host) return res.writeHead(403).end();
    if (path === '/__fixture/race') race(url.searchParams.get('invite')).catch(() => console.error('Race fixture failed'));
    else if (path === '/__fixture/reset') await peerReset();
    else return res.writeHead(404).end();
    return res.writeHead(204).end();
  }
  const games = path.startsWith('/games/');
  const dir = resolve(import.meta.dirname, '../..', games ? 'games' : 'srv');
  let file = resolve(dir, '.' + (games ? path.slice(6) : path));
  if (file !== dir && !file.startsWith(dir + '/')) return res.writeHead(403).end();
  try {
    if ((await stat(file)).isDirectory()) {
      if (!path.endsWith('/')) return res.writeHead(302, { location: path + '/' + url.search }).end();
      file += '/index.html';
    }
    let body = await readFile(file);
    if (testing && onlineGame.test(path)) {
      if (path.endsWith('/')) body = body.toString().replace('<script type="module"', '<script defer src="/__fixture/game.js"></script><script type="module"');
      else body = `${body}\n${await onlineFixture('boundary.js')}`;
    }
    if (testing && path === '/sdk/demo/') body = body.toString().replace('<script type="module"', '<script src="/__fixture/client.js"></script><script type="module"');
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end(); }
}
const app = createService({ local: true, staticHandler });
if (testing) app.server.on('request', req => {
  if (req.url === `${base}/saves` && req.headers['x-fixture'] === 'save') ownerCookie = req.headers.cookie;
});
const origin = await listen(app, Number(process.argv[2]) || 8766);
console.log(`${origin}/sdk/demo/`);
process.once('SIGTERM', app.close);
process.once('SIGINT', app.close);
