// One-shot effects. Each recipe gets the kit K and a context:
// { x, y, z, s (scale), dir, to, from, c (colour or null), surf, gy (ground), o, F }
import { v, vd, col2, set, lit, glow, toon, smoke, fire, spark, SPR, STRETCH, FLAT, PLANE, UPRIGHT, TUMBLE, AXIS } from './kit.js';
import { TUNE } from './tune.js';
import { isGrand, isWave } from './magic.js';

const UP = [0, 1, 0];
export const SURF = {
  grass: { dust: '#9a9070', bits: ['#5a7a2a', '#7a8a3a'], spr: 'leaf', a: .4 },
  dirt: { dust: '#b09a7c', bits: ['#5a4430', '#6e5640'], spr: 'chip0', a: .65 },
  mud: { dust: '#5a4632', bits: ['#3e2e1e', '#4e3a26'], spr: 'blob', a: .2, wet: 1 },
  stone: { dust: '#b4aea4', bits: ['#7a746c', '#8e877b'], spr: 'chip1', a: .55 },
  wood: { dust: '#a08a6a', bits: ['#8a6440', '#6a4a2c'], spr: 'splinter', a: .35 },
  metal: { dust: '#8a8a8a', bits: ['#777777'], spr: 'chip2', a: .2, sparks: 1 },
  water: { dust: '#cfe4f0', bits: ['#cfe4f0'], spr: 'drop', a: .3, water: 1 },
  leaves: { dust: '#8a7450', bits: ['#8a5a28', '#a87a30', '#6a5a2a'], spr: 'leaf', a: .3 },
  straw: { dust: '#c0a868', bits: ['#d0b060', '#b89848'], spr: 'straw', a: .4 },
  cloth: { dust: '#b0a898', bits: ['#b0a898'], spr: 'puff', a: .25 },
  glass: { dust: '#c8d8e0', bits: ['#c8e8ff'], spr: 'shard', a: .15 },
  pottery: { dust: '#b08a70', bits: ['#a85a38', '#c07048'], spr: 'chip1', a: .45 },
  ceramic: { dust: '#d0ccc4', bits: ['#e8e4dc', '#8090c0'], spr: 'chip1', a: .35 },
  bone: { dust: '#c0b8a0', bits: ['#d8d0b8'], spr: 'splinter', a: .3 },
  flesh: { dust: '#b0a090', bits: ['#b0a090'], spr: 'puff', a: .3 },
};
const surfOf = e => SURF[e.surf] || SURF.dirt;
const GOLD = '#ffc860', CONF = ['#ff4a5a', '#ffc830', '#40b0ff', '#60d060', '#c070ff', '#ff8a30'];

// ---------------------------------------------------------------- building blocks
function dustRing(K, e, n, rad, speed, size, life, c, a) {
  for (let i = 0, N = K.n(n); i < N; i++) {
    const t = (i + K.r()) / N * 6.283, cx = Math.cos(t), cz = Math.sin(t), sp = speed * K.rr(.6, 1.2) * e.s;
    const p = smoke(K, e.x + cx * rad * e.s, e.gy + size * .3 * e.s, e.z + cz * rad * e.s, life * K.rr(.7, 1.3), size * .5 * e.s, size * K.rr(1, 1.5) * e.s, c, a);
    v(p, cx * sp, K.rr(.2, .8) * e.s, cz * sp); p.drag = 3.5; p.floor = e.gy;
  }
}
function cloud(K, e, n, rad, size, life, c, a, rise = .5, speed = 1) {
  for (let i = 0, N = K.n(n); i < N; i++) {
    const d = K.ball(), k = rad * e.s * K.r();
    const p = smoke(K, e.x + d[0] * k, e.y + d[1] * k, e.z + d[2] * k, life * K.rr(.7, 1.3), size * .5 * e.s, size * K.rr(.9, 1.4) * e.s, c, a);
    vd(p, d, speed * e.s * K.rr(.5, 1.2)); p.vy += rise * e.s; p.drag = 2.5;
  }
}
function bits(K, e, n, spr, cols, speed, size, life = 1.2, o = {}) {
  const dir = o.dir || e.dir || UP, spread = o.spread ?? (e.dir ? .7 : 1.2);
  for (let i = 0, N = K.n(n); i < N; i++) {
    const d = K.cone(dir, spread); if (!e.dir && d[1] < 0) d[1] = -d[1];
    const sz = size * 1.3 * e.s * K.rr(.6, 1.4), s = spr === 'chip' ? 'chip' + (i % 3) : spr;
    const p = lit(vd(K.p(s, e.x, e.y, e.z, life * K.rr(.7, 1.3), sz), d, speed * e.s * K.rr(.4, 1.1)), K.pick(cols), o.a ?? 1);
    set(p, { grav: o.grav ?? 9.8, drag: o.drag ?? .5, rot: K.r() * 6.28, spin: K.rr(-12, 12), fin: 0, fout: .25, floor: e.gy + .01, hit: o.hit ?? 1, soft: false });
    if (o.tumble) set(p, { face: TUMBLE, bx: K.r() * 6, bspin: K.rr(5, 12), spin: K.rr(-4, 4), turb: o.turb ?? 2 });
    if (o.stretch) set(p, { face: STRETCH, asp: o.stretch, f: SPR.drop });
    if (o.glow) glow(p, K.pick(cols), o.glow);
  }
}
function flutter(K, e, n, spr, cols, speed, size, life = 2.5, o = {}) {
  bits(K, e, n, spr, cols, speed, size, life, { grav: o.grav ?? 1.6, drag: o.drag ?? 2.5, tumble: true, hit: 3, spread: 1.3, ...o });
}
function drops(K, e, n, c, speed, size, o = {}) {
  const dir = o.dir || e.dir || UP;
  for (let i = 0, N = K.n(n); i < N; i++) {
    const d = K.cone(dir, o.spread ?? .8), sz = size * 1.4 * e.s * K.rr(.5, 1.4);
    const p = lit(vd(K.p('blob', e.x + d[0] * .1 * e.s, e.y, e.z + d[2] * .1 * e.s, o.life ?? 1.2, sz, sz * .7), d, speed * e.s * K.rr(.4, 1.1)), c, o.a ?? .9);
    set(p, { face: STRETCH, asp: .03, grav: 9.8, drag: .3, fin: 0, fout: .2, floor: o.floor ?? e.gy, hit: 2, soft: false });
    if (o.glow) glow(p, c, o.glow);
  }
}
function ring(K, x, y, z, s0, s1, life, c, k = 1.5, a = .8, spr = 'ring_soft') {
  return set(glow(K.p(spr, x, y, z, life, s0, s1), c, k, a), { face: FLAT, ease: 2, fin: .05, fout: .8, soft: false });
}
function flashAt(K, e, size, c = '#fff0d0', k = 4, life = TUNE.flashSec, spr = 'flash') {
  const f = e.F.flashK(); if (f <= 0) return {};
  return set(glow(K.p(spr, e.x, e.y, e.z, life, size * e.s * .7, size * e.s), c, k * (.3 + .7 * f), .4 + .6 * f), { fin: 0, fout: .8, rot: K.r() * 6.28, ease: 2 });
}
function sparks(K, e, n, speed, c = '#ffb050', life = .4, k = 6) {
  for (let i = 0, N = K.n(n); i < N; i++) { const p = spark(K, e.x, e.y, e.z, e.dir ? K.cone(e.dir, .8) : K.ball(), speed * e.s * K.rr(.4, 1.2), life * K.rr(.5, 1.3), c, k, .06 * e.s); p.floor = e.gy; p.hit = 1; }
}
function twinkles(K, e, n, rad, c, life = 1, speed = .8, size = .18, k = 4) {
  for (let i = 0, N = K.n(n); i < N; i++) {
    const d = K.ball(), q = rad * e.s * Math.sqrt(K.r());
    const p = glow(vd(K.p(i % 3 ? 'sparkle' : 'core', e.x + d[0] * q, e.y + d[1] * q, e.z + d[2] * q, life * K.rr(.6, 1.4), size * 1.4 * e.s * K.rr(.6, 1.5), 0), d, speed * e.s * K.rr(.3, 1.2)), c, k);
    set(p, { drag: 2, twinkle: 18, fin: .1, fout: .5, delay: K.r() * .15, grav: -.2 });
  }
}
function embers(K, e, n, speed, life = 1.5, rad = .3) {
  for (let i = 0, N = K.n(n); i < N; i++) {
    const d = K.ball(); d[1] = Math.abs(d[1]);
    const p = glow(vd(K.p('ember', e.x + d[0] * rad * e.s, e.y + d[1] * rad * e.s, e.z + d[2] * rad * e.s, life * K.rr(.5, 1.4), .09 * Math.sqrt(e.s) * K.rr(.6, 1.5), .02), d, speed * e.s * K.rr(.3, 1.2)), '#ffa040', 6);
    col2(p, '#ff3010', 3); set(p, { drag: 1.8, grav: -1.2, turb: 5, twinkle: 20, fin: 0 });
  }
}
function crown(K, e, c, a = .8, k = 1) {
  const y = e.wy ?? e.gy;
  for (let i = 0; i < 2; i++) set(lit(K.p('splash', e.x, y + .35 * e.s * k, e.z, .55, .9 * e.s * k, 1.7 * e.s * k), c, a), { face: UPRIGHT, ease: 2, fin: .05, fout: .7, delay: i * .06, asp: 1 - i * .3, soft: false });
  for (let i = 0; i < 3; i++) set(ring(K, e.x, y + .02, e.z, .3 * e.s, (2.2 + i * .6) * e.s * k, 1 + i * .3, c, .8, .5, 'ring'), { delay: i * .12 });
}
function liquid(K, e, c, foam, decal) {
  const y = Math.max(e.y, e.gy + .05), E = { ...e, y, dir: e.dir || UP };
  drops(K, E, 40, c, 5, .08, { spread: 1 });
  drops(K, E, 10, c, 3, .13, { spread: .9 });
  if (foam) cloud(K, E, 5, .2, .5, .7, foam, .7, .3, 1.5);
  crown(K, { ...E, wy: e.gy }, c, .85, 1.1);
  if (decal) e.F.decal('spill', [e.x, e.gy, e.z], UP, { size: 1.6 * e.s, color: decal, opacity: .85 });
}
function blast(K, e, k = 1, dark = '#3a3430') {
  const s = e.s * k;
  flashAt(K, e, 5 * k, '#ff9030', 3, .25, 'glow');
  e.F.light([e.x, e.y + 1, e.z], '#ff8a30', 120 * s, .7, 18 * s);
  for (let i = 0, N = K.n(16); i < N; i++) {
    const d = K.ball(); d[1] = Math.abs(d[1]) * .9 + .1;
    const p = fire(K, e.x + d[0] * .4 * s, e.y + d[1] * .4 * s, e.z + d[2] * .4 * s, K.rr(.6, 1.1), 1.2 * s, K.rr(2.4, 3.6) * s, 1.15, 1.1);
    vd(p, d, K.rr(2, 6) * s); p.drag = 3.5; p.grav = -1.5; p.delay = K.r() * .12;
  }
  for (let i = 0, N = K.n(10); i < N; i++) {
    const d = K.ball(); d[1] = Math.abs(d[1]);
    const p = smoke(K, e.x + d[0] * s, e.y + (.5 + d[1]) * s, e.z + d[2] * s, K.rr(1.8, 3), 1.5 * s, K.rr(3, 4.5) * s, dark, .6);
    vd(p, d, 2.5 * s); p.vy += 1.5; p.drag = 1.2; p.delay = .2 + K.r() * .3; p.wind = .3;
  }
  embers(K, { ...e, s }, 30, 7, 1.8); sparks(K, { ...e, s, dir: null }, 16, 10, '#ffa040', .7);
  if (e.y - e.gy < 2 * s) { ring(K, e.x, e.gy + .1, e.z, 1 * s, 9 * s, .5, '#ffb070', 1.5, .6, 'shock'); e.F.decal('scorch', [e.x, e.gy, e.z], UP, { size: 4 * s }); }
  e.F.haze([e.x, e.y + 1.5 * s, e.z], 3 * s, 1.5);
}

// ---------------------------------------------------------------- recipes
export const BURSTS = {
  dust(K, e) {
    const S = surfOf(e); if (S.water || e.wy !== undefined) return BURSTS.splash(K, { ...e, s: e.s * .5 });
    if (S.wet) return drops(K, e, 8, S.bits[0], 2.5, .06);
    const c = e.c || S.dust;
    if (e.dir) for (let i = 0, N = K.n(6); i < N; i++) { const p = smoke(K, e.x, e.y + .15 * e.s, e.z, K.rr(.6, 1.1), .3 * e.s, K.rr(.8, 1.3) * e.s, c, S.a); vd(p, K.cone(e.dir, .5), K.rr(1, 3) * e.s); p.vy += .4; p.drag = 3; }
    else dustRing(K, { ...e, gy: Math.abs(e.y - e.gy) < .5 ? e.gy : e.y }, 9, .15, 2.2, 1, 1.1, c, S.a);
  },
  puff(K, e) { cloud(K, e, 6, .15, .7, .8, e.c || '#d8d0c4', .6, .4, 1.2); },
  land(K, e) {
    const S = surfOf(e);
    if (S.water || e.wy !== undefined) return BURSTS.splash(K, e);
    if (S.wet) return BURSTS.mud_splash(K, { ...e, y: e.gy, s: e.s * .8 });
    dustRing(K, e, 10, .3, 3, 1, 1, e.c || S.dust, S.a);
    if (S.sparks) sparks(K, { ...e, y: e.gy + .05, dir: UP }, 8, 4);
    else if (S.spr !== 'puff') bits(K, { ...e, y: e.gy + .1, dir: null }, S.spr === 'leaf' || S.spr === 'straw' ? 10 : 6, S.spr, S.bits, 3.5, S.spr === 'leaf' ? .12 : .06, 1, S.spr === 'leaf' ? { grav: 4, drag: 2, tumble: true } : {});
  },
  step(K, e) {
    const S = surfOf(e);
    if (S.water || e.wy !== undefined) { drops(K, { ...e, y: e.wy ?? e.gy }, 5, '#d8ecf8', 2.2, .04); return; }
    if (S.wet) return drops(K, e, 3, S.bits[0], 1.8, .04);
    if (S.spr === 'leaf' || S.spr === 'straw') { if (K.r() < .5) bits(K, { ...e, y: e.gy + .05 }, 2, S.spr, S.bits, 1.8, .09, .8, { grav: 4, drag: 2, tumble: true }); }
    if (e.surf === 'grass' || e.surf === 'wood' || e.surf === 'metal' || e.surf === 'cloth') return;
    for (let i = 0, N = K.n(2); i < N; i++) { const p = smoke(K, e.x, e.gy + .1, e.z, K.rr(.5, .8), .2 * e.s, .6 * e.s, S.dust, S.a * .6); v(p, (e.dir?.[0] || 0) * .8 + K.rr(-.3, .3), .4, (e.dir?.[2] || 0) * .8 + K.rr(-.3, .3)); p.floor = e.gy; }
  },
  splash(K, e) {
    const c = e.c || '#d8ecf8', y = e.wy ?? (Math.abs(e.y - e.gy) < .3 ? e.gy : e.y), E = { ...e, y, wy: y };
    drops(K, E, 44, c, 5.5, .06, { spread: .7, floor: y, a: .8 });
    drops(K, E, 14, c, 7, .09, { spread: .25, floor: y, a: .8 });
    crown(K, E, c, .75, 1.4);
    for (let i = 0, N = K.n(8); i < N; i++) { const p = smoke(K, e.x, y + .2, e.z, K.rr(.6, 1), .4 * e.s, 1 * e.s, c, .35); vd(p, K.cone(UP, .5), K.rr(2, 4) * e.s); p.grav = 5; p.drag = 1.5; }
    e.F.ripple([e.x, y, e.z], 2 * e.s);
  },
  mud_splash(K, e) {
    const c = e.c || '#5e4430', E = { ...e, y: Math.max(e.y, e.gy) + .05 };
    drops(K, E, 28, c, 5, .11, { spread: .9, a: 1 }); drops(K, E, 10, '#6a5036', 3.5, .18, { spread: 1, a: 1 });
    set(lit(K.p('splash', e.x, e.gy + .4 * e.s, e.z, .55, 1 * e.s, 2 * e.s), c, .95), { face: UPRIGHT, ease: 2, fin: .05, fout: .6, soft: false });
    e.F.decal('mud_splat', [e.x, e.gy, e.z], UP, { size: 1.8 * e.s });
    e.F.ripple([e.x, e.y, e.z], 1.5 * e.s);
  },
  ripple(K, e) {
    const y = e.wy ?? e.y;
    if (!e.F.ripple([e.x, y, e.z], e.s)) for (let i = 0; i < 3; i++) set(ring(K, e.x, y + .02, e.z, .2 * e.s, 2 * e.s, 1.4, e.c || '#cfe4f0', .7, .5, 'ring'), { delay: i * .25 });
  },
  droplets(K, e) { drops(K, e, 18, e.c || '#d8ecf8', 3, .04, { spread: 1.2, a: .8 }); },
  bubbles_pop(K, e) {
    for (let i = 0, N = K.n(10); i < N; i++) {
      const d = K.ball(), q = .4 * e.s * K.r(), sz = K.rr(.08, .22) * e.s;
      const p = set(toon(K.p('bubble', e.x + d[0] * q, e.y + d[1] * q, e.z + d[2] * q, K.rr(.4, 1.1), sz * .5, sz), e.c || '#d0ecff', .9, .8), { add: .4, ease: 2, fin: .1, fout: .05, turb: 1 });
      v(p, d[0] * .5, K.rr(.4, 1), d[2] * .5);
      p.end = b => set(glow(K.p('ring', b.x, b.y, b.z, .15, sz, sz * 1.8), e.c || '#d0ecff', 1, .7), { fin: 0, fout: 1 });
    }
  },
  leaves(K, e) { flutter(K, e, 30, 'leaf', e.c ? [e.c] : ['#5a7a2a', '#7a9a34', '#a8842c', '#4a6a24'], 4, .14); },
  petals(K, e) { flutter(K, e, 30, 'petal', e.c ? [e.c] : ['#ffb0c8', '#fff0f0', '#ff7090', '#ffe0a0'], 3.5, .08, 3); },
  feathers(K, e) {
    const cols = e.c ? [e.c] : ['#f4f4f0', '#e0e4ec', '#ffffff'];
    flutter(K, e, 34, 'feather', cols, 6, .24, 3.2, { grav: .9, drag: 3.5, turb: 3 });
    cloud(K, e, 6, .3, 1, .8, cols[0], .55, .2, 2.5);
  },
  splinters(K, e) {
    bits(K, e, 18, 'splinter', e.c ? [e.c] : SURF.wood.bits, 5.5, .22, 1.6, { spread: 1 });
    bits(K, e, 8, 'chip', SURF.wood.bits, 4, .08, 1.2);
    cloud(K, e, 4, .3, 1, .9, SURF.wood.dust, .4);
    e.F.chunks('wood', [e.x, e.y, e.z], e.dir, 5 * e.s, .12 * e.s);
  },
  chips(K, e) {
    const S = SURF[e.surf] || SURF.stone;
    bits(K, e, 14, S.spr === 'splinter' || S.spr === 'straw' || S.spr === 'leaf' ? S.spr : 'chip', e.c ? [e.c] : S.bits, 5, .08, 1.1);
    cloud(K, e, 3, .1, .6, .7, S.dust, .4);
    if (S.sparks) sparks(K, e, 10, 6);
  },
  debris(K, e) {
    const S = SURF[e.surf] || SURF.stone;
    bits(K, e, 20, 'chip', e.c ? [e.c] : S.bits, 6, .14, 1.8, { spread: 1.1 });
    cloud(K, e, 8, .5, 1.6, 1.6, S.dust, .55, .6, 2);
    e.F.chunks(e.surf || 'stone', [e.x, e.y, e.z], e.dir, 8 * e.s, .16 * e.s);
  },
  sparks(K, e) { sparks(K, e, 18, 7, e.c || '#ffb050', .5); flashAt(K, e, .8, e.c || '#ffc070', 3, .1, 'glow'); e.F.light([e.x, e.y, e.z], e.c || '#ffa040', 10, .15, 6); },
  clang(K, e) {
    flashAt(K, e, 1.3, '#fff4d8', 5, .14, 'glint'); sparks(K, e, 20, 8, '#ffc060', .45, 7);
    set(glow(K.p('ring', e.x, e.y, e.z, .2, .2 * e.s, 1.3 * e.s), '#fff0d0', 2, .7), { ease: 2, fin: 0, fout: 1 });
    e.F.light([e.x, e.y, e.z], '#ffd090', 16, .12, 6);
  },
  bonk(K, e) {
    set(toon(K.p('bonk', e.x, e.y, e.z, .35, .7 * e.s, 1.7 * e.s), e.c || '#ffb020', 1.5), { ease: 2, fin: 0, fout: .5, rot: K.r() * 6.28 });
    set(toon(K.p('bonk', e.x, e.y, e.z, .3, .4 * e.s, 1 * e.s), '#fff6c0', 1.6), { ease: 2, fin: 0, fout: .5, rot: K.r() * 6.28 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + K.r(), d = [Math.cos(a), .6 + K.r() * .5, Math.sin(a)]; set(toon(vd(K.p('star', e.x, e.y, e.z, .7, .4 * e.s, .2 * e.s), d, 4.5 * e.s), '#ffe060', 1.5), { drag: 3, grav: 3, spin: 8, fin: 0, fout: .4 }); }
    cloud(K, e, 3, .1, .5, .4, '#fff8e8', .5, .2, 2);
  },
  stars(K, e) { e.F.halo(e, TUNE.starsSec); },
  hit(K, e) { impact(K, e, 1); },
  hit_big(K, e) { impact(K, e, 1.8); },
  shockwave(K, e) {
    if (isWave(e.o)) return BURSTS.magic_wave(K, e);
    const S = surfOf(e), s = e.s;
    ring(K, e.x, e.gy + .08, e.z, 1 * s, 10 * s, .55, e.c || '#fff0d8', 1.2, .6, 'shock');
    set(ring(K, e.x, e.gy + .12, e.z, .5 * s, 7 * s, .7, e.c || '#ffe0b0', 1, .5, 'ring'), { delay: .08 });
    dustRing(K, e, 22, .6, 9, 1.6, 1.3, S.dust, .55);
    bits(K, { ...e, y: e.gy + .1, dir: null }, 14, 'chip', S.bits, 6, .1, 1.2);
    if (e.surf === 'stone' || !e.surf) e.F.decal('crack', [e.x, e.gy, e.z], UP, { size: 3 * s, opacity: .8 });
  },
  crumbs(K, e) { bits(K, e, 16, 'chip', e.c ? [e.c] : ['#b07a3a', '#d8a860', '#8a5a2a'], 2.2, .035, 1.2); },
  goo(K, e) {
    const c = e.c || '#7ac030'; drops(K, e, 16, c, 3.5, .1, { spread: 1, a: 1 }); drops(K, e, 6, c, 2, .18, { a: 1 });
    e.F.decal('spill', [e.x, e.gy, e.z], UP, { size: 1.2 * e.s, color: c });
  },
  spit(K, e) {
    if (e.to) return lob(K, e, e.c || '#e0f0e8', .07, 6);
    drops(K, e, 10, e.c || '#e0f0e8', 6, .035, { spread: .18, dir: e.dir || [0, 0, 1] });
  },
  stink(K, e) {
    const c = e.c || '#8a9a48';
    cloud(K, e, 10, .4, 1.4, 2.2, c, .45, .5, 1);
    for (let i = 0; i < 4; i++) { const d = K.ball(); set(v(lit(K.p('wisp', e.x + d[0] * .5 * e.s, e.y, e.z + d[2] * .5 * e.s, 1.6, .7 * e.s, 1.1 * e.s), '#a0b060', .45), 0, .8, 0), { asp: 1.6, delay: i * .15, fin: .3 }); }
  },
  breath_mist(K, e) {
    const d = e.dir || [0, 0, 1];
    for (let i = 0, N = K.n(5); i < N; i++) { const p = smoke(K, e.x, e.y, e.z, K.rr(.8, 1.3), .08 * e.s, .45 * e.s, e.c || '#e8f0f8', .3); vd(p, K.cone(d, .2), 1.1 * e.s); p.vy += .15; p.drag = 2; p.delay = i * .06; }
  },
  smoke_puff(K, e) { cloud(K, e, 8, .25, 1.2, 1.6, e.c || '#6a6662', .6, .8, 1.5); },
  snuff(K, e) {
    for (let i = 0, N = K.n(8); i < N; i++) { const p = smoke(K, e.x, e.y, e.z, K.rr(1.4, 2.2), .08 * e.s, .5 * e.s, '#b8b8b8', .4); v(p, K.rr(-.1, .1), K.rr(.5, .9) * e.s, K.rr(-.1, .1)); p.drag = .5; p.turb = .8; p.delay = i * .1; p.wind = .4; }
    set(glow(K.p('ember', e.x, e.y, e.z, .6, .08 * e.s, .02), '#ff6020', 5), { fin: 0, fout: 1 });
  },
  fire_burst(K, e) {
    if (e.from && !e.o.landed) return e.F.jet(e.from, [e.x, e.y, e.z], .5, e.s, () => BURSTS.fire_burst(K, { ...e, o: { ...e.o, landed: true } }));
    if (e.to && !e.o.landed) return e.F.jet([e.x, e.y, e.z], e.to, .6, e.s, () => e.F.spawn('fire_burst', { pos: e.to, scale: e.s, landed: true }));
    // where a jet is already burning, or another burst just went off, only a little more is added
    const share = e.F.burstShare ? e.F.burstShare(e.x, e.y, e.z) : 1;
    const s = e.s * TUNE.fireBurstK * (e.F.playing?.() ? TUNE.fireBurstPlayK : 1) * (.6 + .4 * share), E = { ...e, s };
    const was = K.clear; K.clear = true;
    if (share > .6) { flashAt(K, E, 3, '#ffa040', 2.5, .2, 'glow'); e.F.light([e.x, e.y + 1.2, e.z], '#ff8020', 50 * s, .6, 12 * s); }
    for (let i = 0, N = K.n(14 * share); i < N; i++) {
      const a = K.r() * 6.283, up = i % 3 === 0;
      const p = fire(K, e.x + Math.cos(a) * .3 * s, e.y + .4 * s, e.z + Math.sin(a) * .3 * s, K.rr(.45, .8), .9 * s, K.rr(1.6, 2.4) * s, 1.15, 1.05);
      if (up) v(p, Math.cos(a), K.rr(3, 5) * s, Math.sin(a)); else v(p, Math.cos(a) * 4 * s, K.rr(.5, 1.2), Math.sin(a) * 4 * s);
      p.drag = 3.5; p.grav = -2; p.delay = K.r() * .1; p.floor = e.gy;
    }
    for (let i = 0, N = K.n(4 * share); i < N; i++) { const p = smoke(K, e.x + K.rr(-.8, .8) * s, e.y + 1.5 * s, e.z + K.rr(-.8, .8) * s, K.rr(1, 1.6), 1 * s, 2.6 * s, '#2e2a28', .32); v(p, 0, 2.2 * s, 0); p.delay = .25 + K.r() * .25; p.drag = .8; }
    embers(K, E, 18 * share, 5, 1.2, .8);
    if (share > .6) ring(K, e.x, e.gy + .1, e.z, 1 * s, 5 * s, .4, '#ff9030', 1.6, .6, 'shock');
    K.clear = was;
    e.F.decal('scorch', [e.x, e.gy, e.z], UP, { size: 3.5 * s }); e.F.haze([e.x, e.y + 1.5, e.z], 2 * s, 1.2);
  },
  explosion(K, e) { blast(K, e, 1.2); bits(K, { ...e, dir: null }, 16, 'chip', SURF.stone.bits, 9, .12, 1.6); },
  embers_burst(K, e) { embers(K, e, 40, 4, 2); flashAt(K, e, 1.5, '#ff7020', 2, .3, 'glow'); },
  confetti(K, e) { flutter(K, e, 90, 'confetti', e.c ? [e.c, '#ffffff'] : CONF, 8, .09, 3.5, { grav: 2.2, drag: 2.8, spread: .8 }); },
  poof(K, e) {
    const c = e.c || '#e8e0f0';
    for (let i = 0, N = K.n(12); i < N; i++) {
      const d = K.ball(), p = lit(vd(K.p('cloud', e.x + d[0] * .2 * e.s, e.y + d[1] * .2 * e.s, e.z + d[2] * .2 * e.s, K.rr(.5, .8), .4 * e.s, K.rr(.8, 1.2) * e.s), d, 2.4 * e.s), c, .95);
      set(p, { drag: 4, ease: 2, fin: .05, fout: .5, rot: K.rr(-.5, .5) });
    }
    cloud(K, e, 5, .3, 1.3, 1, c, .5, .3, 1.5); twinkles(K, e, 8, .6, '#fff0c0', .7, 2);
  },
  sparkle(K, e) { const c = e.c || GOLD; twinkles(K, e, 16, .35, c, .9, 1.4, .22); flashAt(K, e, 1.2, c, 2, .3, 'glint'); },
  fairy_dust(K, e) {
    const c = e.c || '#ffe890';
    if (e.to) return stream(K, e, c, 50);
    for (let i = 0, N = K.n(80); i < N; i++) {
      const d = K.ball(), q = .8 * e.s * K.r();
      const p = glow(K.p(i % 4 ? 'core' : 'sparkle', e.x + d[0] * q, e.y + d[1] * q * .6, e.z + d[2] * q, K.rr(1.2, 2.4), K.rr(.12, .3) * e.s, .03), i % 5 ? c : '#ffb0f0', 5);
      v(p, d[0] * 1.2, K.rr(-.1, .8), d[2] * 1.2); set(p, { grav: .5, drag: 1.2, turb: 1.2, twinkle: 22, delay: K.r() * .5 });
    }
    set(glow(K.p('glow', e.x, e.y, e.z, 1.2, 1.5 * e.s, 2.5 * e.s), c, .6, .6), { fin: .2, fout: .8 });
    e.F.light([e.x, e.y, e.z], c, 8, 1, 6);
  },
  magic_burst(K, e) {
    if (isWave(e.o)) return BURSTS.magic_wave(K, e);
    const c = e.c || GOLD;
    flashAt(K, e, 4, c, 3, .4, 'glow'); flashAt(K, e, 5, c, 1.5, .6, 'rays');
    e.F.light([e.x, e.y, e.z], c, 60 * e.s, .8, 14);
        ring(K, e.x, e.gy + .1, e.z, .5 * e.s, 7 * e.s, .7, c, 1.5, .6, 'shock');
    twinkles(K, e, 70, .4, c, 1.4, 6, .25, 5);
    for (let i = 0, N = K.n(10); i < N; i++) { const d = K.ball(), p = fire(K, e.x, e.y, e.z, K.rr(.6, 1), .6 * e.s, 1.8 * e.s, 1, 1, 1); vd(p, d, 3 * e.s); p.drag = 3; p.add = .6; p.a = .5; }
  },
  // A wave of golden light rolling out along the floor. `to` or `dir` sends it one way.
  magic_wave(K, e) {
    const o = e.o, dur = o.dur || TUNE.magicWaveSec;
    e.F.timed('magic_wave', { pos: [e.x, e.gy > e.y - 30 ? e.gy : e.y, e.z], scale: e.s, color: e.c ?? undefined, to: e.to || undefined, dir: e.dir || undefined, radius: o.radius, height: o.height, palette: o.palette, light: o.light }, dur);
    flashAt(K, { ...e, y: (e.gy > e.y - 30 ? e.gy : e.y) + 1 }, 5, e.c || GOLD, 2, .6, 'glow');
  },
  transform(K, e) {
    const grand = isGrand({ ...e.o, scale: e.s }), dur = e.o.dur || (grand ? TUNE.magicGrandSec : TUNE.transformSec), kind = e.o.kind || (e.o.sunset ? 'sunset' : e.o.sunrise ? 'sunrise' : '');
    const c = e.c || (kind === 'sunset' ? '#ff9a50' : kind === 'sunrise' ? '#ffe0b0' : GOLD);
    const h = e.F.timed('magic_swirl', { pos: [e.x, e.y, e.z], actor: e.o.actor, figure: e.o.figure, scale: e.s, color: e.c ?? undefined, kind, grand, palette: e.o.palette, height: e.o.height, up: e.o.actor ? e.y - e.o.actor.pos[1] : 0 }, dur);
    twinkles(K, e, 20, .6, c, 1, 1.5);
    if (h) e.F.after(dur * .85, () => {
      if (h.E.dead) return;
      const a = e.o.actor, pos = a ? [a.pos[0], a.pos[1] + a.h * .5, a.pos[2]] : [e.x, e.y, e.z];
      e.F.spawn('magic_burst', { pos, scale: grand ? 1.6 : e.s, color: c });
      if (e.o.wave ?? grand) e.F.spawn('magic_wave', { pos, color: e.c ?? undefined, to: e.to || undefined, radius: e.o.radius || (typeof e.o.wave === 'number' ? e.o.wave : undefined) });
    });
  },
  transform_grand(K, e) { BURSTS.transform(K, { ...e, o: { ...e.o, grand: true } }); },
  transform_sunset(K, e) { BURSTS.transform(K, { ...e, o: { ...e.o, kind: 'sunset' } }); },
  transform_sunrise(K, e) { BURSTS.transform(K, { ...e, o: { ...e.o, kind: 'sunrise' } }); },
  heart_smoke(K, e) {
    const d = e.dir || [0, .3, 1], c = e.c || '#c8b8c0', s = e.s * 1.6, sp = 2.2 * e.s;
    // a ring of puffs in the shape of a heart, facing along its travel
    let rx = d[2], rz = -d[0]; const l = Math.hypot(rx, rz) || 1; rx /= l; rz /= l;
    const ux = -rz * d[1], uy = rx * d[2] - rz * d[0], uz = rx * d[1];
    const N = Math.max(18, K.n(40));
    for (let i = 0; i < N; i++) {
      const t = i / N * 6.283, hx = 16 * Math.sin(t) ** 3 / 17, hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17;
      const ox = rx * hx + ux * hy, oy = uy * hy, oz = rz * hx + uz * hy;
      const p = smoke(K, e.x + ox * .2 * s, e.y + oy * .2 * s, e.z + oz * .2 * s, 3.2, .3 * s, .7 * s, c, .5);
      v(p, d[0] * sp + ox * .55 * s, d[1] * sp + oy * .55 * s + .2, d[2] * sp + oz * .55 * s); p.drag = .7; p.fin = .1; p.fout = .5; p.spin *= .5;
    }
  },
  notes(K, e) {
    for (let i = 0; i < 5; i++) {
      const p = toon(K.p(i % 2 ? 'notes' : 'note', e.x + K.rr(-.3, .3) * e.s, e.y, e.z + K.rr(-.3, .3) * e.s, 1.8, .3 * e.s, .45 * e.s), e.c || K.pick(['#ffe080', '#a0e0ff', '#ffb0d0', '#ffffff']), 1.3);
      const d = e.dir || [0, 0, 0]; v(p, d[0] * 1.2 + K.rr(-.4, .4), 1 * e.s, d[2] * 1.2 + K.rr(-.4, .4)); set(p, { delay: i * .22, fin: .15, fout: .4 });
      p.fn = (q, dt) => { q.x += Math.sin(q.t * 5 + q.seed) * .6 * dt; q.rot = Math.sin(q.t * 4 + q.seed) * .3; };
    }
  },
  flash(K, e) { const c = e.c || '#ffffff'; flashAt(K, e, 5, c, 5, .35, 'glow'); flashAt(K, e, 4, c, 4, .2, 'flash'); e.F.light([e.x, e.y, e.z], c, 80 * e.s, .3, 16); },
  glint(K, e) { set(glow(K.p('glint', e.x, e.y, e.z, .5, 0, .7 * e.s), e.c || '#ffffff', 5), { ease: 3, spin: 2, fin: 0, fout: .01 }); },
  coins(K, e) {
    for (let i = 0, N = K.n(18); i < N; i++) {
      const d = K.cone(e.dir || UP, .7), p = toon(vd(K.p('coin', e.x, e.y, e.z, K.rr(1.4, 2), .1 * e.s), d, K.rr(3, 6) * e.s), '#ffc840', 1.3);
      set(p, { face: TUMBLE, bx: K.r() * 6, bspin: K.rr(10, 20), grav: 9.8, floor: e.gy + .02, hit: 1, bounce: .45, fin: 0, fout: .2, soft: false });
    }
    twinkles(K, e, 8, .4, GOLD, .8, 2);
  },
  paper(K, e) { flutter(K, e, 14, 'paper', ['#f0e6cc', '#e6d8b8'], 4.5, .24, 3.5, { grav: 1.4, drag: 3, turb: 3 }); },
  glass_break(K, e) {
    for (let i = 0, N = K.n(28); i < N; i++) {
      const d = e.dir ? K.cone(e.dir, .9) : K.ball(), p = toon(vd(K.p('shard', e.x + d[0] * .2, e.y + d[1] * .2, e.z + d[2] * .2, K.rr(.8, 1.5), K.rr(.1, .26) * e.s), d, K.rr(2, 6) * e.s), e.c || '#c8e8ff', 1.2, .9);
      set(p, { add: .4, grav: 9.8, rot: K.r() * 6, spin: K.rr(-15, 15), floor: e.gy + .01, hit: 1, fin: 0, fout: .3, twinkle: 25, soft: false });
    }
    flashAt(K, e, 1.5, '#d0ecff', 2, .15, 'glint'); e.F.chunks('glass', [e.x, e.y, e.z], e.dir, 8, .1 * e.s);
  },
  milk_splash(K, e) { liquid(K, e, e.c || '#f8f6f0', null, '#f4f0e6'); },
  ale_splash(K, e) { liquid(K, e, e.c || '#c08020', '#f0e4c8', '#8a5a18'); },
  tears(K, e) {
    for (let i = 0; i < 8; i++) for (const sd of [-1, 1]) {
      const d = e.dir || [0, 0, 1], rx = d[2] * sd, rz = -d[0] * sd;
      const p = toon(K.p('drop', e.x + rx * .05 * e.s, e.y, e.z + rz * .05 * e.s, .7, .035 * e.s), e.c || '#a8d8ff', 1.1, .9);
      v(p, rx * 1.1 * e.s + d[0] * .4, 1.3 * e.s, rz * 1.1 * e.s + d[2] * .4); set(p, { grav: 7, delay: i * .12, face: STRETCH, f: SPR.blob, asp: .02, add: .2, fin: 0, fout: .3 });
    }
  },
  zap(K, e) {
    const c = e.c || '#a8c8ff', f = Math.max(.3, e.F.flashK());
    const to = e.to || [e.x + (e.dir?.[0] || 0) * 2 * e.s, e.y + (e.dir ? e.dir[1] * 2 * e.s : 2 * e.s), e.z + (e.dir?.[2] || 0) * 2 * e.s];
    const ax = [to[0] - e.x, to[1] - e.y, to[2] - e.z], L = Math.hypot(...ax) || 1;
    for (let i = 0; i < 4; i++) set(glow(K.p('bolt' + (i % 2), (e.x + to[0]) / 2, (e.y + to[1]) / 2, (e.z + to[2]) / 2, .1, L * .6), c, 5 * f), { face: AXIS, bx: ax[0], by: ax[1], bz: ax[2], asp: 1 / .6, delay: i * .07, fin: 0, fout: .5 });
    const E = { ...e, x: to[0], y: to[1], z: to[2], dir: null };
    sparks(K, E, 14, 6, c, .35); flashAt(K, E, 1.5, c, 4, .25, 'glow'); flashAt(K, e, 1, c, 3, .2, 'glow');
    e.F.light(to, c, 30, .3, 10);
  },
  roar_wave(K, e) {
    const d = e.dir || [0, 0, 1], c = e.c || '#fff4e0';
    for (let i = 0; i < 6; i++) set(glow(vd(K.p(i % 2 ? 'ring_soft' : 'shock', e.x, e.y, e.z, .6, .4 * e.s, 4.5 * e.s), d, 11 * e.s), c, .8, .35), { face: PLANE, bx: d[0], by: d[1], bz: d[2], delay: i * .09, ease: 2, fin: .1, fout: .8, rot: K.r() * 6 });
    for (let i = 0, N = K.n(16); i < N; i++) set(glow(vd(K.p('streak', e.x, e.y, e.z, .4, .04 * e.s), K.cone(d, .35), K.rr(10, 16) * e.s), c, 1, .5), { face: STRETCH, asp: .06, delay: K.r() * .4, drag: 1 });
    drops(K, e, 10, '#e8f4ff', 8, .03, { dir: d, spread: .3, life: .6 });
    for (let i = 1; i < 4; i++) { const E = { ...e, x: e.x + d[0] * i * 2 * e.s, z: e.z + d[2] * i * 2 * e.s }; if (e.y - e.gy < 4) for (let j = 0; j < 3; j++) { const p = smoke(K, E.x + K.rr(-1, 1), e.gy + .3, E.z + K.rr(-1, 1), 1, .5, 1.6 * e.s, surfOf(e).dust, .35); vd(p, d, 5); p.vy = .5; p.delay = i * .12; p.drag = 2.5; } }
  },
  hearts(K, e) {
    for (let i = 0; i < 6; i++) { const p = toon(K.p('heart', e.x + K.rr(-.3, .3) * e.s, e.y, e.z + K.rr(-.3, .3) * e.s, 1.6, .15 * e.s, .3 * e.s), e.c || '#ff5a8a', 1.3); v(p, K.rr(-.3, .3), .9 * e.s, K.rr(-.3, .3)); set(p, { delay: i * .15, fin: .15, fout: .4, ease: 2 }); p.fn = (q, dt) => { q.x += Math.sin(q.t * 5 + q.seed) * .5 * dt; }; }
  },
  zzz(K, e) { for (let i = 0; i < 3; i++) set(v(toon(K.p('zzz', e.x, e.y, e.z, 2, .12 * e.s, .35 * e.s), e.c || '#e8f0ff', 1.1), .3 * e.s, .5 * e.s, 0), { delay: i * .5, fin: .2, fout: .4 }); },
  pop(K, e) {
    const c = e.c || '#ffffff';
    set(glow(K.p('ring', e.x, e.y, e.z, .22, .2 * e.s, 1.1 * e.s), c, 1.5, .8), { ease: 2, fin: 0, fout: 1 });
    for (let i = 0; i < 8; i++) set(glow(vd(K.p('streak', e.x, e.y, e.z, .2, .04 * e.s), K.ball(), 4 * e.s), c, 1.5), { face: STRETCH, asp: .04, drag: 6, fin: 0 });
  },
};

function impact(K, e, k) {
  const s = e.s * k, c = e.c || '#fff0c8', E = { ...e, s };
  set(toon(K.p('bonk', e.x, e.y, e.z, .18, .6 * s, 1.3 * s), e.c || '#ffc040', 1.6, .95), { ease: 2, fin: 0, fout: .6, rot: K.r() * 6.28, add: .15 });
  set(toon(K.p('bonk', e.x, e.y, e.z, .14, .4 * s, .8 * s), '#ffffff', 1.8, .95), { ease: 2, fin: 0, fout: .6, rot: K.r() * 6.28 });
  flashAt(K, E, 1.6, '#ffd890', 2.5, .12, 'glow');
  for (let i = 0, N = K.n(k > 1 ? TUNE.hitBigCount : TUNE.hitCount); i < N; i++) {
    const d = e.dir && i % 3 ? K.cone(e.dir, .9) : K.ball();
    set(glow(vd(K.p('streak', e.x, e.y, e.z, TUNE.hitSec * K.rr(.6, 1.2), .09 * s, .03 * s), d, K.rr(6, 12) * s), c, 2.5), { face: STRETCH, asp: .06, drag: 7, fin: 0, fout: .7 });
  }
  if (k > 1) set(glow(K.p('ring', e.x, e.y, e.z, .22, .4 * s, 2 * s), c, 1.2, .4), { ease: 2, fin: 0, fout: 1 });
  if (k > 1) {
    for (let i = 0; i < 4; i++) set(toon(vd(K.p('star', e.x, e.y, e.z, .6, .35 * e.s, .15), K.ball(), 7), '#ffe060', 1.5), { drag: 4, spin: 10, fin: 0 });
    cloud(K, E, 4, .2, .7, .6, '#e8e0d0', .4, .3, 2.5);
    e.F.light([e.x, e.y, e.z], '#ffd8a0', 14, .15, 7);
  }
}

function lob(K, e, c, size, n) {
  const T = .5, dx = e.to[0] - e.x, dy = e.to[1] - e.y, dz = e.to[2] - e.z;
  for (let i = 0; i < n; i++) {
    const p = lit(K.p('blob', e.x, e.y, e.z, T, size * e.s * (i ? .5 : 1)), c, .95);
    v(p, dx / T + K.rr(-.2, .2) * !!i, dy / T + 4.9 * T, dz / T + K.rr(-.2, .2) * !!i); set(p, { grav: 9.8, face: STRETCH, asp: .02, fin: 0, fout: .05, delay: i * .02 });
  }
  e.F.after(T, () => drops(K, { ...e, x: e.to[0], y: e.to[1], z: e.to[2], dir: null }, 8, c, 2, size * .5));
}
function stream(K, e, c, n) {
  const T = .8;
  for (let i = 0, N = K.n(n); i < N; i++) {
    const p = glow(K.p(i % 4 ? 'core' : 'sparkle', e.x, e.y, e.z, T + K.rr(0, .8), K.rr(.08, .18) * e.s, .03), c, 5), o = K.ball(), lift = 1 + K.r();
    set(p, { delay: K.r() * .6, twinkle: 20, grav: 0 });
    p.fn = (q, dt) => {
      if (q.t < T) { const u = q.t / T, w = Math.sin(u * Math.PI); q.x = e.x + (e.to[0] - e.x) * u + o[0] * w * .4; q.y = e.y + (e.to[1] - e.y) * u + w * lift * .6 + o[1] * w * .3; q.z = e.z + (e.to[2] - e.z) * u + o[2] * w * .4; q.vx = o[0]; q.vy = o[1]; q.vz = o[2]; }
      else { q.grav = .6; q.drag = 1.5; }
    };
  }
}
