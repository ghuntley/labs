// Lasting effects. Each entry: { rate (per second), box: [w,h,d], warm (seconds pre-run), far (cull distance),
// light: [colour, intensity, range, height], start(K, E), emit(K, E), tick(K, E, dt), stop(K, E) }.
// E: { x, y, z, s, c, box, dir, to, t, o, F, k (fade 0..1), gy }
import { v, vd, col, col2, set, lit, glow, toon, smoke, fire, flame, ember, plume, spatter, real, STRETCH, FLAT, PLANE, UPRIGHT, TUMBLE } from './kit.js';
import { TUNE } from './tune.js';
import { DRAGON_FIRE } from './hero.js';
import { MAGIC_SWIRL } from './magic.js';

// Authored boxes are centred on pos; default ones stand on it.
const inBox = (K, E) => [E.x + (K.r() - .5) * E.box[0], Math.max(E.gy + .05, E.y + (K.r() - (E.o.size ? .5 : 0)) * E.box[1]), E.z + (K.r() - .5) * E.box[2]];
const area = E => Math.min(4, Math.max(.25, (E.box[0] * E.box[2]) / 100));
const GOLD = '#ffc860';

// A body of flame: tongues, licks, embers, smoke and a glow.
function blaze({ w, h, rate, tongues, ember: em = 0, smoke: sm = 0, light, glowK = 1, haze = 0 }) {
  return {
    rate: E => (E.o.size ? rate * Math.min(3, Math.max(.6, Math.sqrt(E.box[0] * E.box[2]) / (w * 2))) : rate), light, warm: 1, fire: true, haze: haze && [h * 1.3, w * 1.6 + .5],
    emit(K, E) {
      const s = E.s * (.4 + .6 * E.k), W = (E.o.size ? E.box[0] / 2 : w * s), D = (E.o.size ? E.box[2] / 2 : w * s), H = (E.o.size ? Math.max(.2, E.box[1]) * (.4 + .6 * E.k) : h * s);
      const a = K.r() * 6.283, q = Math.sqrt(K.r()), x = E.x + Math.cos(a) * q * W, z = E.z + Math.sin(a) * q * D, kind = E.kind;
      const r = K.r();
      if (r < tongues) {
        const sz = H * K.rr(.75, 1.1) * (1 - q * .35), p = flame(K, x, E.y - sz * .12, z, K.rr(.5, .9), sz, 1.25, glowK, kind);
        v(p, (E.x - x) * .5, H * .25, (E.z - z) * .5);
      } else {
        const sz = H * K.rr(.5, .75), p = fire(K, x, E.y + H * .2, z, K.rr(.4, .7), sz, sz * .45, 1.3, glowK, kind);
        v(p, (E.x - x) * 1.2, H * K.rr(1, 1.6), (E.z - z) * 1.2); p.turb = 1.5 * s; p.ease = 1; p.anim = .6;
      }
      if (K.r() < em) ember(K, x, E.y + H * .5, z, s, 1.5 + H);
      if (K.r() < sm) plume(K, x, E.y + H * 1.1, z, Math.max(.5, H), '#3a3634', .32, 1 + H * .6, 3.5, .8);
      if (K.r() < .12) set(glow(K.p('glow', E.o.size ? x : E.x, E.y + H * .45, E.o.size ? z : E.z, .5, H * 2.6 + (E.o.size ? 0 : W * 2)), E.c || '#ff6a18', .4 * glowK, .5), { fin: .4, fout: .6 });
    },
  };
}

function motes(c, { rate = 12, size = .05, k = 3, life = 5, spr = 'core', box = [10, 4, 8], drift = .15, tw = 3, a = 1, add = 1, litM = false } = {}) {
  return {
    rate: E => rate * area(E), box, warm: life, ambient: true,
    emit(K, E) {
      const [x, y, z] = inBox(K, E), sz = size * E.s * K.rr(.6, 1.5), p = K.p(Array.isArray(spr) ? K.pick(spr) : spr, x, y, z, life * K.rr(.6, 1.4), sz);
      if (litM) lit(p, E.c || c, a); else glow(p, E.c || c, k, a); p.add = add;
      v(p, K.rr(-drift, drift), K.rr(-drift, drift) * .6, K.rr(-drift, drift));
      set(p, { turb: drift * 2, twinkle: tw * K.rr(.6, 1.4), fin: .3, fout: .3, wind: .05 });
    },
  };
}
function falling(spr, cols, { rate = 4, size = .13, fall = .9, box = [14, 8, 14], blow = 0 } = {}) {
  return {
    rate: E => rate * area(E), box, warm: 5, ambient: true,
    emit(K, E) {
      const [x, y, z] = inBox(K, E); let y0 = blow ? y : E.y + E.box[1] * (K.rr(.7, 1) - (E.o.size ? .5 : 0)); const gy = E.F.ground(x, y0, z); if (!blow) y0 = Math.max(y0, gy + 3);
      const life = Math.min(12, Math.max(1, (y0 - gy) / fall + 1.5));
      const p = lit(K.p(spr, blow ? x - E.F.windX() * 6 : x, y0, blow ? z - E.F.windZ() * 6 : z, blow ? 5 : life, size * E.s * K.rr(.7, 1.3)), E.c || K.pick(cols));
      v(p, blow * E.F.windX() * 4, -fall, blow * E.F.windZ() * 4);
      set(p, { face: TUMBLE, bx: K.r() * 6, bspin: K.rr(2, 6), rot: K.r() * 6, spin: K.rr(-2, 2), floor: gy + .02, hit: 3, fin: .08, fout: .15, soft: false, wind: blow ? 0 : .25 });
      p.fn = (q, dt) => { const t = q.t * 2 + q.seed; q.vx += Math.sin(t) * 1.5 * dt; q.vz += Math.cos(t * .8) * 1.5 * dt; if (blow) { q.vy += (Math.sin(t * 1.3) * 1.2 - .3 - q.vy) * dt; q.vx += (E.F.windX() * 5 * blow - q.vx) * dt; q.vz += (E.F.windZ() * 5 * blow - q.vz) * dt; } else { q.vx *= 1 - dt; q.vz *= 1 - dt; } };
    },
  };
}
// small creatures wandering around a home point
function swarm({ rate, n, box, make, move, life = 8 }) {
  return {
    rate: 0, box, ambient: true, warm: 0,
    start(K, E) { E.live = []; },
    tick(K, E) {
      E.live = E.live.filter(p => p.owner === E);
      const want = E.o.rate === 0 ? 0 : Math.max(1, Math.round((E.o.count || n * (box[0] < 3 ? 1 : Math.min(3, Math.max(.5, area(E))))) * Math.min(1.5, Math.max(.35, K.q)) * (E.o.rate ?? 1)));
      for (let i = E.live.length, j = 0; i < want && j < 4; i++, j++) {
        const [x, y, z] = inBox(K, E), p = make(K, E, x, y, z, life * K.rr(.7, 1.3)); if (!real(p)) break;
        p.owner = E; p.hx = x; p.hy = y; p.hz = z; p.fn = (q, dt, u) => move(q, dt, u, E); E.live.push(p);
      }
    },
  };
}

export const EMITTERS = {
  fire: blaze({ w: .45, h: 1.3, rate: 26, tongues: .65, ember: .25, smoke: .12, light: ['#ff7a20', TUNE.lightFire, 14, 1], haze: 1 }),
  campfire: blaze({ w: .35, h: 1.15, rate: 26, tongues: .7, ember: .35, smoke: .14, light: ['#ff7a28', TUNE.lightCampfire, 16, .9], haze: 1 }),
  torch: blaze({ w: .06, h: .55, rate: 20, tongues: .8, ember: .1, smoke: .04, light: ['#ff8028', TUNE.lightTorch, 12, .35], glowK: .9 }),
  hearth: blaze({ w: .5, h: .8, rate: 24, tongues: .65, ember: .15, smoke: 0, light: ['#ff8028', TUNE.lightHearth, 14, .7] }),
  candle: {
    rate: 14, fire: true, warm: .5, far: 40, light: ['#ffa850', TUNE.lightCandle, 6, .12],
    emit(K, E) {
      const s = E.s * (.5 + .5 * E.k), h = .075 * s * K.rr(.9, 1.1);
      const p = K.p('candle', E.x + K.rr(-.002, .002) * s, E.y + h * .42, E.z, .22, h * .8, h * .7);
      set(p, { shade: 2, r: 1.5, g: 1.5, b: E.kind, add: .6, face: UPRIGHT, asp: 1.25, fin: .3, fout: .5 });
      if (K.r() < .3) set(glow(K.p('glow', E.x, E.y + h * .5, E.z, .5, .4 * s), E.c || '#ff9a40', .6, .5), { fin: .4, fout: .6 });
    },
  },
  smoke: { rate: 7, warm: 4, far: 200, emit(K, E) { plume(K, E.x + K.rr(-.2, .2) * E.s, E.y, E.z + K.rr(-.2, .2) * E.s, E.s, E.c || '#5a5654', .45, 1.4 * Math.sqrt(E.s), 5); } },
  chimney: { rate: 5, warm: 6, far: 250, emit(K, E) { const p = plume(K, E.x, E.y, E.z, E.s * 1.5, E.c || '#a8a4a0', .35, 1.1, 7); p.wind = .4; } },
  steam: { rate: 12, warm: 1.5, emit(K, E) { const p = plume(K, E.x + K.rr(-.1, .1) * E.s, E.y, E.z + K.rr(-.1, .1) * E.s, E.s * .6, E.c || '#f0f4f8', .3, 1.4 * E.s, 1.8); p.turb = .8; p.drag = .6; } },
  embers: { rate: E => (E.o.size ? 14 * area(E) : E.o.follow ? 14 : 10), box: [1, .5, 1], wide: [18, 6, 18], warm: 2, emit(K, E) { const [x, y, z] = inBox(K, E); ember(K, x, y, z, E.s, 1.4, 3); } },

  fireflies: swarm({
    n: 22, box: [16, 3, 16], life: 10,
    make: (K, E, x, y, z, life) => set(glow(K.p('core', x, y + .3, z, life, .16 * E.s), E.c || '#c8ff60', 5), { fin: .2, fout: .2 }),
    move(q, dt) { const t = q.t * .5 + q.seed; q.vx = Math.sin(t * 1.3) * .5 + (q.hx - q.x) * .2; q.vy = Math.sin(t * 1.7 + 1) * .25 + (q.hy - q.y) * .3; q.vz = Math.cos(t * 1.1) * .5 + (q.hz - q.z) * .2; q.a = Math.max(0, Math.sin(q.t * 1.8 + q.seed * 3)) ** 2; },
  }),
  dust_motes: motes('#fff0d0', { rate: 16, size: .035, k: 1.6, life: 6, box: [8, 5, 8], drift: .08, tw: 1.5, a: .8 }),
  pollen: motes('#fff4c0', { rate: 8, size: .05, k: 1.4, life: 7, box: [16, 4, 16], drift: .25, tw: 1, a: .8 }),
  motes_gold: motes(GOLD, { rate: 16, size: .14, k: 4, spr: ['core', 'core', 'sparkle'] }),
  motes_blue: motes('#70b8ff', { rate: 16, size: .14, k: 4, spr: ['core', 'core', 'sparkle'] }),
  magic_motes: motes('#e0a0ff', { rate: 40, size: .2, k: 4, spr: ['sparkle', 'core', 'glint'], box: [6, 4, 6], drift: .3, tw: 6 }),
  falling_leaves: falling('leaf', ['#6a8a2c', '#a8842c', '#8a5a28', '#c09a30'], { rate: 6, size: .16 }),
  falling_petals: falling('petal', ['#ffb0c8', '#fff0f0', '#ff88a8'], { rate: 8, size: .07, fall: .7 }),
  wind_leaves: falling('leaf', ['#6a8a2c', '#a8842c', '#8a5a28'], { rate: 8, blow: 1, box: [16, 3, 16] }),
  confetti_fall: falling('confetti', ['#ff4a5a', '#ffc830', '#40b0ff', '#60d060', '#c070ff'], { rate: 30, size: .07, fall: 1.4, box: [10, 7, 10] }),
  ash: {
    rate: E => 22 * area(E), box: [20, 10, 20], warm: 5, ambient: true,
    emit(K, E) { const [x, y, z] = inBox(K, E); const hot = K.r() < .12, p = K.p(hot ? 'ember' : 'chip0', x, y, z, 6, K.rr(.025, .05) * E.s); if (hot) glow(p, '#ff7020', 4); else lit(p, E.c || '#8a8684', .8); v(p, 0, -.5, 0); set(p, { turb: 1, wind: .4, face: hot ? 0 : TUMBLE, bspin: 3, fin: .2, fout: .2 }); },
  },
  butterflies: swarm({
    n: 6, box: [10, 1.5, 10], life: 14,
    make: (K, E, x, y, z, life) => set(lit(K.p('butterfly', x, y + .5, z, life, .2 * E.s), E.c || K.pick(['#ffb030', '#ffffff', '#70a0ff', '#ffe060', '#ff8040'])), { face: TUMBLE, bspin: 22, fin: .1, fout: .1, soft: false }),
    move(q, dt) { const t = q.t * .7 + q.seed; q.vx = Math.sin(t) * 1.1 + (q.hx - q.x) * .15; q.vz = Math.cos(t * .7) * 1.1 + (q.hz - q.z) * .15; q.vy = Math.sin(q.t * 5 + q.seed) * .5 + (q.hy + .6 - q.y) * .8; q.rot = Math.sin(t) * .6; },
  }),
  flies: swarm({
    n: 6, box: [1, .8, 1], life: 6,
    make: (K, E, x, y, z, life) => set(lit(K.p('disc', x, y, z, life, .018 * E.s), '#151515'), { fin: .1, fout: .1, soft: false }),
    move(q, dt, u, E) { const t = q.t * 3 + q.seed; q.vx = (E.x + Math.sin(t * 1.3) * .4 * E.s - q.x) * 6; q.vy = (E.y + .4 * E.s + Math.sin(t * 2.1) * .25 * E.s - q.y) * 6; q.vz = (E.z + Math.cos(t * 1.7) * .4 * E.s - q.z) * 6; },
  }),
  gnats: swarm({
    n: 24, box: [10, 1.5, 10], life: 8,
    make(K, E, x, y, z, life) {
      // gnats hang together in a few loose clouds
      E.homes ||= [0, 1, 2].map(() => inBox(K, E)); const h = E.homes[Math.floor(K.r() * 3)];
      if (Math.hypot(h[0] - E.x, h[2] - E.z) > 12) E.homes = null;
      const p = set(toon(K.p('dot', x, y, z, life, .022 * E.s), '#2a2620', 1, .8), { fin: .2, fout: .2, soft: false }); p.gx = h[0]; p.gy = h[1] + .8; p.gz = h[2]; return p;
    },
    move(q) { const t = q.t * 4 + q.seed * 10; q.vx = (q.gx + Math.sin(t * 1.1) * .5 - q.x) * 5; q.vy = (q.gy + Math.sin(t * 1.9) * .35 - q.y) * 5; q.vz = (q.gz + Math.cos(t * 1.3) * .5 - q.z) * 5; },
  }),

  mist: {
    rate: E => 2.5 * area(E), box: [24, 1, 24], warm: 8, ambient: true, far: 150,
    emit(K, E) { const [x, , z] = inBox(K, E), y = E.F.ground(x, E.y + 2, z), sz = K.rr(5, 9) * E.s; const p = lit(K.p('mist', x, y + .8 * E.s, z, K.rr(7, 11), sz, sz * 1.3), E.c || '#d8dce0', .16); v(p, .3, 0, .1); set(p, { face: UPRIGHT, asp: .35, fin: .35, fout: .4, wind: .3, floor: y - .5 }); },
  },
  fog_bank: {
    rate: E => 3 * area(E), box: [30, 4, 16], warm: 10, far: 300,
    emit(K, E) { const [x, y, z] = inBox(K, E), sz = K.rr(8, 14) * E.s; const p = lit(K.p('mist', x, y + 1, z, K.rr(9, 13), sz, sz * 1.2), E.c || '#c8ccd4', .3); v(p, .4, 0, 0); set(p, { face: UPRIGHT, asp: .5, fin: .35, fout: .4, wind: .3 }); },
  },
  bubbles: {
    rate: E => 5 * (E.o.size ? Math.max(1, area(E) * 4) : 1), box: [1, 0, 1], warm: 1,
    emit(K, E) {
      const [x, , z] = inBox(K, E), sz = K.rr(.12, .3) * E.s, mud = !!E.c;
      const p = K.p(mud ? 'blob' : 'bubble', x, E.y, z, K.rr(.6, 1.4), sz * .2, sz);
      if (mud) { lit(p, E.c, 1); set(p, { fin: .1, fout: .05, soft: false }); }
      else { toon(p, '#d0ecff', .9, .8); set(p, { add: .4, fin: .1, fout: .05 }); v(p, 0, .6 * E.s, 0); p.turb = 1; p.life *= 1.8; }
      const c = E.c;
      p.end = b => { set(glow(K.p('ring', b.x, b.y + .02, b.z, mud ? .6 : .15, sz, sz * (mud ? 3 : 1.8)), c || '#d0ecff', mud ? 1.5 : 1, .5), { fin: 0, fout: 1, face: mud ? FLAT : 0, ease: 2 }); };
    },
  },
  drips: {
    rate: 2.5, box: [.5, 0, .5], warm: 1,
    emit(K, E) {
      const [x, , z] = inBox(K, E), y = E.y - E.gy < .2 ? E.gy + 3 : E.y, gy = E.F.ground(x, y - .6, z), c = E.c || '#c8e0f0';
      const p = set(toon(K.p('blob', x, y, z, 3, .03 * E.s), c, .8, .8), { face: STRETCH, asp: .02, grav: 9.8, floor: gy, hit: 2, add: .3, fin: 0, fout: .01, soft: false });
      p.end = b => { set(glow(K.p('ring', b.x, gy + .02, b.z, .5, .05, .4 * E.s), c, .8, .6), { face: FLAT, ease: 2, fin: 0, fout: 1 }); E.F.ripple([b.x, gy, b.z], .3); };
    },
  },
  waterfall_mist: {
    rate: 10, box: [4, 1, 2], warm: 2,
    emit(K, E) {
      const [x, , z] = inBox(K, E), c = E.c || '#e8f4ff';
      const p = smoke(K, x, E.y + .3, z, K.rr(1.5, 2.5), 1 * E.s, 3 * E.s, c, .3); v(p, K.rr(-1, 1), K.rr(.8, 1.8), K.rr(-1, 1)); p.drag = 1;
      for (let i = 0; i < 2; i++) set(v(lit(K.p('blob', x, E.y, z, .8, .05 * E.s), c, .7), K.rr(-2, 2), K.rr(2, 4.5), K.rr(-2, 2)), { face: STRETCH, asp: .025, grav: 9.8, floor: E.y, hit: 2, fin: 0 });
    },
  },

  dragon_fire: DRAGON_FIRE,
  lava_spatter: {
    rate: 1.2, box: [6, 0, 6], warm: 1, far: 200,
    emit(K, E) { const [x, , z] = inBox(K, E); spatter(K, x, E.y, z, E.s); },
  },
  lava_smoke: {
    rate: E => 2 * area(E), box: [12, 1, 12], warm: 6, far: 300,
    emit(K, E) { const [x, y, z] = inBox(K, E); const p = plume(K, x, y, z, E.s * 3, E.c || '#4a3a38', .3, 1.6, 8); col(p, '#a05a40'); col2(p, E.c || '#4a4044'); ember(K, x, y, z, 2, 2.5, 4); },
  },
  rain: {
    rate: E => 260 * Math.min(1.5, area(E) / 2), box: [20, 12, 20], warm: 1, ambient: true,
    emit(K, E) {
      const [x, , z] = inBox(K, E), gy = E.gy, y = Math.max(E.y + E.box[1] * (E.o.size ? .5 : 1), gy + 6), sp = 16;
      const p = set(v(toon(K.p('streak', x, y, z, (y - gy) / sp, .035, .035), E.c || '#b8c8e0', .9, .5), E.F.windX(), -sp, E.F.windZ()), { face: STRETCH, asp: .05, add: .5, fin: 0, fout: .01, soft: false });
      if (K.r() < .25) p.end = b => set(glow(K.p('ring', b.x, gy + .03, b.z, .25, .05, .3), '#b8c8e0', .6, .5), { face: FLAT, fin: 0, fout: 1 });
    },
  },
  sparkles: {
    rate: 20, box: [.8, .8, .8], warm: 1,
    emit(K, E) { const d = K.ball(), q = .5 * E.s * K.r(), b = E.o.size ? inBox(K, E) : [E.x + d[0] * q, E.y + d[1] * q, E.z + d[2] * q]; const p = glow(K.p(K.r() < .6 ? 'sparkle' : 'core', b[0], b[1], b[2], K.rr(.6, 1.2), 0, K.rr(.2, .42) * Math.max(.6, E.s)), E.c || GOLD, 5); v(p, 0, .3, 0); set(p, { ease: 3, fin: 0, fout: .01, spin: 1.5 }); },
  },
  magic_swirl: MAGIC_SWIRL,
  magic_wave: { ...MAGIC_SWIRL, fade: .1, start(K, E) { E.o.kind = 'wave'; MAGIC_SWIRL.start(K, E); } },
  mirror_shimmer: {
    rate: 16, box: [1, 1.6, .1], warm: 1, light: ['#a8c0ff', 6, 6, .8],
    emit(K, E) {
      const a = K.r() * 6.283, yaw = E.o.yaw || 0, rx = Math.cos(yaw), rz = -Math.sin(yaw), u = Math.cos(a) * E.box[0] / 2, w = Math.sin(a) * E.box[1] / 2;
      const x = E.x + rx * u, y = E.y + E.box[1] / 2 + w, z = E.z + rz * u, c = E.c || '#b8c8ff';
      if (K.r() < .5) { const p = smoke(K, E.x + rx * u * .6, E.y + E.box[1] / 2 + w * .6, E.z + rz * u * .6, 1.6, .3 * E.s, .7 * E.s, '#8090b0', .25); v(p, -rx * Math.sin(a) * .3, Math.cos(a) * .3, -rz * Math.sin(a) * .3); }
      else set(glow(K.p('sparkle', x, y, z, .8, 0, .14 * E.s), c, 4), { ease: 3, fin: 0, fout: .01 });
      if (K.r() < .08) set(glow(K.p('swirl', E.x, E.y + E.box[1] / 2, E.z, 1.5, E.box[0] * .6, E.box[0] * 1.1), c, .8, .35), { face: PLANE, bx: Math.sin(yaw), by: 0, bz: Math.cos(yaw), spin: 2, fin: .4 });
    },
  },
  stink_cloud: {
    rate: 5, warm: 2,
    emit(K, E) {
      const d = K.ball(), p = smoke(K, E.x + d[0] * .4 * E.s, E.y + Math.abs(d[1]) * .5 * E.s, E.z + d[2] * .4 * E.s, K.rr(1.8, 2.8), .5 * E.s, 1.4 * E.s, E.c || '#8aa040', .35); v(p, d[0] * .3, .4, d[2] * .3); p.turb = .5;
      if (K.r() < .3) set(v(lit(K.p('wisp', E.x + d[0] * .5 * E.s, E.y + .3, E.z + d[2] * .5 * E.s, 1.5, .6 * E.s, .9 * E.s), '#a8c050', .5), 0, .7, 0), { asp: 1.6, fin: .3 });
    },
  },
  sunbeams: {
    rate: 6, box: [6, 6, 6], warm: 3,
    start(K, E) { E.shaft = E.F.shaft(E); },
    emit(K, E) { const u = K.r() * .7, d = E.F.sunDir(), L = E.box[1] / Math.max(.3, d.y), r = E.box[0] * .25; const p = glow(K.p('core', E.x + d.x * L * u + K.rr(-r, r), E.y + d.y * L * u, E.z + d.z * L * u + K.rr(-r, r), 5, .04), E.c || '#fff0d0', 2, .8); set(p, { turb: .2, fin: .3, fout: .3, twinkle: 2 }); },
    stop(K, E) { E.shaft?.remove(); },
  },
  ale_gush: {
    rate: 60, warm: .5,
    start(K, E) { E.pool = 0; },
    emit(K, E) {
      const d = E.dir || [0, .1, 1], c = E.c || '#c08020', sp = 4.5 * E.s * (.4 + .6 * E.k);
      const p = set(lit(vd(K.p('blob', E.x, E.y, E.z, 1.5, K.rr(.1, .18) * E.s, .22 * E.s), K.cone(d, .12), sp * K.rr(.85, 1.1)), c, .95), { face: STRETCH, asp: .03, grav: 9.8, floor: E.gy, hit: 2, fin: 0, fout: .05, soft: false });
      if (K.r() < .2) p.end = b => {
        const f = smoke(K, b.x, b.y + .1, b.z, .8, .2 * E.s, .6 * E.s, '#f4e8cc', .7); v(f, K.rr(-1, 1), .8, K.rr(-1, 1)); f.drag = 3;
        if (E.t - E.pool > 1.5 || !E.pool) { E.pool = E.t || .01; E.F.decal('spill', [b.x, b.y, b.z], [0, 1, 0], { size: 2.5 * E.s, color: '#8a5a18', opacity: .8 }); }
      };
      if (K.r() < .15) { const f = smoke(K, E.x, E.y, E.z, .4, .15 * E.s, .4 * E.s, '#f4e8cc', .6); vd(f, d, sp * .7); f.grav = 6; f.drag = .5; }
    },
  },
  fountain: {
    rate: 110, warm: 1.5,
    emit(K, E) {
      const c = E.c || '#e0f0ff', d = E.dir || [0, 1, 0], sp = 5.5 * Math.sqrt(E.s);
      // a ring of arcs around a central plume
      let q;
      if (E.o.spread !== undefined || E.dir) q = K.cone(d, E.o.spread ?? .15);
      else if (K.r() < .4) q = K.cone(d, .08);
      else { const a = Math.floor(K.r() * 8) / 8 * 6.283 + K.rr(-.04, .04); q = [.3 * Math.cos(a), .954, .3 * Math.sin(a)]; }
      const p = set(lit(vd(K.p('blob', E.x, E.y, E.z, 2.5, .09 * E.s, .13 * E.s), q, sp * K.rr(.95, 1.03)), c, .8), { face: STRETCH, asp: .06, grav: 9.8, floor: E.o.floor ?? E.gy, hit: 2, fin: 0, fout: .05, soft: false });
      if (K.r() < .06) p.end = b => set(glow(K.p('ring', b.x, b.y + .02, b.z, .6, .1, .6 * E.s), c, .7, .5), { face: FLAT, ease: 2, fin: 0, fout: 1 });
      if (K.r() < .1) { const m = smoke(K, E.x, E.y + .2, E.z, 1.1, .25 * E.s, .8 * E.s, c, .3); vd(m, q, sp * .8); m.grav = 9.8; m.drag = .3; }
    },
  },
  will_o_wisp: {
    rate: 30, warm: 1, light: ['#70e0ff', 6, 8, 0],
    start(K, E) { E.ph = K.r() * 10; },
    tick(K, E) { const t = E.t * .6 + E.ph, R = (E.o.range ?? 1.5) * E.s; E.wx = E.x + Math.sin(t) * R + Math.sin(t * 2.3) * R * .3; E.wy = E.y + (E.y - E.gy < .3 ? 1.3 : 0) + Math.sin(t * 1.7) * .3 * E.s; E.wz = E.z + Math.cos(t * .8) * R; if (E.lamp) E.lamp.position.set(E.wx, E.wy, E.wz); },
    emit(K, E) {
      const c = E.c || '#70e0ff', s = E.s;
      set(glow(K.p('core', E.wx, E.wy, E.wz, .2, .45 * s, .35 * s), c, 1.5), { fin: .3 });
      if (K.r() < .3) set(glow(K.p('glow', E.wx, E.wy, E.wz, .4, 1.4 * s), c, .35, .6), { fin: .4 });
      const p = glow(K.p('core', E.wx + K.rr(-.1, .1), E.wy + K.rr(-.1, .1), E.wz + K.rr(-.1, .1), K.rr(.6, 1.2), .14 * s, 0), c, 3); v(p, 0, .2, 0); p.twinkle = 12;
    },
  },
};
