// Terse helpers for spawning particles.
import * as THREE from '../vendor/three.module.min.js';
import { SPR } from './atlas.js';
import { LIT, SMOKE, FIRE, GLOW, FACE, STRETCH, FLAT, PLANE, UPRIGHT, TUMBLE, AXIS } from './particles.js';
import { TUNE } from './tune.js';

export const real = p => p !== NULL;
export { SPR, LIT, SMOKE, FIRE, GLOW, FACE, STRETCH, FLAT, PLANE, UPRIGHT, TUMBLE, AXIS };

const cache = new Map(), tmp = new THREE.Color();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  if (c.isColor) return [c.r, c.g, c.b];
  let v = cache.get(c); if (!v) { tmp.set(c); cache.set(c, v = [tmp.r, tmp.g, tmp.b]); }
  return v;
}
const NULL = {};

export function createKit(P, r, R) {
  const K = {
    r, P, R, keep: false, clear: false, q: 1, floor: -1e4,
    // count scaled by tier
    n: c => { const x = c * K.q; return Math.max(c > 0 ? 1 : 0, Math.floor(x + r())); },
    rr: (a, b) => a + (b - a) * r(),
    pick: l => l[Math.floor(r() * l.length)],
    // unit vector in a cone around d
    cone(d, spread) {
      let x = d[0] + (r() * 2 - 1) * spread, y = d[1] + (r() * 2 - 1) * spread, z = d[2] + (r() * 2 - 1) * spread; const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
    },
    ball() { const y = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s, y, Math.sin(a) * s]; },

    // spawn(sprite, x, y, z, life, s0, s1) -> particle (or a dummy when full)
    p(spr, x, y, z, life, s0, s1 = s0) {
      const p = P.add(); if (!p) { NULL.f = -1; return NULL; }
      p.f = typeof spr === 'string' ? SPR[spr] : spr; p.x = x; p.y = y; p.z = z; p.life = life; p.s0 = s0; p.s1 = s1; p.keep = K.keep || p.keep; p.clear = K.clear || p.clear;
      return p;
    },
  };
  return K;
}

// Chainable-free setters operating on a particle.
export const v = (p, x, y, z) => { p.vx = x; p.vy = y; p.vz = z; return p; };
export const vd = (p, d, s) => { p.vx = d[0] * s; p.vy = d[1] * s; p.vz = d[2] * s; return p; };
export const col = (p, c, k = 1) => { c = rgb(c); p.r = c[0] * k; p.g = c[1] * k; p.b = c[2] * k; return p; };
export const col2 = (p, c, k = 1) => { c = rgb(c); p.r1 = c[0] * k; p.g1 = c[1] * k; p.b1 = c[2] * k; return p; };
export const set = (p, o) => Object.assign(p, o);
// lit, alpha blended
export const lit = (p, c, a = 1) => { col(p, c); p.shade = LIT; p.add = 0; p.a = a; return p; };
export const glow = (p, c, k = 2, a = 1) => { col(p, c, k); p.shade = GLOW; p.add = 1; p.a = a; return p; };
// solid but self-lit (cartoon stars, notes)
export const toon = (p, c, k = 1.2, a = 1) => { col(p, c, k); p.shade = GLOW; p.add = 0; p.a = a; return p; };

export function smoke(K, x, y, z, life, s0, s1, c = '#8a8580', a = .6) {
  const p = K.p(SPR.smoke0 + 16 * Math.floor(K.r() * 3), x, y, z, life, s0, s1);
  col(p, c); p.shade = SMOKE; p.add = 0; p.a = a; p.anim = 1; p.rot = K.r() * 6.283; p.spin = (K.r() - .5) * .8; p.ease = 2; p.fin = .12; p.fout = .6; p.drag = 1.5;
  if (K.floor > -9e3) p.floor = K.floor;
  return p;
}
// heat ~1, kind 0 fire, 1 gold, 2 blue, 3 green
export function fire(K, x, y, z, life, s0, s1, heat = 1, k = 1, kind = 0) {
  const p = K.p(SPR.fire0 + 16 * Math.floor(K.r() * 3), x, y, z, life, s0, s1);
  p.shade = FIRE; p.r = heat; p.g = TUNE.fireGlow * k; p.b = kind; p.r1 = heat * .6; p.g1 = p.g * .8; p.b1 = kind;
  p.add = .2; p.anim = 1; p.rot = K.r() * 6.283; p.spin = (K.r() - .5) * 2; p.ease = 2; p.fin = .08; p.fout = .45; p.a = .9;
  return p;
}
export function flame(K, x, y, z, life, s, asp = 1.3, k = 1, kind = 0) {
  const p = K.p(SPR.flame0 + 16 * Math.floor(K.r() * 2), x, y + s * asp * .42, z, life, s, s * .8);
  p.shade = FIRE; p.r = 1.75; p.g = TUNE.fireGlow * 1.2 * k; p.b = kind; p.r1 = 1.35; p.g1 = p.g; p.b1 = kind;
  p.add = .3; p.anim = 1.3; p.loop = 1; p.face = UPRIGHT; p.asp = asp; p.fin = .2; p.fout = .5; p.a = .9;
  return p;
}
export function spark(K, x, y, z, d, speed, life, c = '#ffb050', k = 6, w = .03) {
  const p = glow(vd(K.p('streak', x, y, z, life, w, w * .5), d, speed), c, k);
  p.face = STRETCH; p.asp = .035; p.grav = 6; p.drag = 1.5; p.fin = 0; p.fout = .6; return p;
}

export function ember(K, x, y, z, s, rise = 1.5, life = 2) {
  const p = glow(K.p('ember', x, y, z, life * K.rr(.5, 1.3), .07 * Math.max(.6, Math.sqrt(s)) * K.rr(.6, 1.4), .015), '#ffa040', 6);
  col2(p, '#ff3008', 3); v(p, K.rr(-.4, .4), rise * K.rr(.6, 1.4), K.rr(-.4, .4));
  return set(p, { turb: 4, twinkle: 16, drag: .4, wind: .3, fin: .05 });
}
export function plume(K, x, y, z, s, c, a, rise = 1.2, life = 4, size = 1) {
  const p = smoke(K, x, y, z, life * K.rr(.8, 1.2), .4 * size * s, 2.2 * size * s * K.rr(.8, 1.2), c, a);
  v(p, K.rr(-.15, .15), rise * K.rr(.8, 1.2), K.rr(-.15, .15));
  return set(p, { drag: .12, wind: .3, turb: .25, fin: .12, fout: .7, ease: 2 });
}

export function spatter(K, x, y, z, s = 1) {
  for (let i = 0, N = K.n(10); i < N; i++) {
    const p = glow(vd(K.p('blob', x, y, z, 1.6, K.rr(.08, .2) * s, .06 * s), K.cone([0, 1, 0], .45), K.rr(3, 7) * Math.sqrt(s)), '#ffb040', 5);
    col2(p, '#ff3008', 3); set(p, { face: STRETCH, asp: .03, grav: 9.8, floor: y, hit: 2, fin: 0, fout: .1, soft: false });
  }
  set(glow(K.p('ring_soft', x, y + .05, z, .9, .3 * s, 2.5 * s), '#ffa030', 2, .8), { face: FLAT, ease: 2, fin: 0, fout: 1 });
  set(glow(K.p('glow', x, y + .4 * s, z, .6, 2.5 * s), '#ff6010', 1.2, .7), { fin: .1, fout: .9 });
  const b = fire(K, x, y + .3 * s, z, .6, .6 * s, 1.4 * s, 1, .8); v(b, 0, 1.5, 0);
}
