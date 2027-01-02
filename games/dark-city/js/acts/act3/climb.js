// The stair to the roof, which grows longer the harder one climbs.
import { clamp, lerp, damp, smooth } from '../../core/util.js';
import { H, archway } from './geo.js';
import { N, S, E, W, glow, block, dressWith, tremor, flicker } from './kit.js';
import { PROF, casing, leaf, railing, pipe, gear, truss, pendant, holed } from './parts.js';
import { T } from './tuning.js';
import { live } from './shots.js';

const PITCH = T.stairPitch, MAX = T.stairRunM + T.stairGrowM;
const X0 = -1.2, X1 = 1.2, WELL = 6.5;   // wall, open side, far wall of the well
const TREAD = 0.4, RISE = TREAD * PITCH;
const OCHRE = 'ochre', TREADM = 'tread', IRON = 'paint#1e1c1a', LAMP = 0xffd8a0;
export const runOf = v => T.stairRunM + T.stairGrowM * v;
export const heightAt = z => Math.max(0, -z) * PITCH;
// A point on the flight, `d` metres up it.
export const onStair = (d, x = 0, up = 0) => [x, heightAt(-d) + up, -d];

export const def = {
  look: 'dim',
  lookOpts: { amb: [0.1, 0.1, 0.06], gnd: [0.06, 0.055, 0.03], fog: 0.022, fogH: 0, fogMax: 0.95, fogCol: [0.018, 0.018, 0.01], haze: 0.6, vol: 0.6, lampCast: 0.5, lampCol: [1, 0.9, 0.6], mid: [1.04, 1.08, 0.82], shadow: [0.9, 1.06, 1.0], meter: 0.013, con: 1.15, fill: [0.06, 0.06, 0.05] },
  env: { wear: 0.7, bake: false, probe: [0, 1.6, 2], ground: -12 },
};

// Sets how far the stair has grown, 0..1. The floor follows.
export function grow(k, v) {
  const S = k.extra.stair, L = runOf(v), y = L * PITCH;
  S.v = v;
  Object.assign(S.ramp, { z: -L / 2, hd: L / 2, y1: y, ramp: y, r: Math.hypot(X1 - X0, L) / 2 });
  Object.assign(S.land, { z: -L - 2, y0: y - 0.3, y1: y });
  Object.assign(S.end, { z: -L - 4.1, y0: y - 1, y1: y + 6 });
  k.marks.top.p = [0, y, -L - 2.5];
  const d = k.things.door; d.pos[1] = y; d.pos[2] = -L;
  const h = k.things.hold; h.pos[1] = y; h.pos[2] = -L + 1;
  k.things.lid.v = v;
}

export function build(k) {
  k.world.ground = null;
  block(k, 0.5, -0.3, 3, 4, 0.3, 6, { cam: true });
  const ramp = block(k, 0, -0.3, -8, X1 - X0, 8.3, 16, { yaw: N, ramp: 8, cam: false });
  const land = block(k, 0, 7.7, -18, X1 - X0, 0.3, 4, { cam: true });
  const end = block(k, 0, 7, -20, 4, 7, 0.2, { cam: true });
  const far = MAX + 10, tall = MAX * PITCH + 30;
  block(k, X0 - 0.1, -20, 6 - far / 2, 0.2, tall, far, { cam: true });
  block(k, X1 + 0.1, -20, -far / 2, 0.2, tall, far, { cam: false, see: true });
  block(k, 2.6, -20, 3, 0.2, tall, 6, { cam: false, see: true }); block(k, 1.9, 0, -0.1, 1.4, 3, 0.2, { cam: false, see: true });
  block(k, 0.5, -20, 6.1, 6, tall, 0.2, { cam: true });
  k.extra.stair = { ramp, land, end, v: 0, chase: false };

  // The things of the first version of this stair keep their names; `lid` carries the growth.
  for (const s of [-1, 1]) {
    k.thing('rail' + s, { at: [s * 1.4, 0, 0], move: [0, 0, 0] });
    for (let i = 0; i < 12; i++) k.thing(`post${s}_${i}`, { at: [s * 1.4, i, -i * 2], move: [0, 0, 0] });
    for (let i = 0; i < 6; i++) k.thing(`lamp${s}_${i}`, { at: [s * 1.58, 2 + i * 2, -i * 4], move: [0, 0, 0] });
  }
  k.thing('door', { at: [0, 8, -16], lift: 1.3, size: 1.2 });
  k.thing('hold', { at: [0, 8, -15], lift: 0.5, size: 1 }); // what the climber takes hold of
  const lid = k.thing('lid', { at: [0, 0, 0], move: [0, 0, 0] });
  lid.tick = (t, dt, g) => {
    const S = k.extra.stair;
    if (S.chase && g.me) { // the top keeps its distance from the climber
      const want = clamp((-g.me.p[2] + T.stairLeadM - T.stairRunM) / T.stairGrowM, 0, 1);
      if (want > t.v) t.v = Math.min(want, t.v + T.stairGrowPerSec * dt);
    }
    if (t.v !== S.v) grow(k, t.v);
  };
  k.bounds = [X0, -12, -MAX - 5, WELL, MAX * PITCH + 8, 6];
  k.mark('start', 0, 0.5, N); k.mark('f1', -0.5, 5.4, N); k.mark('f2', 1.4, 5.6, N); k.mark('half', 0, -14, N, 7); k.mark('top', 0, -18.5, N, 8);
  k.shot('up', [0.8, 1.3, 3.5], [0, 6, -12], { fov: 62 });
  grow(k, 0);
  dressWith(k, draw, { mats: ['plaster', 'wood', 'brickPainted'] });
}

function draw(D) {
  const { g, r } = D, k = D.kit;
  D.def('ochre', 'plaster', { grime: 1.3, bump: 1.2 }, 0x9a8040);
  D.def('tread', 'wood', { grime: 1.2, rough: 0.5 }, 0x5a4a3a);
  D.def('wellwall', 'brickPainted', { grime: 1.5 }, 0x5a5440);
  D.P.sub({ brass: 'paint#8a7040', iron: 'paint#26262a', matte: 'paint', enamel: 'paint', bronze: 'paint' });
  const top = MAX * PITCH + 10, far = MAX + 8;

  // ---- the long wall beside the flight and the far side of the well
  g.m(OCHRE); g.at(X0, 0, 0, E, () => g.wall(-6, -14, far, top, 0, { cuts: [20, 10] }));
  g.m('wellwall'); g.at(WELL, 0, 0, W, () => g.wall(-far, -14, 6, top, 0, { cuts: [20, 10] }));
  g.m('ochre*0.8'); g.at(0, 0, 6, N, () => { holed(g, -WELL, -X0, -14, top, [[-0.6, 1.6, 0, 2.6]]); g.m('paint#0a0a0a'); g.wall(-1.4, 0, 0.2, 2.6, -2); g.box(-1.5, 0, -2, -1.4, 2.6, 0); g.box(0.2, 0, -2, 0.3, 2.6, 0); g.box(-1.4, 2.6, -2, 0.2, 2.7, 0); g.m(TREADM); casing(g, -1.4, 0.2, 0, 2.6, 0, PROF.casing(0.14, 0.04)); });
  // foot of the stair
  g.m(TREADM); g.box(X0, -0.3, 0, 2.6, 0, 6); g.m(IRON); railing(g, [[X1, 0, 0], [2.6, 0, 0], [2.6, 0, 6]], { gap: 0.15 });
  g.m('paint#3a3020'); g.box(X0, 0, 0, X0 + 0.03, 0.25, 6, { bev: 0 });
  const p0 = pendant(g, 0.6, 5, 3, 1.8, { r: 0.25, c: LAMP, k: 5 }); g.m(IRON); g.rod([0.6, 5, 3], [0.6, top, 3], 0.01);
  D.light(p0, { color: LAMP, intensity: 8, range: 12, haze: 0.4 });
  // other flights, far down in the well and across it
  g.m('tread*0.6');
  for (let f = 0; f < 9; f++) {
    const d0 = f * 9 - 4, y0 = d0 * PITCH - 9 + (f % 2) * 3, dir = f % 2 ? 1 : -1;
    for (let i = 0; i < 18; i++) g.cb(WELL - 0.8, y0 + i * 0.2, -(d0 + 4 + dir * (i * 0.4 - 3.6)), 1.5, 0.2, 0.4, { bev: 0 });
    g.cb(WELL - 0.8, y0 + 3.4, -(d0 + 4 + dir * 4.4), 1.5, 0.25, 1.6, { bev: 0 });
    g.m(IRON); railing(g, [[WELL - 1.55, y0, -(d0 + 4 - dir * 3.6)], [WELL - 1.55, y0 + 3.6, -(d0 + 4 + dir * 3.6)]], { gap: 0.4 }); g.m('tread*0.6');
  }
  g.m('paint#080808'); g.floor(X0, -far, WELL, 6, -14); g.ceil(X0, -far, WELL, 6, top);
  // columns and pipework in the well
  g.m(IRON);
  for (let d = 4; d < MAX; d += 8) { const y = d * PITCH; g.cb(3.6, y - 16, -d, 0.3, 30, 0.3, { bev: 0 }); truss(g, [X1 + 0.2, y - 1.2, -d], [WELL, y - 1.2, -d], [X1 + 0.2, y - 0.6, -d], [WELL, y - 0.6, -d], 8, 0.06); }
  g.m('paint#4a3a2a'); pipe(g, [[WELL - 0.3, -10, 4], [WELL - 0.3, top, 4]], 0.15, { flange: false }); pipe(g, [[4.4, -3, 6], [4.4, MAX * PITCH - 3, -MAX]], 0.12, { flange: false });

  // ---- treads
  const n = Math.ceil(MAX / TREAD);
  const steps = D.many(n, G => {
    G.m(TREADM); G.box(X0, -0.05, -TREAD, X1, 0, 0.03, { bev: 0.008 });
    G.m('tread*0.7'); G.box(X0, -RISE - 0.05, -0.02, X1, -0.05, 0, { bev: 0, skip: 'tdlr' });
    G.m('paint#6a5a38'); G.box(X0 + 0.3, 0, -0.06, X1 - 0.3, 0.004, -0.02, { bev: 0, skip: 'd' });
  }, D.root, { shadow: false });
  const posts = D.many(n, G => { G.m(IRON); G.cb(0, 0, 0, 0.025, 0.95, 0.025, { bev: 0, skip: 'td' }); if (G.hi) G.cb(0, 0.45, 0, 0.045, 0.06, 0.045, { bev: 0 }); }, D.root, { shadow: false });
  // stringers, handrail and skirting stretch with the flight
  const slope = Math.atan(PITCH), hyp = Math.hypot(1, PITCH);
  const along = (fn, x, up) => { const o = D.part(fn, D.root, { at: [x, up, 0], shadow: false }); o.rotation.x = slope; return o; };
  const beams = [
    along(G => { G.m('tread*0.8'); G.box(-0.04, -0.45, -1, 0.04, 0.12, 0, { bev: 0 }); }, X1 + 0.02, 0.1),
    along(G => { G.m('tread*0.5'); G.box(X0, -0.3, -1, X1, -0.2, 0, { bev: 0 }); }, 0, 0),
    along(G => { G.m('tread#4a3020'); G.box(-0.04, -0.03, -1, 0.04, 0.03, 0, { bev: 0 }); }, X1 - 0.05, 1.15),
    along(G => { G.m('paint#3a3020'); G.box(0, -0.2, -1, 0.03, 0.3, 0, { bev: 0 }); G.m('ochre*0.7'); G.box(0, 1.1, -1, 0.03, 1.16, 0, { bev: 0 }); G.m('ochre*0.8'); G.box(0, 4.2, -1, 0.2, 4.5, 0, { bev: 0 }); }, X0, 0),
    // the rack that drives it
    along(G => { G.m('paint#5a4a30'); G.box(-0.06, -0.1, -1, 0.06, 0.1, 0, { bev: 0 }); }, X1 + 0.15, -0.6),
  ];
  // ceiling over the flight
  beams.push(along(G => { G.m('ochre*0.6'); G.box(X0, 0, -1, X1 + 0.6, 0.2, 0, { bev: 0 }); }, 0, 4.6));

  // ---- bays of wall that draw apart: a pier, a lamp, a blind door
  const BAYS = 12;
  const bays = D.many(BAYS, G => G.at(0, 0, 0, E, () => {
    G.m('ochre*0.85'); G.cb(0, -1, 0.08, 0.5, 6, 0.16, { skip: 'b' }); G.cb(0, 4.0, 0.12, 0.7, 0.3, 0.24);
    G.m('paint#6a5a38'); G.cb(0, 2.3, 0.18, 0.14, 0.3, 0.05); G.rod([0, 2.45, 0.2], [0, 2.5, 0.45], 0.015);
    G.m(glow(LAMP, 4)); G.lathe([[0.05, 0], [0.12, 0.08], [0.13, 0.16], [0.08, 0.24], [0, 0.26]], 0, 2.45, 0.45, { seg: 12 });
    G.halo(0, 2.58, 0.5, 1.3, LAMP, 0.16);
    // a blind arch between the piers
    G.at(1.5, 2.0, 0, () => { G.m('ochre*0.55'); G.poly(archway(1.0, 1.8), 0.01); G.m('ochre*0.9'); G.mould(archway(1.2, 2.0, 0.6, 12, 0, -0.1), PROF.casing(0.1, 0.05), { out: [0, 0, 1] }); G.m('paint#2a2620'); for (const x of [-0.25, 0, 0.25]) G.cb(x, 0, 0.03, 0.025, 1.7, 0.025, { bev: 0 }); });
    G.m(TREADM); G.cb(0, 4.3, 1.5, 0.2, 0.3, 3, { bev: 0 });
  }), D.root, { shadow: false });
  const lights = Array.from({ length: D.lo ? 3 : 5 }, () => D.light([0, 0, 0], { color: LAMP, intensity: 8, range: 10, dynamic: true, haze: 0.5 }));
  for (let i = 0; i < 30; i++) { const d = r.range(0, MAX); D.decal(r.pick(['crack', 'stain', 'leak', 'grime']), [X0 + 0.005, d * PITCH + r.range(1.3, 3.6), -d], [1, 0, 0], r.range(0.8, 2)); }

  // lamps across the well
  for (let d = 6; d < MAX; d += 12) { const y = d * PITCH + 1; g.at(WELL, y, -d, W, () => { g.m(glow(0xffa050, 3)); g.ball(0, 0, 0.2, 0.12, { seg: 8 }); g.halo(0, 0, 0.3, 1.8, 0xffa050, 0.2); }); }

  // ---- gears in the well
  const GEARS = 10;
  const gears = D.many(GEARS, G => { G.m('paint#6a5a38'); gear(G, 1.6, 0.25, 20, { spokes: 5 }); }, D.root, { shadow: false });
  const under = D.light([3.5, 0, 0], { color: 0xff9a40, intensity: 30, range: 16, dynamic: true, cast: false });

  // ---- the head of the stair and the door to the roof
  const head = D.on('door', G => {
    G.m(TREADM); G.box(X0, -0.3, -4, X1, 0, 0);
    G.m(IRON); railing(G, [[X1 - 0.05, 0, 0], [X1 - 0.05, 0, -4]], { gap: 0.2 });
    G.m(OCHRE); holed(G, X0, X1 + 0.6, -0.3, 5, [[0, 1.1, 0, 2.2]], -4);
    G.m('ochre*0.6'); G.box(X0, 4.4, -4, X1 + 0.6, 4.9, 0.3);
    G.m('paint#2a2a26'); G.at(0, 0, -4, () => { casing(G, -0.55, 0.55, 0, 2.2, 0, PROF.casing(0.12, 0.05)); leaf(G, -0.55, 0, 1.1, 2.2, { z: -0.05, m: 'paint#3c4038', rows: [[0.2, 1.0]], cols: 1 }); G.m(glow(0xd8e0b0, 1.4)); G.wall(-0.38, 1.2, 0.38, 2.0, 0.0); G.m('paint#2a2a26'); G.cb(0, 1.2, 0.01, 0.03, 0.8, 0.02); G.cb(0, 1.6, 0.01, 0.76, 0.03, 0.02); G.art(D.label('ROOF', 0.6, 0.2, { fg: '#e8e0c8', bg: '#2a2a26', font: 'sans' }), 0, 2.55, 0.02, 0.6, 0.2, { lit: 0.6 }); });
    G.m(glow(0xd8e0b0, 3)); G.wall(-0.55, 0, 0.55, 0.03, -3.95);
    pendant(G, 0, 4.4, -2, 1.2, { r: 0.25, c: 0xe0e8c0, k: 4, halo: 0.08 });
    G.halo(0, 1.6, -3.8, 2.0, 0xd8e0b0, 0.1);
  }, { shadow: false });
  D.light([0, 2.8, -2.2], { parent: head, color: 0xd8e0b8, intensity: 7, range: 14, cast: false, priority: 2, haze: 0.3 });
  D.shaft([0, 1.6, -3.9], { parent: head, target: [0, 0, 1], size: [0.8, 0.8], shape: 'window', color: 0xd8e0b0, intensity: 0.15, spread: 1.2 });

  let last = -1, e = 0, was = 0, puff = 0, travel = 0;
  D.tick((dt, t) => {
    const v = D.th('lid').v; if (v !== k.extra.stair.v) grow(k, v);
    const L = runOf(v), moved = last < 0 ? 0 : Math.abs(L - last);
    travel += moved;
    e = damp(e, moved > 0.002 ? 1 : 0, moved > 0.002 ? 6 : 2.5, dt);
    const cam = D.R.camera.position, cd = -cam.z;
    const bayAt = i => 3 + (i + 0.5) / BAYS * (L - 5);
    if (L !== last || e > 0.01 || was > 0.01) {
      const amp = T.stairWaveM * e * live.motion;
      for (let i = 0; i < n; i++) {
        const d = i * TREAD, out = clamp((L - d) / 2.5, 0, 1);   // the newest treads unfold from beneath the landing
        if (out <= 0) { steps.set(i, 0, -100, 0, 0, 0, 0, 0.001); posts.set(i, 0, -100, 0, 0, 0, 0, 0.001); continue; }
        const w = Math.sin(d * 0.9 - t * T.stairWaveHz * 6.283) * amp * clamp((d - cd) / 6, 0, 1);
        const y = (d + TREAD) * PITCH + w - (1 - smooth(out)) * 0.8;
        steps.set(i, 0, y, -d, 0, (1 - out) * 0.8, 0, [lerp(0.4, 1, smooth(out)), 1, 1]);
        posts.set(i, X1 - 0.05, y, -d - TREAD / 2, 0, 0, 0, [1, Math.max(0.01, smooth(out)), 1]);
      }
      steps.done(); posts.done();
      for (const b of beams) b.scale.z = L * hyp;
      for (let i = 0; i < BAYS; i++) { const d = bayAt(i); bays.set(i, X0 + tremor(t, i, e * 0.3 * live.shake), d * PITCH, -d); }
      bays.done();
      for (let i = 0; i < GEARS; i++) { const d = 2 + i * 8, s = d < L + 4 ? 1 : 0.001; gears.set(i, X1 + 0.5 + (i % 2) * 0.4, d * PITCH - 2.2 - (i % 2) * 1.5, -d, H, 0, travel * T.gearRadPerM * (i % 2 ? -1 : 1) + i, s * (i % 2 ? 0.7 : 1)); }
      gears.done();
      last = L; was = e;
    }
    // real light for the lamps nearest the eye
    const near = Array.from({ length: BAYS }, (_, i) => i).sort((a, b) => Math.abs(bayAt(a) - cd - 4) - Math.abs(bayAt(b) - cd - 4));
    lights.forEach((l, j) => { const i = near[j], d = bayAt(i); l.set({ pos: [X0 + 0.7, d * PITCH + 2.6, -d], intensity: l.i * (e > 0.1 ? flicker(t * 1.3, i, 0.5 * e) : 1) }); });
    under.set({ pos: [3.5, Math.max(0, cd) * PITCH - 4, -cd - 6], intensity: 50 + 60 * e });
    puff -= dt;
    if (e > 0.4 && puff <= 0 && dt) {
      puff = T.dustEverySec; const d = Math.min(L, cd + r.range(6, 16));
      if (r() < 0.4) D.burst('grit', [X0 + 0.3, d * PITCH + 3.5, -d], { scale: 0.6 }); else D.burst('sparks', [X1 + 0.4, d * PITCH - 0.6, -d], { scale: 0.6 });
    }
  });
  D.faces({ k: 0.6, color: 0xffe8c0, rimColor: 0xc8d8b0, rim: 0.9 });
}
