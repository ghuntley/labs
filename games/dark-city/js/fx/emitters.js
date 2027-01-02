// Continuous sources.
import * as THREE from '../vendor/three.js';
import { S, O, M, D, tint, vel, DUST, SMOKE, SOOT, STEAM, WATER } from './recipes.js';
import { PALETTE } from './tuning.js';
import { vec, dirOf, col, num, clamp, objOf, attached, shown, wob, NONE } from './util.js';

// size: natural width in metres. rate: particles a second at that size. warm: seconds simulated ahead on the first frame.
// area: the rate follows the area covered. box: default [w,h,d] proportions.
// cap: beyond this multiple of the natural size the source spreads out instead of swelling; `more` limits the extra rate.
export const EMITTERS = {
  steam: { size: 0.5, rate: 16, warm: 2.5, cap: 2.2, more: 1.6, tick(fx, e) {
    const { K, rand: R } = fx, [x, y, z] = e.at(e.wide ? 1 : 0.5);
    if (e.wide && !e.hasDir) { // vapour lifting off a broad warm surface
      const p = K.puff(x, y + 0.2, z, R.range(1.2, 2.2), R.range(4, 6.5), e.c || STEAM, 0.075 * e.thick, 2.2);
      p.shape = S.MIST; p.aspect = 1.5; p.rot = R.s(0.3); p.spin = R.s(0.1);
      vel(p, R.s(0.15), R.range(0.15, 0.4), R.s(0.15)); p.drag = 0.3; p.turb = 0.12; p.wind = 0.3; p.fin = 0.35; p.fout = 0.6; p.frame = 5 + R.int(3); p.erode = 0.15; p.erode1 = 0.5;
      if (R() < 0.5) { const q = fx.P.spawn(S.WISP, x, y + 0.5, z, R.range(3, 5), 1.0, 2.4); tint(q, e.c || STEAM); q.a = 0.12 * e.thick; q.aspect = 0.8; q.rot = R.s(0.2); vel(q, 0, 0.35, 0); q.fin = 0.4; q.wind = 0.3; }
      return;
    }
    const k = e.g, v = K.cone(e.dir, 0.16), gust = 0.75 + 0.5 * wob(e.t * 1.7, e.seed * 9);
    const sp = R.range(1.4, 2.4) * Math.sqrt(k) * gust * (e.hasDir ? 1.8 : 1);
    const p = K.puff(x, y, z, 0.3 * k * R.range(0.8, 1.2), R.range(2.4, 3.6), e.c || STEAM, 0.2 * e.thick, 5);
    vel(p, v[0] * sp, v[1] * sp, v[2] * sp); p.drag = 0.8; p.grav = -0.5; p.turb = 0.9 * Math.sqrt(k); p.wind = 0.8; p.fin = 0.1; p.fout = 0.75; p.frame = 2 + R.int(6); p.erode = 0.12; p.erode1 = 0.7; p.spin = R.s(0.8);
  } },
  smoke: { size: 1, rate: 8, warm: 7, cap: 4, more: 1.6, tick(fx, e) {
    // A column: dense and narrow at the foot, billowing and paling as it climbs, the whole of it swaying together.
    const { K, rand: R } = fx, k = e.g, [x, y, z] = e.at(0.6), c = e.c || [0.22, 0.215, 0.21], v = K.cone(e.dir, 0.14);
    const tall = e.k > 3 ? 1 + Math.min(2.5, (e.k - 3) * 0.35) : 1, q = Math.sqrt(k) * tall;
    const sway = wob(e.t * 0.5, e.seed * 7) * 0.35 * q, sway2 = wob(e.t * 0.43, e.seed * 3 + 5) * 0.35 * q, surge = 0.8 + 0.35 * wob(e.t * 1.1, e.seed);
    const sp = R.range(1.2, 1.9) * q * surge, thin = R() < 0.25;
    const p = K.puff(x, y, z, 0.8 * k * Math.sqrt(tall) * R.range(0.75, 1.25) * (thin ? 1.3 : 1), R.range(5, 7.5) * Math.sqrt(tall) * (tall > 1 ? 1.25 : 1), c, (thin ? 0.2 : 0.42) * e.thick, thin ? 5 : 4.2);
    tint(p, c, R.range(0.8, 1.1), c, 1.7);
    vel(p, v[0] * sp + sway, v[1] * sp, v[2] * sp + sway2); p.drag = 0.22; p.grav = -0.14 * q; p.turb = 0.3 * k; p.wind = 1 + (tall - 1) * 1.5; p.fin = 0.1; p.fout = 0.6; p.spin = R.s(0.3); p.erode1 = 0.75;
    if (thin) { p.frame = 4 + R.int(4); p.erode = 0.2; p.turb *= 1.8; }
  } },
  mist: { size: 8, box: [1, 0.15, 1], rate: 4, area: true, most: 3.5, warm: 8, tick(fx, e) {
    const { rand: R, P } = fx, [x, y, z] = e.at(1), s = clamp(Math.max(e.w, e.d) * 0.35, 1.2, 9);
    const p = P.spawn(S.MIST, x, Math.max(y, e.floor + s * 0.15), z, R.range(7, 11), s * R.range(0.8, 1.2), s * 1.5);
    tint(p, e.c || [0.8, 0.84, 0.86]); p.a = (e.w > 20 ? 0.07 : 0.13) * e.thick; p.aspect = 2; p.rot = R.s(0.12); p.fin = 0.35; p.fout = 0.45; p.frame = 5 + R.int(3);
    vel(p, e.hasDir ? e.dir[0] * 0.4 : 0.12, 0.01, e.hasDir ? e.dir[2] * 0.4 : 0.05); p.wind = 0.3; p.erode = 0.1; p.erode1 = 0.4;
  } },
  motes: { size: 4, box: [1, 0.7, 1], rate: 24, area: true, most: 3, warm: 6, near: 14, tick(fx, e) {
    const { K, rand: R } = fx, [x, y, z] = e.at(1), k = clamp(e.w / 8, 1, 2.2);
    const p = K.mote(x, y, z, R.range(0.012, 0.026) * k, R.range(4, 8), e.c || [1, 0.9, 0.75], R.range(0.8, 2.2));
    vel(p, R.s(0.04), R.s(0.03), R.s(0.04)); p.turb = 0.06; p.drag = 0.5; p.fin = 0.3; p.flick = 0.7;
    if (e.hasDir) vel(p, e.dir[0] * 0.15 + p.vx, e.dir[1] * 0.15 + p.vy, e.dir[2] * 0.15 + p.vz);
  } },
  rain: { size: 8, box: [1, 0, 1], rate: 260, area: true, warm: 1, tick(fx, e) {
    const { rand: R, P } = fx, [x, , z] = e.at(1), top = e.h > 0.5 ? e.p[1] + e.h / 2 : Math.max(e.p[1], e.floor + 6), fl = e.floorAt(x, z);
    const sp = fx.T.rainSpeedMs * R.range(0.85, 1.15), d = e.hasDir ? e.dir : [0.08, -1, 0.03], life = Math.max(0.1, (top - fl) / (sp * -Math.min(-0.2, d[1])));
    const p = P.spawn(S.STREAK, x - d[0] * sp * life, top, z - d[2] * sp * life, life, 0.012);
    vel(p, d[0] * sp, d[1] * sp, d[2] * sp); p.mode = O.STRETCH; p.aspect = 0.045; tint(p, e.c || [0.7, 0.78, 0.85], 1.6); p.a = 0.35; p.fin = 0.05; p.fout = 0.02;
    if (R() < 0.25) p.onEnd = fx.rainLand;
  } },
  drips: { size: 0.3, rate: 1.6, warm: 0, fixed: true, tick(fx, e) {
    const { K, rand: R } = fx, [x, y, z] = e.w > 0.31 || e.boxed ? e.at(1) : e.p, fl = e.floorAt(x, z);
    const p = K.drop(x, y, z, 0, -0.2, 0, R.range(0.016, 0.024), 4, fl); p.drag = 0.05; p.aspect = 0.02; p.a = 0.9;
    if (e.c) tint(p, e.c);
    p.t = 0; p.onEnd = fx.dripLandP;
  } },
  fire: { size: 0.8, rate: 22, warm: 1.5, cap: 2.6, more: 2.2, light: { c: [1, 0.5, 0.18], i: 16, r: 10 }, tick(fx, e) {
    const { K, rand: R } = fx, k = e.g, broad = e.boxed || e.k > 2.6, [x, y, z] = e.at(broad ? 1 : 0.8, true), q = Math.sqrt(k);
    const sz = clamp(1.0 * k, 0.12, 4) * R.range(0.7, 1.25) * (e.boxed ? clamp(1.2 / k + 0.5, 0.4, 1.5) : 1) * (broad && !e.boxed ? 1.3 : 1);
    const y0 = broad && !e.boxed ? y + R() * e.w * 0.12 : y;
    const p = K.flame(x, y0 + sz * 0.36, z, sz, R.range(0.45, 0.85) * (broad ? 1.3 : 1), (e.rate > 1.5 ? 0.75 / Math.sqrt(e.rate / 1.5) : 0.75) * e.thick);
    if (broad) { p.aspect = 0.8; p.seed = 0.5 + R() * 0.5; }
    if (e.c) tint(p, e.c, 1.2, e.c, 0.7);
    const cx = (e.p[0] - x) * (broad ? 0.15 : 1.2), cz = (e.p[2] - z) * (broad ? 0.15 : 1.2);
    vel(p, cx + e.dir[0] * 0.8 * q, (e.dir[1] * 0.9 + 0.3) * q * R.range(0.7, 1.3), cz + e.dir[2] * 0.8 * q); p.wind = 0.25;
    if (e.hasDir) { p.ax = e.dir[0]; p.ay = e.dir[1]; p.az = e.dir[2]; }
    const r = R() * (broad ? 1.6 : 1);
    if (r < 0.22) { const m = K.mote(x, y0 + sz * 0.5, z, R.range(0.016, 0.03) * q, R.range(1, 2.4), [1, 0.5, 0.12], 5); tint(m, [1, 0.5, 0.12], 5, [0.8, 0.1, 0.02], 1.5); vel(m, R.s(0.5), R.range(1.2, 2.8) * q, R.s(0.5)); m.turb = 2.5; m.drag = 0.6; m.flick = 0.8; m.wind = 0.8; }
    else if (r < 0.4 && e.o.smoke !== false && k > 0.3) { const s = K.puff(x, y0 + sz * 0.8, z, sz * 0.7, R.range(3, 5), SOOT, 0.4 * e.thick, 4.5); tint(s, [0.3, 0.16, 0.08], 1, SOOT, 1.8); vel(s, R.s(0.2), R.range(1, 1.8) * q, R.s(0.2)); s.grav = -0.15; s.drag = 0.3; s.wind = 1; s.fin = 0.2; s.turb = 0.4; }
    else if (r < 0.52) { const g = K.halo(x, y0 + sz * 0.4, z, sz * 3, 0.5, e.c || PALETTE.fire, 0.1); g.fin = 0.4; g.fout = 0.6; }
    else if (broad && r < 0.62) { const b = K.fireball(x, y0 + sz * 0.5, z, sz * 0.6, R.range(0.8, 1.3), 0.35, sz * 1.2); vel(b, 0, 2 * q, 0); b.drag = 1; b.fin = 0.2; }
  }, draw(fx, e) {
    if (fx.level >= 1 && e.k > 0.4) fx.Dz.sprite(D.HAZE, [e.p[0], e.p[1] + e.g * 1.5, e.p[2]], Math.min(8, e.k * 1.1), { bend: 0.012, age: e.t, seed: e.seed, aspect: 0.7, pull: 0 });
  } },
  embersRise: { size: 1.5, rate: 22, warm: 3, cap: 1, more: 3, tick(fx, e) {
    const { K, rand: R } = fx, [x, y, z] = e.at(1, !e.boxed), c = e.c || [1, 0.45, 0.1], k = clamp(Math.sqrt(e.k), 1, 2.5);
    const m = K.mote(x, e.k > 3 && !e.boxed ? y + R.s(e.w * 0.15) : y, z, R.range(0.018, 0.04) * k, R.range(2, 4.5), c, 5); tint(m, c, 5, [c[0] * 0.8, c[1] * 0.25, c[2] * 0.2], 1.2);
    const sp = R.range(0.6, 1.8) * Math.sqrt(k); vel(m, e.dir[0] * sp + R.s(0.3), e.dir[1] * sp, e.dir[2] * sp + R.s(0.3)); m.turb = 1.6; m.drag = 0.4; m.flick = 0.8; m.wind = 0.8; m.fin = 0.1;
  } },
  bubbles: { size: 0.3, rate: 14, warm: 2, cap: 1, more: 2, tick(fx, e) {
    const { rand: R, P } = fx, [x, y, z] = e.at(1, true), w = fx.waterAt(x, z);
    const top = w && w.y > y ? w.y : y + (e.boxed ? e.h : clamp(1.5 + e.w, 1.5, 2.6)), sp = R.range(0.3, 0.7), s = R.range(0.015, 0.045) * (R() < 0.1 ? 1.8 : 1) * clamp(e.k * 0.6, 1, 1.8);
    const p = P.spawn(S.BUBBLE, x, y, z, Math.max(0.2, (top - y) / sp), s * 0.7, s * (0.6 + sp));
    tint(p, e.c || [0.8, 0.95, 1]); p.a = 0.8; vel(p, 0, sp, 0); p.turb = 0.8; p.fin = 0.05; p.fout = 0.03;
    if (w && R() < 0.15) p.onEnd = fx.bubblePop;
  } },
  caustics: { size: 4, box: [1, 0, 1], rate: 0, custom: 'caustics' },
  sparksLoop: { size: 0.2, rate: 1.4, warm: 0, fixed: true, tick(fx, e) {
    // an electrical fault: irregular spits with dark gaps between
    const { K, rand: R } = fx, [x, y, z] = e.p, c = e.c || PALETTE.spark, d = e.hasDir ? e.dir : [0, -0.3, 0], n = K.n(R.range(6, 22), 3);
    for (let i = 0; i < n; i++) {
      const v = K.cone(d, e.hasDir ? 0.6 : 2.5), sp = R.range(1, 5);
      const p = K.spark(x, y, z, v[0] * sp, v[1] * sp + 0.5, v[2] * sp, R.range(0.4, 1.2), c, 0.014); p.floor = e.floor; p.bounce = 0.3; p.t = -R() * 0.15;
    }
    const f = fx.flashK(0.3);
    K.glow(x, y, z, 0.4, 0.15, [0.8, 0.85, 1], 3 * f); fx.light(e.p, c, 10 * f, 0.15, 5);
    if (fx.T.on.arcs && R() < 0.6) { const b = R.ball(); fx.Rb.arc(R, e.p, [x + b[0] * 0.3, y + b[1] * 0.3, z + b[2] * 0.3], { k: 3 * f, w: 0.03, life: 0.1 }); }
    e.acc -= R() * 1.2;
  } },
  spiralAura: { size: 1.6, rate: 22, warm: 1.5, tick(fx, e) {
    const { K, rand: R } = fx, c = e.c || PALETTE.tune, r = e.w / 2, h = e.boxed ? e.h : e.w * 1.2, [x, y, z] = e.p;
    const m = K.mote(x, y, z, R.range(0.02, 0.045) * Math.sqrt(e.k), R.range(1.6, 2.6), c, 1.8);
    const arm = R.int(2) * Math.PI;
    m.motion = M.ORBIT; m.cx = x; m.cy = y; m.cz = z; m.m0 = e.t * 1.5 + arm + R.s(0.3); m.m1 = 2.4; m.m2 = r * R.range(0.85, 1.05); m.m3 = -m.m2 * 0.6 / m.life; m.vy = h / m.life;
    m.x = x + Math.cos(m.m0) * m.m2; m.z = z + Math.sin(m.m0) * m.m2;
  }, draw(fx, e) {
    const c = e.c || PALETTE.tune, a = e.fade * Math.min(1.5, e.rate);
    fx.Dz.sprite(D.SPIRAL, [e.p[0], e.floor < e.p[1] - 0.5 ? e.p[1] : e.floor + 0.04, e.p[2]], e.w * 0.75, { n: [0, 1, 0], c, k: 1.4, a, bend: 0.05, age: e.t, seed: e.seed });
    fx.Dz.sprite(D.LENS, [e.p[0], e.p[1] + e.w * 0.5, e.p[2]], e.w * 0.7, { c, k: 0.5, a: a * 0.7, bend: 0.035, age: e.t, seed: e.seed, aspect: 0.8 });
  } },
  tuneAura: { size: 1.6, rate: 24, warm: 1.5, tick(fx, e) {
    const { K, rand: R } = fx, c = e.c || PALETTE.tune, r = e.w / 2, [x, y, z] = e.p, g = y - e.floor < 1.5 ? e.floor : y;
    if (R() < 0.6) K.grit(x, g, z, r, 1 / Math.max(0.15, fx.pk), { rise: 0.5 + r * 0.6, hang: 1.6, size: 0.02 * Math.sqrt(Math.max(1, e.k)) });
    else { const a = R() * 6.283, d = r * R(); const m = K.mote(x + Math.cos(a) * d, g + R() * 0.3, z + Math.sin(a) * d, 0.035, R.range(1.5, 2.5), c, 1.4); vel(m, 0, R.range(0.3, 0.8), 0); m.turb = 0.4; }
    if (R() < 0.12) { const p = K.puff(x + R.s(r), g + 0.1, z + R.s(r), 0.4 * Math.sqrt(e.k) + 0.2, 2.5, DUST, 0.12, 2); vel(p, 0, 0.3, 0); p.fin = 0.3; }
  }, draw(fx, e) {
    const c = e.c || PALETTE.tune, a = e.fade * Math.min(1.5, e.rate), h = e.boxed ? e.h : e.w;
    fx.Dz.sprite(D.LENS, [e.p[0], e.p[1] + h * 0.5, e.p[2]], Math.max(h, e.w) * 0.75, { c, k: 0.8, a, bend: 0.05, age: e.t, seed: e.seed, aspect: clamp(e.w / h, 0.4, 2.5) });
    const ph = (e.t * 0.6) % 1;
    fx.Dz.sprite(D.RIPPLE, [e.p[0], e.p[1] + h * 0.5, e.p[2]], Math.max(h, e.w) * 0.9, { c, k: 0.5, a: a * Math.sin(ph * Math.PI), bend: 0.05, phase: ph, age: e.t, seed: e.seed });
  } },
  haze: { size: 6, box: [1, 0.5, 1], rate: 2.5, area: true, warm: 8, tick(fx, e) {
    const { rand: R, P } = fx, [x, y, z] = e.at(1), s = clamp(Math.max(e.w, e.d) * 0.6, 1.5, 12);
    const p = P.spawn(S.MIST, x, y + (e.boxed || e.centred ? 0 : e.h / 2), z, R.range(8, 12), s, s * 1.3);
    tint(p, e.c || [0.75, 0.75, 0.72]); p.a = 0.09 * e.thick; p.aspect = 1.6; p.rot = R.s(0.3); p.fin = 0.4; p.fout = 0.5; p.frame = 6 + R.int(2); p.emit = e.c ? 0.15 : 0;
    vel(p, e.hasDir ? e.dir[0] * 0.2 : 0.06, e.hasDir ? e.dir[1] * 0.2 : 0.02, e.hasDir ? e.dir[2] * 0.2 : 0.03);
  }, draw(fx, e) {
    if (e.o.heat || e.o.shimmer) fx.Dz.sprite(D.HAZE, [e.p[0], e.p[1] + e.h / 2, e.p[2]], Math.max(e.w, e.h) * 0.6, { bend: 0.015, a: e.fade, age: e.t, seed: e.seed });
  } },
  ash: { size: 8, box: [1, 0.6, 1], rate: 30, area: true, warm: 6, tick(fx, e) {
    const { rand: R, P } = fx, [x, y, z] = e.at(1);
    const p = P.spawn(S.FLAKE, x, y + e.h / 2, z, R.range(5, 8), R.range(0.025, 0.055));
    tint(p, e.c || [0.7, 0.68, 0.66], R.range(0.5, 1.3)); vel(p, R.s(0.1), -R.range(0.4, 0.8), R.s(0.1)); p.turb = 0.8; p.drag = 0.3; p.grav = 0.15; p.spin = R.s(3); p.wind = 0.8; p.fin = 0.1; p.fout = 0.2;
    if (R() < 0.06) { p.emit = 1; p.shape = S.GLOW; tint(p, [1, 0.4, 0.1], 3); p.flick = 0.8; }
  } },
  seaSpray: { size: 4, box: [1, 0.1, 0.25], rate: 1.2, warm: 1, fixed: true, tick(fx, e) {
    // bursts of spume thrown up where a wave strikes
    const { K, rand: R } = fx, [x, y0, z] = e.at(1, true), k = clamp(e.k, 0.4, 2), d = e.hasDir ? e.dir : [0, 1, 0], c = e.c || [0.9, 0.93, 0.95];
    const w = fx.waterAt(x, z), y = w && Math.abs(w.y - y0) < 3 ? w.y : y0;
    for (let i = 0, n = K.n(10, 3); i < n; i++) {
      const v = K.cone(d, 0.5), sp = R.range(2, 6) * k;
      const p = K.puff(x + R.s(0.6 * k), y, z + R.s(0.6 * k), R.range(0.5, 1) * k, R.range(1.2, 2.4), c, 0.24, 3.2);
      vel(p, v[0] * sp, v[1] * sp, v[2] * sp); p.drag = 1.6; p.grav = 2.2; p.wind = 1.2; p.frame = 4 + R.int(4); p.erode = 0.25; p.erode1 = 0.8; p.t = -R() * 0.2;
    }
    for (let i = 0, n = K.n(30, 5); i < n; i++) {
      const v = K.cone(d, 0.6), sp = R.range(3, 8) * Math.sqrt(k);
      const p = K.drop(x + R.s(0.5 * k), y, z + R.s(0.5 * k), v[0] * sp, v[1] * sp, v[2] * sp, R.range(0.02, 0.05), 1.8, y - 0.5); p.t = -R() * 0.2; p.a = 0.6;
    }
  } },
  dustFall: { size: 1.5, box: [1, 0, 0.3], rate: 40, warm: 1.5, tick(fx, e) {
    // sift and trickle from a shaken ceiling or ledge
    const { K, rand: R } = fx, gate = wob(e.t * 1.3, e.seed * 10);
    if (gate < -0.25 && R() < 0.8) return;
    const lane = Math.floor(R() * 4), u = ((lane * 0.618 + e.seed) % 1) - 0.5;
    let x = e.p[0] + u * e.w + R.s(0.04), z = e.p[2] + R.s(e.d / 2), fl = e.floor, k = 1;
    const y = e.p[1], c = e.c || DUST;
    if (e.boxed && e.d > 3 && e.w > 3) { // around the outside of a building
      const side = (lane + Math.floor(e.t * 0.7)) % 4, sg = side & 1 ? 1 : -1;
      if (side < 2) { x = e.p[0] + u * e.w; z = e.p[2] + sg * (e.d / 2 + 0.3); } else { x = e.p[0] + sg * (e.w / 2 + 0.3); z = e.p[2] + u * e.d; }
      fl = fx.groundAt(x, z, y - 0.5); k = 4;
    }
    const h = clamp(y - fl, 0.5, 40), r = R();
    if (r < 0.55) { const p = K.chip(x, y, z, R.range(0.012, 0.03) * k, 3, c.map(v => v * 0.8)); vel(p, R.s(0.1), -R(), R.s(0.1)); p.floor = fl; p.life = Math.min(3.5, Math.sqrt(2 * h / 9.8) + 0.6); }
    else if (r < 0.85) { const p = K.streak(x, y, z, 0, -1.5 * Math.sqrt(k), 0, R.range(0.05, 0.14) * k, 0.25 * Math.sqrt(k), Math.min(2.5, Math.sqrt(2 * h / 5)), c, 0.35); p.grav = 5; p.drag = 0.5; }
    else { const p = K.puff(x, y - R() * h * 0.6, z, 0.3 * k, R.range(1.5, 2.5), c, 0.16, 3); vel(p, 0, -1.2 * Math.sqrt(k), 0); p.drag = 1; p.fin = 0.3; }
  } },

  // extras
  pour: { size: 0.1, rate: 60, warm: 0.5, tick(fx, e) {
    // a stream of water from a spout or pipe
    const { K, rand: R } = fx, [x, y, z] = e.at(1, true), d = e.hasDir ? e.dir : [0, -1, 0], sp = (e.o.speed || 2.5) * R.range(0.9, 1.1), v = K.cone(d, 0.06), fl = e.floorAt(x, z);
    const p = K.drop(x, y, z, v[0] * sp, v[1] * sp, v[2] * sp, clamp(e.w * 0.35, 0.015, 0.4) * R.range(0.6, 1.2), 4, Math.min(fl, e.floorAt(x + d[0] * 2, z + d[2] * 2)));
    p.aspect = 0.06; p.a = 0.55; if (e.c) tint(p, e.c);
    if (R() < 0.12) p.onEnd = fx.pourLand;
    if (e.w > 0.5 && R() < 0.3) { const q = K.puff(x, y, z, e.w * 0.6, 1.2, e.c || WATER, 0.35, 2.2); vel(q, v[0] * sp, v[1] * sp, v[2] * sp); q.grav = 9; q.drag = 0.3; }
  } },
  cigarette: { size: 0.02, rate: 10, warm: 2, fixed: true, tick(fx, e) {
    const { rand: R, P } = fx, [x, y, z] = e.p;
    const p = P.spawn(S.WISP, x, y + 0.03, z, R.range(2, 3), 0.04, 0.3); tint(p, e.c || [0.7, 0.72, 0.78]); p.a = 0.22; p.aspect = 0.6; p.rot = R.s(0.3);
    vel(p, wob(e.t * 2, 1) * 0.05, 0.28, wob(e.t * 2, 2) * 0.05); p.turb = 0.25; p.drag = 0.5; p.fin = 0.15; p.wind = 0.2; p.seed = (e.t * 0.05) % 1;
  } },
};
export const EALIASES = { embers: 'embersRise', sparks: 'sparksLoop', fog: 'mist', drip: 'drips', dust: 'dustFall', spray: 'seaSpray', spiral: 'spiralAura', aura: 'tuneAura', tune: 'tuneAura', flames: 'fire', waterfall: 'pour', stream: 'pour' };

const _v = new THREE.Vector3();

class Emitter {
  constructor(fx, name, def, o) {
    this.fx = fx; this.name = name; this.def = def; this.o = {}; this.local = [0, 0, 0]; this.p = [0, 0, 0]; this.ldir = [0, 1, 0]; this.dir = [0, 1, 0];
    this.acc = 0; this.t = 0; this.fade = 0; this.on = true; this.seed = fx.rand(); this.rate = 1; this.c = null; this.parent = null; this.hasDir = false; this.cold = true; this.floor = 0;
    this.thick = Math.min(1.8, 1 / Math.sqrt(Math.min(1, fx.pk))); // fewer sprites, each a little denser
    this._a = [0, 0, 0];
    this.resize(o.size);
    this.set(o);
    this.place();
    if (def.light && o.light !== false) this.lamp = fx.lamp(this.p, this.c || def.light.c, def.light.r * Math.sqrt(Math.min(this.k, 9)));
    if (def.custom) this.custom = fx.customEmitter(def.custom, this);
  }
  resize(size) {
    const d = this.def, b = d.box || [1, 0.2, 1];
    this.boxed = Array.isArray(size);
    if (this.boxed) { this.w = num(size[0], d.size); if (size.length === 2) { this.h = d.size * b[1]; this.d = num(size[1], d.size); } else { this.h = num(size[1], 1); this.d = num(size[2], d.size); } }
    else { const s = Math.max(0.01, num(size, d.size)); this.w = s * b[0]; this.h = s * b[1]; this.d = s * b[2]; }
    this.k = this.boxed ? clamp(Math.sqrt(this.w * this.d) || this.w, 0.05, 50) / d.size : this.w / d.size;
    if (this.boxed && !d.area && !d.box) this.k = clamp(Math.min(this.w, this.d) / d.size, 0.3, 3);
    // `g` is how much each particle grows; past the cap growth is slow and the source is `wide`
    this.g = d.cap && this.k > d.cap ? d.cap * Math.sqrt(Math.sqrt(this.k / d.cap)) : this.k;
    this.wide = this.boxed ? this.w * this.d > 12 : !!d.cap && this.w >= 4 && this.k > d.cap * 2;
  }
  set(o = {}) {
    Object.assign(this.o, o);
    if (o.pos) vec(o.pos, this.local, this.local);
    if ('parent' in o) this.parent = objOf(o.parent);
    if (o.size !== undefined) this.resize(o.size);
    if (o.scale !== undefined) this.resize(this.def.size * o.scale);
    // rate multiplies the natural rate; values far above that are read as particles per second
    if (o.rate !== undefined) { const r = Math.max(0, num(o.rate, 1)); this.rate = r > 8 && this.def.rate ? Math.min(6, r / this.def.rate) : r; }
    if ('color' in o) this.c = col(o.color, null);
    if (o.dir) { this.ldir = dirOf(o.dir); this.hasDir = true; }
    if (o.on !== undefined) this.paused = !o.on;
    this.place();
    this.custom?.set?.(o);
  }
  place() {
    if (this.parent) {
      this.parent.updateWorldMatrix(true, false);
      _v.set(...this.local).applyMatrix4(this.parent.matrixWorld); this.p[0] = _v.x; this.p[1] = _v.y; this.p[2] = _v.z;
      _v.set(...this.ldir).transformDirection(this.parent.matrixWorld); this.dir[0] = _v.x; this.dir[1] = _v.y; this.dir[2] = _v.z;
    } else for (let i = 0; i < 3; i++) { this.p[i] = this.local[i]; this.dir[i] = this.ldir[i]; }
  }
  floorAt(x, z) { const g = this.fx.groundAt(x, z, this.p[1] + 0.2), w = this.fx.waterAt(x, z); return w && w.y <= this.p[1] + 0.5 && g < w.y + 0.6 ? w.y : g; }
  // random point in the source; `flat` keeps to its base
  at(k = 1, flat = false) {
    const R = this.fx.rand, a = this._a;
    let u = R.s(0.5), w = R.s(0.5);
    if (!this.boxed) { const an = R() * 6.283, r = Math.sqrt(R()) * 0.5; u = Math.cos(an) * r; w = Math.sin(an) * r; }
    a[0] = this.p[0] + u * this.w * k; a[2] = this.p[2] + w * this.d * k;
    a[1] = this.p[1] + (flat ? 0 : this.boxed ? R.s(0.5) * this.h : this.def.area ? (this.centred ? R.s(0.5) : R()) * this.h : R.s(0.5) * this.h * k);
    const N = this.def.near;
    if (N && this.w > N * 2.5) { // a hall full of motes: keep them where they can be seen
      const c = this.fx.camPos, f = this.fx.camDir;
      a[0] = clamp(c[0] + f[0] * N * 0.6 + u * N * 2, this.p[0] - this.w / 2, this.p[0] + this.w / 2);
      a[2] = clamp(c[2] + f[2] * N * 0.6 + w * N * 2, this.p[2] - this.d / 2, this.p[2] + this.d / 2);
      a[1] = clamp(c[1] + R.s(N * 0.4), this.floor, Math.max(this.floor + 1, this.p[1] + this.h));
    }
    return a;
  }
  get perS() {
    const d = this.def; if (!d.rate) return 0;
    let r = d.rate * this.rate;
    if (d.area) r *= clamp((this.w * this.d) / (d.size * d.size * (d.box ? d.box[2] : 1)), 0.15, d.most || 6);
    else if (this.boxed && !d.fixed) r *= clamp(Math.sqrt(this.w * this.d) / d.size, 0.5, 5);
    else if (d.more && this.k > 1) r *= Math.min(d.more, Math.sqrt(this.k));
    if (!d.fixed) r *= this.fx.pk * (this.fx.P.room < 0.2 ? 0.3 : 1);
    return r;
  }
  update(dt) {
    const fx = this.fx;
    if (this.parent) { if (!attached(this.parent, fx.R.scene)) { if (this.seen) { this.stop(); } } else this.seen = true; this.place(); }
    this.fade = clamp(this.fade + (this.on && !this.paused ? dt * 2 : -dt * 2.5), 0, 1);
    const c = fx.camPos, far = Math.hypot(this.p[0] - c[0], this.p[1] - c[1], this.p[2] - c[2]) - Math.max(this.w, this.d, this.h);
    const vis = far < fx.T.cullDistanceM * (this.k > 4 ? 2 : 1) && (!this.parent || shown(this.parent));
    if (this.lamp) {
      const L = this.def.light, fl = 0.8 + 0.25 * wob(this.t * 9, this.seed) + 0.1 * wob(this.t * 23, this.seed + 1);
      this.lamp.set(this.p[0], this.p[1] + 0.5 * this.g + 0.2, this.p[2], vis ? L.i * Math.min(6, this.k) * Math.min(2, this.rate) * fl * this.fade : 0, this.c || L.c);
    }
    if (this.custom) { this.custom.update(dt, vis); this.t += dt; return; }
    if (!vis) { this.cold = true; return; }
    this.floor = this.floorAt(this.p[0], this.p[2]);
    if (!(this.floor > -1e5)) this.floor = this.p[1] - 10;
    this.centred = this.name === 'motes' || this.name === 'haze' ? this.p[1] - this.floor > 1 : false;
    if (this.on && !this.paused && this.rate > 0) {
      if (this.cold) {
        this.cold = false;
        if (this.def.warm && this.o.warm !== false) this.prewarm();
        else if (this.def.fixed) this.acc = 0.7 + this.seed * 0.3;
      }
      this.run(dt);
      if (this.def.draw && fx.T.on.distortion && dt > 0) this.def.draw(fx, this);
    }
    this.t += dt;
  }
  run(dt) {
    this.acc += this.perS * dt;
    let n = 0;
    while (this.acc >= 1 && n < 200) { this.acc -= 1; this.def.tick(this.fx, this, n++); }
    if (n >= 200) this.acc = 0;
  }
  // Fill the air at once, so that a scene does not open on smoke just starting.
  prewarm() {
    const P = this.fx.P, steps = 12, h = this.def.warm / steps;
    this.fade = 1;
    for (let i = 0; i < steps; i++) {
      const s0 = P.live.length; this.run(h); this.t += h;
      const adv = this.def.warm - (i + 0.5) * h;
      for (let j = s0; j < P.live.length; j++) advance(P.live[j], adv, P.wind);
    }
  }
  stop() { this.on = false; }
  get done() { return !this.on && this.fade <= 0; }
  dispose() { this.lamp?.remove(); this.lamp = null; this.custom?.dispose(); this.custom = null; }
}

function advance(p, t, W) {
  const n = 6, h = t / n;
  for (let i = 0; i < n; i++) {
    p.t += h; if (p.t >= p.life) { p.onEnd = null; return; } if (p.t < 0) continue;
    if (p.motion === M.ORBIT) { p.m0 += p.m1 * h; p.m2 = Math.max(0, p.m2 + p.m3 * h); p.cy += p.vy * h; p.x = p.cx + Math.cos(p.m0) * p.m2; p.z = p.cz + Math.sin(p.m0) * p.m2; p.y = p.cy; continue; }
    const d = Math.exp(-p.drag * h); p.vx *= d; p.vy = p.vy * d - (p.motion === M.HANG ? 0 : p.grav * h); p.vz *= d;
    if (p.motion === M.HANG) { const e = Math.exp(-3 * h); p.vx *= e; p.vy *= e; p.vz *= e; }
    p.x += (p.vx + W[0] * p.wind) * h; p.y += (p.vy + W[1] * p.wind) * h; p.z += (p.vz + W[2] * p.wind) * h; p.rot += p.spin * h;
    if (p.y < p.floor) { p.t = p.life; p.onEnd = null; return; }
  }
}

export class Emitters {
  constructor(fx) { this.fx = fx; this.list = []; }
  add(name, o = {}) {
    const key = EMITTERS[name] ? name : EALIASES[name];
    if (!key) { this.fx.unknown('emitter', name); return NONE; }
    const e = new Emitter(this.fx, key, EMITTERS[key], o || {});
    this.list.push(e);
    const h = { name: key, obj: e.custom?.obj || null, get alive() { return e.on; }, set(p) { if (e.on) e.set(p); return h; }, stop() { e.stop(); }, remove() { e.stop(); e.fade = 0; } };
    return h;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]; e.update(dt);
      if (e.done) { e.dispose(); this.list.splice(i, 1); }
    }
  }
  clear() { for (const e of this.list) { e.on = false; e.dispose(); } this.list.length = 0; }
}
