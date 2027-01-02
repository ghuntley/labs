// Plays through conversations and records the coverage chosen for each line.
//   node tests/the-dark-forest/motion/coverage.mjs out [scene ...]     (N=8 lines each, DRAW=0 to skip pictures)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { serve } from '../shots.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const [out, ...ids] = process.argv.slice(2);
const [w, h] = (process.env.SIZE || '480x270').split('x').map(Number);
const srv = await serve(resolve(process.env.ROOT || resolve(import.meta.dirname, '../../..')));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', ...(process.env.GL_ARGS ?? '--enable-unsafe-swiftshader').split(' ').filter(Boolean)] });
const p = await b.newPage({ viewport: { width: w, height: h } }); p.setDefaultTimeout(0);
let errors = 0;
p.on('pageerror', e => { errors++; console.log('error', e.stack || e.message); });
p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { errors++; console.log('error', m.text().slice(0, 1500)); } else if (m.type() === 'warning' && /stage/.test(m.text())) console.log(m.text()); });
await p.goto(`http://127.0.0.1:${srv.address().port}/games/the-dark-forest/?trailer=1&q=${process.env.Q || 'low'}`);
await p.waitForFunction('window.__TRAILER__', null, { timeout: 180000 });
mkdirSync(out, { recursive: true });
const list = ids.length ? ids : await p.evaluate(() => window.__TRAILER__.BEATS.filter(b => b.mode === 'talk').map(b => `${b.ch.n}.${b.bi}`));
for (const id of list) {
  const r = await p.evaluate(async ([id, N, draw]) => {
    const A = window.__TRAILER__, v = A.view;
    await A.scene(id, { talk: true, warm: 0.2 });
    const g = A.game, all = [...g.beat.intro, ...g.beat.tasks.flatMap(t => [...t.say, ...(t.after || [])]), ...g.beat.outro].flatMap(l => (l.a ? l.a.find(a => a.ok)?.r || [] : [l])).filter(l => l.t).slice(0, N);
    g.queue.length = 0; g.choice = null; g.line = null; g.hold = false; g.manual = false; g.say(all, true);
    v.shot = null; v.seen = 0; v.dir = null; v.snap = true;
    const rows = [];
    for (let i = 0; i < all.length && g.line; i++) {
      const l = g.line; A.skip(Math.min(1.5, g.lineDur * 0.6));
      const s = v.shot || {}, f = n => +n.toFixed(2);
      const row = { who: l.w || '-', m: l.m, kind: s.kind, size: s.size, subj: s.subj?.id, fov: Math.round(s.fov), d: f(s.focus || 0), sc: f(s.sc || 0), pos: s.pos?.toArray().map(f) };
      if (draw) { A.settle(2); row.img = v.R.canvas.toDataURL('image/jpeg', 0.85); }
      rows.push(row);
      A.skip(Math.max(0, g.lineDur - g.lineT) + 0.05);
      if (g.line === l) { g.lineT = g.lineDur + 1; A.skip(0.1); }
      if (g.line === l) break;
    }
    return rows;
  }, [id, +(process.env.N || 8), process.env.DRAW !== '0']);
  r.forEach((row, i) => { if (row.img) writeFileSync(`${out}/${id}_${i}_${row.kind || 'x'}-${row.size || ''}.jpg`, Buffer.from(row.img.split(',')[1], 'base64')); delete row.img; console.log(id, i, JSON.stringify(row)); });
}
await b.close(); srv.close();
if (errors) process.exitCode = 1;
