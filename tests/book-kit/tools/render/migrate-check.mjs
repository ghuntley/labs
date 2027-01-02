#!/usr/bin/env node
// Runs existing games on r170, on plain r188 and on r188 with the compat layer, and reports what broke.
//   node tests/book-kit/tools/render/migrate-check.mjs [game,game] [--modes r170,r188,compat] [--q medium] [--out /tmp/migrate] [--size 640x360]
// Each game is driven through its ?trailer=1 hook. Nothing in games/ is modified.
import fs from 'node:fs'; import path from 'node:path';
import { serve, launch, root } from '../shoot.mjs';

export const GAMES = {
  'red-rising': `await A.scene('21.1', { seed: 4, until: 'play', skip: 3 });`,
  'wrinkle-in-time': `await A.scene('frozen', { seed: 4, game: 'thaw', skip: 2 });`,
  'recursion': `await A.scene({ ch: 9, id: 'chase', step: 'run', at: 3 });`,
  'snow-crash': `await A.setup({ ch: 11, b: 1, skip: 2, cam: ['orbit'] });`,
  'eisenhorn': `await A.setup({ ch: 'x08', beat: 0, skip: 2 });`,
  'the-martian': `await A.setup({ beat: '2.search', warm: 0.5 });`,
  'children-of-men': `await A.scene(30, { to: 'drive', skip: 3 });`,
  'ready-player-one': `await A.setup({ ch: 8, st: 2, seed: 4, skip: 6 });`,
};
const SWAP = { r188: '/tests/book-kit/runtime/three.gl.js', compat: '/tests/book-kit/runtime/three.compat.js' };

export async function run(browser, url, game, mode, { q = 'medium', out = '/tmp/migrate', size = '640x360', setup = GAMES[game], timeout = 150000 } = {}) {
  const [width, height] = size.split('x').map(Number);
  const ctx = await browser.newContext({ viewport: { width, height } }), p = await ctx.newPage();
  const errors = new Set(), warnings = new Set();
  const note = t => { const m = /ERROR: [^\n]*/.exec(t); return (m ? 'shader ' + m[0] : t).slice(0, 300); };
  p.on('pageerror', e => errors.add(note(e.message)));
  p.on('console', m => { const t = m.text(); if (/Failed to load resource|WebSocket|GPU stall|AudioContext/.test(t)) return; if (m.type() === 'error') errors.add(note(t)); else if (m.type() === 'warning' && /THREE|kit/.test(t)) warnings.add(note(t)); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  if (SWAP[mode]) await p.route(/skyspine\/vendor\/three\.module\.min\.js/, r => r.fulfill({ contentType: 'text/javascript', body: `export * from '${SWAP[mode]}';` }));
  let shot = null, ok = false;
  try {
    await p.goto(`${url}/games/${game}/?trailer=1&q=${q}`);
    await p.waitForFunction(() => window.__TRAILER__, null, { timeout });
    await Promise.race([p.evaluate(`(async () => { const A = window.__TRAILER__; ${setup} A.skip?.(1); for (let i = 0; i < 4; i++) A.step(1 / 30); })()`), new Promise((_, j) => setTimeout(() => j(new Error('timeout')), timeout))]);
    fs.mkdirSync(out, { recursive: true }); shot = path.join(out, `${game}-${mode}.png`);
    await p.screenshot({ path: shot, timeout: 60000 }); ok = true;
  } catch (e) { errors.add(note(e.message)); }
  await ctx.close();
  return { game, mode, ok: ok && !errors.size, errors: [...errors], warnings: [...warnings], shot };
}

if (process.argv[1]?.endsWith('migrate-check.mjs')) {
  const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
  const games = a[0] && !a[0].startsWith('--') ? a[0].split(',') : Object.keys(GAMES).filter(g => fs.existsSync(path.join(root, 'games', g)));
  const out = opt('out', '/tmp/migrate'), srv = await serve(), b = await launch(), res = [];
  for (const g of games) for (const mode of opt('modes', 'r170,r188,compat').split(',')) {
    const r = await run(b, srv.url, g, mode, { q: opt('q', 'medium'), out, size: opt('size', '640x360') }); res.push(r);
    console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${g} ${mode}`); for (const e of r.errors.slice(0, 6)) console.log('   ! ' + e); for (const w of r.warnings.slice(0, 4)) console.log('   ? ' + w);
  }
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(res, null, 1));
  await b.close(); srv.close(); process.exit(0);
}
