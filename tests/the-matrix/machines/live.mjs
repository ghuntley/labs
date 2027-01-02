// Drives every machine model and the swarm through the real view and checks the public surface.
//   node tests/the-matrix/machines/live.mjs [--q high] [--args gfx=handheld] [--webkit] [--dir /tmp/shots]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core', '/tmp/tools/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dir = arg('dir'), extra = arg('args', ''); if (dir) mkdirSync(dir, { recursive: true });
const srv = await serve(0);
const gl = existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader'];
if (extra.includes('gpu=1')) gl.push('--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader');
const browser = process.argv.includes('--webkit') ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', '--ignore-gpu-blocklist', ...gl] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errs = [];
page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /machines|compute/.test(m.text()))) errs.push(m.text().slice(0, 1500)); });
page.on('pageerror', e => errs.push(String(e.stack || e)));
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?trailer=1&q=${arg('q', 'high')}${extra ? '&' + extra : ''}`);
await page.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 180000 });

const res = await page.evaluate(async shots => {
  const T = window.__TRAILER__, V = T.V, out = [], imgs = {};
  const ok = (c, m) => out.push([!!c, m]);
  const { models } = await import('/games/the-matrix/machines/index.js');
  const L = await import('/games/the-matrix/acts/finale/lib/swarm.js');
  const run = async s => { await T.step(1 / 30, Math.round(s * 30), true); await T.settle(); await T.step(1 / 30, 2); };
  const snap = async n => { if (!shots) return; const c = document.createElement('canvas'), s = document.getElementById('scene'); c.width = s.width; c.height = s.height; await T.grab(c); imgs[n] = c.toDataURL('image/jpeg', 0.85); };
  const api = (o, keys, n) => { ok(o?.userData.machine, `${n} is the new model`); for (const k of ['set', 'update', 'state', 'body', 'dispose', ...keys]) ok(o?.userData[k] !== undefined, `${n}.${k}`); };

  await T.sandbox('sewer', { variant: 'attack', bars: false }); let g = T.app.g;
  for (const a of g.actors.values()) a.visible = false;
  T.lens(() => ({ pos: [6, 16, 40], look: [0, 14, 30], fov: 50, aperture: 0 }));
  const p = L.squid(g, [0, 14, 30], { mode: 'open' }); await run(0.2);
  const o = V.props.get(p.id)?.obj; api(o, ['laserTip'], 'sentinel');
  for (const k of ['mode', 'speed', 'eyes', 'laser', 'reach']) ok(k in o.userData.state, `sentinel state ${k}`);
  for (const m of ['swim', 'attack', 'crawl', 'open']) { p.data.mode = m; await run(0.3); ok(o.userData.state.mode === m, `mode ${m}`); }
  p.data.laser = 1; await run(0.3); await snap('sentinel'); p.data.laser = 0;
  const d = await V.model('sentinel', { mode: 'open', seed: 3 }); d.position.set(-6, 14, 30); V.root.add(d); api(d, [], 'direct sentinel');
  const c = await V.model('sentinel', { mode: 'swim', lod: 1 }); c.position.set(6, 14, 26); V.root.add(c); await run(0.3);
  d.userData.set({ mode: 'attack' }); ok(d.userData.state.mode === 'attack', 'set() applies');
  d.removeFromParent(); c.removeFromParent(); d.userData.dispose(); c.userData.dispose(); p.show(false);

  if (models.neb) {
    const s = V.props.get('ship').obj; api(s, ['marks', 'pads'], 'neb');
    ok(s.userData.pads.length === 16 && s.userData.marks.emp, 'neb pads and marks');
    for (const k of ['power', 'charge', 'hover', 'lights']) ok(k in s.userData.state, `neb state ${k}`);
    g.prop('ship').data.charge = 1; T.lens(() => ({ pos: [24, 8, 30], look: [0, 0, 0], fov: 50, aperture: 0 })); await run(0.5); await snap('neb');
    g.prop('ship').data.charge = 0; g.prop('ship').data.power = 0; await run(0.3); g.prop('ship').data.power = 1;
    const b = await V.model('neb', { origin: 'base' }); ok(Math.abs(b.userData.body.position.y - 6) < 0.5, 'neb origin base'); b.userData.dispose();
  }
  for (const [n, keys, st] of [['docbot', ['face'], { reach: 1, grip: 1, target: [0, 14, 31.8], unscrew: 0.5, plug: [0, 14.1, 32], mode: 'grip' }], ['harvester', ['lamp', 'marks', 'sacs', 'ownBeam'], { ground: 14, work: 1, speed: 1 }]]) {
    if (!models[n]) continue;
    for (const lod of [0, 1]) {
      const m = await V.model(n, { lod, seed: 2 }); api(m, keys, `${n}${lod}`); m.position.set(0, 14, 30); V.root.add(m);
      const far = n === 'docbot' ? 5 : 40; T.lens(() => ({ pos: [far * 0.6, 14 + far * 0.1, 30 + far], look: [0, 14, 30], fov: 50, aperture: 0 }));
      for (let i = 0; i < 20; i++) { m.userData.update(1 / 30, st); await T.step(1 / 30, 1, i < 19); }
      m.userData.update(1 / 30, { target: null, plug: null }); await T.step(1 / 30, 1); await snap(n + lod);
      m.removeFromParent(); m.userData.dispose();
    }
    const q = g.addProp('t_' + n, { model: n, pos: [0, 14, 30], data: {} }); q.state = 1; await run(0.3); ok(V.props.get('t_' + n)?.obj.userData.machine, `${n} as a prop`); q.show(false);
  }

  // swarm
  ok(!V.machines.current, 'no swarm for one machine');
  const sw = L.swarm(g, 12, { z: -200, v: 30 });
  T.lens(() => { const z = sw[2].pos[2]; return { pos: [13, 11, z + 12], look: [0, 8, z - 10], fov: 55, aperture: 0 }; });
  await run(0.5); const S = V.machines.current; ok(S, 'swarm attaches');
  for (let i = 0; i < 10; i++) { await T.step(1 / 30, 3, true); await new Promise(r => setTimeout(r, 30)); }
  await run(0.2); await snap('swarm'); out.push([true, `backend ${S.backend}, ${S.count} machines, ${S.visible} in view, ${T.state().calls} calls, ${T.state().tris} tris`]);
  ok(S.visible > 0, 'swarm is drawn');
  sw.forEach((q, i) => { q.pos = [q.pos[0], q.pos[1], -60 - i * 4]; }); await run(0.1);
  ok(S.flock.s[2] > -250 && S.flock.F.c[2] > -120, 'swarm follows a jump');
  g.fx('emp', { pos: [0, 8, -70], radius: 45, dur: 2 }); await run(1.5); ok(S.flock.killed, 'emp kills the swarm');
  g.swarm = false; await run(0.1); ok(!V.machines.current, 'g.swarm = false removes it');
  g.swarm = { count: 20, mode: 'orbit', target: [0, 0, 0] }; await run(0.3); ok(V.machines.current?.count === 20, 'g.swarm configures');
  g.swarm = false; const m = V.machines.swarm({ count: 10, follow: false, mode: 'stream', path: [[0, 0, -50], [0, 0, 50]] }); await run(0.3); m.kill([0, 0, 0]); await run(0.2); m.dispose();
  g.addProp('lead', { model: 'swarm', pos: [0, 10, 0], data: { count: 12 } }); await run(0.3); ok(V.props.get('lead')?.obj.userData.swarm, 'swarm prop');

  // leaving and coming back
  await T.sandbox('neb-core', { bars: false }); g = T.app.g; ok(!V.machines.current, 'swarm ends with the set');
  const i1 = L.squid(g, [-3, 3, 2], { scale: 0.55, mode: 'attack' }), i2 = L.squid(g, [-2, 3, 3], { scale: 0.55, mode: 'attack', lod: 1 });
  T.lens(() => ({ pos: [0, 2, 6], look: [-3, 3, 2], fov: 60, aperture: 0 })); await run(0.5); await snap('indoor');
  L.kill(i1, 0.4); L.kill(i2, 0.4); await run(1);
  V.sweep(); await T.sandbox('sewer', { bars: false }); L.squid(T.app.g, [0, 14, 30]); await run(0.2);
  ok(!V.faults.length, 'no faults ' + V.faults.join('; '));
  return { out, imgs };
}, !!dir);
for (const [n, u] of Object.entries(res.imgs)) writeFileSync(`${dir}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
let bad = 0; for (const [c, m] of res.out) { if (!c) bad++; if (!c || /backend/.test(m)) console.log(c ? 'ok  ' : 'FAIL', m); }
for (const e of new Set(errs)) { bad++; console.log('ERR ', e); }
console.log(`${res.out.length} checks, ${bad} failed`);
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
