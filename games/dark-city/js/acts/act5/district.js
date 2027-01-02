// The Midnight Shift: a round civic square laid out as the face of a clock. Each of its twelve hours
// points at one of the buildings to be held. A fountain and the great clock stand at its centre.
import { rng, clamp, damp, lerp } from '../../core/util.js';
import { R as RULES, block as blockAt } from '../../core/rules.js';
import { buildSet } from '../../core/kit.js';
import { scene, THREE } from './lib/scene.js';
import * as A from './lib/arch.js';
import { block, fittings, churn, WORDS } from './lib/plan.js';
import { palette, lampGlow, upheaval } from './lib/street.js';
import { loadType, type, ring, dial as dialFace } from './lib/paint.js';
import { nightSky, mist, veils, column } from './lib/air.js';
import { T } from './lib/tuning.js';

const { PI, H, TAU, SEC } = A;
const SQ = 30, RING = 35.5, OUT = 78, OUT2 = 88, EDGE = 100;   // square, inner ring road, outer ring road, where the city begins
const BASIN = 4.2, CLOCK_Y = 6.3, DIAL = 1.5, LOW = 0.72;   // LOW squashes the fountain's tiers
const TOWER = { a: 208 * PI / 180, r: 124 };
const COLD = 0x58d8d0, WARM = 0xffb868;
const pol = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
const hour = i => i / 12 * TAU;

const LOOK = {
  fog: 0.011, fogH: 0.025, fogCol: [0.014, 0.026, 0.022], fogMax: 0.94, skyHor: [0.014, 0.024, 0.024], skyGlow: [0.024, 0.028, 0.016],
  sun: [48, 150], sunI: 0.4, sunCol: [0.55, 0.8, 0.74], amb: [0.045, 0.074, 0.068], gnd: [0.032, 0.036, 0.02],
  haze: 1.0, vol: 0.6, wet: 0.75, lamps: 0.95, lampCast: 0.65, lampCol: [1, 0.88, 0.48], coolCast: 0.4, tame: 0.1,
  shadow: [0.84, 1.12, 1.04], mid: [0.97, 1.13, 0.86], high: [0.98, 1.05, 0.98], olive: 0.7, rim: [0.09, 0.14, 0.14], fill: [0.06, 0.07, 0.068], meter: 0.014, exposure: 1.05, vig: 0.8,
};

// Dress for the twelve, in the order of their styles.
const DRESS = [
  { sign: '', arch: { col: 0x6a4a3c } }, { sign: 'BOOKS', arch: { oriel: true, col: 0x7a5a48 } }, { sign: 'CAFE', arch: { col: 0x7a4a3a } },
  { sign: 'ORPHEUM', arch: { neon: 0xffa040 } }, { sign: 'HOTEL', arch: { neon: 0xff5a3a } }, { sign: '', arch: { col: 0x9a9280 } },
  { sign: '', arch: { col: 0x5e4236 } }, { sign: 'HATS', arch: { balcony: true, col: 0x8a7c66 } }, { sign: 'BAKERY', arch: { col: 0x84583f } },
  { sign: 'PALACE', arch: { neon: 0xffc860 } }, { sign: 'ROOMS', arch: { neon: 0x60c8ff } }, { sign: '', arch: { col: 0xa39a86 } },
];

export default base => ({
  ...base, look: 'midnight', lookOpts: LOOK, env: { center: [0, 0, 0], shadowRange: 60 },
  mats: ['paving', 'cobble', 'limestone', 'marble', 'iron', 'brass', 'asphalt'],
  build(k, o) {
    const old = buildSet(base, o).world.city.list.filter(b => /^[kp]\d/.test(b.id));
    const r = rng(21), B = [];
    for (const b of old) {
      const s = { id: b.id, x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, yaw: b.yaw, style: b.style, style2: b.style2, seed: b.seed, lit: b.lit, fixed: b.fixed, walk: b.walk, max: b.max, min: b.min, tunable: b.tunable };
      if (b.id[0] === 'k') { const i = +b.id.slice(1); Object.assign(s, { hero: true, lit: 0.55, morphMode: i % 4, flood: 0.5, floodC: [1, 0.78, 0.5], ...DRESS[i], arch: { ...DRESS[i].arch, planH: b.h + 10, grime: 0.8 }, arch2: { planH: b.h + 30, grime: 1.3 } }); }
      B.push(s);
    }
    // the city round about, cut by six avenues
    const movers = [];
    const STY = ['deco', 'office', 'gothic', 'tenement', 'hotel', 'victorian', 'office', 'deco'];
    for (let s = 0; s < 6; s++) {
      const a0 = hour(s * 2), a1 = a0 + TAU / 6;
      for (let ringI = 0; ringI < 3; ringI++) {
        const R0 = EDGE + 12 + ringI * 34, n = [4, 5, 5][ringI], gap = 16 / R0;
        for (let j = 0; j < n; j++) {
          const span = (a1 - a0 - gap * 2) / n, a = a0 + gap + (j + 0.5) * span, w = Math.min(30, span * R0 - 3), [x, z] = pol(a, R0 + r.range(0, 4));
          const h = Math.round((r.range(22, 48) + ringI * 22 + (r() < 0.2 ? 30 : 0)) / 3.4) * 3.4, style = r.pick(STY), id = `o${s}_${ringI}_${j}`;
          const b = { id, x, z, w, d: 22, h, yaw: a + PI, style, seed: r.int(1, 1e6), lit: r.range(0.25, 0.5), fixed: true, solid: false, sign: ringI === 0 && r() < 0.5 ? r.pick(WORDS) : '', max: 160 };
          const [tx, tz] = pol(TOWER.a, TOWER.r), off = Math.hypot(x - tx, z - tz);
          if (off < 26) continue;
          if (ringI === 0 && off < 45) b.h = Math.min(b.h, 17);
          if (ringI > 0 && r() < 0.3) { b.flood = 1; b.floodC = r() < 0.6 ? [1, 0.74, 0.45] : [0.6, 0.85, 0.95]; }
          if (ringI === 1 && j === (s % 5)) { b.hero = true; b.arch = { planH: h + 30 }; movers.push([id, [{ h: h + 30, twist: s % 2 ? 0.9 : -0.9 }, { h, twist: 0 }]]); }
          B.push(b);
        }
      }
      // a tower closing each avenue
      const [x, z] = pol(a0, 250); const id = 'end' + s;
      B.push({ id, x, z, w: 30, d: 30, h: 90 + (s % 3) * 20, yaw: a0 + PI, style: ['deco', 'gothic', 'spire'][s % 3], crown: ['spire', 'gothic', ''][s % 3], seed: 900 + s, lit: 0.4, fixed: true, solid: false, max: 180, flood: 1.4, floodReach: 50, arch: { planH: 150 } });
      movers.push([id, [{ h: 140, twist: 0.6 }, { h: 90 + (s % 3) * 20, twist: 0 }]]);
    }

    // the old civic clock answering the one in the square
    { const [x, z] = pol(TOWER.a, TOWER.r); B.push({ id: 'tower', x, z, w: 22, d: 22, h: 30, yaw: TOWER.a + PI, style: 'spire', crown: 'clock', seed: 77, lit: 0.5, fixed: true, solid: false, hero: true, max: 80, flood: 1.3, floodC: [1, 0.8, 0.55], arch: { clock: 1.6 } }); }

    // lamps round the square and down the avenues; only those on the square are solid
    const F = fittings(k), lamps = [];
    for (let i = 0; i < 12; i++) { const a = hour(i) + TAU / 24, [x, z] = pol(a, SQ + 0.6); F.lamp(x, z, a, { variant: 2, y: 0 }); }
    for (let s = 0; s < 6; s++) for (let d = 96; d < 220; d += 22) for (const q of [-1, 1]) {
      const a = hour(s * 2), [x, z] = pol(a, d + (q > 0 ? 11 : 0)), [ox, oz] = pol(a + H, q * 8.5);
      F.lamp(x + ox, z + oz, a - q * H, { variant: 0, y: 0, solid: false });
    }
    for (let i = 0; i < 12; i++) { const [x, z] = pol(hour(i) + TAU / 24, OUT2 + 4); F.lamp(x, z, hour(i) + TAU / 24 + PI, { variant: 0, y: 0, solid: false }); }
    for (let i = 0; i < 12; i++) { const [bx, bz] = blockAt(i), d = Math.hypot(bx, bz); lamps.push({ x: bx * (d - 12) / d, y: 4, z: bz * (d - 12) / d, color: WARM, k: 0.8, pool: 14, baked: true }); }

    k.city({ seed: 21, buildings: B, frozen: true, view: {
      streets: { roads: [], blocks: [], kerb: 0, props: { only: [], extra: F.list, lampColor: 0xffc070 } },
      traffic: false, lamps, gain: { window: 1.1, shop: 0.6, street: 1.2, streetReach: 1.4 }, reach: 1.3,
      skyline: { center: [0, 0], inner: 200, hole: null, near: 80, height: 1, fogK: 1.1 },
    } });
    k.bounds = [-90, 0, -90, 90, 80, 90];

    // the basin, as near round as boxes allow
    block(k, 0, 0, 0, BASIN * 1.75, 0.75, BASIN * 1.75, { cam: false }); block(k, 0, 0, 0, BASIN * 1.75, 0.75, BASIN * 1.75, { cam: false, yaw: PI / 4 });
    block(k, 0, 0, 0, 1.6, 9, 1.6, { cam: true });

    // traffic stopped on the outer road and in the avenues
    for (let i = 0; i < 10; i++) {
      const s = i % 6, a = hour(s * 2), d = 108 + (i * 17) % 60, q = i % 2 ? 1 : -1, [x, z] = pol(a, d), [ox, oz] = pol(a + H, q * 3.2);
      k.car(['cab', 'sedan', 'sedan', 'bus', 'sedan', 'truck'][i % 6], x + ox, z + oz, a + (q > 0 ? 0 : PI), { lights: true, beam: false, lod: 1, solid: false });
    }
    for (let i = 0; i < 6; i++) { const a = hour(i * 2 + 1) + 0.12, [x, z] = pol(a, OUT + 7.5); if (Math.max(Math.abs(x), Math.abs(z)) > 88) k.car(i % 3 ? 'sedan' : 'cab', x, z, a + H, { lights: i % 2 === 0, beam: false, lod: 1, solid: false }); }

    k.thing('works', { at: [0, -50, 0], v: 1, tick: (th, dt, g) => { th.v = g.frozen ? 1 : 0; (th.run ||= churn(movers, { busy: 3, dur: 10, rest: 6, stagger: 1.5 }))(th, dt, g); } });
    k.area(-85, -85, 85, 85);
    k.mark('start', 0, 10, PI);
    k.extra.F = F;
    scene(k, draw, { seed: 21 });
  },
});

const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

async function draw(S, m) {
  await loadType();
  const F = S.k.extra.F, r = rng(3);
  palette(S, {
    sett: ['cobble', { color: 0x4c4a46, scale: 1.1 }], flag: ['paving', { color: 0x66625a }], flagD: ['paving', { color: 0x303236, scale: 0.8 }],
    kerb: ['stone', { color: 0x77736a, clip: false }], lime: ['limestone', { color: 0x8e8878, clip: false }], marble: ['marble', { color: 0x7e7a70, seam: false }],
    bronze: ['metal', { color: 0x4e5e50, rough: 0.4, seam: false }], inlay: ['metal', { color: 0xa08048, rough: 0.35, seam: false }],
  });
  ground(S, m);
  const state = watch(S);
  channels(S, state);
  fountain(S, m, state);
  greatClock(S, m, state);
  collars(S, state);
  citizens(S);
  lampGlow(S, F, { color: 0xffc070, k: 0.22, halo: 3, shaft: 0.25, near: l => Math.hypot(l.x, l.z) < 40 });
  S.haloOpts = { fog: 0.006 };
  // light over the square
  S.light(0, 13, 0, { color: 0xffd0a0, intensity: 220, range: 46, priority: 2, haze: 0.3 });
  for (let i = 0; i < 4; i++) { const [x, z] = pol(i * H + PI / 4, 16); S.light(x, 9, z, { color: i % 2 ? 0xffc890 : 0xa8c8d0, intensity: 60, range: 24, haze: 0, min: 2 }); }
  for (let i = 0; i < 12; i++) { const [bx, bz] = blockAt(i), d = Math.hypot(bx, bz); S.light(bx * (d - 13) / d, 5, bz * (d - 13) / d, { color: WARM, intensity: 90, range: 22, haze: 0.4, min: i % 2 ? 2 : 1 }); }

  for (let i = 0; i < 40; i++) { const [x, z] = pol(r() * TAU, r.range(6, 80)); S.decal(r.pick(['puddle', 'puddle', 'crack', 'stain', 'leaves', 'papers', 'oil']), x, 0.03, z, r.range(1.2, 3.5)); }

  nightSky(S, { toward: [0, -1], top: [0.003, 0.005, 0.007], hor: [0.014, 0.024, 0.023], glow: [0.02, 0.017, 0.01], cloud: [0.014, 0.022, 0.024], back: [0.02, 0.03, 0.03], eye: 0.3, eyeColor: [0.03, 0.06, 0.06], swirl: 2.4, cover: 0.65, spin: 0.01 });
  mist(S, { r: 110, y: [0.6, 2.2], k: 0.3, scale: 0.012, color: [0.025, 0.038, 0.034], near: 6, graze: 0.05, pools: [[0, 0, 14, [0.04, 0.04, 0.03]]] });
  veils(S, Array.from({ length: 6 }, (_, s) => { const [x, z] = pol(hour(s * 2), 200); return [x, 0, z, 120, 90, hour(s * 2), [0.07, 0.07, 0.05], 1]; }), { scale: 0.008, near: 30 });
  upheaval(S, { only: b => b.id[0] === 'k', reach: 90, color: COLD, i: 300 });
}

// What the machines are doing to each of the twelve, read from the round.
function watch(S) {
  const st = { k: Array.from({ length: 12 }, (_, i) => ({ b: S.g.city.get('k' + i), heat: 0, lost: 0, u: 0, saved: 0, was: 0 })), awake: S.g.frozen ? 0 : 1, won: true, total: 0 };
  S.on(dt => {
    const w = S.g.task?.w; let tot = 0;
    st.k.forEach((q, i) => {
      const s = w ? w.st[i] : 0, f = dt ? 1 : 0;
      if (q.was === 1 && s === 0) { q.saved = 1; q.onSave?.(); }
      if (q.was === 1 && s === 2) q.onLose?.();
      q.was = s;
      const to = (v, t, sp) => (f ? damp(v, t, sp, dt) : t);
      q.heat = to(q.heat, s === 1 ? 1 : 0, 3); q.lost = to(q.lost, s === 2 ? 1 : 0, 1.5); q.u = w ? (s === 2 ? 1 : w.b[i] / 100) : 0;
      q.saved = Math.max(0, q.saved - dt * 0.8); tot += q.heat;
    });
    st.total = tot / 12;
    st.awake = dt ? damp(st.awake, S.g.frozen ? 0 : 1, 1.5, dt) : S.g.frozen ? 0 : 1;
    if (w && !w.live) st.won = !!w.won;
  });
  return st;
}

// ---------------------------------------------------------------- paving
function ground(S, m) {
  const y = 0.012, n = S.tier(48, 72, 120, 160);
  const band = (mat, r0, r1, o = {}) => m.use(mat).annulus(0, y + (o.dy || 0), 0, r0, r1, { n, ...o });
  // rings of the dial
  band('flag', BASIN - 0.2, 7);
  band('inlay', 7, 7.15, { dy: 0.004 });
  band('flagD', 7.15, 8);
  band('sett', 8, 17);
  band('flag', 17, 17.8);
  band('flagD', 17.8, 21.5);
  band('flag', 21.5, 22.3);
  band('sett', 22.3, 27.5);
  band('flag', 27.5, SQ);
  band('kerb', SQ, SQ + 0.5, { dy: 0.01 });
  m.use('kerb').lathe(0, -0.02, 0, [[SQ + 0.5, 0], [SQ + 0.5, y + 0.03]], { fixed: n });
  for (const r of [17.8, 21.4]) band('inlay', r, r + 0.1, { dy: 0.006 });
  // spokes and minute marks
  for (let i = 0; i < 12; i++) m.at(0, y + 0.006, 0, hour(i), () => {
    m.use('flag').flat(0, 0, 12.5, 1.6, 9).flat(0, 0, 24.9, 1.6, 5.2);
    m.use('inlay').flat(-0.85, 0.002, 12.5, 0.08, 9).flat(0.85, 0.002, 12.5, 0.08, 9);
    m.use('iron').flat(0, 0.004, 12.5, 0.22, 9).flat(0, 0.004, 24.9, 0.22, 5.2);
  });
  m.use('inlay');
  for (let i = 0; i < 60; i++) m.at(0, y + 0.008, 0, i / 60 * TAU, () => m.flat(0, 0, i % 5 ? 28.9 : 28.7, i % 5 ? 0.14 : 0.4, i % 5 ? 1.2 : 2));
  for (let i = 0; i < 60; i++) if (i % 5) m.at(0, y + 0.008, 0, i / 60 * TAU, () => m.flat(0, 0, 21.15, 0.08, 0.35));
  // a star about the basin
  for (let i = 0; i < 24; i++) m.at(0, y + 0.006, 0, i / 24 * TAU, () => { m.use(i % 2 ? 'flagD' : 'inlay'); const L = i % 2 ? 6.2 : 6.9; m.tri([-0.35, 0, 4.6], [0, 0, L], [0.35, 0, 4.6]); });

  // the hours inlaid in brass, XII toward the north the player faces
  const cells = {}; ROMAN.forEach((s, i) => { cells['h' + i] = [240, 128, (x, w, h) => { x.save(); x.translate(w / 2, h / 2); x.scale(0.9, 1); type(x, s, 0, 0, 100, { font: 'slab', color: '#b89458', max: w * 1.05, track: 0.06 }); x.restore(); }]; });
  const at = S.atlas(cells, { w: 1024, cap: 1024 });
  S.def('hours', S.paint(at.tex, { cut: 0.5, metal: 0.3, rough: 0.4, lit: 0.16, decal: true }), { noShadow: true });
  for (let i = 0; i < 12; i++) {
    const hr = (18 - i) % 12; // seen from above, clockwise from -z
    m.at(0, y + 0.012, 0, hour(i), () => m.use('hours').flat(0, 0, 19.6, 5.4, 2.9, { uv: at.uv('h' + hr) }));
  }

  // Beyond the square the city's own asphalt runs between the buildings, each on an island of paving.
  const island = (w, d, x = 0, z = 0) => {
    m.use('flag').flat(x, 0, z, w, d);
    m.use('kerb'); for (const s of [-1, 1]) { m.flat(x + s * w / 2, 0.008, z, 0.4, d + 0.4); m.flat(x, 0.008, z + s * d / 2, w - 0.4, 0.4); }
  };
  for (let i = 0; i < 12; i++) {
    const [bx, bz] = blockAt(i), d = Math.hypot(bx, bz), a = Math.atan2(bx, bz);
    m.at(bx, y, bz, a, () => island(22, 22));
    m.at(0, y, 0, a, () => {
      // a crossing from the square toward each door
      m.m('matte', 0x77746a); for (let z = SQ + 1.1; z < (i % 2 ? RING : d - 11) - 0.4; z += 1.1) m.flat(0, 0.004, z, 4, 0.5);
      if (i % 2) {
        // wedges of pavement flanking the way to the outer six
        for (const s of [-1, 1]) m.at(s * 6.5, 0, RING + 9, 0, () => { m.use('flag').prism([[-1.6, -4], [1.6, -4], [s > 0 ? 3.4 : 1.6, 5], [s > 0 ? -1.6 : -3.4, 5]], -0.02, 0.03); });
        dashes(m, RING + 3, d - 12);
      } else {
        const z0 = d + 11, z1 = 240;
        dashes(m, z0 + 2, OUT - 1); dashes(m, OUT2 + 5, 220);
        m.m('matte', 0x77746a); for (let x = -6; x <= 6; x += 1.5) m.flat(x, 0.004, OUT2 + 2, 0.7, 2.6);
        m.m('matte', 0x6a685e); m.flat(3.5, 0.004, OUT2 + 4.2, 6.5, 0.4);
        for (const s of [-1, 1]) island(4, z1 - OUT2 - 1, s * 9.4, (OUT2 + 1 + z1) / 2);
      }
    });
  }
  // the far pavement of the outer road, broken by the avenues
  for (let s = 0; s < 6; s++) {
    const gap = 11.4 / (OUT2 + 6), a0 = hour(s * 2) + gap, arc = TAU / 6 - gap * 2;
    band('kerb', OUT2, OUT2 + 0.4, { a0, arc, n: 16, dy: 0.008 }); band('flag', OUT2 + 0.4, EDGE + 30, { a0, arc, n: 16 });
  }
  m.m('matte', 0x6a6248);
  for (let i = 0; i < 96; i++) { const a = i / 96 * TAU, q = (a / (TAU / 6)) % 1; if (q > 0.1 && q < 0.9) m.at(0, y + 0.004, 0, a, () => m.flat(0, 0, (OUT + OUT2) / 2, 2.6, 0.16)); }
  for (let i = 0; i < 72; i++) { const a = (i + 0.5) / 72 * TAU; if (i % 6 && i % 6 !== 5) m.at(0, y + 0.004, 0, a, () => m.flat(0, 0, (SQ + RING) / 2 + 0.2, 1.4, 0.14)); }
}
function dashes(m, z0, z1) { m.m('matte', 0x6a6248); for (let z = z0; z < z1 - 2; z += 6) m.flat(0, 0.004, z + 1.5, 0.16, 3); }

// ---------------------------------------------------------------- light running out to seized buildings
function channels(S, st) {
  const P = [], U = [], I = [];
  for (let i = 0; i < 12; i++) {
    const [bx, bz] = blockAt(i), d = Math.hypot(bx, bz), ux = bx / d, uz = bz / d, r0 = 7, r1 = d - 11, w = 0.45;
    for (const [s, q] of [[-1, r0], [1, r0], [1, r1], [-1, r1]]) { P.push(ux * q + uz * s * w, 0.05, uz * q - ux * s * w); U.push(s, q, i, (q - r0) / (r1 - r0)); }
    I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aU', new THREE.Float32BufferAttribute(U, 4)); geo.setIndex(I);
  const K = Array.from({ length: 12 }, () => new THREE.Vector4());
  const mat = S.shader('attribute vec4 aU; uniform vec4 uK[12]; varying vec4 vU; varying vec4 vK; void main(){ vU = aU; vK = uK[int(aU.z + 0.5)]; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    `uniform float uT; varying vec4 vU; varying vec4 vK;
    void main(){
      float x = abs(vU.x), core = smoothstep(0.2, 0.06, x), halo = (1.0 - x) * (1.0 - x) * (1.0 - x);
      float run = pow(0.5 + 0.5 * sin(vU.y * 0.9 - uT * 5.0), 6.0);
      float back = exp(-abs(vU.w - vK.w) * 12.0) * step(0.001, vK.z);
      vec3 cold = vec3(0.2, 0.9, 0.85), red = vec3(0.9, 0.18, 0.08), gold = vec3(1.0, 0.75, 0.4);
      vec3 c = cold * vK.x * (core * (0.22 + run * 1.3) + halo * (0.08 + run * 0.12)) + red * vK.y * core * 0.35 + gold * vK.z * (back * 2.0 + core * 0.4) * (core + halo * 0.5);
      gl_FragColor = vec4(c, 1.0);
    }`, { uK: { value: K } }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const me = S.mesh(geo, mat); me.userData.noBake = true; me.renderOrder = 3; me.frustumCulled = false;
  S.on(() => st.k.forEach((q, i) => K[i].set(q.heat * (0.6 + 0.4 * S.flashK), q.lost, q.saved, q.saved)));
}

// Iron collars flush with the ground about each building; teeth turn in them while the machines pull.
function collars(S, st) {
  const m = S.m;
  for (const q of st.k) {
    const b = q.b; if (!b) continue;
    m.at(b.x, 0, b.z, b.yaw, () => {
      m.use('iron'); for (const s of [-1, 1]) { m.box(s * 9.2, 0, 0, 1.2, 0.08, 19.6, { bev: 0, skip: 'b' }); m.box(0, 0, s * 9.2, 17.2, 0.08, 1.2, { bev: 0, skip: 'b' }); }
      if (S.hi) { m.use('dark'); for (let t = -8; t <= 8; t += 1) for (const s of [-1, 1]) { m.flat(s * 9.2, 0.085, t, 0.8, 0.3); m.flat(t, 0.085, s * 9.2, 0.3, 0.8); } }
    });
  }
  if (S.bare) return;
  // a seam of light at the foot of each, and wheels that rise from the corners
  const seams = S.many(q => { q.glow(0xffffff, 1); for (const s of [-1, 1]) { q.flat(s * 8.5, 0.1, 0, 0.25, 17.2); q.flat(0, 0.1, s * 8.5, 17.2, 0.25); } }, 12);
  const per = 4, wheels = S.many(q => { q.use('inlay'); A.gear(q, 0, 0, 0, 1.5, 0.3, { teeth: 12, rx: H, spokes: 4 }); }, 12 * per);
  const c = new THREE.Color(), cold = new THREE.Color(COLD), red = new THREE.Color(0xff3018), gold = new THREE.Color(0xffc070);
  const beams = [];
  st.k.forEach((q, i) => {
    const b = q.b; q.spin = 0;
    seams.put(i, b.x, 0, b.z, 0, b.yaw); seams.tint(i, [0, 0, 0]);
    q.onSave = () => { S.burst('pulse', [b.x, 1, b.z], { scale: 8, color: 0xffc070 }); };
    q.onLose = () => { S.burst('riseDust', [b.x, 0, b.z], { scale: 8 }); };
  });
  for (let i = 0; i < S.tier(0, 2, 4); i++) { const bm = column(S, [0, 0, 0], 9, 14, 90, [0.25, 0.9, 0.85], 0, { edge: 1.5, fall: 1.6, in: 0.05, speed: 0.08 }); bm.visible = false; beams.push(bm); }
  S.on((dt, t) => {
    let nb = 0;
    st.k.forEach((q, i) => {
      const b = q.b, pulse = 0.75 + 0.25 * Math.sin(t * 4 + i) * S.flashK;
      c.setRGB(0, 0, 0); c.r = cold.r * q.heat * 2 * pulse + red.r * q.lost * 0.8 + gold.r * q.saved * 3; c.g = cold.g * q.heat * 2 * pulse + red.g * q.lost * 0.8 + gold.g * q.saved * 3; c.b = cold.b * q.heat * 2 * pulse + red.b * q.lost * 0.8 + gold.b * q.saved * 3;
      seams.tint(i, [c.r, c.g, c.b]);
      q.spin += dt * q.heat * (1 + q.u * 2);
      for (let j = 0; j < per; j++) {
        const [x, z] = b.world(j & 1 ? 10.2 : -10.2, j & 2 ? 10.2 : -10.2), k = Math.max(q.heat, q.lost * 0.6);
        wheels.put(i * per + j, x, -0.3 + k * 0.5, z, 0, q.spin * (j % 3 ? 1 : -1), 0, Math.max(0.001, k));
      }
      if (q.heat > 0.05 && nb < beams.length) { const bm = beams[nb++]; bm.visible = true; bm.position.set(b.x, 0, b.z); bm.k.value = 0.07 * q.heat * (0.5 + q.u); }
    });
    for (; nb < beams.length; nb++) beams[nb].visible = false;
    seams.done(); wheels.done();
  });
}

// ---------------------------------------------------------------- the fountain
const tier = y => 0.2 + (y - 0.2) * LOW;
function fountain(S, m, st) {
  const n = S.tier(24, 40, 64, 80), R = BASIN, sq = pts => pts.map(([r, y]) => [r, y * LOW]);
  m.use('kerb').lathe(0, 0, 0, [[R + 0.7, 0], [R + 0.7, 0.14], [R + 0.1, 0.14]], { fixed: n });
  m.use('lime').lathe(0, 0.1, 0, [[R + 0.15, 0], [R + 0.15, 0.12], [R, 0.2], [R - 0.05, 0.5], [R + 0.12, 0.58], [R + 0.15, 0.68], [R + 0.08, 0.75], [R - 0.4, 0.75], [R - 0.45, 0.68], [R - 0.45, 0.1]], { fixed: n });
  m.m('matte', 0x1c2a2a).disc(0, 0.25, 0, R - 0.4, { flat: true, n });
  // panels and masks round the drum
  for (let i = 0; i < 16; i++) m.round(i / 16 * TAU, R - 0.04, 0.3, () => { m.use('kerb').on(0, 0, 0.9, 0.26, 0.05, { bev: 0 }); if (i % 2 === 0) m.use('bronze').ball(0, 0.13, 0.06, 0.1, { rows: 4 }); });
  // pedestal and two bowls
  m.use('marble').lathe(0, 0.2, 0, sq([[1.5, 0], [1.5, 0.6], [1.2, 0.8], [0.8, 1.0], [0.65, 1.5], [0.8, 1.9], [1.6, 2.2], [2.5, 2.5], [2.7, 2.7], [2.6, 2.78], [2.4, 2.65], [0.6, 2.6]]), { fixed: n });
  m.lathe(0, tier(2.8), 0, sq([[0.6, 0], [0.45, 0.3], [0.4, 0.8], [0.6, 1.0], [1.3, 1.25], [1.5, 1.45], [1.42, 1.5], [1.3, 1.42], [0.5, 1.4]]), { fixed: Math.round(n * 0.7) });
  if (S.hi) for (let i = 0; i < 24; i++) m.round(i / 24 * TAU, 0, 0, () => m.use('marble').tube([[0.8, 2.08], [1.6, 2.36], [2.5, 2.68]].map(p => [0, tier(p[1]), p[0]]), 0.06, { cuts: 5, fixed: 5 }));
  const yA = tier(2.9), yB = tier(4.25);
  m.glow(0x2a6a68, 0.35).disc(0, yA, 0, 2.45, { flat: true, n: 32 }).disc(0, yB, 0, 1.32, { flat: true, n: 24 });
  // bronze spouts
  const jets = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + TAU / 16;
    m.round(a, R - 0.5, 0.7, () => { m.use('bronze').ball(0, 0.05, 0, 0.16, { rows: 5 }).cyl(0, 0.1, -0.05, 0.06, 0.2, { top: 0.04, n: 8 }); });
    jets.push([a, R - 0.55, 0.95, 2.2, yA, 1.1, 0.03]);
  }
  for (let i = 0; i < 12; i++) jets.push([i / 12 * TAU, 1.5, yB + 0.02, 2.1, yA, 0.12, 0.035]);
  for (let i = 0; i < 20; i++) jets.push([i / 20 * TAU + 0.1, 2.7, yA + 0.04, 3.2, 0.62, 0.1, 0.035]);
  const water = S.water('pool', 0, 0.62, 0, (R - 0.42) * 2, (R - 0.42) * 2, { shape: 'round', depth: 0.5, agitation: 0, glow: 0.2, color: 0x1a4a48 });
  const along = ([, r0, y0, r1, y1, lift], t) => [lerp(r0, r1, t), lerp(y0, y1, t) + lift * 4 * t * (1 - t) + (lift < 1 ? 0.25 * t * (1 - t) : 0)];

  // arcs of water, hung motionless while the city sleeps
  const P = [], N = [], U = [], I = []; let v = 0;
  const segN = S.lo ? 8 : 16, sides = S.lo ? 4 : 6;
  jets.forEach((J, ji) => {
    const sx = Math.sin(J[0]), sz = Math.cos(J[0]), th = J[6];
    for (let i = 0; i <= segN; i++) {
      const t = i / segN, [rr, y] = along(J, t), [ra, ya] = along(J, t - 0.02), [rb, yb] = along(J, t + 0.02);
      const l = Math.hypot(rb - ra, yb - ya), ur = -(yb - ya) / l, uy = (rb - ra) / l;
      for (let j = 0; j <= sides; j++) {
        const q = j / sides * TAU, w = th * (1 + t * 1.2), ox = Math.cos(q), oy = Math.sin(q);
        const nx = sz * ox + sx * ur * oy, ny = uy * oy, nz = -sx * ox + sz * ur * oy;
        P.push(sx * rr + nx * w, y + ny * w, sz * rr + nz * w); N.push(nx, ny, nz); U.push(j / sides, t, ji * 0.37);
      }
      if (i) for (let j = 0; j < sides; j++) { const b = v + i * (sides + 1) + j, p = b - sides - 1; I.push(p, b + 1, b, p, p + 1, b + 1); }
    }
    v += (segN + 1) * (sides + 1);
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('aU', new THREE.Float32BufferAttribute(U, 3)); geo.setIndex(I);
  const mat = S.shader('attribute vec3 aU; varying vec3 vU; varying float vF; void main(){ vU = aU; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
    `uniform sampler2D tN; uniform float uLive, uA; varying vec3 vU; varying float vF;
    void main(){
      vec2 p = vec2(vU.x * 0.35 + vU.z, vU.y * 1.3 + vU.z * 1.7 - uLive * 1.2);
      float n = texture2D(tN, p).g, f = texture2D(tN, p * vec2(2.0, 3.0)).b;
      float body = smoothstep(0.3 + vU.y * 0.2, 0.75, n), glint = smoothstep(0.62, 0.8, f);
      vec3 c = mix(vec3(0.55, 0.85, 0.85), vec3(1.0, 0.88, 0.7), uA);
      float a = (0.05 + 0.2 * body + 0.3 * glint) * vF * smoothstep(0.0, 0.06, vU.y) * (1.0 - 0.6 * smoothstep(0.7, 1.0, vU.y));
      gl_FragColor = vec4(c * a, 1.0); }`, { tN: S.noise(), uA: 0 }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const jm = S.mesh(geo, mat); jm.userData.noBake = true; jm.renderOrder = 4;
  // droplets caught in the air
  if (!S.bare) {
    const r = rng(9), cnt = S.tier(0, 120, 320, 500), drops = [];
    for (let i = 0; i < cnt; i++) {
      const J = jets[i % jets.length], t = r.range(0.3, 1), [rr, y] = along(J, t), sp = 0.08 + t * 0.3, q = rr + r.range(-sp, sp), aa = J[0] + r.range(-sp, sp) / 3;
      drops.push([Math.sin(aa) * q, Math.max(0.7, y + r.range(-sp, sp)), Math.cos(aa) * q, r.range(0.015, 0.045), 0xc8f0f0, r.range(0.5, 1.6)]);
    }
    const D = S.glows(drops, { pull: 0 });
    S.on(() => { D.k.value = 1 - st.awake; D.mesh.visible = st.awake < 0.98; });
  }
  S.light(0, 1.4, 0, { color: 0x70d0d0, intensity: 14, range: 9, cast: false, haze: 0.5 });
  let was = null;
  S.on(() => { mat.uniforms.uA.value = st.awake; const on = st.awake > 0.5; if (on !== was) { was = on; water?.set?.({ agitation: on ? 0.8 : 0 }); } });
}

// ---------------------------------------------------------------- the great clock
function greatClock(S, m, st) {
  const y0 = tier(4.2), hw = DIAL + 0.2, y1 = CLOCK_Y - hw - 0.25, cy = CLOCK_Y;
  // an open iron stem, so that the square shows through
  m.use('iron');
  for (let i = 0; i < 4; i++) { const a = i * H + PI / 4, [x, z] = pol(a, 0.5), [x2, z2] = pol(a, 1.3); m.tube([[x, y0, z], [x * 0.75, y0 + 0.5, z * 0.75], [x2 * 0.6, y1 - 0.3, z2 * 0.6], [x2, y1 + 0.05, z2]], 0.08, { cuts: 10 }); }
  m.cyl(0, y0, 0, 0.14, y1 - y0, { n: 10 });
  m.use('inlay').torus(0, y0 + 0.45, 0, 0.42, 0.05);
  // the case
  m.use('bronze').box(0, y1, 0, hw * 2 + 0.2, 0.25, hw * 2 + 0.2).box(0, y1 + 0.25, 0, hw * 2 - 0.3, hw * 2, hw * 2 - 0.3).box(0, y1 + 0.25 + hw * 2, 0, hw * 2 + 0.3, 0.25, hw * 2 + 0.3);
  m.use('inlay').girdle(SEC.band(0.8), 0, y1 + 0.5 + hw * 2, 0, hw * 2 + 0.2, hw * 2 + 0.2);
  const top = y1 + 0.75 + hw * 2;
  m.use('bronze').lathe(0, top - 0.1, 0, [[hw * 1.25, 0], [hw * 1.2, 0.25], [hw * 0.8, 0.75], [hw * 0.45, 1.25], [0.42, 1.6], [0.42, 2.1]], { fixed: 4, facet: true, a0: PI / 4 });
  m.glow(0xffd090, 1.4).cyl(0, top + 2.0, 0, 0.34, 0.7, { fixed: 8 });
  m.use('iron'); for (let i = 0; i < 8; i++) { const [x, z] = pol(i / 8 * TAU, 0.36); m.box(x, top + 2.0, z, 0.05, 0.7, 0.05, { bev: 0 }); }
  m.use('inlay').lathe(0, top + 2.7, 0, [[0.52, 0], [0.44, 0.18], [0.13, 0.6], [0.2, 0.8], [0.05, 1.05], [0, 2.2]], { n: 12 });
  for (let i = 0; i < 4; i++) { const [x, z] = pol(i * H + PI / 4, hw * 1.36); m.use('inlay').cyl(x, y1 + 0.25, z, 0.12, hw * 2, { n: 8 }).cyl(x, top - 0.25, z, 0.18, 1.1, { top: 0, n: 8 }); }

  const tex = S.tex(1024, 1024, (x, w, h, r) => {
    dialFace({ face: '#fff2d0', face2: '#d8b878', label: 'MERIDIAN' })(x, w, h, r);
    x.strokeStyle = 'rgba(60,40,20,.35)'; x.lineWidth = 3; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * w * 0.08, h / 2 + Math.sin(a) * w * 0.08); x.lineTo(w / 2 + Math.cos(a) * w * 0.3, h / 2 + Math.sin(a) * w * 0.3); x.stroke(); }
    ring(x, w / 2, h / 2, w * 0.2, 'rgba(60,40,20,.35)', 3); ring(x, w / 2, h / 2, w * 0.1, 'rgba(60,40,20,.5)', 4);
  });
  const face = S.lamp('greatDial', 0xffffff, 1.2, { map: tex });
  const handsM = S.many(q => { q.m('matte', 0x0a0806); q.ext([[-0.06, -0.25], [0.06, -0.25], [0.045, 0.6], [0.13, 0.72], [0, 1], [-0.13, 0.72], [-0.045, 0.6]], 0.04, 0); }, 8);
  for (let i = 0; i < 4; i++) m.round(i * H, hw - 0.15, cy, () => {
    m.use('greatDial').disc(0, 0, 0.03, DIAL, { uv: [0, 0, 1, 1], n: 48 });
    m.use('inlay').hoop(0, 0, 0.06, DIAL + 0.05, 0.09, { n: 48 }).cyl(0, 0, 0.14, 0.12, 0.12, { axis: 'z', n: 12 });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) m.disc(sx * (hw - 0.42), sy * (hw - 0.42), 0.02, 0.14, { n: 10 });
    const [x, z] = pol(i * H, hw + 0.6); S.halo(x, cy, z, 4, 0xffc880, 0.12);
  });
  // works turning beneath the case
  const works = S.bare ? [] : [0, 1].map(i => S.part(q => { q.use('inlay'); A.gear(q, 0, 0, 0, i ? 0.6 : 0.9, 0.07, { teeth: i ? 14 : 20, rx: H }); }, { at: [0, y1 - 0.2 - i * 0.4, 0] }));
  const L = S.light(0, cy, 0, { color: 0xffc880, intensity: 50, range: 20, haze: 0.6, priority: 1 });
  let mins = 0, spin = 0;
  const warm = new THREE.Color(1, 1, 1), chill = new THREE.Color(0.55, 1.0, 1.0), blood = new THREE.Color(1, 0.4, 0.3), c = new THREE.Color();
  S.on(dt => {
    if (!S.g.frozen) mins += dt * T.clockRunMinPerSec; else mins = mins > 0.01 ? damp(mins, 0, 4, dt) : 0;
    const shown = S.g.frozen ? mins : Math.floor(mins * 2) / 2;
    for (let i = 0; i < 4; i++) {
      const a = i * H, [x, z] = pol(a, hw - 0.05);
      handsM.put(i * 2, x, cy, z, 0, a, -shown / 60 * TAU, DIAL * 0.9, DIAL * 0.88, 1);
      handsM.put(i * 2 + 1, x, cy, z, 0, a, -shown / 720 * TAU, DIAL * 1.6, DIAL * 0.58, 1.4);
    }
    handsM.done();
    spin += dt * (0.2 + st.total * 6) * (1 - st.awake) + dt * st.awake * 0.8;
    works.forEach((w, i) => { w.rotation.y = spin * (i ? -1.4 : 1); });
    const lost = st.k.reduce((s, q) => s + q.lost, 0) / RULES.allow;
    c.copy(warm).lerp(chill, clamp(st.total * 3, 0, 0.6)).lerp(blood, clamp(lost * 0.6 + (st.awake > 0.5 && !st.won ? 0.5 : 0), 0, 0.8));
    face.color.copy(c).multiplyScalar(S.bare ? 1 : 1.2 + st.awake * 0.6);
    L.k(1 + st.awake * 0.5);
  });
}

// ---------------------------------------------------------------- citizens overtaken by sleep
// [bearing, distance, pose while asleep, pose once awake]. The first few stand in view from the start.
const FOLK = [
  [2.75, 13.5, null, 'think'], [2.82, 14.2, null, 'armsCrossed'], [3.75, 16, 'kneel', 'sadIdle'], [3.35, 26, null, 'smoke'],
  [2.2, 19, null, 'read'], [4.3, 12.5, null, null], [5.4, 25, null, 'idle2'], [0.9, 26, 'kneel', null], [1.3, 33, null, 'smoke'],
  [2.62, 40, null, null], [3.67, 40, null, 'think'], [4.71, 39, null, 'idle3'], [1.57, 39, null, null], [5.76, 39, 'kneel', null],
  [0.52, 40, null, 'read'], [4.0, 27, null, null], [4.06, 27.5, null, 'talk'], [1.9, 27, null, 'idle2'], [2.4, 60, null, null], [3.9, 60, null, null],
];
function citizens(S) {
  const n = S.tier(0, 4, 10, 18); if (!n || !S.c.cast?.crowd) return;
  const r = rng(77), spots = FOLK.slice(0, n).map(([a, d, sleep, wake]) => { const [x, z] = pol(a, d); return { x, z, yaw: r() * TAU, sleep, wake, lag: r() * 1.2, s: { speed: 0, pose: null, asleep: true } }; });
  S.wait(Promise.resolve(S.c.cast.crowd(n, { area: [-30, -30, 30, 30], seed: 12, kind: 'night', still: 1, frozen: !!S.g.frozen })).then(c => {
    if (!c) return;
    const pose = (f, q, dt, since) => {
      const asleep = S.g.frozen ? since >= q.lag * 0.5 : since < q.lag;
      q.s.asleep = asleep; q.s.pose = asleep ? q.sleep : q.wake; f.update(dt, q.s);
    };
    c.figures.forEach((f, i) => { const q = spots[i]; f.root.position.set(q.x, 0, q.z); f.root.rotation.y = q.yaw; f.teleport?.(); pose(f, q, 0, 9); pose(f, q, 0.1, 9); });
    S.root.add(c.root);
    let was = !!S.g.frozen, since = 9;
    S.on(dt => { const now = !!S.g.frozen; if (now !== was) { was = now; since = 0; } since += dt; c.figures.forEach((f, i) => pose(f, spots[i], dt, since)); });
    S.end(() => c.dispose());
  }));
  // what they let fall
  spots.slice(0, 10).forEach(({ x, z }, i) => { if (i % 2 === 0) S.prop(['c:newspaper', 'c:briefcase', 'suitcase', 'c:hatbox', 'c:newspaper'][i / 2], x + 0.8, 0.02, z + 0.5, i, { min: 2 }); });
}
