// Mongo: a 22 m gingerbread man with passengers on his shoulders.
import { T } from './tuning.js';
import { vantage } from '../../../core/director.js';
import * as K from './kit.js';
import { HERO, npc, prop, flatDist, clamp, up } from './kit.js';

export const GIANT = { kit: 'giant', speed: T.giantSpeedMul, cam: { dist: T.giantCamM, height: 15, shoulder: 0, pitch: -0.22, fov: 58 }, data: { radius: 3.2, seats: { shoulder_l: [-3.7, 15.3, 1], shoulder_r: [3.7, 15.3, 1] } } };

// giant(g, at, { npc, look, riders, control }) -> { a, s, gi, face() }
export function giant(g, at, o = {}) {
  const ref = o.look ? 'mongo:' + o.look : 'mongo', opts = { ...GIANT, data: { ...GIANT.data }, control: o.control };
  const a = o.npc ? npc(g, 'mongo', ref, at, { data: { ...GIANT.data } }) : g.hero(ref, at, opts);
  const M = { a, s: null, gi: null, steps: 0 };
  if (o.riders !== false) { M.s = npc(g, 'shrek', HERO, a.pos); M.s.ride(a, 'shoulder_r'); }
  if (o.riders !== false && o.gingy !== false) { M.gi = npc(g, 'gingy', a.pos, { size: 1.6, data: { lift: 0.3 } }); M.gi.ride(a, 'shoulder_l'); }
  // Each footfall lands with weight.
  let acc = 0, side = 1;
  M.stop = g.every(dt => {
    if (a.gone || a.speed < 1) return; acc += a.speed * dt;
    if (acc > T.giantStepM) { acc = 0; side = -side; M.steps++; const p = a.at(side * 3, 0, 2);
      g.fx('land_dust', { pos: p, scale: 6 }); g.sound('giant_step', { pos: p, vol: 0.8, rate: 0.9 + g.rand() * 0.2 });
      const c = g.body(); const near = c ? clamp(1 - flatDist(c.pos, a.pos) / 60) : 0.5; g.shake(T.giantStrideShake * (0.4 + near)); }
  });
  // Over-the-shoulder close shot of the riders.
  M.face = (who = M.s) => {
    who.stick(); const h = who.height, out = who.mount?.seat === 'shoulder_l' ? -1 : 1, small = h < 1, look = up(who.pos, h * (small ? 0.68 : 0.4));
    const want = small ? K.offset(look, who.yaw, out * h * 1.5, h * 0.5, h * 2.4) : K.offset(look, who.yaw, out * h * 0.75, h * 0.1, h * 1.9);
    return g.cam.shot({ pos: vantage(g, look, want, { skip: [who] }), look, fov: 42, faces: [who], kind: 'close' });
  };
  if (g.stageId === 'city') {
    g.world.enable('palm', false); g.world.enable('gate', false);
    // Keep the lens over the street, clear of the rooftops.
    if (!o.npc) g.every(dt => { const c = g.cam; if (c.mode !== 'follow' || g.player !== a) return; const off = K.angle(c.yaw - Math.PI); if (Math.abs(off) > 0.2) c.yaw = K.dampAngle(c.yaw, Math.PI + Math.sign(off) * 0.2, 6, dt); });
  }
  return M;
}

// Street clutter for Mongo to flatten.
export function smashables(g, M, z0, z1, n) {
  const list = [], kinds = ['coach', 'stall', 'crates', 'coach', 'float', 'crates'];
  for (let i = 0; i < n; i++) {
    const z = z0 + ((z1 - z0) * (i + 0.5)) / n, x = [-4, 3.5, 0, 5, -5, 1.5, -2][i % 7];
    list.push(prop(g, 'smash' + i, kinds[i % kinds.length], [x, 0, z, g.rand() * 6.28], { breakable: true, surface: 'wood' }));
  }
  list.n = 0;
  const hitIt = p => { if (p.data.counted) return; p.data.counted = true; list.n++; g.counter('Flattened', list.n, list.length); };
  const off = g.on('smash', e => { if (list.includes(e.prop)) { hitIt(e.prop); g.score(40, 'smash'); g.shake(0.25); g.sound('crash', { pos: e.prop.pos, vol: 0.7, rate: 0.8 + g.rand() * 0.3 }); g.fx('debris', { pos: e.prop.pos, scale: 2.5 }); list.onSmash?.(e.prop, list.n); } });
  const tick = g.every(() => { for (const p of list) if (!p.broken && flatDist(p.pos, M.a.pos) < T.giantSmashM * 0.75) p.smash({ dir: [Math.sin(M.a.yaw), 0.5, Math.cos(M.a.yaw)], force: 14 }); });
  g.counter('Flattened', 0, n);
  list.stop = () => { tick(); off(); g.counter(null); };
  return list;
}
