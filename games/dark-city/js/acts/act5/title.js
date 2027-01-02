// Behind the main menu: the city rebuilding itself at midnight.
// The camera hangs over a long avenue that runs to a single great tower; lesser towers rise,
// twist and change their skins on either side. At the end of the story the same city rests at dawn.
import { rng, clamp, lerp, damp } from '../../core/util.js';
import { scene } from './lib/scene.js';
import { nightSky, mist, column, veils } from './lib/air.js';
import { T } from './lib/tuning.js';

const EYE = [0, 70, 165], SUBJECT = [0, 86, -100];
const WARM = [1, 0.72, 0.4], GOLD = [1, 0.82, 0.55], COLD = [0.6, 0.8, 1.0], TEAL = [0.55, 0.95, 0.85];

const NIGHT = {
  fog: 0.006, fogH: 0.02, fogCol: [0.013, 0.023, 0.024], fogMax: 0.92,
  sun: [26, 215], sunCol: [0.55, 0.8, 0.85], sunI: 0.9,
  amb: [0.03, 0.048, 0.052], gnd: [0.04, 0.032, 0.018],
  skyHor: [0.016, 0.026, 0.026], skyGlow: [0.03, 0.026, 0.014], clouds: 1,
  haze: 0.5, vol: 0.2, wet: 0.5, lampCast: 0.4, coolCast: 0.1,
  shadow: [0.86, 1.06, 1.1], mid: [0.98, 1.08, 0.9], high: [1.06, 1.03, 0.9], olive: 0.45,
  bloom: 0.2, con: 1.16, sat: 1.05, vig: 0.7, meter: 0.012, exp: 1.5,
};
const DAWN = { sun: [12, 215], fog: 0.0018, fogH: 0.012, fogCol: [0.62, 0.56, 0.55], sunCol: [1.0, 0.72, 0.48], sunI: 4.2, exp: 0.75, meter: 0.22 };

// Towers that work. Each walks through its states in turn.
// [id, x, z, w, style, style2, crown, flood, states]
const MOVERS = [
  ['m0', 0, -130, 36, 'deco', null, 'spire', GOLD, [{ h: 138 }, { h: 156, twist: 0.45 }, { h: 144, twist: 0 }, { h: 130, twist: -0.3 }]],
  ['m1', -50, -70, 22, 'gothic', 'deco', null, WARM, [{ h: 96, twist: 0 }, { h: 116, twist: 1.3 }, { h: 86, twist: 0, morph: 1 }, { h: 108, twist: -0.9, morph: 1 }, { h: 96, twist: 0, morph: 0 }]],
  ['m2', 50, -100, 20, 'spire', null, 'deco', COLD, [{ h: 62 }, { h: 92, twist: -1.1 }, { h: 80, twist: 0.4 }, { h: 56, twist: 0 }]],
  ['m3', 36, -20, 18, 'office', 'gothic', null, WARM, [{ h: 50 }, { h: 78, morph: 1, twist: 0.6 }, { h: 68, morph: 1, twist: 0 }, { h: 46, morph: 0 }]],
  ['m4', -34, -12, 18, 'deco', null, 'lantern', GOLD, [{ h: 76, twist: 0.9 }, { h: 48, twist: 0 }, { h: 68, yaw: 0.785 }, { h: 82, yaw: 0, twist: 0.9 }]],
  ['m5', -100, -120, 26, 'deco', null, 'pyramid', TEAL, [{ h: 104 }, { h: 72 }, { h: 122, twist: 0.7 }]],
  ['m6', 120, -160, 26, 'gothic', null, 'gothic', COLD, [{ h: 88 }, { h: 128, twist: 0.8 }, { h: 100, twist: 0 }]],
  ['m7', -92, -64, 20, 'spire', null, 'clock', WARM, [{ h: 66 }, { h: 88, twist: -0.6 }, { h: 72, twist: 0 }]],
  ['m8', -74, 6, 20, 'tenement', 'deco', null, WARM, [{ h: 42 }, { h: 74, morph: 1 }, { h: 60, morph: 1, twist: 0.8 }, { h: 44, morph: 0, twist: 0 }]],
  ['m9', 46, -200, 26, 'deco', 'gothic', null, COLD, [{ h: 112 }, { h: 146, morph: 1, twist: -0.7 }, { h: 106, morph: 0, twist: 0 }]],
  ['m10', 84, -62, 22, 'spire', null, 'gothic', TEAL, [{ h: 60 }, { h: 80, twist: 0.5 }, { h: 66, twist: 0 }]],
];
const AVE = 13; // half width of the avenue

function layout() {
  const r = rng(1998), B = [], taken = [];
  const free = (x, z, w, d, pad = 2.5) => taken.every(t => Math.abs(t[0] - x) > (t[2] + w) / 2 + pad || Math.abs(t[1] - z) > (t[3] + d) / 2 + pad);
  const add = o => { taken.push([o.x, o.z, o.w, o.d]); B.push(o); return o; };
  MOVERS.forEach(([id, x, z, w, style, style2, crown, fc, states], i) => {
    const top = Math.max(...states.map(s => s.h));
    add({ id, x, z, w, d: w, h: states[0].h, twist: states[0].twist || 0, yaw: i ? 0.35 * (i % 2 ? 1 : -1) : 0.5, style, style2, crown: crown || '', seed: 410 + i * 7, lit: 0.42, hero: true, max: top + 10,
      flood: i === 0 ? 2.6 : 1.4, floodC: fc, floodReach: i === 0 ? 70 : 38, arch: { planH: top, clock: 0.35, variant: 0, ...(style === 'deco' ? { pal: 'pale', tiers: 'ziggurat' } : {}) }, arch2: { planH: top }, morphMode: i % 4 });
  });
  taken.push([0, -130, 56, 56]);
  // fixed giants behind
  [[-52, -215, 28, 118, 'deco', 'deco'], [150, -80, 24, 96, 'office', 'mast'], [-170, -110, 26, 100, 'gothic', 'pinnacles'], [-6, -260, 30, 150, 'deco', 'lantern'], [170, -200, 30, 130, 'spire', ''], [-190, -220, 30, 130, 'deco', 'spire'], [-210, -20, 24, 90, 'deco', 'pyramid']]
    .forEach(([x, z, w, h, style, crown], i) => add({ x, z, w, d: w, h, style, crown, yaw: i * 0.4, seed: 900 + i, lit: 0.35, fixed: true, arch: { variant: 1 }, flood: 1, floodC: i % 2 ? COLD : WARM, floodReach: 44 }));
  // the near roofs, dark against the lit distance
  const dark = { col: 0x4a3c34 };
  add({ id: 'f0', x: 40, z: 70, w: 20, d: 20, h: 37.4, yaw: -0.5, style: 'hotel', crown: 'roofsign', sign: 'HOTEL', seed: 77, lit: 0.45, fixed: true, hero: true, flood: 0, arch: { neon: 0xff4a28, font: 'deco', col: 0x6a5040 } });
  add({ id: 'f1', x: -40, z: 88, w: 22, d: 20, h: 37.4, yaw: 0.4, style: 'tenement', crown: 'tank', seed: 78, lit: 0.35, fixed: true, arch: dark });
  add({ id: 'f2', x: 70, z: 56, w: 20, d: 20, h: 44.2, yaw: -0.7, style: 'victorian', crown: 'turret', seed: 79, lit: 0.4, fixed: true, arch: dark });
  add({ id: 'f3', x: -25, z: 58, w: 16, d: 16, h: 30.6, yaw: 1.2, style: 'theatre', crown: 'theatre', seed: 80, lit: 0.5, fixed: true, flood: 1.2 });
  add({ id: 'f4', x: 25, z: 50, w: 16, d: 14, h: 27.2, yaw: -1.3, style: 'hotel', crown: 'clutter', sign: 'ROOMS', seed: 81, lit: 0.5, fixed: true, arch: { neon: 0x50e0c0 } });
  add({ id: 'f5', x: -150, z: 20, w: 9, d: 9, h: 78, style: 'chimney', seed: 82, fixed: true });
  add({ id: 'f6', x: -166, z: 14, w: 8, d: 8, h: 66, style: 'chimney', seed: 83, fixed: true });
  // the fabric between: rows either side of the avenue, cut by cross streets
  const STY = ['tenement', 'office', 'deco', 'victorian', 'hotel', 'tenement', 'gothic', 'warehouse', 'office', 'brownstone'];
  const cuts = [-250, ...[...CROSS].reverse(), 230];
  for (let i = 0; i < cuts.length - 1; i++) {
  const z0 = cuts[i] + 8, len = cuts[i + 1] - 8 - z0, rows = Math.max(1, Math.round(len / 25)), pitch = len / rows;
  for (let j = 0; j < rows; j++) for (const s of [-1, 1]) for (let gx = AVE + 3; gx <= 230; gx += 25) {
    const w = r.range(17, 22), d = pitch - r.range(2, 6), edge = gx < 20;
    const x = s * (gx + w / 2 + (edge ? 0 : r.range(0, 2))), z = z0 + (j + 0.5) * pitch;
    if (!free(x, z, w, d, 1.5)) continue;
    const far = clamp((140 - z) / 370, 0, 1), side = Math.min(1, Math.abs(x) / 220);
    let h = lerp(22, 44, far) + r.range(0, 14) + side * 14;
    if (Math.abs(x) < 70 && z > -100) h = Math.min(h, 24 + far * 24 + r() * 6);
    if (z > 30 && Math.abs(x) < 90) h = Math.min(h, 20 + r() * 10);
    if (!inView(x, z)) continue;
    const style = r.pick(STY);
    add({ x, z, w, d, h: Math.round(h / 3.4) * 3.4, yaw: edge ? -s * Math.PI / 2 : r() < 0.15 ? r.range(-0.2, 0.2) : 0, style, seed: r.int(1, 1e6), lit: r.range(0.2, 0.5), fixed: true, solid: Math.abs(x) < 130 && z > -60,
      sign: edge && r() < 0.6 ? r.pick(['BAR', 'DRUGS', 'CAFE', 'LOANS', 'DINER', 'HOTEL']) : '', flood: r() < 0.3 ? undefined : 0,
      crown: r() < 0.4 ? '' : r.pick(style === 'deco' ? ['deco', 'pyramid'] : style === 'gothic' ? ['pinnacles'] : style === 'victorian' ? ['mansard', 'gable'] : ['tank', 'clutter', 'chimneys']) });
  }
  }
  return B;
}
const CROSS = [30, -44, -100];
// The wedge of ground any of the cameras can see.
const inView = (x, z, pad = 0) => Math.abs(x) < 240 + pad && z > -250 - pad && z < 230 + pad && Math.abs(x) < (x > 0 ? 110 : 130) + pad + Math.max(0, 170 - z) * (x > 0 ? 0.75 : 1.1);
const CARS = (() => { const r = rng(12), out = []; for (let z = -100; z < 200; z += r.range(7, 16)) { if (CROSS.some(c => Math.abs(c - z) < 9)) continue; const s = r() < 0.5 ? 1 : -1; out.push([s * r.pick([2.6, 6.2]) + r.range(-0.3, 0.3), z, s]); } return out; })();

// ---------------------------------------------------------------- the works
function works(g) {
  const c = g.city, r = rng(41), W = { t: 0, list: [], dawn: g.music === 'dawn', busy: 4, cues: [] };
  MOVERS.forEach(([id, , , , , , , , states], i) => {
    const b = c.get(id); let acc = { h: b.h, twist: 0, morph: 0, yaw: b.yaw };
    const S = states.map(s => (acc = { ...acc, ...s, yaw: b.home.yaw + (s.yaw || 0) }));
    W.list.push({ b, S, i: 0, wait: [6, 0.3, 1.2, 4, 8, 11, 9, 13, 2.5, 15, 17][i] ?? 5, heat: 0, flood: b.flood });
    if (W.dawn) { Object.assign(b, { twist: 0 }); }
  });
  if (W.dawn) { c.chaos = 0; c.frozen = false; }
  W.step = dt => {
    W.t += dt; if (W.dawn || !T.on.titleWorks) return;
    let busy = W.list.filter(m => m.b.anim).length;
    for (const m of W.list) {
      const b = m.b;
      if (!b.anim) {
        m.wait -= dt;
        if (m.wait <= 0 && busy < W.busy) {
          m.i = (m.i + 1) % m.S.length; const to = m.S[m.i];
          c.to(b, to, r.range(...T.titleMoveSec) * (m === W.list[0] ? 1.5 : 1), { ease: 'grind' });
          m.wait = r.range(...T.titleRestSec) + (m === W.list[0] ? 6 : 0); busy++;
          W.cues.push({ b });
        }
      }
      m.heat = damp(m.heat, b.anim ? 1 : 0, b.anim ? 1.5 : 0.7, dt);
      b.held = m.heat * T.titleStrain;
    }
  };
  return W;
}

// ---------------------------------------------------------------- the camera
// Looks so that `subject` lands at (sx, sy) of the screen (-1..1).
export function aim(pos, subject, sx, sy, vfov, aspect) {
  const dx = subject[0] - pos[0], dy = subject[1] - pos[1], dz = subject[2] - pos[2], L = Math.hypot(dx, dy, dz);
  const ty = Math.tan(vfov * Math.PI / 360), tx = ty * aspect;
  const yaw = Math.atan2(dx, dz), pitch = Math.asin(dy / L);
  const ox = sx * tx, oy = sy * ty;
  // the pitch and yaw that lay the camera ray (ox, oy, 1) along the line to the subject
  const n = Math.hypot(ox, oy, 1), a = Math.atan(oy), k = Math.hypot(1, oy) / n;
  const p = Math.asin(clamp(Math.sin(pitch) / k, -1, 1)) - a;
  const y = yaw + Math.atan2(ox, Math.cos(p) - oy * Math.sin(p));
  return [pos[0] + Math.sin(y) * Math.cos(p) * L, pos[1] + Math.sin(p) * L, pos[2] + Math.cos(y) * Math.cos(p) * L];
}
const widen = a => (a < 1.3 ? 1 + (1.3 - a) * 0.75 : 1); // what the rig adds on narrow screens

export function titleCam(g, t) {
  const W = g.works, aspect = W?.aspect || (typeof innerWidth === 'number' && innerHeight ? innerWidth / innerHeight : 16 / 9);
  const calm = W?.motion ?? 1, ph = t / T.titleDriftSec * Math.PI * 2, s = 0.25 + 0.75 * calm;
  const tall = aspect <= 1;
  const pos = [EYE[0] + Math.sin(ph) * T.titleSwayM * s * (tall ? 0.5 : 1), EYE[1] + Math.sin(ph * 2 + 0.6) * T.titleRiseM * s - (tall ? 20 : 0), EYE[2] - (0.5 - 0.5 * Math.cos(ph)) * T.titlePushM * s - (tall ? 30 : 0)];
  const vfov = tall ? clamp(42 / Math.max(aspect, 0.4), 60, 88) : 46;
  const fov = vfov / widen(aspect);
  const sx = tall ? 0 : (W?.dawn ? -0.4 : T.titleWideX * clamp((aspect - 1) / 0.6, 0.4, 1.1)), sy = tall ? T.titleTallY : 0.02;
  return { pos, at: aim(pos, tall ? [0, 96, -110] : SUBJECT, sx, sy, Math.min(95, fov * widen(aspect)), aspect), fov, ap: 0, roll: Math.sin(ph + 1) * T.titleRollRad * calm, focus: 200 };
}

// ---------------------------------------------------------------- drawing
function draw(S) {
  const g = S.g, W = g.works || (g.works = works(g));
  W.aspect = S.R.camera.aspect; W.motion = S.motion; W.busy = T.titleBusy[S.lv] ?? 4;
  // the city chooses its detail from where the camera stands
  const c0 = titleCam(g, 0); S.R.camera.position.set(...c0.pos); S.R.camera.lookAt(...c0.at); S.R.camera.updateMatrixWorld();
  S.on(() => { W.aspect = S.R.camera.aspect; });
  viaduct(S);
  if (W.dawn) { // leaving the last screen for the menu: night falls again behind a dip to black
    let f = -1;
    S.on(dt => {
      if (f < 0) { if (g.music !== 'dawn') f = 0; return; }
      const was = f; f += dt / T.titleTurnSec;
      if (was < 1 && f >= 1) { W.dawn = false; g.city.chaos = T.titleChaos; g.city.frozen = true; g.kit.def = { ...g.kit.def, lookOpts: NIGHT }; g.look = 'midnight'; g.lookT = 0; g.cam.n++; night(S, W); }
      g.fade = clamp(f < 1 ? f : 2 - f, 0, 1);
    });
    return;
  }
  night(S, W);
}

// An elevated line across the avenue, its train stopped where midnight caught it.
function viaduct(S) {
  const m = S.m, z = CROSS[0], y = 15, r = rng(8);
  S.palette({ girder: ['iron', 0x3a3836], coach: ['painted', 0x2e3a34] });
  m.use('girder');
  m.box(0, y - 1.2, z, 480, 1.2, 9, { bev: 0 });
  for (const s of [-1, 1]) {
    m.box(0, y, z + s * 4.4, 480, 1.6, 0.4, { bev: 0 });
    for (let x = -200; x <= 200; x += 16) {
      if (Math.abs(x) < 10) continue;
      m.box(x, 0, z + s * 3.6, 0.9, y - 1.2, 0.9, { bev: 0 });
      if (Math.abs(x) < 120) for (const d of [-1, 1]) m.beam([x, y - 5, z + s * 3.6], [x + d * 4, y - 1.2, z + s * 3.6], 0.4, 0.4, { bev: 0 });
    }
  }
  for (let i = 0; i < 5; i++) {
    const x = -38 + i * 16.6;
    m.use('coach').box(x, y + 0.6, z + 2, 15.6, 3.2, 3, { bev: 0 }).box(x, y + 3.8, z + 2, 15, 0.5, 2.4, { bev: 0 });
    for (let j = 0; j < 9; j++) { m.glow(0xffb860, r.range(0.35, 0.9)); m.face(x - 6.4 + j * 1.6, y + 2.6, z + 3.53, 1.0, 0.9); }
    S.halo(x, y + 2.6, z + 4, 7, 0xffa850, 0.12);
  }
  for (let x = -192; x <= 192; x += 32) S.halo(x, y - 2, z + 4.5, 4, 0xffa850, 0.3);
  // lamp standards and the stopped traffic of the avenue
  m.use('girder');
  for (let q = -104; q < 220; q += 14) for (const s of [-1, 1]) m.box(s * (AVE - 1.4), 0, q + s * 3, 0.3, 6, 0.3, { bev: 0, skip: 'tb' });
  for (const [x, q] of CARS) { m.m('coach', r.pick([0xffffff, 0x806060, 0x606060, 0xc0a060])); m.box(x, 0.3, q, 1.9, 0.9, 4.6, { bev: 0, skip: 'b' }).box(x, 1.2, q, 1.6, 0.6, 2.2, { bev: 0, skip: 'b' }); }
  S.haloOpts = { fog: 0.004 };
}

function night(S, W) {
  const r = rng(5);
  nightSky(S, { toward: [0, -1], top: [0.002, 0.004, 0.006], hor: [0.013, 0.022, 0.023], glow: [0.016, 0.013, 0.008], cloud: [0.012, 0.02, 0.023], back: [0.03, 0.045, 0.045], eye: 1.9, eyeColor: [0.035, 0.055, 0.055], swirl: 1.6, cover: 0.65 });
  mist(S, { at: [0, -40], r: 420, y: [14, 28], k: 0.45, scale: 0.004, color: [0.018, 0.028, 0.028], near: 30, graze: 0.08,
    pools: [[0, 40, 36, [0.1, 0.06, 0.02]], [0, -110, 60, [0.08, 0.065, 0.035]], [-70, -40, 45, [0.06, 0.04, 0.02]], [60, -40, 45, [0.06, 0.04, 0.02]]] });
  // haze standing behind the towers so that their outlines part from the dark
  veils(S, [
    [0, 0, -290, 640, 300, 0, [0.05, 0.08, 0.08], 1.1],
    [0, 0, -175, 300, 170, 0, [0.08, 0.065, 0.04], 0.9],
    [0, 0, -100, 240, 100, 0, [0.08, 0.055, 0.025], 0.8],
    [0, 0, -44, 200, 70, 0, [0.09, 0.06, 0.025], 0.7],
    [0, 0, 30, 160, 55, 0, [0.09, 0.06, 0.025], 0.6],
  ], { scale: 0.006, near: 20 });
  // lamps down the avenue and along the cross streets, and the lights of cars stopped at midnight
  const L = [];
  for (let z = -104; z < 220; z += 14) for (const s of [-1, 1]) L.push([s * (AVE - 2), 6, z + s * 3, 2.0, 0xffb060, 0.6]);
  for (const z of CROSS) for (let x = -220; x <= 220; x += 18) L.push([x, 6, z + 4, 3.5, 0xffa850, 0.5]);
  for (const [x, z, s] of CARS) L.push([x, 1, z + 2.6, 1.5, s > 0 ? 0xffe0b0 : 0xff3018, 0.8]);
  for (let i = 0; i < 50; i++) L.push([r.range(-220, 220), r.range(4, 16), r.range(-230, 100), r.range(6, 12), r.pick([0xffa850, 0xffc070, 0xff6040, 0x70d0c0]), 0.22]);
  S.glows(L, { fog: 0.004 });
  // light climbing into the cloud behind the great tower
  const beams = [[-30, -150, 0.28], [30, -150, -0.28], [0, -160, 0]].slice(0, S.lo ? 2 : 3).map(([x, z, a], i) => {
    const b = column(S, [x, 20, z], 3, 34, 380, [0.5, 0.72, 0.78], 0.045, { speed: 0.03, edge: 2.2, fall: 1.4, in: 0.25 }); return { b, a, i };
  });
  // light welling up around whichever tower is at work
  const wells = S.glows(W.list.map(m => [m.b.x, 20, m.b.z, 30, 0xffa050, 0]), { fog: 0.002, pull: 0.7 });
  const key = S.light(0, 60, -60, { color: 0xffa860, intensity: 1800, range: 110, haze: 0, priority: 2, cast: false });
  S.light(-80, 170, -10, { color: 0x80b0c0, intensity: 3000, range: 240, haze: 0, cast: false, priority: 2 });
  // grit lifting off the working towers and wheeling slowly about them
  const per = S.tier(0, 14, 30, 44), grit = S.many(m => m.use('girder').cbox(0, 0, 0, 1, 0.6, 0.8, { bev: 0 }), Math.max(1, per * W.list.length));
  const G = Array.from({ length: per * W.list.length }, (_, i) => ({ m: W.list[i % W.list.length], a: r() * 6.28, d: r.range(1.05, 1.6), y: r(), s: r.range(0.25, 0.9), w: r.range(0.1, 0.3) * (i % 2 ? 1 : -1) }));
  let focus = W.list[1];
  S.on((dt, t) => {
    for (const { b, a, i } of beams) { b.rotation.z = a + Math.sin(t * 0.06 + i * 2) * 0.16 * S.motion; b.rotation.x = -0.3 + Math.cos(t * 0.05 + i) * 0.08 * S.motion; }
    W.list.forEach((m, i) => { const b = m.b; wells.put(i, b.x, 24 + b.h * 0.1, b.z + b.d * 0.6, 24 + b.w * 0.6, 0xff9a48, 0.14 * m.heat); b.flood = m.flood * (1 + m.heat * 0.6); });
    wells.done();
    if (per) { G.forEach((q, i) => { const b = q.m.b, k = q.m.heat, a = q.a + t * q.w, u = (q.y + t * 0.04) % 1, s = q.s * k * Math.sin(u * Math.PI); grit.put(i, b.x + Math.sin(a) * b.w * 0.75 * q.d, 10 + u * (b.h + 10), b.z + Math.cos(a) * b.w * 0.75 * q.d, t + q.a, a, q.y * 9, s); }); grit.done(); }
    for (const q of W.cues.splice(0)) {
      focus = W.list.find(m => m.b === q.b) || focus;
    }
    const p = key.obj.position, b = focus.b;
    p.set(damp(p.x, b.x * 0.8, 1, dt), damp(p.y, b.h * 0.6, 1, dt), damp(p.z, b.z + 30, 1, dt)); key.k(0.4 + focus.heat * 0.8);
  });
}

function lamps() {
  const out = [];
  for (let z = -104; z < 220; z += 14) for (const s of [-1, 1]) out.push({ x: s * (AVE - 2), y: 6, z: z + s * 3, k: 1.6, pool: 14 });
  for (const z of CROSS) for (let x = -200; x <= 200; x += 18) out.push({ x, y: 6, z: z + 4, k: 1.2, pool: 14 });
  return out;
}

export default base => ({
  ...base, look: 'midnight', lookOpts: NIGHT, env: { reflect: false, bake: false, shadowRange: 150 },
  demo: { chaos: T.titleChaos, frozen: true, init: [g => { g.works = works(g); g.city.churn = 0; if (g.works.dawn) { g.look = 'dawn'; g.kit.def = { ...g.kit.def, lookOpts: DAWN }; } }] },
  build(k) {
    k.city({ seed: 1998, buildings: layout(), frozen: true, view: {
      streets: { roads: [{ from: [0, -108], to: [0, 260], width: AVE * 2 - 4, surface: 'rails' }, ...CROSS.map(z => ({ from: [-240, z], to: [240, z], width: 12 }))], props: false },
      traffic: false, lights: false, wet: 0.25, lamps: lamps(), reach: 2.4, gain: { window: 1.2, flood: 1.3, street: 1.5, streetReach: 2.2, fill: 0.7, glow: 0.8 },
      skyline: { center: [0, -60], inner: 120, hole: [0, 0, 0, 0], shape: (x, z, h) => (inView(x, z, 10) ? 0 : z > 60 ? Math.min(h, 40) : h), arc: [0.9, 5.38], height: 0.9, near: 70, fog: 1.5, fogK: 1.2, low: [0.03, 0.022, 0.01], landmarks: false, amb: 0.7,
        peaks: [[-480, -560, 200, 0.9], [420, -600, 220, 1.0], [-700, -150, 180, 0.8], [680, -220, 180, 0.9], [40, -850, 260, 1.1]] },
    } });
    k.bounds = [-200, 0, -250, 200, 200, 160];
    k.thing('works', { at: [0, -50, 0], tick: (th, dt, g) => { (g.works ||= works(g)).step(dt); } });
    k.shot('main', EYE, SUBJECT, { fn: titleCam, dur: 1e9, fov: 46 });
    scene(k, draw, { seed: 3 });
  },
});
