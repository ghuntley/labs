import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { buildModels, vmArm } from '../../games/medieval-battlebit/js/gfx/models.js';
import { STRIDE } from '../../games/medieval-battlebit/js/gfx/mesh.js';
import { drawSoldier, drawVehicle } from '../../games/medieval-battlebit/js/gfx/pose.js';
import { View } from '../../games/medieval-battlebit/js/view.js';
import { SFX, SR, SONGS, renderSong } from '../../games/medieval-battlebit/js/synth.js';
import { Cues, CAPTIONS } from '../../games/medieval-battlebit/js/cues.js';
import { Game } from '../../games/medieval-battlebit/js/game.js';
import { Pilot } from '../../games/medieval-battlebit/js/pilot.js';
import { CLASSES, VEHICLES, WEAPONS, WID } from '../../games/medieval-battlebit/core/data.js';
import { ACT, AT, OP } from '../../games/medieval-battlebit/core/sim.js';
import { T } from '../../games/medieval-battlebit/core/tuning.js';
import { loopHub, seatClient, run } from './loop.mjs';

const dir = new URL('../../games/medieval-battlebit/', import.meta.url);
const rms = a => { let s = 0; for (const v of a) s += v * v; return Math.sqrt(s / a.length); };
const finite = (a, n = a.length) => { for (let i = 0; i < n; i++) if (!Number.isFinite(a[i])) return false; return true; };

test('shipped files stay small and every import resolves', () => {
  const files = [];
  const walk = u => { for (const d of readdirSync(u, { withFileTypes: true })) d.isDirectory() ? walk(new URL(d.name + '/', u)) : files.push(new URL(d.name, u)); };
  walk(dir);
  assert.ok(files.reduce((n, f) => n + statSync(f).size, 0) < 2e6);
  for (const f of files.filter(f => f.pathname.endsWith('.js')))
    for (const [, spec] of readFileSync(f, 'utf8').matchAll(/(?:from |import\()'(\.[^']+)'/g)) assert.ok(statSync(new URL(spec, f)).isFile(), `${spec} in ${f.pathname}`);
});

test('the hub package carries every module the shared rules import', () => {
  const nix = readFileSync(new URL('../../packages/realtime.nix', import.meta.url), 'utf8');
  const seen = new Set();
  const visit = name => {
    if (seen.has(name)) return; seen.add(name);
    assert.ok(nix.includes(`games/medieval-battlebit/core/${name}`), name);
    const src = readFileSync(new URL(`core/${name}`, dir), 'utf8');
    assert.ok(!/from '\.\.\//.test(src) && !/\bdocument\.|\bwindow\./.test(src), `${name} stays self-contained`);
    for (const [, dep] of src.matchAll(/from '\.\/([^']+)'/g)) visit(dep);
  };
  for (const [, m] of readFileSync(new URL('../../services/realtime/medieval-battlebit.mjs', import.meta.url), 'utf8').matchAll(/medieval-battlebit\/core\/([^']+)'/g)) visit(m);
});

test('models are finite and every pose draws cleanly', () => {
  const models = buildModels();
  for (let c = 0; c < 5; c++) { models['vr' + c] = vmArm(c, 1); models['vl' + c] = vmArm(c, -1); }
  for (const [k, d] of Object.entries(models)) { assert.ok(d.length > 0 && d.length / STRIDE < 30000, k); assert.ok(finite(d), k); }
  for (const c of CLASSES) for (const w of c.arms) assert.ok(models['w_' + w], w);
  for (const w of WEAPONS) if (w.proj && w.proj !== 'axe') assert.ok(models['p_' + w.proj] || models['w_' + w.proj], w.proj);
  let n = 0;
  const B = Object.fromEntries(Object.keys(models).map(k => [k, { put: (m, ...c) => { n++; if (!finite(m, 12) || !finite(c)) assert.fail(`${k} posed with NaN`); } }]));
  for (let cls = 0; cls < 5; cls++) for (const act of Object.values(ACT)) for (const alt of [false, true]) for (const actT of [0, 0.1, 0.3, 1])
    drawSoldier(B, { x: 1, y: 2, z: 3, yaw: 0.5, cls, team: cls & 1, phase: 1, move: 1, sprint: alt, act, actT, alt, alt2: alt, guard: actT === 1, crouch: alt ? 1 : 0, flash: 0, lie: actT === 0.3 ? 0.5 : 0, fallDir: 1, pitch: 0.2, lod: act % 3, time: 3, flinch: 0.5, hero: alt });
  for (const v of VEHICLES) for (const fireT of [0, 0.2, 1, 5]) for (const air of [0, 1])
    drawVehicle(B, { type: v.idx, team: 0, x: 0, y: 0, z: 0, yaw: 1, tyaw: 2, pitch: 0.1, tpitch: 0.1, roll: 0.1, speed: 10, spin: 3, fireT, time: 2, flash: 0, air, burnt: fireT === 5, rider: v.exposed ? { cls: 0, team: 0, time: 1, hero: true, flash: 0 } : null });
  assert.ok(n > 1000);
});

// The real renderer over a context that accepts everything and draws nothing.
function stubCanvas() {
  const gl = new Proxy({}, { get: (_, k) => {
    if (typeof k === 'string' && /^[A-Z_0-9]+$/.test(k)) return k;
    if (k === 'getProgramParameter') return (_, p) => p === 'ACTIVE_UNIFORMS' ? 0 : true;
    if (k === 'getExtension') return () => null;
    if (k === 'isContextLost') return () => false;
    return () => true;
  } });
  return { width: 640, height: 360, dataset: {}, getContext: () => gl };
}
let view;
function stage() { if (!view) { view = new View(stubCanvas(), 'min'); view.resize(640, 360, 1); } view.reset(); return view; }
function check(v) {
  for (const [k, b] of [...Object.entries(v.B), ...Object.entries(v.vm.b)]) if (b.count && !finite(b.inst, b.count * 16)) assert.fail(`${k} instance with NaN`);
  for (const s of [v.R.alpha, v.R.add]) if (!finite(s.d, s.n * 16)) assert.fail('particle with NaN');
  assert.ok(finite(v.R.vp, 16));
}

test('sound effects are finite, audible and unclipped', () => {
  for (const [k, make] of Object.entries(SFX)) {
    const b = make(); let peak = 0;
    for (const v of b) { if (!Number.isFinite(v)) assert.fail(k); peak = Math.max(peak, Math.abs(v)); }
    assert.ok(peak <= 1.001 && rms(b) > 0.01, `${k} peak ${peak}`);
  }
  for (const k in CAPTIONS) assert.ok(SFX[k], k);
});

test('the score loops on whole bars with a driving stem for war', () => {
  const r = renderSong('war');
  assert.ok(Math.abs(r.base.length / SR - (SONGS.war.bars * 240) / r.bpm) < 0.01);
  assert.equal(r.drive.length, r.base.length);
  assert.ok(rms(r.base) > 0.03 && rms(r.drive) > 0.03);
});

test('view and sound follow every class and engine through a fight', () => {
  const v = stage(), names = new Set();
  assert.ok(v.R.statics.length > 20);
  const cases = [[0], [1], [2], [3], [4], [2, 0], [2, 3], [2, 4], [2, 5]];
  for (const [cls, veh] of cases) {
    v.reset();
    const g = new Game({ seed: 11, cls, auto: veh === undefined }); g.autoRespawn = true;
    for (let i = 0; i < 400; i++) { if (g.me) g.me.god = true; g.sim.step(0.05); }
    g.sim.events.length = 0; g.me.god = true;
    const pilot = new Pilot({ at: veh === undefined ? 0 : AT.veh + veh, range: 120, ads: cls === 4 });
    if (veh !== undefined) { const e = g.sim.vehs[veh]; if (!e.alive) g.sim.parkVehicle(e); g.deploy(cls, AT.veh + veh); }
    g.camRay = () => v.ray || { o: g.p.eyePos(), d: g.p.aimDir() };
    const cues = new Cues(); g.take();
    for (let i = 0; i < 20 * 25; i++) {
      if (i === 100) { g.squad.renown = T.renownMax; g.sim.barrage(g.me, 0, 0); }
      if (i === 200) { const e = g.sim.vehs[9]; if (e.alive) g.sim.hurtVehicle(e, 1e5, g.me, WID.keg, true); }
      g.update(0.05, pilot.input(g, 0.05));
      const evs = g.take(); v.handle(g, evs);
      for (const q of cues.frame(g, evs, 0.05, v.cam)) { assert.ok(SFX[q.name], q.name); assert.ok(q.vol > 0 && q.rate > 0.3 && Math.abs(q.pan) <= 1); names.add(q.name); }
      v.frame(g, 0.05, { skip: i % 50 !== 0 });
      if (i % 20 === 0) check(v);
    }
    assert.ok(g.p.stats.swings + g.p.stats.shots > 0, `case ${cls}/${veh} fought`);
  }
  for (const n of ['swing0', 'xbow', 'cannon', 'repeater', 'bow', 'tick', 'killmark', 'gallop', 'ballista', 'catapult', 'flap', 'coin']) assert.ok(names.has(n), n);
});

test('view and sound follow death, the end and a live battle', async () => {
  const v = stage(), g = new Game({ seed: 3, limitS: 12 }), cues = new Cues();
  const tick = (g, n) => { for (let i = 0; i < n; i++) { g.update(0.05); const e = g.take(); v.handle(g, e); cues.frame(g, e, 0.05, v.cam); v.frame(g, 0.05, { skip: true }); } check(v); };
  tick(g, 10); g.me.shieldT = 0; g.me.hp = 5; g.sim.hurt(g.me, 50, g.sim.men[60], WID.sword); tick(g, 20);
  g.sim.cmd(g.me, OP.GIVEUP); tick(g, 60); tick(g, 200); assert.ok(g.ended);

  const hub = loopHub({ warmup: 20 }), c = await seatClient(hub, 'a', new Game({ seed: 1, cls: 3 })), pl = new Pilot();
  c.input = (g, dt) => pl.input(g, dt);
  const take = c.game.take.bind(c.game); c.game.take = () => { const e = take(); v.handle(c.game, e); cues.frame(c.game, e, 0.05, v.cam); return e; };
  run(hub, [c], 15, i => { v.frame(c.game, 0.05, { skip: true }); if (i % 30 === 0) check(v); });
  assert.ok(c.game.live); c.link.leave(); tick(c.game, 10);
});

test('broken walls topple whole before they burst', () => {
  const v = stage(), g = new Game({ seed: 4, spectate: true }), gr = v.map.groups.find(q => q.kind === 'tower');
  const cam = { x: gr.x - 20, y: gr.y + 8, z: gr.z, yaw: -Math.PI / 2, pitch: 0, fov: 60 };
  v.frame(g, 0.05, { override: cam, skip: true });
  const ids = []; for (let i = gr.first; i < gr.first + gr.n; i++) ids.push(...(g.sim.world.damage(i, 1e6) || []));
  g.sim.broke(ids, null); g.drain(); v.handle(g, g.take());
  v.frame(g, 0.05, { override: cam, skip: true });
  assert.ok(v.falls.length > 3 && v.R.loose.n > 0 && finite(v.structs.buf, v.R.loose.n * 11));
  for (let i = 0; i < 70; i++) v.frame(g, 0.05, { override: cam, skip: true });
  assert.equal(v.falls.length, 0); assert.ok(v.R.loose.hide); check(v);
});
