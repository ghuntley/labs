// Helpers shared by the swamp chapters.
import * as K from './kit/index.js';
import { SWAMP } from './tune.js';
import { turn } from '../../engine/math.js';
import { viewFov } from '../../engine/layout.js';
export { SWAMP };

export const tmp = (g, model, at, size = [0.5, 0.5, 0.5], o = {}) => g.addProp('sv' + g.seq++, { model, at, size, ...o });
// Anchors for runtime pieces.
export const on = (a, at, off) => ({ on: a.id || a, at, ...(off ? { off } : {}) });
// The same, in the grip of a hand.
export const inPalm = (a, at, off) => ({ ...on(a, at, off), palm: true });
export const tool = (g, model, hand, tip, o = {}) => tmp(g, 'sv_tool', g.player ? g.player.pos : [0, 0, 0], [0.3, 0.3, 0.3], { data: { model, hand, tip, ...o } });
export const rope = (g, a, b, o = {}) => tmp(g, 'sv_rope', g.player ? g.player.pos : [0, 0, 0], [0.1, 0.1, 0.1], { data: { a, b, ...o } });
export const clearAway = (g, ...ps) => { for (const p of ps.flat()) if (p) g.removeProp(p); };

export const tall = g => g.aspect < 1;
// An authored shot. On tall screens it backs off (or swaps to `o.tall`) so `o.wide` metres of width still fit.
export function lens(g, from, at, fov = 40, o = {}) {
  const { wide, tall: T, push, back = 1.6, ...rest } = o;
  if (T && tall(g)) { from = T[0]; at = T[1] || at; fov = T[2] || fov; }
  else if (wide && g.aspect < 1.5) {
    const d = K.dist(from, at), need = wide / 2 / (Math.tan(viewFov(fov, g.aspect) / 114.6) * g.aspect);
    if (need > d) { const k = Math.min(back, need / d); from = K.mix3(at, from, k); const left = need / (d * k); if (left > 1) fov = Math.min(70, fov * Math.min(1.4, left)); }
  }
  return g.cam.shot({ from, at, fov, ...(push ? { to: { from: K.mix3(from, at, push) }, dur: o.dur || 4 } : {}), ...rest });
}
// The same in an actor's or mark's own frame: [right, up, forward].
export function lensAt(g, who, from, at, fov = 36, o = {}) { const s = g.spot(who), yaw = o.yaw ?? s.yaw ?? 0; const { yaw: _, ...rest } = o; return lens(g, K.offset(s.pos, yaw, ...from), K.offset(s.pos, yaw, ...at), fov, { hold: false, ...(s.actor ? { on: s.actor } : {}), ...rest }); }
// For `cams` in talk(): an authored shot.
export const fixedCam = (from, at, fov, o) => g => { lens(g, from, at, fov, { hold: false, ...o }); };
export const lensOf = (g, from, at, fov, o) => () => lens(g, from, at, fov, { blend: 0.5, ...o });

// Move an actor by hand over `sec`, easing.
export function shift(g, a, to, sec = 0.4, e = 'inOut') { const p = [...a.pos], q = g.pos(to); return g.tween(sec, u => { a.pos = K.mix3(p, q, u); }, e); }
export function turnTo(g, a, yaw, sec = 0.3) { const y0 = a.yaw, d = K.angle(yaw - y0); a.turn(null); return g.tween(sec, u => { a.yaw = y0 + d * u; }); }

// A hand goal in an actor's own frame.
export const reachTo = (a, hand, r, u, f) => { a.reach = { ...a.reach, [hand]: a.at(r, u, f) }; };
export const letGo = (...list) => { for (const a of list.flat()) if (a) { a.clasp(null); a.reach = {}; } };

// Wading about a patch of water, scooping up whatever floats within reach.
// items: props. Returns { q, got }.
export async function wade(g, a, items, o = {}) {
  const c = g.pos(o.centre || a.pos), R = o.r || 4, y = a.pos[1], need = o.need || items.length;
  const left = items.map((p, i) => ({ p, i, ph: i * 1.7, home: [...p.pos] }));
  let vx = 0, vz = 0, got = 0, last = 0;
  return K.toy(g, 'wade', { ...o, body: false }, { buttons: [], state: { got: 0 }, text: 'Wade after them with {move}',
    update(s, dt, g, i) {
      g.cam.yaw = Math.atan2(g.cam.look[0] - g.cam.pos[0], g.cam.look[2] - g.cam.pos[2]);
      const [mx, , mz] = g.moveDir();
      vx = K.follow(vx, mx * SWAMP.wadeMps, SWAMP.wadeAccelPerSec, dt); vz = K.follow(vz, mz * SWAMP.wadeMps, SWAMP.wadeAccelPerSec, dt);
      let x = a.pos[0] + vx * dt, z = a.pos[2] + vz * dt; const d = Math.hypot(x - c[0], z - c[2]);
      if (d > R) { x = c[0] + (x - c[0]) * R / d; z = c[2] + (z - c[2]) * R / d; }
      a.pos = [x, y, z]; const sp = Math.hypot(vx, vz); a.speed = sp;
      if (sp > 0.3) a.yaw = turn(a.yaw, Math.atan2(vx, vz), 7 * dt);
      last += dt;
      for (const it of [...left]) {
        const q = it.p.pos, far = K.flat(q, a.pos);
        // Stragglers drift in when the player is slow to find them.
        const pull = last > SWAMP.wadeAssistSec * 0.5 ? 0.8 : 0;
        const dx = Math.sin(s.t * 0.5 + it.ph) * SWAMP.wadeDriftMps + (a.pos[0] - q[0]) / (far || 1) * pull, dz = Math.cos(s.t * 0.4 + it.ph) * SWAMP.wadeDriftMps + (a.pos[2] - q[2]) / (far || 1) * pull;
        it.p.pos = [q[0] + dx * dt, it.home[1] + Math.sin(s.t * 2 + it.ph) * 0.02, q[2] + dz * dt]; it.p.rot[1] += dt * 0.2;
        if (far < SWAMP.wadeReachM || (last > SWAMP.wadeAssistSec && it === left[0])) {
          left.splice(left.indexOf(it), 1); got++; last = 0; s.got = got; s.p = got / need; g.score(40);
          g.counter(o.label || '', got, need); o.onGet?.(g, it.p, got, it.i);
        }
      }
      if (K.tick(s, 'rip', sp > 0.6 ? 0.45 : 1.4)) { g.fx('ripple', { pos: [x, o.water ?? y + 1.3, z], scale: 1.6 }); if (sp > 0.6) g.sound('splash', { pos: a.pos, vol: 0.25, rate: 0.8 }); }
      if (got >= need || !left.length) { g.sound('prompt_hit'); return { ...K.award(g, 1.4 - s.t / 20), got }; }
    },
    init() { g.counter(o.label || '', 0, need); },
    bot(s) { const it = [...left].sort((p, q) => K.flat(p.p.pos, a.pos) - K.flat(q.p.pos, a.pos))[0]; if (!it) return; const dx = it.p.pos[0] - a.pos[0], dz = it.p.pos[2] - a.pos[2], l = Math.hypot(dx, dz) || 1; g.steerTo(dx / l, dz / l); },
    end() { a.speed = 0; g.counter(null); } });
}
