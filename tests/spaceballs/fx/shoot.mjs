// Capture effects on a stage of their own.
//   node tests/spaceballs/fx/shoot.mjs [--only zap,fire] [--set arena|desert|space|...] [--look night] [--q high] [--scale 1] [--at 0.1,0.4] [--out /tmp/fx] [--size 640x360] [--sheet]
//   --jobs file.json   [{ name, fx|em, set, look, at, o, cam, cast, eval }]
import '../tools/fresh.mjs';
import { mkdirSync, readFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';
import * as V0 from '../../../games/spaceballs/js/core/vocab.js';
import { extra } from '../../../games/spaceballs/js/fx/ids.js';

const A = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const [w, h] = (A.size || '640x360').split('x').map(Number), out = A.out || '/tmp/fx';
mkdirSync(out, { recursive: true });

// How each effect is best shown: [kind of staging, seconds, distance]
const AIM = 'laser zap zapGold spit skid', HEAD = 'stars bonk hearts sweat zzz notes tears anger alert question idea dizzy heartbreak greed doom gasp check', BODY = 'beamIn beamOut appear shimmer poof', FLOOR = 'dust sand scorch shockwave';
const has = (l, n) => l.split(' ').includes(n);
const WHEN = { laser: 0.05, muzzle: 0.04, impact: 0.1, clang: 0.1, flash: 0.08, sparks: 0.2, zap: 0.15, zapGold: 0.15, explode: 0.3, bigExplode: 0.6, beamIn: 0.6, beamOut: 0.6, appear: 0.6, zzz: 1.4, hearts: 1, notes: 1, smoke: 0.8, steam: 0.6, dust: 0.5, sand: 0.4, warpOut: 0.35, warpIn: 0.15, scorch: 0.8, shockwave: 0.25, firework: 0.6, confetti: 0.6, cash: 0.6, papers: 0.6, feathers: 0.7, stink: 0.8, fizzle: 0.12, tears: 0.8, debris: 0.4 };
const FAR = { explode: 9, bigExplode: 28, shockwave: 14, firework: 30, lightning: 60, warpOut: 14, warpIn: 14, searchlight: 80, vortex: 14, blow: 14, tractor: 14, sandBlow: 14, mist: 14, thrust: 9 };
function job(n, em) {
  const s = +A.scale || 1, set = A.set || 'arena', j = { name: n, set, look: A.look, [em ? 'em' : 'fx']: n, s };
  if (em) {
    j.mode = has('tractor schwartz schwartzGold flamer', n) ? 'aim' : has('aura shield electric holo siren transport zzz hearts notes stars', n) ? 'body' : has('fire smoke steam embers drip fountain candle', n) ? 'low' : has('engine engineBlue thrust', n) ? 'jet' : has('trail', n) ? 'move' : has('vortex blow', n) ? 'tall' : has('spot', n) ? 'high' : 'mid';
    j.at = A.at || 1.5;
  } else {
    j.mode = has(AIM, n) ? (n === 'spit' ? 'body' : 'aim') : has(HEAD, n) ? 'head' : has(BODY, n) ? 'body' : has(FLOOR, n) ? 'floor' : 'mid';
    j.at = A.at || WHEN[n] || 0.3;
  }
  j.d = (FAR[n] || { head: 2.6, body: 4.5, aim: 6, low: 4.5, move: 9, tall: 14, high: 10 }[j.mode] || 5) * s;
  if (n === 'candle') j.d = 0.6 * s;
  if (n === 'drip' || n === 'flies' || n === 'pour' || n === 'crumbs') j.d = 1.8 * s;
  if (n === 'skid') { j.mode = 'skid'; j.d = 10; }
  return j;
}
let jobs = A.jobs ? JSON.parse(readFileSync(A.jobs, 'utf8')).map(j => ({ ...(j.fx || j.em ? job(j.fx || j.em, !!j.em) : {}), ...j })) : [...V0.FX, ...extra.FX].map(n => job(n)).concat([...V0.EMITTERS, ...extra.EMITTERS].map(n => ({ ...job(n, true), name: 'e-' + n })));
if (A.only) { const o = A.only.split(','); jobs = jobs.filter(j => o.some(k => j.name === k || j.fx === k || j.em === k || (k.endsWith('*') && j.name.startsWith(k.slice(0, -1))))); }

const srv = await serve(0), port = srv.address().port, b = await launch();
let bad = 0; const shots = [];
try {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|WebGL/.test(m.text()))) { if (m.type() === 'error') bad++; console.log(m.type().toUpperCase(), m.text().slice(0, 2500)); } });
  await p.goto(`http://127.0.0.1:${port}/games/spaceballs/?capture=1&q=${A.q || 'high'}`);
  await p.waitForFunction('window.__CAP__', null, { timeout: 90000 });
  await p.evaluate(() => { window.__CAP__.V.fx.strict = true; });
  let opened = null;
  for (const j of jobs) {
    const t0 = Date.now(), key = `set=${j.set || 'studio'}&cast=starr,helmet&line=1${j.look ? '&look=' + j.look : ''}${j.variant ? '&variant=' + j.variant : ''}`;
    if (key !== opened) { await p.evaluate(q => window.__CAP__.open({ query: q }), key); opened = key; }
    await p.evaluate(async j => {
      const C = window.__CAP__, g = C.g, V = C.V, s = j.s || 1;
      g.emitters.clear(); V.fx.clear(); V.fx.age = 1; V.R.flashes = [];
      // skipping draws nothing, so age the flashes by hand
      if (!V.fx.aged) { V.fx.aged = true; const up = V.fx.update.bind(V.fx); V.fx.update = (dt, g) => { up(dt, g); if (V.fx.skipping) for (const f of V.R.flashes || []) f.life -= dt; }; }
      for (const q of [...g.props.values()]) if (q.id.startsWith('fxt')) q.remove();
      g.fxtStop?.(); g.fxtStop = null;
      const [a, b] = [...g.actors.values()], space = g.set.floor === null;
      const o = g.fxtO ||= { x: a.x, y: space ? 0 : g.world.ground(a.x, a.z), z: a.z };
      const P = (x, y, z = 0) => [o.x + x * s, o.y + y * s, o.z + z * s];
      a.fixed = b.fixed = true; a.place(P(0, 0), 0.3); b.place(P(-1.6, 0), Math.PI / 2); a.hide(); b.hide(); a.hold(null); b.hold(null);
      for (const q of [a, b]) { q.fx = {}; q.st = {}; q.pose('idle'); }
      let at = P(0, 1.2), to, look = P(0, 1.2), who;
      const m = j.mode;
      if (m === 'head' || m === 'body') { a.show(); who = a; at = m === 'head' ? a.head : a; look = P(0, m === 'head' ? 1.8 : 1.1); if (j.fx === 'spit') { a.face(1.2, true); to = a.rel(0, 1.4, 1); } if (j.fx === 'tears') at = a.eye; }
      if (m === 'aim') { a.place(P(1.8, 0), -Math.PI / 2); a.show(); b.show(); b.place(P(-1.8, 0), Math.PI / 2); a.pose(j.fx === 'laser' ? 'aim' : 'castHold'); if (j.fx === 'laser') a.hold('blaster'); if (j.em === 'flamer') a.hold('flamer'); if (/zap|schwartz/.test(j.fx || j.em)) a.hold('ring'); at = a.rel(0.2, 1.3, 0.5); to = b; who = j.em ? a : null; if (j.em === 'tractor') { a.hide(); b.hide(); who = null; at = P(2, 3); to = P(-2, 1); look = P(0, 1.8); } }
      if (m === 'floor') { at = P(0, 0); look = P(0, 0.6); }
      if (m === 'low') { at = P(0, j.em === 'drip' ? 1.2 : j.em === 'candle' ? 1 : 0.05); look = P(0, j.em === 'smoke' ? 1.8 : 0.8); if (j.em === 'candle') look = at; }
      if (m === 'jet') { at = P(-1, 1.2); }
      if (m === 'tall') { at = j.em === 'vortex' ? P(0, 0) : P(0, 7); to = j.em === 'vortex' ? P(0, 7) : P(0, 0); look = P(0, 3); }
      if (m === 'high') { at = P(0, 5); a.show(); to = a; look = P(0, 2.2); }
      if (m === 'skid') { at = P(3, 0); to = P(-3, 0); look = P(0, 0); }
      if (m === 'move') { const q = g.prop('fxt1', { shape: 'orb', size: [0.3, 0.3, 0.3], at: P(0, 1.5) }); let t = 0; g.fxtStop = g.every(dt => { t += dt; const r = P(Math.cos(t * 3) * 2.5, 1.5 + Math.sin(t * 5) * 0.5, Math.sin(t * 3)); [q.x, q.y, q.z] = r; }); who = q; }
      if (j.pos) at = P(...j.pos); if (j.to) to = P(...j.to); if (j.lookAt) look = P(...j.lookAt);
      if (j.model) { const q = g.prop('fxt2', { model: j.model, at: P(...(j.pos || [0, 0, 0])), st: j.st }); at = q; who = q; }
      const d = j.d || 5, el = j.el ?? 0.18, az = j.az ?? 0.25;
      C.cam(j.cam || [look[0] + Math.sin(az) * d, look[1] + d * el, look[2] + Math.cos(az) * d, ...look, 45]);
      await C.ready(); await C.skip(0.3); V.camera(0); V.sync(0);
      const opt = { scale: s, ...(to ? { to } : {}), ...(m === 'jet' ? { dir: [1, 0, 0] } : {}), ...(j.o || {}) };
      if (j.eval) await C.eval(j.eval);
      else if (j.em) g.emitter(j.em, who || at, { ...(m === 'aim' && who ? { off: [0.2, 1.3, 0.5] } : {}), ...opt });
      else if (j.fx) g.fx(j.fx, { at, ...opt });
      await C.step(1 / 60, 1);
    }, j);
    let now = 0; const times = String(j.at ?? 0.3).split(',').map(Number);
    for (const t of times) {
      const r = await p.evaluate(async d => {
        const C = window.__CAP__, F = C.V.fx.fx, info = C.V.R.r.info;
        C.V.fx.skipping = true; if (d > 0) await C.skip(d); C.V.fx.skipping = false;
        info.autoReset = false; info.reset(); await C.step(1 / 60, 1); const calls = info.render.calls; info.autoReset = true;
        return { calls, n: F.glow.g.instanceCount + F.soft.g.instanceCount + F.icon.g.instanceCount, err: C.info().errors };
      }, Math.max(0, t - now)); now = t;
      const f = `${out}/${j.name}${times.length > 1 ? '-' + t : ''}.jpg`;
      await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); shots.push(f);
      if (r.err.length) bad++;
      console.log(f, `sprites=${r.n} calls=${r.calls} ${r.err.join(';')} ${Date.now() - t0}ms`);
    }
  }
  if (A.sheet) for (let i = 0; i < shots.length; i += 16) { // contact sheets beside the stills
    const part = shots.slice(i, i + 16), q = await b.newPage({ viewport: { width: 1600, height: 225 * Math.ceil(part.length / 4) } });
    await q.setContent(`<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(4,400px)">${part.map(f => `<div style="position:relative;height:225px"><img width=400 height=225 src="data:image/jpeg;base64,${readFileSync(f).toString('base64')}"><b style="position:absolute;left:0;top:0;font:13px sans-serif;color:#ff0;background:#000a;padding:1px 4px">${f.split('/').pop().slice(0, -4)}</b></div>`).join('')}`);
    await q.screenshot({ path: `${out}/_sheet${i / 16}.jpg`, type: 'jpeg', quality: 88 }); await q.close();
  }
} finally { await b.close(); srv.close(); }
process.exit(bad ? 1 : 0);
