// Continuous effects. Each recipe is { init(F, L), step(F, L, dt), end(F, L), far, global }.
// L: { e, o, p, prev, vel, to, dir, len, s, k, t, dt, c, tinted, who, thing, target, vol(), lamp(), n(), every() }
import * as THREE from '../gfx/three.js';
import { G, S, O } from './sprites.js';
import { I } from './icons.js';
import { RB, jag } from './ribbons.js';
import { SCAR } from './debris.js';
import { span } from './volumes.js';
import { weather } from './weather.js';
import { col } from './particles.js';
import { GREEN, GOLD, JAM, dustColor } from './bursts.js';
import { FXT, rand, rr, rs, pick } from './tuning.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const A = V(), B = V(), C = V(), D = V(), T1 = V(), T2 = V(), UP = V(0, 1, 0), XA = V(1, 0, 0);
const WHITE = new THREE.Color(1, 1, 1);
const sat = v => Math.min(1, Math.max(0, v));
const slow = s => Math.min(2.6, Math.max(0.7, s ** 0.22));
const flick = (t, ph = 0) => 0.5 + 0.25 * Math.sin(t * 11 + ph) + 0.15 * Math.sin(t * 17.3 + ph * 2) + 0.1 * Math.sin(t * 5.1 + ph * 3);
const basis = d => { T1.crossVectors(d, Math.abs(d.y) < 0.95 ? UP : XA).normalize(); T2.crossVectors(d, T1); };
const tint = (L, c) => { L.c = col(L.e.color ?? c); L.hot = L.c.clone().lerp(WHITE, 0.5); L.glow = L.c.clone().multiplyScalar(2.2); };
const along = (L, u, out = A) => out.copy(L.prev).lerp(L.p, u);
const between = (L, u, out = A) => out.copy(L.p).lerp(L.to, u);
const put = (P, i, v) => { P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; };
const dustC = dustColor;
// Strobing eases into a steady glow as the player turns flashes down.
const strobe = (F, v, rest = 0.6) => rest + (v - rest) * F.flashK;
const E = {};

// ------------------------------------------------------------------ fire and air
E.fire = {
  init(F, L) {
    tint(L, 0xff8030); L.ph = rand() * 10;
    L.tongues = Array.from({ length: L.s < 0.5 ? 2 : F.k < 0.6 ? 3 : 5 }, (_, i) => ({ a: i * 2.4, r: i ? rr(0.12, 0.26) : 0, h: i ? rr(0.4, 0.6) : 0.75, seed: rand() }));
    // set torches usually have a light of their own nearby
    const lit = L.o.light === false || (L.o.light === undefined && (L.o.set || L.o.own) && F.litNear(L.p, 3.5));
    if (!lit && L.lamp(L.c, 0, FXT.fireLightRangeM * Math.sqrt(Math.max(0.3, L.s)))) L.light.fire = !L.tinted;
  },
  step(F, L) {
    const { p, s, k } = L, g = s * (0.35 + 0.65 * k), fl = flick(L.t, L.ph), mode = L.tinted ? 2 : 0, c = L.tinted ? L.c : WHITE;
    for (const q of L.tongues) {
      const w = 0.85 + 0.3 * flick(L.t * 0.7, q.seed * 20);
      F.glow.push(p.x + Math.cos(q.a) * q.r * g, p.y - 0.08 * g, p.z + Math.sin(q.a) * q.r * g, q.h * g * w, c.r, c.g, c.b, k, G.flame, 0, 0.8, q.seed, O.up, 0, 0, 0, 1.2, 0, mode, 0);
    }
    const haze = 1 - 0.6 * F.env.sunlit; F.dot(G.glow, p.x, p.y + 0.45 * g, p.z, 1.5 * g, L.c, (0.35 + 0.15 * fl) * haze, k, 0, 1, 0, 0, 0, 0.3 * g);
    const f = F.floorAt(p.x, p.y + 0.3, p.z);
    if (p.y - f < 0.8 * s) F.flat(G.glow, p.x, f + 0.04, p.z, 1.5 * g, L.c, (0.5 + 0.2 * fl) * haze, k);
    if (L.light) { L.light.pos.set(p.x, p.y + 0.9 * Math.max(0.5, s), p.z); L.light.i = (L.o.i ?? FXT.fireLightI * Math.min(3, Math.max(0.3, s))) * k * (0.8 + 0.35 * strobe(F, fl, 0.5)); }
    const T = slow(s);
    for (let i = L.n(14); i--;) F.G(G.fire, p.x + rs(0.18 * g), p.y + 0.25 * g, p.z + rs(0.18 * g), { vx: rs(0.15 * g) + L.vel.x * 0.3, vy: rr(1.2, 2.2) * g / T, vz: rs(0.15 * g) + L.vel.z * 0.3, color: c, b0: 1.2, e0: 0.3, b1: 0.15, e1: 0.75, b2: mode, s0: 0.26 * g, s1: 0.12 * g, life: rr(0.4, 0.7) * T, fin: 0.15, spin: rs(2), a: 0.7 });
    for (let i = L.n(s < 0.5 ? 1.5 : 5, 1); i--;) F.G(G.dot, p.x + rs(0.2 * g), p.y + 0.5 * g, p.z + rs(0.2 * g), { vx: rs(0.6 * g), vy: rr(1.5, 3.5) * g / T, vz: rs(0.6 * g), turb: 3 * g, drag: 0.6, color: L.tinted ? L.c : 0xff7020, i: 6, s0: 0.014 * Math.max(0.6, s), s1: 0.004 * s, life: rr(0.8, 1.8), tw: 14 });
    if (L.o.smoke !== false && s >= 0.5) for (let i = L.n(2.5, 2); i--;) F.S(S.smoke, p.x + rs(0.2 * g), p.y + 1.1 * g, p.z + rs(0.2 * g), { vx: rs(0.2), vy: rr(1, 1.6) * g / T, vz: rs(0.2), color: 0x3a3430, a: 0.22 * k, s0: 0.3 * g, s1: 1.3 * g, life: 3 * T, fin: 0.2, spin: rs(0.4), e1: 0.6, wind: F.env.indoor ? 0 : 0.4, b0: 0.25, e0: 0 });
  },
};

E.candle = {
  init(F, L) { tint(L, 0xffa040); L.ph = rand() * 10; if (L.o.light) L.lamp(L.c, 0, 3 * L.s); },
  step(F, L) {
    const { p, s, k } = L, fl = flick(L.t * 0.6, L.ph), c = L.tinted ? L.c : WHITE, sw = Math.sin(L.t * 3 + L.ph) * 0.003 * s;
    F.glow.push(p.x + sw, p.y - 0.01 * s, p.z, 0.035 * s * (0.9 + 0.2 * fl) * k, c.r, c.g, c.b, 1, G.flame, 0, 0.45, 0.3, O.up, 0, 0, 0, 1.1, 0, L.tinted ? 2 : 0, 0);
    F.dot(G.orb, p.x + sw, p.y + 0.015 * s, p.z, 0.006 * s, L.hot, 4, k);
    F.dot(G.glow, p.x, p.y + 0.03 * s, p.z, 0.12 * s, L.c, 0.4 + 0.2 * fl, k);
    if (L.light) { L.light.pos.set(p.x, p.y + 0.1, p.z); L.light.i = 1.5 * k * (0.8 + 0.3 * fl); }
  },
};

E.embers = {
  init(F, L) { tint(L, 0xff6a20); },
  step(F, L) {
    const { p, s } = L, r = (L.o.r ?? 0.5) * s;
    for (let i = L.n(14); i--;) F.G(G.dot, p.x + rs(r), p.y + rs(r * 0.3), p.z + rs(r), { vx: rs(0.4 * s), vy: rr(0.8, 2.2) * s, vz: rs(0.4 * s), turb: 2.2 * s, drag: 0.4, color: L.tinted ? L.hot : 0xff7a20, color1: L.tinted ? L.c : 0xff3a08, i: 4.5, i1: 2.2, s0: rr(0.012, 0.022) * s, s1: 0.005 * s, life: rr(1, 2.2), tw: rr(8, 18), fin: 0.1, wind: F.env.indoor ? 0 : 0.3 });
  },
};

E.smoke = {
  warm: 3,
  init(F, L) { tint(L, F.env.space ? 0x8a8488 : 0x504a46); if (L.thing) L.cull = FXT.cullM * 3; },
  step(F, L, dt) {
    const { s, k } = L, T = slow(s), moved = L.prev.distanceTo(L.p), sp = moved / Math.max(dt, 1e-3), fast = sp > 6 * s;
    const dens = Math.max(0.2, F.k * (L.lod ?? 1) * Math.min(2, k));
    // a moving source lays a continuous trail; when puffs cannot be laid close enough together, each one grows to bridge the gap
    const rate = fast ? Math.min(60, 6 + sp / (0.5 * s)) : 9, n = L.n(rate);
    const gap = fast ? Math.min(3 * s, sp / (rate * dens) * 1.3) : 0;
    for (let i = 0; i < n; i++) {
      const u = (i + rand()) / n; along(L, u);
      const d = L.aim ? L.dir : null, age = fast ? (1 - u) * dt : 0;
      const wisp = (fast || F.env.sunlit > 0.5) && rand() < (fast ? 0.7 : 0.35); // loose wisps knit the billows together
      const carry = fast ? 0.08 : 0.15;
      const vx = rs(0.3 * s) + (d ? d.x * 2 * s : 0) + L.vel.x * carry, vy = (F.env.space ? rs(0.4) : rr(1.1, 1.8)) * s / T + (d ? d.y * 2 * s : 0) + L.vel.y * carry, vz = rs(0.3 * s) + (d ? d.z * 2 * s : 0) + L.vel.z * carry;
      F.S(wisp ? S.wisp : S.smoke, A.x + rs(0.2 * s) + vx * age, A.y + rs(0.1 * s) + vy * age, A.z + rs(0.2 * s) + vz * age, { vx, vy, vz, age,
        color: L.c, a: (L.o.a ?? 0.5) * k * (gap > 0.5 * s ? 0.6 : fast ? 1 : 0.7), s0: Math.max(gap, (wisp ? 0.5 : 0.4) * s) * rr(0.8, 1.2), s1: Math.max(gap * 1.8, rr(1.6, 2.4) * s), ease: 1.5, life: (fast ? 2.2 : 4.5) * T * rr(0.8, 1.2), fin: fast ? 0.03 : 0.08, drag: fast ? 1 : 0.15, spin: rs(0.3), b1: 0.05, e1: 0.55, b0: L.o.heat ?? 0, e0: 0, wind: F.env.indoor || F.env.space ? 0 : 0.35, turb: 0.2 * s });
    }
  },
};

E.steam = {
  init(F, L) {
    tint(L, 0xe6eaf0);
    // steam from a statue's ears jets outward
    if (!L.aim && !L.o.dir) { const j = F.jetAt(L.p); if (j) L.jet = j; }
  },
  step(F, L) {
    const { p, s, k } = L, d = L.aim ? L.dir : L.jet, T = slow(s), sp = (d ? 4 : 1.6) * s / T;
    for (let i = L.n(d ? 18 : 12); i--;) {
      const v = sp * rr(0.7, 1.2);
      F.S(i % 3 ? S.smoke : S.wisp, p.x + rs(0.06 * s), p.y, p.z + rs(0.06 * s), { vx: (d ? d.x * v : 0) + rs(0.35 * s), vy: (d ? d.y * v : v) + rs(0.3 * s), vz: (d ? d.z * v : 0) + rs(0.35 * s), grav: -0.8 * s / T, drag: d ? 1.8 / T : 0.6,
        color: L.c, a: 0.45 * k, s0: (d ? 0.12 : 0.22) * s, s1: rr(0.9, 1.4) * s, ease: 2, life: rr(1.2, 2) * T, fin: 0.1, spin: rs(0.8), b1: 0.05, e1: 0.6, turb: 0.5 * s });
    }
  },
};

E.sparks = {
  init(F, L) { tint(L, 0xffa040); L.next = 0; L.burst = 0; },
  step(F, L, dt) {
    const { p, s, k } = L;
    if (L.o.steady) { for (let i = L.n(40); i--;) F.sparks(p, { n: 1 / F.k, color: L.hot, color1: L.c, s, speed: 4, dir: L.aim ? L.dir : null, spread: 0.4 }); F.dot(G.glow, p.x, p.y, p.z, 0.3 * s, L.c, 3, k); return; }
    L.next -= dt;
    if (L.next <= 0 && k > 0.05) { L.next = rr(0.4, 1.1) / Math.max(0.3, k); L.burst = rr(0.15, 0.4); F.flashAt(p, L.c, 0.4 * s, 0.15, 4); F.light(p, L.c, 6 * s, 6 * s, 0.2); }
    if (L.burst > 0) {
      L.burst -= dt;
      for (let i = L.n(70); i--;) F.sparks(p, { n: 1 / F.k, color: L.hot, color1: L.tinted ? L.c : 0xff4010, s, speed: 3.5, life: 0.9, dir: L.aim ? L.dir : null, spread: 0.5 });
      F.dot(G.glow, p.x, p.y, p.z, 0.25 * s, L.c, 3, 0.6 + 0.4 * rand());
      if (rand() < 0.4) F.arc(p, B.set(p.x + rs(0.15 * s), p.y + rs(0.15 * s), p.z + rs(0.15 * s)), L.hot, 0.015 * s, 1, { forks: 0, levels: 3, jagK: 0.3 });
    }
  },
};

// ------------------------------------------------------------------ magic
E.glitter = {
  init(F, L) { tint(L, GOLD); },
  step(F, L, dt) {
    const { s, k } = L, moved = L.prev.distanceTo(L.p), speed = moved / Math.max(dt, 1e-3), r = (L.o.r ?? 0.5) * s;
    const n = L.n(28 + Math.min(120, speed / s * 12));
    for (let i = 0; i < n; i++) {
      along(L, rand());
      const big = rand() < 0.3, sp = speed > 1 ? 0.5 : 1;
      F.G(big ? G.glint : G.dot, A.x + rs(r * sp), A.y + rs(r * sp), A.z + rs(r * sp), { vx: rs(0.3 * s), vy: F.env.space ? rs(0.3 * s) : rr(-0.1, 0.4) * s, vz: rs(0.3 * s), grav: F.env.space ? 0 : 0.25 * s, drag: 1,
        color: rand() < 0.5 ? L.c : L.hot, i: 5, s0: (big ? rr(0.12, 0.24) : rr(0.016, 0.035)) * s, s1: 0, life: rr(0.6, 1.5), tw: rr(8, 20), rot: rr(-0.2, 0.2), fade: 'hold', fin: 0.15 });
    }
    F.dot(G.glow, L.p.x, L.p.y, L.p.z, r * 1.3, L.c, 0.35, k);
  },
};

// The extent of whatever an emitter wraps.
function extent(F, L) {
  const w = L.who, th = L.thing;
  if (w) { L.base = L.base || V(); L.base.set(w.x, w.y + (w.seat || 0), w.z); L.h = (w.head.y - L.base.y) * 1.05; L.r = Math.max(0.3 * w.scale, Math.min(w.r, w.h * 0.25) * 1.3) * L.s; }
  else if (th && th.size && Math.max(...th.size) * th.scale > 0.5) { const [x, y, z] = th.size.map(v => v * th.scale); L.base = (L.base || V()).set(th.x, th.def?.ground || !th.model ? th.y : th.y - y / 2, th.z); L.h = y * 1.1; L.r = Math.max(x, z) * 0.6 * L.s; }
  else { L.h = (L.o.h ?? 1.8) * L.s; L.r = (L.o.r ?? 0.45) * L.s; const f = F.floorAt(L.p.x, L.p.y + 0.3, L.p.z); L.base = (L.base || V()).set(L.p.x, L.p.y - f < 1.5 * L.s ? f : L.p.y - L.h / 2, L.p.z); }
}

E.aura = {
  init(F, L) { tint(L, GOLD); L.vol('aura', L.c); L.lamp(L.c, 0, 5); },
  step(F, L) {
    extent(F, L);
    const { base, h, r, t } = L, m = L.vols[0], u = h / 1.8, br = 0.85 + 0.15 * Math.sin(t * 2.2);
    // a spirit already shines by itself
    const k = L.k * (L.who?.fx?.gold || L.who?.fx?.ghost ? 0.55 : 1);
    span(m, base, B.set(base.x, base.y + h * 1.25, base.z), r * 1.1, r * 1.5); m.u.uA.value = 0.6 * k * br;
    // a halo behind the figure, so the face stays clear
    F.dot(G.glow, base.x + F.camF.x * r * 1.5, base.y + h * 0.6, base.z + F.camF.z * r * 1.5, h * 0.85, L.c, 0.4 * br, k, 0, 0.75);
    F.flat(G.glow, base.x, base.y + 0.03, base.z, r * 2.6, L.c, 0.8 * br, k);
    for (let i = L.n(14); i--;) { const a = rand() * 6.283, d = r * rr(0.8, 2); F.G(G.glint, base.x + Math.cos(a) * d, base.y + rand() * h * 1.15, base.z + Math.sin(a) * d, { vy: 0.15 * u, color: rand() < 0.6 ? L.c : L.hot, i: 4, s0: rr(0.06, 0.2) * u, life: rr(0.6, 1.4), fade: 'bell', rot: 0, tw: 6 }); }
    for (let i = L.n(10, 1); i--;) { const a = rand() * 6.283, d = r * rr(0.7, 1.3); F.G(G.dot, base.x + Math.cos(a) * d, base.y + rand() * h * 0.5, base.z + Math.sin(a) * d, { vy: rr(0.4, 0.9) * u, turb: 0.6, color: L.c, i: 5, s0: 0.015 * u, s1: 0, life: rr(1, 1.8), fade: 'hold' }); }
    if (L.light) { L.light.pos.set(base.x - F.camF.x * 0.8, base.y + h * 0.7, base.z - F.camF.z * 0.8); L.light.i = 3 * k * br; L.light.range = 6 * u; }
  },
};

E.holo = {
  init(F, L) { tint(L, 0x50b0ff); L.vol('holo', L.c); },
  step(F, L) {
    const { p, s, k, t } = L, m = L.vols[0];
    let top, r;
    if (L.who) { extent(F, L); top = B.set(L.base.x, L.base.y + L.h, L.base.z); r = L.r * 1.3; A.copy(L.base); }
    else { A.copy(p); top = L.aim ? B.copy(L.to) : B.set(p.x, p.y + 1.2 * s, p.z); r = (L.o.r ?? 0.5) * s; }
    const fl = strobe(F, Math.sin(t * 37) > 0.93 ? 0.5 : 1, 1) * k;
    span(m, A, top, r * 0.15, r); m.u.uA.value = fl * 0.8;
    D.subVectors(top, A).normalize();
    F.glow.push(A.x, A.y + 0.02, A.z, r * 0.5, L.c.r * 3, L.c.g * 3, L.c.b * 3, fl, G.ring, 0, 1, 0, O.axis, D.x, D.y, D.z, 0.1, 1, 0, 0);
    F.dot(G.glow, A.x, A.y, A.z, r * 0.8, L.c, 1.2, fl);
    const u = (t * 0.6) % 1; C.lerpVectors(A, top, u);
    F.glow.push(C.x, C.y, C.z, r * (0.15 + 0.85 * u), L.c.r * 2, L.c.g * 2, L.c.b * 2, fl * (1 - u), G.ring, 0, 1, 0, O.axis, D.x, D.y, D.z, 0.05, 0.3, 0, 0);
    for (let i = L.n(10); i--;) { const w = rand(); C.lerpVectors(A, top, w); F.G(G.dot, C.x + rs(r * w), C.y, C.z + rs(r * w), { vy: 0.3 * s, color: L.c, i: 4, s0: 0.01 * s, life: 0.8, fade: 'bell' }); }
  },
};

E.electric = {
  init(F, L) { tint(L, 0x70b8ff); L.arcs = []; L.next = 0; L.lamp(L.c, 0, 5 * L.s); },
  step(F, L, dt) {
    const { p, s, k } = L;
    // on someone mid-transport the crackle turns to the transporter's shimmer
    if (L.who && (L.o.transport || (L.who.fx?.dissolve > 0.01) || L.transporting)) {
      if (!L.transporting) { L.transporting = true; if (!L.tinted) { L.c.set(0xffc860); L.hot.copy(L.c).lerp(WHITE, 0.5); L.glow.copy(L.c).multiplyScalar(2.2); if (L.light) L.light.color.copy(L.c); } L.vol('column', L.c); }
      extent(F, L);
      const m = L.vols[0], kk = Math.min(1.2, k), u = L.h / 1.8;
      span(m, L.base, B.set(L.base.x, L.base.y + L.h * 1.15, L.base.z), L.r, L.r); m.u.uA.value = kk * 0.9; m.u.uP.value.x = (L.t * 0.7) % 1;
      F.flat(G.glow, L.base.x, L.base.y + 0.03, L.base.z, L.r * 2, L.c, 1.5, kk);
      for (let i = L.n(90); i--;) { const a = rand() * 6.283, d = L.r * Math.sqrt(rand()), tg = rs(1.4); F.G(G.spark, L.base.x + Math.cos(a) * d, L.base.y + rand() * L.h, L.base.z + Math.sin(a) * d, { vx: -Math.sin(a) * tg, vy: 0.1, vz: Math.cos(a) * tg, color: L.c, i: 5, s0: 0.008 * u, stretch: 0.12, life: rr(0.2, 0.5), fade: 'bell' }); }
      if (L.light) { L.light.pos.set(p.x, p.y, p.z); L.light.i = 6 * kk; }
      return;
    }
    const r = (L.o.r ?? (L.who ? 0.42 : 0.4)) * s, hy = L.who ? L.who.h * 0.45 : r;
    const mid = L.who ? C.set(p.x, L.who.y + L.who.h * 0.5, p.z) : C.copy(p);
    L.next -= dt;
    if (L.next <= 0) {
      L.next = rr(0.04, 0.1);
      const n = Math.round(rr(L.who ? 2.5 : 1, L.who ? 5 : 3.4) * Math.min(1.5, k));
      L.arcs.length = 0;
      for (let i = 0; i < n; i++) {
        const P = new Float32Array(27), a = rand() * 6.283, b = a + rr(1, 2.5);
        if (L.aim) { A.copy(p); B.copy(L.to); }
        else { const y = rs(hy); A.set(Math.cos(a) * r, y, Math.sin(a) * r).add(mid); B.set(Math.cos(b) * r * 1.1, L.who ? Math.max(-hy, Math.min(hy, y + rs(hy * 0.6))) : rs(hy), Math.sin(b) * r * 1.1).add(mid); if (!L.who && i === 0) A.copy(p); }
        jag(P, A, B, 3, A.distanceTo(B) * 0.22, rand); L.arcs.push({ P, e: B.clone() });
      }
    }
    const fl = strobe(F, 0.6 + 0.4 * rand(), 0.8);
    for (const q of L.arcs) { F.rib.strip(q.P, 9, 0.035 * s, L.glow, fl * Math.min(1, k), RB.energy); F.rib.strip(q.P, 9, 0.1 * s, L.c, 0.35 * fl * Math.min(1, k), RB.soft); F.dot(G.glow, q.e.x, q.e.y, q.e.z, 0.12 * s, L.c, 3, fl); }
    F.dot(G.glow, mid.x, mid.y, mid.z, r * 1.6, L.c, 0.8 * fl, Math.min(1, k), 0, 1, 0, 0, 0, L.who ? r : 0);
    for (let i = L.n(8); i--;) F.sparks(mid, { n: 1 / F.k, color: L.hot, color1: L.c, s, speed: 2.5, life: 0.35, size: 0.008 });
    if (L.light) { L.light.pos.copy(mid); L.light.i = 5 * k * strobe(F, rand(), 0.6) * (0.4 + 0.6 * F.flashK); }
  },
};

E.shield = {
  init(F, L) { tint(L, 0x50a8ff); L.vol('shield', L.c); L.hitT = 9; L.hitD = V(0, 0, 1); L.nextHit = 1.5; },
  step(F, L, dt) {
    const { s, k, t } = L, m = L.vols[0];
    let r = (L.o.r ?? 1.2) * s; A.copy(L.p);
    if (L.who) { extent(F, L); A.set(L.base.x, L.base.y + L.h * 0.5, L.base.z); if (!L.o.r) r = Math.max(L.h * 0.68 * s, L.r * 1.6); }
    else if (L.thing && !L.o.r && L.e.scale === 1) { r = Math.max(...L.thing.size) * L.thing.scale * 0.65; if (L.thing.def?.ground) A.y += L.thing.size[1] * L.thing.scale * 0.5; }
    L.center = (L.center || V()).copy(A); L.radius = r;
    L.hitT += dt * 1.4;
    if (L.o.hits && (L.nextHit -= dt) < 0) { L.nextHit = rr(0.6, 1.8); L.hit(B.set(rs(), rs(), rs()).normalize().multiplyScalar(r).add(A)); }
    const grow = Math.min(1, t / 0.4), pop = 1 + Math.sin(grow * Math.PI) * 0.08;
    m.position.copy(A); m.scale.setScalar(r * pop * (0.6 + 0.4 * grow)); m.rotation.y = t * 0.15;
    D.copy(L.hitD).applyAxisAngle(UP, -m.rotation.y);
    m.u.uP.value.set(D.x, D.y, D.z, L.hitT); m.u.uA.value = k * (1 + (1 - grow));
    for (let i = L.n(6); i--;) { D.set(rs(), rs(), rs()).normalize().multiplyScalar(r).add(A); F.G(G.glint, D.x, D.y, D.z, { color: L.c, i: 3, s0: r * 0.12, life: 0.5, fade: 'bell', rot: 0 }); }
  },
};

// ------------------------------------------------------------------ engines
function engine(base, { len: reach = 2.2, r = 0.3, dia = 0, flame = false, smoke = false } = {}) {
  return {
    reach: [0, 0, -1], len: reach,
    init(F, L) { tint(L, base); L.vol('plume', L.c); L.vol('plume', L.hot); L.ph = rand() * 9; if (!F.env.space || L.o.light) L.lamp(L.c, 0, 8 * L.s); },
    step(F, L) {
      const { p, s, k, dir } = L, fl = 0.92 + 0.16 * flick(L.t * 2, L.ph), R = (L.o.r ?? r) * s, len = (L.aim && !L.o.dir ? L.len : (L.o.len ?? reach) * s) * (0.4 + 0.6 * k) * fl;
      B.copy(p).addScaledVector(dir, len);
      span(L.vols[0], p, B, R, R * (flame ? 1.6 : 0.4), 1, flame ? 4 : 0); L.vols[0].u.uA.value = k * 1.4; L.vols[0].u.uP.value.x = dia;
      C.copy(p).addScaledVector(dir, len * 0.55); span(L.vols[1], p, C, R * 0.6, R * 0.15); L.vols[1].u.uA.value = k * 1.2;
      F.dot(G.glow, p.x, p.y, p.z, R * 3, L.c, 1.2 * fl, k, 0, 1, 0, 0, 0, R * 0.5);
      F.dot(G.orb, p.x, p.y, p.z, R * 0.75, L.c, 3, k, 0, 1, 0, 0, 0, R * 0.3);
      if (F.env.space && F.k > 0.6) F.dot(G.flare, p.x, p.y, p.z, R * 0.5, L.c, 1.2, k, 0, 10, 0, 0, 0, R);
      if (flame) {
        const sp = len * 2.5;
        for (let i = L.n(40); i--;) F.G(G.fire, p.x + rs(R * 0.4), p.y + rs(R * 0.4), p.z + rs(R * 0.4), { vx: dir.x * sp + rs(sp * 0.08) + L.vel.x, vy: dir.y * sp + rs(sp * 0.08) + L.vel.y, vz: dir.z * sp + rs(sp * 0.08) + L.vel.z, color: L.tinted ? L.c : 0xffffff, b0: 1.4, e0: 0.3, b1: 0.1, e1: 0.7, b2: L.tinted ? 6 : 4, s0: R * 0.8, s1: R * 2, life: 0.4, spin: rs(3) });
        if (smoke && !F.env.space) for (let i = L.n(10, 1); i--;) F.S(S.smoke, B.x, B.y, B.z, { vx: dir.x * sp * 0.3 + rs(s), vy: dir.y * sp * 0.3 + rs(s), vz: dir.z * sp * 0.3 + rs(s), drag: 1.5, color: 0x8a8480, a: 0.35 * k, s0: R * 1.5, s1: R * 6, ease: 2, life: 2, fin: 0.1, e1: 0.6, b0: 0.3, e0: 0, spin: rs() });
      } else for (let i = L.n(12); i--;) { const sp = len * rr(2, 4); F.G(G.spark, p.x + rs(R * 0.6), p.y + rs(R * 0.6), p.z + rs(R * 0.6), { vx: dir.x * sp + L.vel.x, vy: dir.y * sp + L.vel.y, vz: dir.z * sp + L.vel.z, color: L.c, i: 4, s0: R * 0.06, stretch: 0.05, life: 0.25 }); }
      if (L.light) { L.light.pos.copy(p).addScaledVector(dir, len * 0.3); L.light.i = 10 * k * Math.min(4, s) * fl; }
    },
  };
}
E.engine = engine(0xff8a40, { len: 2.4, r: 0.3 });
E.engineBlue = engine(0x4a90ff, { len: 2.4, r: 0.3, dia: 0.6 });
E.thrust = engine(0xff9040, { len: 5, r: 0.35, dia: 1, flame: true, smoke: true });

E.flamer = {
  reach: 'fwd', len: 4, hand: true,
  init(F, L) {
    // the novelty flamethrower burns gas-blue; any other colour tints the fire
    const blue = L.o.gas ?? (!L.tinted && (L.who || L.hand)?.kind === 'yogurt');
    L.gas = blue; tint(L, blue ? 0x6a9cff : 0xff7020); L.vol('plume', L.c); L.lamp(L.c, 0, 10 * L.s);
  },
  step(F, L) {
    const { p, s, k, dir, t } = L, reach = Math.min(1, t / 0.25), len = L.len * reach, life = 0.55, drag = 2.2, sp = len * drag / (1 - Math.exp(-drag * life)) * 0.95;
    basis(dir);
    const mode = L.gas || L.tinted ? 2 : 0, c = mode ? L.c : WHITE;
    B.copy(p).addScaledVector(dir, len * 0.5);
    span(L.vols[0], p, B, 0.03 * s, 0.3 * s); L.vols[0].u.uA.value = k * 1.5;
    F.dot(G.glow, p.x, p.y, p.z, 0.35 * s, L.c, 2.5, k);
    for (let i = L.n(60); i--;) {
      const v = sp * rr(0.75, 1.1), w = v * 0.09, a = rs(w), b = rs(w);
      F.G(G.fire, p.x, p.y, p.z, { vx: dir.x * v + T1.x * a + T2.x * b, vy: dir.y * v + T1.y * a + T2.y * b, vz: dir.z * v + T1.z * a + T2.z * b, drag, grav: F.env.space ? 0 : -3 * s, color: c, b0: 1.5, e0: 0.35, b1: 0.05, e1: 0.7, b2: mode + (i & 1), s0: 0.07 * s, s1: rr(0.45, 0.7) * s, ease: 1.3, life: life * rr(0.8, 1.2), spin: rs(4), fade: 'hold', a: Math.min(1, k * 1.5) });
    }
    for (let i = L.n(15, 1); i--;) { const v = sp * rr(0.6, 1.2); F.G(G.spark, p.x, p.y, p.z, { vx: dir.x * v + rs(v * 0.2), vy: dir.y * v + rs(v * 0.2), vz: dir.z * v + rs(v * 0.2), drag: 1.5, color: L.hot, color1: L.c, i: 5, s0: 0.012 * s, stretch: 0.04, life: 0.7 }); }
    if (!L.gas && reach >= 1) for (let i = L.n(8, 2); i--;) { between(L, 0.8); F.S(S.smoke, A.x, A.y, A.z, { vx: dir.x * 2 * s, vy: 1.5 * s, vz: dir.z * 2 * s, drag: 1.2, color: 0x2a2624, a: 0.35 * k, s0: 0.3 * s, s1: 1.1 * s, life: 1.6, fin: 0.2, b0: 0.5, e0: 0, e1: 0.6 }); }
    if (L.light) { between(L, 0.5 * reach, L.light.pos); L.light.i = 18 * k * s * (0.8 + 0.4 * strobe(F, flick(t * 1.5), 0.5)); }
  },
};

// ------------------------------------------------------------------ beams
E.tractor = {
  reach: [0, -1, 0], len: 8, far: true,
  init(F, L) { tint(L, 0x2a60ff); L.vol('tractor', L.c); L.vol('tractor', L.c.clone().lerp(WHITE, 0.25)); L.lamp(L.c, 0, 10); },
  step(F, L) {
    const { p, s, k, dir, t } = L, tg = L.target;
    let r1 = (L.o.r ?? 1) * s;
    if (tg?.isProp && !L.o.r) r1 = Math.max(Math.min(r1, 0.6 * s), Math.max(tg.size[0], tg.size[2]) * tg.scale * 0.45);
    const r0 = L.o.r0 ? L.o.r0 * s : r1 * (L.len > r1 * 10 ? 0.8 : 0.4), reach = Math.min(1, t / 0.5), len = L.len * (1 - (1 - reach) ** 2);
    B.copy(p).addScaledVector(dir, len + (reach >= 1 ? r1 * 0.6 : 0));
    const flow = L.o.push ? 1.5 : -1.5;
    span(L.vols[0], p, B, r0, r1); L.vols[0].u.uA.value = 0.9 * k; L.vols[0].u.uP.value.x = flow; L.vols[0].u.uLen.value = Math.min(12, len / r1 * 0.4);
    span(L.vols[1], p, B, r0 * 0.5, r1 * 0.45); L.vols[1].u.uA.value = 0.35 * k; L.vols[1].u.uP.value.x = flow * 1.6; L.vols[1].u.uLen.value = L.vols[0].u.uLen.value;
    F.rib.line(p, B, r0 * 0.8, L.c, 0.4 * k, RB.soft);
    F.dot(G.glow, p.x, p.y, p.z, r0 * 4, L.c, 1.5, k);
    if (reach >= 1) {
      F.dot(G.glow, L.to.x, L.to.y, L.to.z, r1 * 1.8, L.c, 0.7, k);
      for (let i = 0; i < 5; i++) { let u = (t * 0.35 + i / 5) % 1; if (!L.o.push) u = 1 - u; between(L, u); F.glow.push(A.x, A.y, A.z, r0 + (r1 - r0) * u, L.c.r * 1.5, L.c.g * 1.5, L.c.b * 1.5, k * Math.sin(u * Math.PI) * 0.4, G.ring, 0, 1, 0, O.axis, dir.x, dir.y, dir.z, 0.06, 0.4, 0, 0); }
    }
    basis(dir);
    for (let i = L.n(25); i--;) { const u = rand() * reach, a = rand() * 6.283, r = (r0 + (r1 - r0) * u) * Math.sqrt(rand()), v = len * 0.25 * Math.sign(flow); between(L, u); A.addScaledVector(T1, Math.cos(a) * r).addScaledVector(T2, Math.sin(a) * r); F.G(G.spark, A.x, A.y, A.z, { vx: dir.x * v, vy: dir.y * v, vz: dir.z * v, color: L.hot, i: 3, s0: r1 * 0.02, stretch: 0.15, life: 0.8, fade: 'bell' }); }
    if (L.light) { L.light.pos.copy(L.to).addScaledVector(dir, -r1); L.light.i = 8 * r1 * r1 * k; L.light.range = r1 * 6; }
  },
};

function schwartz(base, gold) {
  return {
    reach: 'fwd', len: 4, hand: true, far: true,
    init(F, L) { tint(L, base); L.N = 24; L.P = new Float32Array(L.N * 3); L.Q = new Float32Array(L.N * 3); L.J = new Float32Array(33 * 3); L.next = 0; L.lamp(L.c, 0, 6); },
    step(F, L, dt) {
      const { p, k, dir, t, N, P, Q } = L, tg = L.target;
      // long throws thicken so that they still read
      const s = L.e.o?.scale === undefined ? Math.max(L.s, L.len / 14) : L.s, w = (L.o.width ?? 0.05) * s * (0.5 + 0.5 * k), reach = Math.min(1, t / 0.2);
      basis(dir);
      const end = C.copy(p).addScaledVector(dir, L.len * reach);
      const kk = Math.min(1.2, k), fl = 0.9 + 0.1 * Math.sin(t * 30);
      // core, bowed gently
      const bow = L.len * 0.03;
      for (let i = 0; i < N; i++) { const u = i / (N - 1), e = Math.sin(u * Math.PI); A.lerpVectors(p, end, u).addScaledVector(T2, e * bow * Math.sin(t * 2 + u * 3)).addScaledVector(T1, e * bow * 0.6 * Math.cos(t * 1.7 + u * 4)); put(P, i, A); }
      F.rib.strip(P, N, u => w * (1 + u * 0.8), L.glow, kk * fl, RB.energy);
      F.rib.strip(P, N, u => w * (3 + u * 3), L.c, 0.5 * kk, RB.flow, { len: Math.max(s, L.len / 6), seed: 0.2 });
      // strands winding about it
      for (let j = 0; j < (F.k < 0.6 ? 2 : 3); j++) {
        for (let i = 0; i < N; i++) { const u = i / (N - 1), a = u * 12 - t * 9 + j * 2.094, r = w * (1.5 + u * 4) * Math.sin(Math.min(1, u * 1.2 + 0.05) * Math.PI * 0.85); A.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).addScaledVector(T1, Math.cos(a) * r).addScaledVector(T2, Math.sin(a) * r); put(Q, i, A); }
        F.rib.strip(Q, N, w * 0.35, L.glow, 0.6 * kk, RB.energy);
      }
      if (!gold) { if ((L.next -= dt) < 0) { L.next = 0.06; jag(L.J, p, end, 5, Math.min(L.len * 0.05, 0.4 * s), rand); } F.rib.strip(L.J, 33, w * 0.4, L.glow, 0.8 * kk, RB.energy); }
      F.dot(G.glow, p.x, p.y, p.z, 0.3 * s * fl, L.c, 3, kk); F.dot(G.glint, p.x, p.y, p.z, 0.28 * s, L.hot, 3, kk, t * 0.8);
      if (reach >= 1) {
        let R = 0.6 * s; B.copy(L.to);
        if (tg?.isProp && tg.shape !== 'none') { R = Math.max(0.3 * s, Math.min(Math.max(...tg.size) * tg.scale * 0.6, 6 * s)); }
        else if (tg?.isActor) R = tg.h * 0.5;
        else if (L.wrap) { R = Math.min(Math.max(...L.wrap.size) * L.wrap.scale * 0.55, 8 * s); }
        const big = (L.who || L.hand) && !F.env.space ? sat((R / s - 1) / 3) : 0; // something vast is held in a lighter touch, so that it stays in view
        F.dot(G.glow, end.x, end.y, end.z, Math.max(0.5 * s, R * (1.3 - 0.4 * big)), L.c, (0.7 - 0.45 * big) * fl, kk, 0, 1, 0, 0, 0, R * (0.5 - 0.3 * big));
        if (big > 0) F.dot(G.glow, end.x, end.y, end.z, 0.7 * s, L.c, 1.2 * big * fl, kk, 0, 1, 0, 0, 0, 0.4 * s);
        for (let i = 0; i < 3; i++) { const u = (t * 1.2 + i / 3) % 1; between(L, 0.1 + u * 0.9); F.glow.push(A.x, A.y, A.z, w * (2 + u * 6), L.c.r * 2.5, L.c.g * 2.5, L.c.b * 2.5, kk * Math.sin(u * Math.PI), G.ring, 0, 1, 0, O.axis, dir.x, dir.y, dir.z, 0.1, 0.3, 0, 0); }
        // rings circling what is held
        for (let i = 0; i < (big < 1 ? 2 : 0); i++) { const a = t * (1.5 + i) + i * 2; D.set(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize(); F.glow.push(B.x, B.y, B.z, R * (1 + i * 0.25), L.c.r * 1.6, L.c.g * 1.6, L.c.b * 1.6, kk * 0.6 * (1 - big), G.wave, t + i, 1, i * 0.4, O.axis, D.x, D.y, D.z, t, 0.08, 0, 0); }
        if (big > 0) { // wisps of light rising around it
          const held = tg?.isProp ? tg : L.wrap;
          if (held) { const H = held.size[1] * held.scale, W = Math.min(R, Math.max(held.size[0], held.size[2]) * held.scale * 0.55); B.set(held.x, held.y + H * 0.4, held.z);
            for (let j = 0; j < 5; j++) {
              const ph = (t * 0.45 + j / 5) % 1, a0 = t * 1.4 + j * 2.4, env = Math.sin(ph * Math.PI);
              for (let i = 0; i < N; i++) { const u = i / (N - 1), a = a0 - u * 1.8, rr2 = W * (1.2 + 0.1 * Math.sin(u * 5 + t * 3 + j)); D.set(B.x + Math.cos(a) * rr2, held.y + H * (0.05 + 0.6 * ph - u * 0.18), B.z + Math.sin(a) * rr2); put(Q, i, D); }
              F.rib.strip(Q, N, u => W * 0.14 * Math.sin(Math.min(1, u * 1.1 + 0.05) * Math.PI) + 1e-4, L.glow, u => (1 - u * 0.8) * 0.8 * kk * big * env, RB.flow, { len: W * 0.4, seed: j * 0.2 });
              F.rib.strip(Q, N, u => W * 0.014 * (1 - u) + 1e-4, L.glow, u => (1 - u) * kk * big * env, RB.energy);
            }
            F.flat(G.glow, held.x, held.y + 0.05, held.z, W * 1.5, L.c, 0.8, kk * big);
          }
        }
        for (let i = L.n(30); i--;) {
          if (i % 2) { const u = rand() * 0.8; between(L, u); const v = L.len * 0.8; F.G(G.spark, A.x + rs(w * 3), A.y + rs(w * 3), A.z + rs(w * 3), { vx: dir.x * v, vy: dir.y * v, vz: dir.z * v, color: L.hot, i: 4, s0: w * 0.25, stretch: 0.05, life: 0.3, fade: 'bell' }); }
          else { D.set(rs(), rs(), rs()).normalize().multiplyScalar(R * rr(0.6, 1.3)).add(B); F.G(gold ? G.glint : G.dot, D.x, D.y, D.z, { vy: 0.4 * s * (1 + big * 3), color: L.c, i: 4, s0: (gold ? 0.12 : 0.025) * s * (1 + big * 1.5), life: rr(0.4, 0.9), fade: 'bell', rot: 0 }); }
        }
        if (L.light) { L.light.pos.copy(end).addScaledVector(dir, -0.5 * s); L.light.i = 8 * s * s * kk; L.light.range = 7 * s; }
      }
    },
  };
}
E.schwartz = schwartz(GREEN, false);
E.schwartzGold = schwartz(GOLD, true);

// ------------------------------------------------------------------ wind
const BITS = [0x5a4a30, 0x4a5a30, 0x6a6058, 0x3a4a28];
function funnel(suck) {
  return {
    reach: suck ? [0, 1, 0] : [0, -1, 0], len: 6, far: true,
    init(F, L) { tint(L, F.env.space ? 0xc8d4e8 : 0xe0e2e6); L.vol('funnel', L.c); if (F.k > 0.4) L.vol('funnel', L.c); L.P = new Float32Array(16 * 3); L.motes = Array.from({ length: Math.round(20 * Math.max(0.5, F.k)) }, () => ({ u: rand(), a: rand() * 6.283, r: rr(0.5, 1.1) })); },
    step(F, L, dt) {
      const { s, k, dir } = L;
      // air travels from p to `to`; the wide mouth is at the source when sucking and at the target when blowing
      const src = suck ? L.to : L.p, mouth = (L.mouth ||= V()).copy(suck ? L.p : L.to), curve = suck ? 1.8 : 0.8;
      // seen from close by, a vast column would be nothing but white; keep its shape in frame
      let wide = (L.o.r ?? (suck ? 1.8 : 2)) * s, narrow = (L.o.r0 ?? 0.6) * s;
      if (!L.o.r && !F.env.space) { const fit = Math.min(1, Math.max(0.3, F.cam.distanceTo(mouth) * 0.3 / wide)); L.fit = L.fit === undefined ? fit : L.fit + (fit - L.fit) * Math.min(1, dt * 3); wide *= L.fit; narrow *= L.fit; }
      const f = F.floorAt(mouth.x, mouth.y + wide, mouth.z); if (f > mouth.y && f - mouth.y < wide * 2) mouth.y = f;
      const from = suck ? mouth : src, into = suck ? src : mouth;
      L.vols.forEach((m, i) => { const q = i ? 0.6 : 1; span(m, src, mouth, narrow * q, wide * q, curve); m.u.uP.value.set(suck ? 1 : -1, Math.max(1, s * 0.3), F.env.space ? 0.25 : 0.05, 0); m.u.uA.value = (i ? 0.6 : 0.95) * k; });
      basis(dir);
      const rad = u => { const w = suck ? 1 - u : u; return narrow + (wide - narrow) * w ** curve; };
      const at = (u, a, r, out) => { const R = rad(u) * r; return out.lerpVectors(from, into, u).addScaledVector(T1, Math.cos(a) * R).addScaledVector(T2, Math.sin(a) * R); };
      const rate = 0.9 / slow(s) * (suck ? 1 : 1.3), twist = suck ? 7 : 2.5;
      for (const m of L.motes) {
        m.u += dt * rate; if (m.u > 1) { m.u -= 1; m.a = rand() * 6.283; }
        for (let i = 0; i < 10; i++) { const u = Math.max(0, m.u - (9 - i) * 0.03); put(L.P, i, at(u, m.a + u * twist, m.r, A)); }
        F.rib.strip(L.P, 10, u => wide * 0.03 * u, L.c, u => u * 0.4 * k * Math.sin(m.u * Math.PI), RB.soft);
      }
      const life = 1 / rate;
      for (let i = L.n(suck ? 14 : 18); i--;) {
        const u = suck ? rr(0, 0.6) : rr(0, 0.3), a = rand() * 6.283; at(u, a, rr(0.3, 1), A); at(Math.min(1, u + 0.25), a + twist * 0.25, 0.7, B);
        const v = 4 * rate; B.sub(A).multiplyScalar(v);
        const R = rad(u);
        F.S(i % 3 ? S.wisp : S.dust, A.x, A.y, A.z, { vx: B.x, vy: B.y, vz: B.z, color: L.c, a: 0.45 * k, s0: R * 0.6, s1: rad(Math.min(1, u + 0.4)) * 0.6, life: life * 0.45, fade: 'bell', spin: rs(2), e1: 0.5, b2: F.env.space ? 0.15 : 0 });
      }
      // cloud boiling up where the column meets the ground, hugging the slope
      if (mouth.y - f < wide * 1.5) {
        for (let i = L.n(14, 1); i--;) {
          const a = rand() * 6.283, cx = Math.cos(a), cz = Math.sin(a), sp = wide * (suck ? -0.8 : 1.4), r0 = wide * (suck ? 1.4 : 0.6), x = mouth.x + cx * r0, z = mouth.z + cz * r0;
          const y = Math.max(f - wide, F.floorAt(x, f + wide, z)) + wide * 0.25;
          F.S(i % 2 ? S.dust : S.smoke, x, y, z, { vx: cx * sp - cz * wide * 0.8, vy: wide * (suck ? 0.6 : 0.15), vz: cz * sp + cx * wide * 0.8, drag: 0.8, color: L.c, a: 0.42 * k, s0: wide * 0.4, s1: wide * 0.8, life: 1.1 * slow(s), fade: 'bell', spin: rs(), e1: 0.5 });
        }
      }
      if (L.o.debris !== false && !F.env.space) for (let i = L.n(8, 2); i--;) {
        const a = rand() * 6.283; at(0.05, a, rr(0.3, 1.2), A); at(0.6, a + twist * 0.3, 0.8, B); B.sub(A).multiplyScalar(rate / 0.55);
        F.debris.add(i % 3 ? 2 : 0, A.x, A.y, A.z, B.x, B.y, B.z, wide * rr(0.015, 0.035), pick(BITS), { life: life * 0.9, grav: 0 });
      }
    },
  };
}
E.vortex = funnel(true);
E.blow = funnel(false);

E.sandBlow = {
  warm: 1,
  init(F, L) { tint(L, dustC(F)); L.wind = F.env.wind.clone().setY(0).normalize(); if (L.o.dir) L.wind.set(L.dir.x, 0, L.dir.z).normalize(); },
  step(F, L, dt) {
    const { p, s, k } = L, T = slow(s), moved = L.prev.distanceTo(p), speed = moved / Math.max(dt, 1e-3);
    const carried = L.e.on;
    if (carried && (L.thing || speed > 1)) { // kicked up behind something moving
      const width = L.thing ? Math.min(L.thing.size[0] * L.thing.scale * 0.5, 2 * s + 3) : 0.5 * s, go = Math.min(2, 0.3 + speed / (6 * Math.max(1, s * 0.5)));
      const n = L.n(16 * go);
      for (let i = 0; i < n; i++) {
        along(L, rand()); const f = F.floorAt(A.x, A.y + 1, A.z), y = f > -Infinity ? f : A.y;
        const x = A.x + rs(width), z = A.z + rs(width);
        F.S(i % 2 ? S.dust : S.smoke, x, y + 0.2 * s, z, { vx: L.vel.x * 0.25 + rs(1.5 * s) / T, vy: rr(0.6, 2.2) * s / T, vz: L.vel.z * 0.25 + rs(1.5 * s) / T, drag: 1.5, color: L.c, a: 0.4 * k, s0: 0.35 * s, s1: rr(1.2, 2) * s, ease: 2, life: rr(1.2, 2.2) * T, fin: 0.1, spin: rs(0.6), e1: 0.6, wind: 0.3 });
        if (i % 2) F.S(S.drop, x, y + 0.1, z, { vx: L.vel.x * 0.4 + rs(2 * s), vy: rr(2, 4) * Math.sqrt(s), vz: L.vel.z * 0.4 + rs(2 * s), grav: 9.8, color: L.c, s0: 0.02 * s, stretch: 0.03, life: 0.8, floor: y, onHit: () => false });
      }
      return;
    }
    // a gale through the air
    const indoor = F.env.indoor, R = (L.o.r ?? (carried ? 2.5 : 5)) * s, w = L.aim ? L.dir : L.wind, sp = (indoor ? 7 : 7) * Math.sqrt(s);
    C.copy(p);
    if (!carried && !indoor && !L.o.fixed) { // wide weather follows the eye
      const d = Math.hypot(F.cam.x - p.x, F.cam.z - p.z); if (d > R) C.set(F.cam.x + F.camF.x * R * 0.6, p.y, F.cam.z + F.camF.z * R * 0.6);
    }
    const life = (2 * R) / sp, q = indoor ? s : Math.sqrt(s); // a wider gale spreads out but keeps low, leaving the sky clear
    for (let i = L.n(indoor ? 10 : 16 * Math.min(2, q)); i--;) {
      const x = C.x - w.x * R * 0.6 + rs(R * 0.7), z = C.z - w.z * R * 0.6 + rs(R * 0.7), f = F.floorAt(x, C.y + 2, z), y = indoor ? C.y + rs(1.2) : (f > -Infinity ? f : C.y) + rr(0.1, 0.8) * q;
      F.S(indoor || i % 2 ? S.wisp : S.dust, x, y, z, { vx: w.x * sp * rr(0.8, 1.2), vy: rs(0.3), vz: w.z * sp * rr(0.8, 1.2), color: indoor && !L.tinted ? 0xd8dce4 : L.c, a: (indoor ? 0.18 : 0.8 / q) * k, s0: (indoor ? 0.5 : 1.2) * q, s1: (indoor ? 1 : 2.6) * q, life: Math.min(life * 0.6, 3), fade: 'bell', spin: rs(0.5), e1: 0.4 });
    }
    for (let i = L.n(indoor ? 30 : 40, 1); i--;) {
      const x = C.x - w.x * R * 0.5 + rs(R * 0.8), z = C.z - w.z * R * 0.5 + rs(R * 0.8), f = F.floorAt(x, C.y + 2, z), y = indoor ? C.y + rs(1.3) : (f > -Infinity ? f : C.y) + rr(0, 1.5) * Math.sqrt(s), v = sp * rr(1.2, 1.8);
      if (indoor) F.G(G.spark, x, y, z, { vx: w.x * v, vy: rs(0.5), vz: w.z * v, color: 0xc8d0e0, i: 0.5, s0: 0.008, stretch: 0.08, life: life * 0.8, fade: 'bell', turb: 4 });
      else F.S(S.drop, x, y, z, { vx: w.x * v, vy: rs(0.5), vz: w.z * v, color: L.c, a: 0.9, s0: 0.025 * Math.sqrt(s), stretch: 0.06, life: Math.min(life, 2), fade: 'bell', turb: 3 });
    }
  },
};

// ------------------------------------------------------------------ liquids
E.drip = {
  init(F, L) { tint(L, JAM); L.drops = Array.from({ length: L.o.n ?? 4 }, (_, i) => ({ x: i ? rs(0.12) : 0, z: i ? rs(0.12) : 0, t: rand() * 0.9, per: rr(0.6, 1.1), run: rr(0.1, 0.4) })); L.puddle = 0;
    // drips started inside a panel run down its face
    L.off = V(); L.spread = 1; L.big = 1;
    if (!L.e.on) for (const th of F.owner?.g?.props?.values() || []) {
      const [w, h, d] = th.size.map(v => v * th.scale); if (d > w * 0.5 || Math.hypot(th.x - L.p.x, th.z - L.p.z) > w / 2 || L.p.y < th.y - 0.2 || L.p.y > th.y + h + 0.5) continue;
      const fx = Math.sin(th.yaw), fz = Math.cos(th.yaw), along = (L.p.x - th.x) * fx + (L.p.z - th.z) * fz; if (Math.abs(along) > d / 2 + 0.05) continue;
      const side = (F.cam.x - th.x) * fx + (F.cam.z - th.z) * fz < 0 ? -1 : 1, push = side * (d / 2 + 0.15) - along; L.off.set(fx * push, 0, fz * push); L.across = V(fz, 0, -fx);
      L.spread = Math.max(3, w * 3 / L.s); L.big = Math.min(1.8, Math.max(1, w * 0.8 / L.s)); break;
    }
  },
  step(F, L, dt) {
    const { k } = L, s = L.s * L.big, p = C.copy(L.p).add(L.off), f = F.floorAt(p.x, p.y, p.z), floor = L.o.floor ?? (f > -Infinity ? f : p.y - 3 * s), lit = 0.25;
    for (const d of L.drops) {
      d.t += dt * k / (L.o.every ?? d.per);
      const x = p.x + (L.across ? L.across.x * d.x * L.spread : d.x) * L.s, z = p.z + (L.across ? L.across.z * d.x * L.spread : d.z) * L.s, g = Math.min(1, d.t);
      const run = L.across ? d.run * s * Math.min(1, L.t / 2) : 0, y = p.y - run;
      if (run > 0.01) F.rib.line(A.set(x, p.y, z), B.set(x, y, z), 0.012 * s, L.c, 1, RB.liquid, { seed: lit, len: 0.3 });
      F.soft.push(x, y - g * 0.03 * s, z, (0.016 + 0.026 * g) * s, L.c.r, L.c.g, L.c.b, 1, S.blob, 0, 0.8, 0.4, 0, 0, 0, 0, 0.2, 1, lit, 0);
      if (d.t >= 1) {
        d.t = 0;
        F.S(S.drop, x, y - 0.05 * s, z, { vy: -0.3, grav: 9.8, color: L.c, s0: 0.028 * s, stretch: 0.03, b2: lit, life: 3, floor: floor + 0.01, fade: 'none', onHit: q => {
          for (let i = 0; i < 3; i++) F.S(S.drop, q.x, q.y, q.z, { vx: rs(0.6 * s), vy: rr(0.6, 1.2) * s, vz: rs(0.6 * s), grav: 9.8, color: L.c, s0: 0.008 * s, stretch: 0.03, b2: lit, life: 0.3 });
          F.ring(q, L.c, 0.12 * s, 0.35, { flat: true, i: 0.6, w: 0.1, fill: 0 });
          if (L.puddle < 6 && f > -Infinity && L.o.floor === undefined) { L.puddle++; F.scar(SCAR.splat, { x: q.x, y: floor, z: q.z }, (0.06 + L.puddle * 0.025) * s, { color: L.c, n: { x: 0, y: 1, z: 0 } }); }
          return false;
        } });
      }
    }
  },
};

E.fountain = {
  reach: [0, 1, 0], len: 2,
  init(F, L) { tint(L, 0xb8d8f0); L.P = new Float32Array(14 * 3); },
  step(F, L) {
    const { p, s, k, dir } = L, g = 9.8, f = F.floorAt(p.x, p.y + 0.1, p.z), floor = L.o.floor ?? (f > -Infinity ? f : p.y - 1);
    const sp = Math.sqrt(2 * g * (L.aim ? Math.max(0.5, L.len) : 2 * s)) * (0.5 + 0.5 * k);
    for (let i = L.n(90); i--;) { const v = sp * rr(0.85, 1.05), w = v * 0.1; F.S(S.drop, p.x, p.y, p.z, { vx: dir.x * v + rs(w), vy: dir.y * v + rs(w), vz: dir.z * v + rs(w), grav: g, color: L.c, a: 0.8, s0: rr(0.018, 0.035) * s, stretch: 0.03, life: 2.5 * sp / g + 0.5, floor, onHit: () => false, fade: 'none' }); }
    for (let i = L.n(8, 1); i--;) F.S(S.wisp, p.x + dir.x * s, p.y + dir.y * 1.5 * s, p.z + dir.z * s, { vx: rs(0.6), vy: rs(0.4), vz: rs(0.6), color: L.c, a: 0.3 * k, s0: 0.3 * s, s1: 0.9 * s, life: 1.2, fade: 'bell' });
    for (let i = L.n(6, 2); i--;) F.G(G.glint, p.x + rs(0.4 * s), p.y + rr(0.3, 1.8) * s, p.z + rs(0.4 * s), { color: 0xffffff, i: 2, s0: 0.06 * s, life: 0.3, fade: 'bell', rot: 0 });
    for (let i = 0; i < 14; i++) { const t = i / 13 * sp / g; put(L.P, i, A.set(p.x + dir.x * sp * t, p.y + dir.y * sp * t - 0.5 * g * t * t, p.z + dir.z * sp * t)); }
    F.rib.strip(L.P, 14, u => (0.03 + u * 0.04) * s, L.c, u => 0.7 * (1 - u) * k, RB.liquid, { len: 0.5 });
  },
};

// A stream poured from p into `to`; gold by default, like liquid Schwartz.
E.pour = {
  reach: [0, -1, 0], len: 0.5,
  init(F, L) { tint(L, GOLD); L.P = new Float32Array(16 * 3); L.lamp(L.c, 0, 3); },
  step(F, L) {
    const { p, to, s, k, t } = L, reach = Math.min(1, t / 0.3), lit = L.o.glow ?? !L.tinted;
    for (let i = 0; i < 16; i++) { const u = i / 15 * reach, h = 1 - (1 - u) ** 2; put(L.P, i, A.set(p.x + (to.x - p.x) * h + Math.sin(t * 20 + i) * 0.002 * s, p.y + (to.y - p.y) * u * u, p.z + (to.z - p.z) * h)); }
    const w = (L.o.width ?? 0.015) * s * (0.4 + 0.6 * k);
    F.rib.strip(L.P, 16, u => w * (1 - u * 0.4), L.c, 1, RB.liquid, { len: 0.2, seed: lit ? 1.5 : 0 });
    if (lit) { F.rib.strip(L.P, 16, w * 5, L.c, 0.4 * k, RB.soft); F.dot(G.glow, to.x, to.y, to.z, 0.2 * s, L.c, 1.5, k); if (L.light) { L.light.pos.set(to.x, to.y + 0.15, to.z); L.light.i = 2 * k; } }
    if (reach >= 1) for (let i = L.n(20); i--;) {
      if (lit) F.G(G.glint, to.x + rs(0.05 * s), to.y, to.z + rs(0.05 * s), { vx: rs(0.3), vy: rr(0.2, 0.6), vz: rs(0.3), color: L.c, i: 4, s0: 0.04 * s, s1: 0, life: 0.6 });
      else F.S(S.drop, to.x, to.y, to.z, { vx: rs(0.5), vy: rr(0.5, 1), vz: rs(0.5), grav: 9.8, color: L.c, s0: 0.006 * s, stretch: 0.03, life: 0.3 });
    }
  },
};

// ------------------------------------------------------------------ lamps
function beacon(siren) {
  return {
    init(F, L) { tint(L, 0xff1a0c); L.c2 = col(L.o.color2 ?? (siren && L.o.police ? 0x2050ff : L.e.color ?? 0xff1a0c)); L.lamp(L.c, 0, (siren ? 9 : 14) * L.s); if (!siren || L.o.beams) { L.vol('spot', L.c); L.vol('spot', L.c2); } },
    step(F, L) {
      const { p, k, t } = L, a = t * (L.o.spin ?? (siren ? 9 : 5)), calm = F.flashK, dist = F.cam.distanceTo(p);
      const s = Math.min(L.s, dist / (siren ? 4 : 5)); // stay modest in close-ups
      D.subVectors(F.cam, p).normalize();
      const face = Math.abs(Math.cos(a) * D.x + Math.sin(a) * D.z), hit = strobe(F, face ** 6, 0.4);
      F.dot(G.dot, p.x, p.y, p.z, (siren ? 0.06 : 0.12) * s, L.c, 2 + 2 * hit, k);
      F.dot(G.glow, p.x, p.y, p.z, (siren ? 0.25 + 0.3 * hit : 0.4 + 0.5 * hit) * s, L.c, 1.2 + 1.5 * hit, k, 0, 1, 0, 0, 0, 0.1 * s);
      F.dot(G.flare, p.x, p.y, p.z, 0.08 * s, L.c, 2 * hit, k, 0, 10, 0, 0, 0, 0.1 * s);
      for (let i = 0; i < 2; i++) {
        const an = a + i * Math.PI, c = i ? L.c2 : L.c, len = (siren ? 1.5 : 6) * s;
        B.set(p.x + Math.cos(an) * len, p.y - len * 0.15, p.z + Math.sin(an) * len);
        if (L.vols[i]) { span(L.vols[i], p, B, 0.08 * s, len * 0.3); L.vols[i].u.uA.value = 0.9 * k * (0.4 + 0.6 * calm) * (1 - 0.6 * (F.R.calm || 0)); }
        else { const P = L.P ||= new Float32Array(6); put(P, 0, p); put(P, 1, B); F.rib.strip(P, 2, u => (0.04 + u * 0.25) * s, c, u => (1 - u) * 0.5 * k, RB.soft); }
      }
      if (siren && (L.ping = (L.ping ?? 0) - L.dt) <= 0) { L.ping = 0.45; F.ring(p, L.c, 0.6 * s, 0.5, { i: 1, w: 0.05, fill: 0 }); }
      if (L.light) { L.light.pos.set(p.x + Math.cos(a) * 1.2 * L.s + (siren ? D.x : 0), p.y + (siren ? 0.1 : -0.3), p.z + Math.sin(a) * 1.2 * L.s + (siren ? D.z : 0)); L.light.i = (siren ? 4 : 10) * L.s * k * (siren ? 1 : 1 - 0.8 * (F.R.calm || 0)) * strobe(F, 0.5 + 0.5 * Math.sin(a), 0.7); if (!siren && F.R.calm) L.light.range = 14 * L.s * (1 - 0.5 * F.R.calm); if (L.o.police) L.light.color.copy(Math.sin(a) > 0 ? L.c : L.c2); }
      if (L.o.wash !== false) F.wash(L.c, (siren ? 0.025 * sat(1 - dist / 8) : 0.03 * (1 - (F.R.calm || 0))) * k * strobe(F, 0.5 + 0.5 * Math.sin(a), 0.5));
    },
  };
}
E.alarmLight = beacon(false);
E.siren = beacon(true);

function lampCone(search) {
  return {
    reach: search ? [0.3, 1, 0.2] : [0, -1, 0], len: search ? 60 : 6, far: search,
    init(F, L) { tint(L, search ? 0xd8e8ff : 0xfff0d8); L.vol('spot', L.c); L.ph = rand() * 6; if (!search) L.lamp(L.c, 0, 8); },
    step(F, L) {
      const { p, s, k, t } = L;
      C.copy(L.to);
      if (search && !L.aim) { const a = t * 0.4 + L.ph; C.set(p.x + Math.sin(a) * 25 * s, p.y + 60 * s, p.z + Math.cos(a * 0.7) * 25 * s); }
      else if (!search && !L.aim) { const f = F.floorAt(p.x, p.y, p.z); if (f > -Infinity && p.y - f > 0.5) C.set(p.x, f, p.z); }
      else if (L.target?.isActor) C.set(L.target.x, L.target.y + L.target.h * 0.3, L.target.z);
      D.subVectors(C, p); const len = D.length() || 1; D.divideScalar(len);
      const r1 = (L.o.r ?? (search ? len * 0.06 : Math.max(0.6, len * 0.22))) * (L.o.r ? s : search ? 1 : Math.max(0.5, s));
      B.copy(C).addScaledVector(D, search ? 0 : r1 * 0.8);
      span(L.vols[0], p, B, (search ? 0.5 : 0.12) * s, r1); L.vols[0].u.uA.value = (L.o.i ?? (search ? 1 : 0.5)) * k;
      F.dot(G.glow, p.x, p.y, p.z, (search ? 3 : 0.5) * s, L.c, 2, k);
      if (!search || L.aim) {
        const f = F.floorAt(C.x, C.y + 0.5, C.z);
        if (f > -Infinity && C.y - f < 2 * s) F.flat(G.glow, C.x, f + 0.03, C.z, r1 * 1.4, L.c, 0.8, k);
        if (L.light) { L.light.pos.copy(C).addScaledVector(D, -Math.min(len * 0.4, 2.5)); L.light.i = 14 * k; L.light.range = Math.max(5, len); }
        basis(D);
        for (let i = L.n(6); i--;) { const u = rr(0.2, 0.9); A.lerpVectors(p, C, u).addScaledVector(T1, rs(r1 * u * 0.7)).addScaledVector(T2, rs(r1 * u * 0.7)); F.G(G.dot, A.x, A.y, A.z, { vx: rs(0.05), vy: -0.05, vz: rs(0.05), color: L.c, i: 1.5, s0: 0.008, life: 2, fade: 'bell' }); }
      }
    },
  };
}
E.searchlight = lampCone(true);
E.spot = lampCone(false);

// ------------------------------------------------------------------ nuisances
E.stink = {
  init(F, L) { tint(L, 0x8aa040); L.P = new Float32Array(12 * 3); },
  step(F, L) {
    const { p, s, k, t } = L;
    for (let i = L.n(6); i--;) F.S(S.wisp, p.x + rs(0.4 * s), p.y + rs(0.2 * s), p.z + rs(0.4 * s), { vx: rs(0.15), vy: rr(0.3, 0.6) * s, vz: rs(0.15), color: L.c, a: 0.45 * k, s0: 0.3 * s, s1: 0.8 * s, life: 2.2, fade: 'bell', spin: rs(0.5), turb: 0.4 });
    for (let j = 0; j < 3; j++) {
      const u = (t * 0.5 + j / 3) % 1, x = (j - 1) * 0.28 * s;
      for (let i = 0; i < 12; i++) { const w = i / 11, y = (u * 0.6 + w * 0.45) * s, o = x + Math.sin(w * 7 - t * 6 + j) * 0.05 * s; put(L.P, i, A.set(p.x + F.camR.x * o, p.y + y, p.z + F.camR.z * o)); }
      F.rib.strip(L.P, 12, w => 0.03 * s * Math.sin(w * Math.PI) + 1e-4, L.c, Math.sin(u * Math.PI) * 0.9 * k, RB.liquid, { seed: 0.4 });
    }
  },
};
E.flies = {
  init(F, L) { tint(L, 0x0a0a0a); L.f = Array.from({ length: L.o.n ?? 9 }, () => [rr(2, 5), rr(3, 7), rr(2, 5), rand() * 9, rr(0.15, 0.4)]); },
  step(F, L) {
    const { p, s, k, t } = L, n = Math.ceil(L.f.length * Math.min(1, k));
    for (let i = 0; i < n; i++) {
      const [a, b, c, ph, r] = L.f[i], R = r * s;
      const x = Math.sin(t * a + ph) * R + Math.sin(t * 13 + ph) * 0.02 * s, y = Math.sin(t * b * 0.7 + ph * 2) * R * 0.5, z = Math.cos(t * c + ph) * R;
      F.soft.push(p.x + x, p.y + y, p.z + z, 0.013 * s, L.c.r, L.c.g, L.c.b, 1, S.ball, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      F.soft.push(p.x + x, p.y + y + 0.008 * s, p.z + z, 0.017 * s, 0.8, 0.8, 0.8, 0.25 + 0.2 * Math.sin(t * 90 + i), S.drop, 0, 1.6, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    }
  },
};

// ------------------------------------------------------------------ trails
E.trail = {
  far: true,
  init(F, L) { tint(L, 0xffc080); L.pts = []; L.P = new Float32Array(64 * 3); L.life = L.o.life ?? 1.2; L.acc = 0; },
  step(F, L, dt) {
    const { p, s, k, pts } = L, life = L.life;
    for (const q of pts) q.t += dt;
    while (pts.length && pts[0].t > life) pts.shift();
    const last = pts[pts.length - 1];
    if (last && last.v.distanceTo(p) > 200 * s) pts.length = 0;
    if (!pts.length || (pts[pts.length - 1].v.distanceTo(p) > 0.05 * s && (L.acc += dt) > life / 60)) { L.acc = 0; pts.push({ v: p.clone(), t: 0 }); if (pts.length > 62) pts.shift(); }
    const w = (L.o.width ?? 0.15) * s;
    if (pts.length >= 1 && pts[0].v.distanceTo(p) > w) {
      const n = pts.length + 1; pts.forEach((q, i) => put(L.P, i, q.v)); put(L.P, n - 1, p);
      const age = u => { const q = pts[Math.min(pts.length - 1, Math.round(u * (n - 1)))]; return u >= 1 ? 1 : sat(1 - q.t / life); };
      if (L.o.smoke) F.rib.strip(L.P, n, u => w * (3 - 2 * age(u)), L.c, u => age(u) * 0.5 * k, RB.smoke, { len: s });
      else { F.rib.strip(L.P, n, u => w * 0.45 * age(u), L.glow, u => age(u) ** 3 * 0.6 * k, RB.energy); F.rib.strip(L.P, n, u => w * (1.2 + 2 * (1 - age(u))), L.c, u => age(u) ** 1.5 * 0.4 * k, RB.flow, { len: w * 6, seed: 0.4 }); F.rib.strip(L.P, n, u => w * 3 * age(u), L.c, u => age(u) * 0.25 * k, RB.soft); }
      L.still = 0;
    } else if (!L.e.on || (L.still = (L.still || 0) + dt) > 0.5) {
      // nothing is moving: stream backward as if it were
      const d = L.thing ? D.set(-L.thing.fwd.x, -L.thing.fwd.y, -L.thing.fwd.z) : L.aim ? D.subVectors(L.to, p).normalize() : D.set(-1, 0, 0), len = L.aim ? L.len : 4 * s;
      basis(d);
      for (let i = 0; i < 16; i++) { const u = 1 - i / 15; put(L.P, i, A.copy(p).addScaledVector(d, u * len).addScaledVector(T2, Math.sin(u * 6 - L.t * 8) * w * u * 2)); }
      F.rib.strip(L.P, 16, u => w * u, L.glow, u => u * k, RB.energy); F.rib.strip(L.P, 16, u => w * 3.5 * u, L.c, u => u * 0.4 * k, RB.soft);
      for (let i = L.n(20); i--;) F.G(G.dot, p.x, p.y, p.z, { vx: d.x * len + rs(w * 3), vy: d.y * len + rs(w * 3), vz: d.z * len + rs(w * 3), color: L.c, i: 4, s0: w * 0.15, s1: 0, life: 1 });
    }
    if (!L.o.smoke) { F.dot(G.glow, p.x, p.y, p.z, w * 3, L.c, 0.8, k); for (let i = L.n(60); i--;) { along(L, rand()); const big = i % 6 === 0; F.G(big ? G.glint : G.dot, A.x + rs(w * 1.5), A.y + rs(w * 1.5), A.z + rs(w * 1.5), { vx: rs(w * 3), vy: rs(w * 3), vz: rs(w * 3), drag: 1, color: i % 2 ? L.c : L.hot, i: 4, s0: w * (big ? 0.9 : rr(0.08, 0.2)), s1: 0, life: life * rr(0.6, 1.4), tw: 15, rot: 0 }); } }
  },
};

// ------------------------------------------------------------------ around the camera
const rush = kind => ({ global: true, step(F, L) { F.wantWarp(kind, L.k, L); } });
E.warp = rush('warp'); E.plaid = rush('plaid'); E.speed = rush('speed');

function sky(kind, local) {
  return {
    global: true,
    init(F, L) {
      if (local && L.o.area !== 'all' && (L.o.local || (kind === 'confetti' && F.env.indoor))) { L.local = true; if (L.o.local || L.s < 1.5) return; }
      const f = F.floorAt(L.p.x, L.p.y, L.p.z);
      L.w = weather(L.o.storm ? 'storm' : kind, F.U, F.k, { color: L.tinted ? col(L.e.color) : undefined, density: L.o.density ?? (L.local ? 0.5 * Math.min(2.5, L.s) : Math.min(2.5, L.s)), floor: f > -Infinity && !F.env.terrain ? f : undefined, wind: L.o.wind });
      F.root.add(L.w); F.weatherN = (F.weatherN || 0) + 1;
    },
    step(F, L) {
      if (L.w) L.w.material.uniforms.uK.value = Math.min(1, L.k);
      if (L.local) return local(F, L);
      if (kind === 'rain' && !F.env.space) for (let i = L.n(30); i--;) { const x = F.cam.x + F.camF.x * 6 + rs(7), z = F.cam.z + F.camF.z * 6 + rs(7), f = F.floorAt(x, F.cam.y, z); F.G(G.ring, x, f + 0.02, z, { mode: O.flat, color: 0x8090a8, i: 0.5, s0: 0.02, s1: 0.14, life: 0.3, b0: 0.12 }); }
    },
    end(F, L) { if (L.w) { L.w.userData.dispose(); F.weatherN--; } },
  };
}
const PARTY = [0xff4060, 0xffc830, 0x40b0ff, 0x60e070, 0xc070ff, 0xff8030];
const fall = (icons, colors, size, rate) => (F, L) => {
  const { p, s } = L, R = (L.o.r ?? 3) * s, f = F.floorAt(p.x, p.y, p.z), top = f > -Infinity && p.y - f < 1.5 ? f + 4 : p.y, drop = f > -Infinity ? top - f : 6;
  // the first shower is already in the air, so that a short shot catches it
  const first = !L.filled; L.filled = true;
  for (let i = first ? F.n(rate * 2 * Math.min(3, s)) : L.n(rate * Math.min(3, s)); i--;) F.I(pick(icons), p.x + rs(R), first ? top - rand() * drop * 0.9 : top + rs(0.5), p.z + rs(R), { vy: -rr(1.5, 2.5), grav: 2, drag: 1.2, flut: 0.6, fin: first ? 0.06 : 0, mode: O.plane, spin: rs(5), color: L.e.color ?? pick(colors), s0: size * rr(0.7, 1.3), b0: 0.35, life: Math.min(8, drop / 1.2 + 1.5), floor: f, stick: 1, fade: 'hold' });
};
E.rain = sky('rain');
{ const base = E.rain.step; E.rain.step = (F, L) => { base(F, L); if (!F.env.indoor && !F.env.vacuum) F.haze(0x8090a8, (L.o.storm ? 0.6 : 0.4) * L.k, (L.o.storm ? 0.03 : 0.015) * L.k); }; }
E.snowfall = sky('snow');
{ const base = E.snowfall.step; E.snowfall.step = (F, L) => { base(F, L); if (!F.env.indoor && !F.env.vacuum) F.haze(0xd0d8e4, 0.15 * L.k, 0.008 * L.k); }; }
E.motes = sky('motes');
{ const base = E.motes.init; E.motes.init = (F, L) => { if (F.env.sunlit > 0.5 && L.o.density === undefined) L.o = { ...L.o, density: 4 * Math.min(2.5, L.s) }; base(F, L); if (F.env.sunlit > 0.5 && L.w) L.w.material.uniforms.uS.value.multiply(new THREE.Vector4(1.5, 1.5, 1, 0.7)); }; }
E.petals = sky('petals', fall([I.petal], [0xffb0c8, 0xffe0e8, 0xff7090, 0xffffff], 0.05, 20));
E.confettiFall = sky('confetti', fall([I.confetti, I.confetti, I.streamer], PARTY, 0.06, 45));
E.fireflies = sky('fireflies');
E.sandstorm = sky('sandstorm');
{ const base = E.sandstorm.step; E.sandstorm.step = (F, L) => { base(F, L); for (let i = L.n(8); i--;) { const x = F.cam.x + F.camF.x * 12 + rs(14), z = F.cam.z + F.camF.z * 12 + rs(14), f = F.floorAt(x, F.cam.y, z); F.S(S.dust, x - 8, (f > -Infinity ? f : F.cam.y - 2) + rr(0.5, 3), z, { vx: 12, vz: 4.8, color: L.e.color ?? 0xc8a880, a: 0.5 * L.k, s0: 3, s1: 5, life: 1.5, fade: 'bell' }); } F.haze(L.e.color ?? 0xd8b088, 0.5 * L.k, 0.06 * L.k); }; }
E.ash = sky('ash');
E.bubbles = sky('bubbles');

// ------------------------------------------------------------------ extras
E.mist = {
  warm: 5,
  init(F, L) { tint(L, F.env.sunlit > 0.5 ? 0xc8c4c0 : 0xa0a8b8); },
  step(F, L) { const { p, s, k } = L, R = (L.o.r ?? 4) * s; for (let i = L.n(5); i--;) F.S(i % 2 ? S.dust : S.wisp, p.x + rs(R), p.y + rr(0, 0.5) * s, p.z + rs(R), { vx: 0.3 * s, vz: 0.1, color: L.c, a: 0.4 * k, s0: 2 * s, s1: 3.5 * s, life: 6, fade: 'bell', spin: rs(0.1) }); },
};
E.transport = { init(F, L) { E.electric.init(F, L); L.o = { ...L.o, transport: true }; if (!L.who) { L.transporting = true; if (!L.tinted) tint(L, 0xffc860); L.vol('column', L.c); } }, step(F, L, dt) { if (L.who) return E.electric.step(F, L, dt); L.who = { x: L.p.x, y: L.p.y, z: L.p.z, h: 1.8 * L.s, r: 0.35, scale: 1, head: { y: L.p.y + 1.8 * L.s }, fx: {} }; E.electric.step(F, L, dt); L.who = null; } };
E.zzz = { step(F, L, dt) { if ((L.next = (L.next ?? 0) - dt) <= 0 && L.k > 0.1) { L.next = 2.4; F.play('zzz', L); } } };
E.hearts = { step(F, L, dt) { if ((L.next = (L.next ?? 0) - dt) <= 0 && L.k > 0.1) { L.next = 1.6; F.play('hearts', L); } } };
E.notes = { step(F, L, dt) { if ((L.next = (L.next ?? 0) - dt) <= 0 && L.k > 0.1) { L.next = 1.8; F.play('notes', L); } } };
E.stars = { step(F, L, dt) { if ((L.next = (L.next ?? 0) - dt) <= 0 && L.k > 0.1) { L.next = FXT.starsS * 0.9; F.play('stars', L); } } };

export const EMIT = E;
