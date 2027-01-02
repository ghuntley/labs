// Off Avenue C: a cobbled alley that ends in a court before the face of Neptune.
import { rng, damp, smooth } from '../../core/util.js';
import { vehicleThing } from '../../sets/common.js';
import { PI, H, arc, circle, spline, lerp } from './geo.js';
import { N, S, E, W, glow, block, dressWith, tremor, flicker, text, age, seg } from './kit.js';
import { PROF, holed, windowAt, leaf, railing, pipe, valve, cable, pendant, crate, barrel, grate, panels } from './parts.js';
import { IRON, RUSTY, fireEscape, waterTower, stack } from './roofkit.js';
import { idolFinish, neptune, marquee, scallop, MOUTH, EYE } from './neptune.js';
import { chase } from './bulbs.js';
import { anchor, lifebuoy, rope, net } from './sea.js';
import { sheet, cell, show } from './art.js';
import { T } from './tuning.js';
import { live } from './shots.js';

// Plan: the face stands at z = 0 looking south over a court; the alley runs on south to the avenue.
const CW = 8, CD = 15;          // half width and depth of the court
const AW = 2.7, AL = 38;        // half width and end of the alley
const LAMP = 0xffc070, RED = 0xff5030;

export const def = {
  look: 'alley', amb: 'alley',
  lookOpts: { fog: 0.016, fogCol: [0.02, 0.021, 0.012], haze: 0.8, vol: 0.6, wet: 0.75, amb: [0.06, 0.065, 0.045], lampCast: 0.5, lampCol: [1, 0.85, 0.5], coolCast: 0.3, tame: 0.15, meter: 0.014, rim: [0.1, 0.11, 0.07], olive: 0.7, tint: [1, 1.02, 0.94], mid: [1.04, 1.08, 0.84], shadow: [0.95, 1.08, 0.95] },
  env: { ground: 0, center: [0, 0, 15], shadowRange: 30, wear: 0.8 },
};

export function build(k, o) {
  const r = rng(303), B = [];
  const wall = (x0, z0, x1, z1, h = 24) => block(k, (x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, h, z1 - z0, { cam: true, see: false, walk: false });
  wall(-30, CD, -AW, AL); wall(AW, CD, 30, AL); wall(-30, -20, -CW, CD); wall(CW, -20, 30, CD);
  wall(-CW, -20, -MOUTH.w, 0); wall(MOUTH.w, -20, CW, 0); wall(-MOUTH.w, -20, MOUTH.w, -5);
  for (const s of [-1, 1]) block(k, s * 3.9, 0, 0.7, 2.8, 5, 1.5, { cam: true, see: false });
  block(k, -6.6, 0, 9.5, 2.2, 1.2, 4.2); // cellar rail
  block(k, 6.9, 0, 6.5, 1.8, 3, 2.6, { cam: true }); // ticket kiosk
  block(k, -AW + 0.5, 0, 24.5, 1, 3, 4.2); block(k, -CW + 0.7, 0, 2, 1.3, 6, 1.3); for (const s of [-1, 1]) block(k, s * (AW + 0.5), 0, CD - 0.6, 1.3, 6, 1.3);
  // the avenue beyond
  for (let x = -40; x < 40; x += 16) B.push({ x: x + 8, z: AL + 30, w: 15.6, d: 16, h: r.range(18, 40), yaw: N, style: r.pick(['tenement', 'victorian', 'brownstone', 'hotel', 'office']), seed: r.int(1, 1e6), lit: 0.4, sign: r() < 0.5 ? r.pick(['BAR', 'ROOMS', 'DRUGS', 'HOTEL', 'CAFE']) : '' });
  for (let i = 0; i < 8; i++) { const a = PI + i / 7 * PI, d = r.range(60, 100); B.push({ x: Math.cos(a) * d, z: 10 + Math.sin(a) * d, w: 24, d: 24, h: r.range(50, 110), style: r.pick(['deco', 'gothic', 'office', 'tenement', 'spire']), seed: r.int(1, 1e6), solid: false, lit: 0.4 }); }
  k.city({ seed: 303, buildings: B, view: { streets: false, traffic: false, skew: 1.4, skyline: { height: 1.1 } } });
  k.box(0, 0, AL + 1.75, 120, 0.14, 3.5, 'paving', { cam: false }); k.box(0, 0, AL + 20.25, 120, 0.14, 3.5, 'paving', { cam: false });
  for (const [x, z, yaw] of [[-10, AL + 3, S], [12, AL + 3, S], [3, AL + 19, N]]) { k.street('lamp', x, z, yaw, { y: 0.14 }); k.light(x, 4.6, z + Math.cos(yaw) * 0.8, { color: 0xffb870, intensity: 60, range: 18 }); }

  k.thing('gate', { at: [0, 0, 0.4], yaw: S, lift: 1.5, size: 2, solid: [MOUTH.w * 2, 3.3, 0.3], solidWhen: 'off', cam: false });
  vehicleThing(k, 'rescue', 'police', 0, AL + 12, N, { show: false, ghost: true });
  k.area(-CW, -4, CW, AL + 3);
  k.bounds = [-CW, 0, -5, CW, 20, AL + 4];
  k.mark('start', 0.3, AL - 6, N); k.mark('bend', 0, CD + 2, N); k.mark('gateF', 0, 1.5, N); k.mark('inside', 0, -2.5, N); k.mark('front', 0, 9, N);
  k.mark('n1', -5.5, 12.5, 2.4); k.mark('n2', 5.5, 12.5, -2.4); k.mark('n3', -5.2, 4, 1.2); k.mark('n4', 4.8, 4, -1.2); k.mark('kerb', 0.5, 6, S);
  k.shot('main', [1.5, 1.5, 36.8], [-0.4, 3.0, 14], { to: [1.3, 1.6, 34], at2: [-0.2, 3.6, 12], dur: 7, fov: 52, ap: 0 });
  k.shot('face', [0.5, 11, 14.6], [0, 6.0, 1.5], { to: [0.3, 10.3, 14.2], at2: [0, 5.6, 1.5], dur: 6, fov: 70, ap: 0 });
  dressWith(k, D => draw(D, o), { atlas: 1, mats: ['cobble', 'brick', 'plasterWorn', 'brickPainted', 'concrete'], shared: ['neptune'] });
}

// A window lit from within, with curtains and the shadow of a room.
function litPane(D, i, c) {
  return D.paint('pane' + i, 128, 192, (x, w, h, r) => {
    const g = x.createRadialGradient(w * (0.3 + r() * 0.4), h * 0.35, 4, w / 2, h / 2, h * 0.7); g.addColorStop(0, c); g.addColorStop(1, '#2a1408'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(20,8,4,0.75)';
    if (i % 3 === 0) { x.fillRect(0, 0, w, h * (0.3 + r() * 0.3)); }
    else if (i % 3 === 1) { for (const s of [0, 1]) { x.beginPath(); x.moveTo(s * w, 0); x.lineTo(w / 2 + (s ? 10 : -10), 0); x.quadraticCurveTo(s ? w * 0.9 : w * 0.1, h * 0.5, s ? w * 0.75 : w * 0.25, h); x.lineTo(s * w, h); x.fill(); } }
    else { x.fillStyle = 'rgba(20,8,4,0.5)'; for (let y = 0; y < h * 0.7; y += h / 16) x.fillRect(0, y, w, h / 30); }
    x.fillStyle = 'rgba(10,5,2,0.8)'; x.fillRect(w * r() * 0.6, h * 0.75, w * 0.3, h * 0.3);
  });
}

// A wall of the back streets, in the current frame from x0 to x1.
function backWall(D, g, x0, x1, h, o = {}) {
  const r = g.r, m = o.m || 'brick*0.8', holes = [], wins = [], doors = o.doors || [];
  const bay = o.bay || 3.2, n = Math.max(1, Math.floor((x1 - x0) / bay)), st = (x1 - x0) / n;
  for (let f = 0; f * 3.4 + 4.5 < h - 2; f++) for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * st, y = (o.y0 ?? 4.2) + f * 3.4;
    if (o.clear?.(x, y)) continue;
    const lit = r() < (o.lit ?? 0.22), w = o.ww || 1.1, hh = o.wh || 1.8;
    holes.push([x, w, y, y + hh]); wins.push([x, y, w, hh, lit, r.int(0, 5)]);
  }
  for (const [x, w, hh] of doors) holes.push([x, w, 0, hh]);
  g.m(m); holed(g, x0, x1, 0, h, holes);
  g.m('slab#5a564c');
  let a = x0; for (const [x, w] of [...doors].sort((p, q) => p[0] - q[0])) { g.box(a, 0, 0, x - w / 2, 0.7, 0.06, { skip: 'bd' }); a = x + w / 2; } g.box(a, 0, 0, x1, 0.7, 0.06, { skip: 'bd' });
  g.shade((x0 + x1) / 2, 0, 0, x1 - x0, 0.1, 0.55, 0.8);
  g.run(x0, x1, h - 0.6, 0, PROF.eave(0.6, 0.45)); g.box(x0, h, -0.4, x1, h + 0.8, 0.02, { skip: 'd' });
  g.run(x0, x1, (o.y0 ?? 4.2) - 0.6, 0, PROF.band(0.25, 0.08));
  for (const [x, y, w, hh, lit, v] of wins) {
    const near = y < 12;
    g.with({ bev: 0 }, () => windowAt(g, x, y, w, hh, { wall: m, depth: 0.18, art: lit ? litPane(D, v, ['#ffb060', '#ffc880', '#ff7040', '#e8c070', '#ff9050', '#d8d090'][v]) : null, k: 0.9, stone: 'slab#6a665a', panes: near ? [2, 3] : [1, 2], frame: 'paint#2a2620', lintel: near }));
    if (near && !g.min && v < 2) g.decal('leak', x, y - 0.9, [w, 1.6]);
  }
  for (const [x, w, hh, kind] of doors) {
    g.m(m); g.box(x - w / 2 - 0.1, 0, -0.4, x - w / 2, hh, 0, { bev: 0 }); g.box(x + w / 2, 0, -0.4, x + w / 2 + 0.1, hh, 0, { bev: 0 }); g.box(x - w / 2, hh, -0.4, x + w / 2, hh + 0.1, 0, { bev: 0 });
    g.m('slab#6a665a'); g.box(x - w / 2 - 0.2, hh, 0, x + w / 2 + 0.2, hh + 0.3, 0.1); g.box(x - w / 2 - 0.1, 0, -0.4, x + w / 2 + 0.1, 0.12, 0.3);
    if (kind === 'shutter') { g.m('paint#3a3e38'); g.wall(x - w / 2, 0, x + w / 2, hh, -0.3); if (!g.min) for (let y = 0.1; y < hh; y += g.lo ? 0.4 : 0.16) g.quad([x - w / 2, y, -0.26], [x + w / 2, y, -0.26], [x + w / 2, y + 0.12, -0.3], [x - w / 2, y + 0.12, -0.3]); }
    else if (kind === 'dark') { g.m('paint#0a0a0a'); g.wall(x - w / 2, 0, x + w / 2, hh, -0.4); }
    else leaf(g, x - w / 2, 0.1, w, hh - 0.1, { z: -0.3, m: kind || 'paint#3a2a22' });
  }
  if (!g.min) for (let i = 0; i < (x1 - x0) / 5; i++) g.decal(r.pick(['grime', 'stain', 'crack', 'poster', 'soot']), r.range(x0 + 1, x1 - 1), r.range(1, 2.6), r.range(1, 2.2));
}
// A gooseneck lamp on a wall. Returns where its light sits.
function wallLamp(g, x, y, c = LAMP, k = 1) {
  g.use(IRON, () => { g.cb(x, y - 0.15, 0.03, 0.16, 0.3, 0.06); g.tube(spline([[x, y, 0.05], [x, y + 0.35, 0.3], [x, y + 0.45, 0.8], [x, y + 0.25, 1.05]], 5), 0.025, { seg: 6 }); });
  pendant(g, x, y + 0.3, 1.05, 0.05, { r: 0.28, c, k: 6 * k, m: 'paint#26302a', halo: 0.2 });
  return g.w(x, y - 0.2, 1.05);
}
function downpipe(g, x, h) { g.use(IRON, () => { pipe(g, [[x, h, 0.15], [x, 0.4, 0.15], [x, 0.15, 0.4]], 0.07, { every: 3 }); g.cb(x, h - 0.4, 0.18, 0.4, 0.4, 0.35); }); }
function ashcan(g, x, z, tip = 0) {
  g.at(x, 0, z, { rz: tip, ry: g.r() * 6 }, () => g.use('paint#6a6c66', () => {
    g.lathe([[0.24, 0], [0.28, 0.75], [0.29, 0.77]], 0, 0, 0, { seg: 16, flute: g.hi ? 14 : 0, fd: 0.03 });
    g.lathe([[0.31, 0.76], [0.3, 0.8], [0.15, 0.86], [0, 0.87]], 0, 0, 0, { seg: 16 }); g.ring(0, 0.88, 0, 0.06, 0.012, { seg: 8 });
  }));
  g.shade(x, 0, z, 0.5, 0.5, 0.6, 0.3);
}
function bollard(g, x, z) { g.use(IRON, () => g.lathe([[0.14, 0], [0.12, 0.1], [0.09, 0.2], [0.08, 0.75], [0.11, 0.8], [0.08, 0.86], [0.1, 0.95], [0, 1.05]], x, 0, z, { seg: 10 })); g.shade(x, 0, z, 0.25, 0.25, 0.6, 0.2); }

async function draw(D, o) {
  const { g, r } = D;
  idolFinish(D); D.casters = ['idol', 'render', 'brick'];
  D.def('sett', 'cobble', { pool: 1, color: 0x4a463e });
  D.def('paint', 'painted', { seam: false, grime: 1.4, wear: 1.3 }, 0x3a3a38);
  D.def('render', 'plasterWorn', { grime: 1.5 }, 0x7a7050);
  D.def('slab', 'concrete', { seam: false, grime: 1.4 }, 0x6a665a);
  D.P.sub({ iron: 'paint#26282a', brass: 'paint#8a7040', bronze: 'paint', cloth: 'paint', matte: 'paint', enamel: 'paint', lime: 'slab', ashlar: 'slab', tar: 'slab#2c2c2a', brickDark: 'brick#3a2a26', ...(D.lo ? { timber: 'paint', glass: 'window' } : {}) });
  const P = D.min ? null : await sheet(D, 'posters', { rough: 0.7 });

  // ---- ground
  g.m('sett'); g.floor(-CW, -5, CW, CD, 0.012); g.floor(-AW, CD, AW, AL, 0.012);
  g.m('slab#4a4840'); g.floor(-0.3, CD, 0.3, AL, 0.018);
  g.m(IRON); grate(g, -0.3, 22, 0.3, 23, 0.03); grate(g, 2, 10, 3, 10.6, 0.03);
  D.litter(['puddle', 'puddle', 'oil', 'stain'], 12, -6, 2, 6, 14, 0.015, 1, 2.5); D.litter(['papers'], 5, -6, 2, 6, 14, 0.015, 0.5, 0.8);
  D.litter(['puddle', 'puddle', 'oil', 'manhole'], 10, -2, CD + 1, 2, AL - 1, 0.02, 0.8, 2.2);

  // ---- the face and what stands behind it
  const { eyeMat } = neptune(D, g);
  const sign = marquee(D, g);
  g.at(0, 0, -1.2, () => {
    g.m('render#4a5040');
    const outline = [[-CW, 0], [-MOUTH.w, 0], [-MOUTH.w, 3.6], [MOUTH.w, 3.6], [MOUTH.w, 0], [CW, 0], [CW, 9], [6.5, 9], [6.5, 11], ...arc(0, 8, 7.2, 0.43, PI - 0.43, 20), [-6.5, 11], [-6.5, 9], [-CW, 9]];
    g.ext(outline, -8, 0, { caps: 'f' });
    // rays fanning out behind the head
    g.m('idol#5a5a40');
    for (let i = 0; i <= 14; i++) { const a = lerp(0.25, PI - 0.25, i / 14); g.at(Math.cos(a) * 5.6, 6 + Math.sin(a) * 5.6, 0, { rz: a - H }, () => g.ext([[-0.12, -1], [0.12, -1], [0.3, 2.2], [0, 2.6], [-0.3, 2.2]], 0, 0.15, { caps: 'f' })); }
    g.m('slab#6a6650'); g.tube(arc(0, 8, 7.2, 0.43, PI - 0.43, 24).map(([a, b]) => [a, b, 0]), 0.22, { seg: 6 });
    for (const s of [-1, 1]) { g.cb(s * 7.25, 9, 0, 1.7, 0.3, 0.6); g.cb(s * 7.4, 0, 0.3, 1.1, 9, 0.8); g.m('idol'); g.at(s * 7.25, 9.3, 0, () => scallop(g, 0.9)); g.m('slab#6a6650'); }
  });
  // poster cases on the piers
  for (const s of [-1, 1]) g.at(s * 7.4, 0, -0.5, () => {
    g.m('paint#6a5a30'); g.frame(-0.5, 1.2, 0.5, 2.7, 0, 0.1, 0.06);
    if (P) show(g, P, 0, 1.95, 0.03, 0.9, 1.4, cell(s > 0 ? 1 : 0, 3, 2)); else { g.m('paint#30404a'); g.rect(0, 1.95, 0.03, 0.9, 1.4); }
  });

  // ---- inside the mouth
  g.m('render#3a4a44');
  g.at(-MOUTH.w, 0, -2.5, E, () => { g.wall(-2.5, 0, 2.5, 3.6); g.m('paint#22302c'); panels(g, -2.5, 2.5, 0, 1.2); });
  g.m('render#3a4a44'); g.at(MOUTH.w, 0, -2.5, W, () => { g.wall(-2.5, 0, 2.5, 3.6); g.m('paint#22302c'); panels(g, -2.5, 2.5, 0, 1.2); });
  g.m('render#2a3430'); g.wall(-MOUTH.w, 0, MOUTH.w, 3.6, -5); g.ceil(-MOUTH.w, -5, MOUTH.w, 0, 3.6);
  g.at(0, 0, -4.95, () => {
    for (const s of [-1, 1]) { g.m('paint#4a1c16'); g.box(s * 1.1 - 1.05, 0, 0, s * 1.1 + 1.05, 2.7, 0.08); g.m(glow(0x60c0a0, 0.25)); g.at(s * 1.1, 1.6, 0.09, () => g.poly(circle(0.35, 20), 0)); g.m('paint#8a7040'); g.at(s * 1.1, 1.6, 0.1, { rx: H }, () => g.ring(0, 0, 0, 0.37, 0.04)); g.rod([s * 0.2, 0.9, 0.15], [s * 0.2, 1.5, 0.15], 0.02); }
    const it = D.label('ADMISSION  10¢', 2.4, 0.4, { fg: '#f0d890', bg: '#1e3a3a', font: 'deco', border: '#b89858' }); g.art(it, 0, 3.1, 0.05, 2.4, 0.4, { lit: 0.6 });
  });
  pendant(g, 0, 3.6, -2.2, 0.3, { r: 0.3, c: 0xe8f0d0, k: 6 });
  const within = D.light([0, 2.9, -2.0], { color: 0xd8e8c0, intensity: 16, range: 12, cast: false, priority: 2 });
  const spill = D.light([0, 2.8, -3.5], { target: [0, 0, 6], color: 0xd0e0b8, intensity: 60, range: 18, angle: 0.55, penumbra: 0.5, shadow: true, cast: false, priority: 2, vol: 0.8 });
  gate(D);

  // ---- walls of the court
  g.at(-CW, 0, CD / 2, E, () => { // local x = CD/2 - z
    backWall(D, g, -CD / 2, CD / 2, 20, { m: 'render', doors: [[-4.5, 1.3, 2.4, 'paint#2c3a30']], lit: 0.25 });
    downpipe(g, 3.2, 19.5); downpipe(g, -6.8, 19.5);
    g.m(RUSTY); pipe(g, [[-7, 3.1, 0.2], [7, 3.1, 0.2]], 0.09); pipe(g, [[1.5, 3.1, 0.2], [1.5, 1.2, 0.2]], 0.05); valve(g, 1.5, 1.6, 0.25, 0.15);
    g.at(0.5, 17.8, 0, () => fireEscape(g, 4, 4.5, 3.4));
    // a great rusted duct
    g.m('paint#5a4a3a'); g.tube(spline([[5.5, 0, 0.7], [5.5, 6, 0.7], [5.3, 8, 0.8], [4, 9.5, 0.8], [1, 10, 0.8], [-3, 10.2, 0.8], [-6, 11.5, 0.8], [-7, 14, 0.8], [-7, 22, 0.8]], 6), 0.55, { seg: 14 });
    g.m(IRON); for (const y of [1, 3, 5]) g.cyl(5.5, y, 0.7, 0.6, 0.12, { seg: 14 });
    const p = wallLamp(g, -4.5, 3.3); D.light(p, { color: LAMP, intensity: 22, range: 13 });
  });
  g.at(CW, 0, CD / 2, W, () => { // local x = z - CD/2
    backWall(D, g, -CD / 2, CD / 2, 17, { m: 'brick*0.75', doors: [[3.5, 2.6, 3, 'shutter']], lit: 0.2, y0: 5 });
    downpipe(g, 6.5, 16.5); downpipe(g, -4, 16.5);
    // faded advertisement
    const ad = D.paint('ghost', 768, 384, (x, w, h, q) => { x.fillStyle = '#b8a880'; x.fillRect(0, 0, w, h); x.fillStyle = '#6a2a20'; x.fillRect(w * 0.03, h * 0.06, w * 0.94, h * 0.88); text(x, 'SEE THE', w / 2, h * 0.25, w * 0.5, h * 0.14, { font: 'serif', fg: '#d8c8a0' }); text(x, 'LIVING MERMAID', w / 2, h * 0.5, w * 0.85, h * 0.24, { font: 'serif', fg: '#e8d8b0' }); text(x, 'EVERY EVENING AT EIGHT', w / 2, h * 0.76, w * 0.7, h * 0.1, { font: 'sans', fg: '#d8c8a0' }); age(x, w, h, 1); });
    g.art(ad, 3.6, 3.9, 0.02, 3.2, 1.6, { tone: 0.7 });
    const p = wallLamp(g, 5.6, 3.6); D.light(p, { color: LAMP, intensity: 18, range: 12 });
    g.m(IRON); cable(g, [-7, 6, 0.1], [7, 6.5, 0.1], 0.8, 0.02); cable(g, [-7, 6.3, 0.15], [7, 6.2, 0.15], 1.1, 0.015);
  });
  // south side of the court, either side of the alley mouth
  for (const s of [-1, 1]) g.at(s * (AW + CW) / 2, 0, CD, N, () => {
    const hw = (CW - AW) / 2;
    backWall(D, g, -hw, hw, 22, { m: s > 0 ? 'brick*0.7' : 'render#6a6448', bay: 2.6, doors: s < 0 ? [[0, 1.2, 2.3]] : [], lit: 0.3 });
    downpipe(g, s * (hw - 0.4), 21);
    // buttress at the corner, numbered
    const cx = s * (hw - 0.5);
    g.m('render#6e6648'); g.extX([[0, 0], [1.3, 0], [1.3, 2.2], [0.9, 2.8], [0.7, 7], [0, 9]], cx - 0.6, cx + 0.6);
    g.m('slab#5a564c'); g.box(cx - 0.68, 0, 0, cx + 0.68, 0.4, 1.4); g.box(cx - 0.66, 2.1, 0, cx + 0.66, 2.25, 1.38);
  });
  // cellar steps behind a railing
  g.at(-6.6, 0, 9.5, () => {
    g.m('paint#080808'); g.floor(-1, -2, 1, 2, 0.02);
    g.m('slab#5a564c'); g.cb(1.05, 0, 0, 0.2, 0.25, 4.3); for (const s of [-1, 1]) g.cb(0, 0, s * 2.05, 2.3, 0.25, 0.2);
    g.m(IRON); railing(g, [[-1.3, 0.2, -2.05], [1.05, 0.2, -2.05], [1.05, 0.2, 2.05], [-1.3, 0.2, 2.05]], { h: 0.9, gap: 0.16, spear: true });
  });
  kiosk(D, g);
  // odds about the court
  ashcan(g, -7.4, 13.2); ashcan(g, -7.3, 13.9); ashcan(g, 7.4, 13.6);
  crate(g, 7.3, 0, 3.6, 0.9, 0.8, 0.8, 0.2); crate(g, 7.3, 0.8, 3.6, 0.6, 0.5, 0.6, 0.6); barrel(g, 7.4, 0, 9, 0.32, 0.95, RUSTY); barrel(g, 7.3, 0, 9.7);
  rope(g, 6.6, 0, 3.4, 0.3);
  g.at(-CW + 0.02, 0, 5.2, E, () => { anchor(g, 0, 1.9, 0.1, 1.6); });
  g.at(CW - 0.02, 0, 3.5, W, () => { net(g, [-1.2, 3.6, 0.1], [1.2, 3.5, 0.1], 1.3); lifebuoy(g, 0, 2.6, 0.12, 0.35); });
  for (const x of [-1.9, 1.9]) bollard(g, x * 1.25, CD + 0.6);
  D.clutter('alley', [-7.8, 2, 7.8, 14.5], { count: 14, edges: 0.9, items: ['newspaper', 'scraps', 'bottleDown', 'tin', 'butts', 'paperball'] });

  alley(D, g, P);

  // ---- light on the face
  const key = D.light([-3, 1.0, 9], { target: [0, 7, 1], color: 0xffc890, intensity: 200, range: 24, angle: 0.6, penumbra: 0.7, priority: 2, vol: 0.3, haze: 0.3 });
  const fill = D.light([5, 11, 9], { target: [0, 6.5, 1], color: 0xd0d0b0, intensity: 90, range: 22, angle: 0.6, penumbra: 0.8, haze: 0.2 });
  const signL = D.light([0, 12.5, 3.5], { color: 0xffb050, intensity: 70, range: 20, cast: false });
  const eyeL = D.light([0, EYE[1], 3.5], { color: 0x50ff60, intensity: 14, range: 9, cast: false, haze: 0.5 });
  D.light([0, 9, 10], { color: 0xd8c890, intensity: 60, range: 22, haze: 0, priority: 1 });
  // headlamps of the car that comes for John
  const lamps = D.light([0, 0.9, 2.6], { parent: D.inner('rescue'), target: [0, 0.3, 20], color: 0xffe8c0, intensity: 0, range: 40, angle: 0.4, penumbra: 0.5, cast: false, priority: 3, dynamic: true, vol: 1 });
  D.part(G => { for (const s of [-0.65, 0.65]) G.halo(s, 0.85, 2.6, 1.1, 0xffe8c0, 0.35, 0.2); }, D.inner('rescue'));
  D.watch(() => D.th('rescue').show, v => lamps.set({ intensity: v ? 400 : 0 }));
  // footlights in the cobbles
  for (const x of [-3, 3]) { g.m(IRON); g.cb(x, 0, 2.4, 0.5, 0.2, 0.35); g.m(glow(0xffd090, 4)); g.cb(x, 0.2, 2.4, 0.4, 0.02, 0.25); }

  const th = D.th('gate'); let wake = th.v, puff = 0;
  D.tick((dt, t) => {
    const v = th.v, strain = v > 0.01 && v < 0.99 ? 1 : 0;
    wake = dt ? damp(wake, v, 3, dt) : v;
    const f = flicker(t, 4, 0.25);
    sign.set((i, p) => (0.75 + 0.5 * wake) * (strain ? flicker(t * 1.5, i % 7, 0.8) : chase(t * 0.35, p[3] * 2, 0.25)) * f);
    const e = (0.8 + 0.2 * Math.sin(t * 1.3)) * (1 + wake * 0.8 + strain * 0.8);
    eyeMat.color.setScalar(e); eyeL.k(e);
    signL.k(f * (0.8 + 0.4 * wake));
    within.k(0.7 + 0.6 * wake); spill.k(0.6 + 0.8 * wake);
    puff -= dt;
    if (strain && puff <= 0 && dt) { puff = T.sparkEverySec; D.burst(r() < 0.5 ? 'sparks' : 'dust', [(r() < 0.5 ? -1 : 1) * 2.3, 0.3 + v * 3, 0.5], { scale: 0.5 }); }
  });
  D.faces({ k: 0.6, color: 0xffe0b0, rimColor: 0xc8d8a0, rim: 0.9 });
}

// The iron gate in the mouth: a lattice that folds upward as it is lifted.
function gate(D) {
  const th = D.th('gate'), w = MOUTH.w * 2, h = 3.3, rows = 6, rh = h / rows;
  const grp = D.inner('gate');
  const slats = D.many(rows, g => {
    g.m('paint#3a3c38');
    g.cc(0, 0, 0, w, 0.05, 0.06, { bev: 0 });
    const n = g.lo ? 8 : 14, cw = w / n;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + i * cw;
      g.beam([x, 0, 0], [x + cw, rh, 0], 0.025, 0.025, { bev: 0, up: [0, 0, 1] }); g.beam([x + cw, 0, 0.01], [x, rh, 0.01], 0.025, 0.025, { bev: 0, up: [0, 0, 1] });
      if (i % 2 === 0) g.cc(x, rh / 2, 0, 0.04, rh, 0.04, { bev: 0 });
    }
  }, grp);
  const foot = D.part(g => {
    g.m('paint#3a3c38'); g.cb(0, 0, 0, w, 0.12, 0.1);
    // the ticket window and its notice
    g.m('paint#5a5a50'); g.frame(-0.6, 1.2, 0.6, 2.6, 0.02, 0.2, 0.08); g.cb(0, 1.15, 0.15, 1.4, 0.06, 0.4);
    g.m('paint#1a2224'); g.wall(-0.55, 1.25, 0.55, 2.55, 0.06);
    const it = D.paint('closed', 256, 160, (x, W, Hh) => { x.fillStyle = '#d8ccb0'; x.fillRect(0, 0, W, Hh); x.strokeStyle = '#8a1a14'; x.lineWidth = W * 0.02; x.strokeRect(W * 0.05, W * 0.05, W * 0.9, Hh - W * 0.1); text(x, 'CLOSED', W / 2, Hh * 0.45, W * 0.8, Hh * 0.45, { font: 'serif', fg: '#8a1a14' }); text(x, 'until further notice', W / 2, Hh * 0.78, W * 0.6, Hh * 0.14, { font: 'serif', fg: '#3a2a20', weight: 'italic' }); age(x, W, Hh, 0.8); });
    g.at(0, 1.9, 0.08, { rz: 0.06 }, () => g.art(it, 0, 0, 0, 0.6, 0.375, { lit: 0.15 }));
    g.m('paint#8a7040'); g.cb(1.4, 1.0, 0.08, 0.12, 0.15, 0.06); g.at(1.4, 1.15, 0.08, { rx: H }, () => g.ring(0, 0, 0, 0.05, 0.012, { a0: 0, a1: PI, seg: 8 }));
  }, grp);
  let last = -1;
  D.tick((dt, t) => {
    const v = th.v, rattle = D.v('rattle'), moving = v > 0.005 && v < 0.995;
    if (v === last && !moving && !rattle) return; last = v;
    const lift = smooth(v) * (h - 0.5), gap = (h - lift) / rows, sh = (moving ? 0.5 : 0) + rattle;
    for (let i = 0; i < rows; i++) slats.set(i, tremor(t, i, sh * live.shake), lift + i * gap, tremor(t, i + 9, sh * live.shake), 0, 0, 0, [1, gap / rh, 1]);
    slats.done();
    foot.position.set(0, lift, tremor(t, 3, sh * live.shake)); foot.visible = v < 0.6;
  });
  D.g.m(IRON); for (const s of [-1, 1]) D.g.cb(s * (MOUTH.w - 0.05), 0, 0.4, 0.12, 3.6, 0.16);
}

function kiosk(D, g) {
  g.at(6.9, 0, 6.5, W, () => {
    g.m('paint#5a2420'); g.cb(0, 0, 0, 2.4, 1.05, 1.6); g.at(0, 0, 0.8, () => panels(g, -1.2, 1.2, 0.1, 1.0, { w: 0.8 }));
    g.m('paint#8a7040'); g.cb(0, 1.05, 0.05, 2.55, 0.07, 1.8);
    g.m('paint#5a2420'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cb(sx * 1.15, 1.1, sz * 0.75, 0.1, 1.4, 0.1); g.cb(0, 1.1, -0.77, 2.4, 1.4, 0.06);
    g.m(glow(0xffb060, 0.35)); g.wall(-1.1, 1.1, 1.1, 2.5, -0.73, { k: [0.4, 0.4, 1.2, 1.2] });
    for (const s of [-1, 1]) g.at(s * 1.18, 0, 0, s * H, () => { g.m('paint#5a2420'); g.wall(-0.8, 1.1, 0.8, 2.5); const it = D.pic('neptune', 1.25, 384); g.art(it, 0, 1.8, 0.01, 1.4, 1.12, { lit: 0.15 }); });
    g.m('paint#8a7040'); if (!g.min) for (let x = -1.05; x <= 1.05; x += 0.15) g.rod([x, 1.1, 0.75], [x, 2.5, 0.75], 0.008);
    g.m('paint#5a2420'); g.cb(0, 2.5, 0, 2.6, 0.5, 1.8);
    g.art(D.label('TICKETS', 2.2, 0.38, { fg: '#f0d890', bg: '#3a1410', font: 'deco', border: '#c8a050' }), 0, 2.75, 0.91, 2.2, 0.38, { lit: 0.7 });
    g.m('idol#4c5a50'); g.lathe([[1.5, 0], [1.3, 0.3], [0.8, 0.7], [0.2, 0.95], [0, 1.3]], 0, 3, 0, { seg: 16, sz: 0.7, flute: g.hi ? 12 : 0, fd: 0.05 });
    g.m(glow(LAMP, 4)); for (let i = 0; i < 12; i++) g.ball(-1.2 + i * 2.4 / 11, 2.48, 0.92, 0.035, { seg: 6 });
    g.shade(0, 0, 0, 2.4, 1.6, 0.6, 0.5);
  });
  D.light([5.4, 2.4, 6.5], { color: LAMP, intensity: 10, range: 8 });
}

function alley(D, g, P) {
  const mid = (CD + AL) / 2, hl = (AL - CD) / 2;
  // west wall: local x = mid - z
  g.at(-AW, 0, mid, E, () => {
    const u = z => mid - z;
    backWall(D, g, -hl, hl, 22, { m: 'brick*0.8', doors: [[u(31), 1.2, 2.3, 'paint#2a3028'], [u(19.5), 1.2, 2.3]], lit: 0.18, y0: 4.6 });
    downpipe(g, u(27), 21); downpipe(g, u(17), 21);
    // a steep iron stair to a landing
    g.m(IRON);
    const z0 = u(26.5), z1 = u(22.5);
    for (const zz of [0.15, 1.0]) g.beam([z0, 0, zz], [z1, 3.6, zz], 0.05, 0.25, { bev: 0 });
    for (let i = 1; i < 16; i++) { const t = i / 16; g.cc(lerp(z0, z1, t), t * 3.6, 0.57, 0.24, 0.03, 0.85, { bev: 0 }); }
    railing(g, [[z0, 0, 1.0], [z1, 3.6, 1.0]], { gap: 0.5, mid: true });
    grate(g, z1, 0, z1 + 2, 1.2, 3.6); railing(g, [[z1, 3.6, 1.2], [z1 + 2, 3.6, 1.2], [z1 + 2, 3.6, 0]], { gap: 0.3 });
    g.beam([z1 + 1.9, 2.6, 0], [z1 + 1.9, 3.55, 1.1], 0.05, 0.05);
    leaf(g, z1 + 0.5, 3.6, 1.0, 2.1, { z: 0.05, m: 'paint#3a2a22' });
    const p = wallLamp(g, z1 + 2.4, 5.2); D.light(p, { color: LAMP, intensity: 40, range: 16, priority: 1 });
    g.m(RUSTY); pipe(g, [[-hl, 2.9, 0.12], [z0 - 0.5, 2.9, 0.12], [z0 - 0.5, 0, 0.12]], 0.06);
    g.at(u(28.5), 18, 0, () => fireEscape(g, 4, 4.5, 3.4));
    const q = wallLamp(g, u(31), 3.2); D.light(q, { color: LAMP, intensity: 18, range: 12, lv: 1 });
  });
  // east wall: local x = z - mid
  g.at(AW, 0, mid, W, () => {
    const u = z => z - mid;
    backWall(D, g, -hl, hl, 19, { m: 'render#6e6648', doors: [[u(29), 2.4, 2.8, 'shutter']], lit: 0.2, y0: 7.5, clear: x => Math.abs(x - u(21)) < 2 });
    // a bay window glowing red over the way
    g.at(u(21), 3.4, 0, () => {
      const plan = [[-1.6, 0], [-1.0, 1.0], [1.0, 1.0], [1.6, 0]];
      g.m('paint#2a2420'); g.extY(plan, 0, 0.6); g.extY(plan, 2.6, 3.0);
      g.loft([plan.map(([a, b]) => [a * 0.7, -0.8, 0]), plan.map(([a, b]) => [a, 0, b])], { flat: true, out: [0, -1, 1] });
      g.loft([plan.map(([a, b]) => [a * 1.05, 3.0, b * 1.1]), plan.map(([a, b]) => [a * 0.9, 3.8, 0])], { flat: true, out: [0, 1, 1] });
      const it = litPane(D, 7, '#ff6030');
      for (let i = 0; i < 3; i++) {
        const [a, b] = [plan[i], plan[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        g.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), () => {
          g.art(it, 0, 1.6, -0.02, L, 2, { lit: 1.3 });
          g.m('paint#1a1614'); g.frame(-L / 2, 0.6, L / 2, 2.6, -0.03, 0.04, 0.07);
          for (let k = 1; k < 4; k++) g.cb(-L / 2 + k * L / 4, 0.6, 0, 0.03, 2, 0.04, { bev: 0 }); for (let k = 1; k < 5; k++) g.cb(0, 0.6 + k * 0.4, 0, L, 0.03, 0.04, { bev: 0 });
        });
      }
      g.halo(0, 1.6, 1.3, 3, RED, 0.12);
    });
    D.light(g.w(u(21), 4.6, 1.8), { color: RED, intensity: 22, range: 12, cast: false });
    downpipe(g, u(25), 18.5); downpipe(g, u(35), 18.5);
    // a long handrail and a number chalked by the corner
    g.m(IRON); pipe(g, [[u(31), 1.1, 0.12], [hl - 0.5, 1.1, 0.12]], 0.03, { flange: false });
    const no = D.paint('no6', 256, 128, (x, w, h) => text(x, 'No. 6', w / 2, h / 2, w * 0.9, h * 0.8, { font: 'hand', fg: '#d8d4c8', weight: 'normal' }));
    g.art(no, u(16.5), 2.3, 0.02, 1.2, 0.6);
    if (P) for (let i = 0; i < 4; i++) g.at(u(33) + i * 0.75, 1.7 + (i % 2) * 0.05, 0.015, { rz: (i - 1.5) * 0.03 }, () => show(g, P + '*0.45', 0, 0, 0, 0.66, 1.0, cell([1, 2, 1, 4][i], 3, 2)));
    const p = wallLamp(g, u(27), 3.8); D.light(p, { color: LAMP, intensity: 20, range: 13 });
    g.at(u(28), 17.5, 0, () => fireEscape(g, 3, 4.5, 3.4));
  });
  // an arch bridging the alley
  g.at(0, 0, 32.5, () => {
    g.m('brick*0.7');
    g.ext([[-AW, 5.5], [-AW, 11], [AW, 11], [AW, 5.5], ...arc(0, 5.5, AW, 0, PI, 14, 1.6).slice(1, -1)], -1, 1);
    g.m('slab#5a564c'); g.cb(0, 11, 0, AW * 2, 0.3, 2.3);
    for (const s of [1, -1]) g.at(0, 0, s, s > 0 ? 0 : PI, () => { for (const x of [-1.3, 0, 1.3]) windowAt(g, x, 8, 0.9, 1.8, { flush: true, lit: x ? 0 : 0xffa050, k: 0.8, stone: 'slab#5a564c' }); g.m('slab#5a564c'); g.tube(arc(0, 5.5, AW, 0, PI, 14, 1.6).map(([a, b]) => [a, b, 0]), 0.15, { seg: 6 }); });
    const p = pendant(g, 0, 7.1, 0, 1.2, { r: 0.3, c: LAMP, k: 6 }); D.light(p, { color: LAMP, intensity: 25, range: 14 });
  });
  g.m(IRON); for (const z of [18, 29, 34]) { cable(g, [-AW, 8 + (z % 3), z], [AW, 8.5, z + 1.5], 0.7, 0.015); cable(g, [-AW, 10, z + 1], [AW, 9.5, z - 1], 0.9, 0.012); }
  ashcan(g, -AW + 0.4, 28.2); ashcan(g, -AW + 0.45, 28.9); ashcan(g, AW - 0.4, 18); crate(g, AW - 0.45, 0, 26, 0.7, 0.7, 0.7, 0.1); barrel(g, -AW + 0.4, 0, 34.5);
  D.clutter('alley', [-AW, CD, AW, AL], { count: 16, edges: 0.95, items: ['newspaper', 'scraps', 'bottleDown', 'tin', 'trashbag', 'cardboard', 'butts'] });
  if (D.hi) D.emit('drips', [AW - 0.3, 6, 30], { size: 1 });

  // fronts on the avenue and the street sign
  for (const s of [-1, 1]) g.at(s * (AW + 13), 0, AL, S, () => backWall(D, g, -13, 13, s > 0 ? 19 : 22, { m: s > 0 ? 'render#6e6648' : 'brick*0.8', doors: [[-6, 3, 3, 'shutter'], [4, 1.4, 2.5]], lit: 0.3 }));
  for (const s of [-1, 1]) { g.m('slab#2c2c2a'); g.floor(s > 0 ? AW : -30, CD, s > 0 ? 30 : -AW, AL, s > 0 ? 19 : 22); g.floor(s > 0 ? CW : -30, -20, s > 0 ? 30 : -CW, CD, s > 0 ? 17 : 20); g.m('brick*0.6'); g.box(s * 30 - 0.2, 0, -20, s * 30 + 0.2, 22, AL, { skip: 'd' }); }
  waterTower(g, -14, 26, 1, 0.4, 22); stack(g, 12, 22, 2.4, 3, 1, 0, { y: 19 }); stack(g, -6, 18, 2, 2.6, 0.9, E, { y: 22, cowl: true });
  g.at(-AW - 0.6, 0.14, AL + 3, () => {
    g.m(IRON); g.cyl(0, 0, 0, 0.04, 3.2, { seg: 8 });
    const it = D.label('AVENUE C', 1.1, 0.26, { fg: '#f0f0e0', bg: '#1d4a2a', font: 'sans', border: '#e0e0d0' });
    g.art(it, 0, 3.0, 0.05, 1.1, 0.26, { both: true, lit: 0.2 });
  });
  // a hanging board pointing the way in
  g.at(AW + 0.3, 4.2, AL, () => {
    g.m(IRON); g.rod([0, 0.6, 0], [0, 0.6, 1.8], 0.03); g.rod([0, 1.2, 0], [0, 0.6, 1.5], 0.02);
    g.at(0, 0, 1.0, H, () => { g.m('paint#1e3a3a'); g.cc(0, 0, 0, 1.5, 0.9, 0.06); g.art(D.label("NEPTUNE'S\nKINGDOM", 1.4, 0.8, { fg: '#f0d890', bg: '#1e3a3a', font: 'deco', border: '#b89858' }), 0, 0, 0.035, 1.4, 0.8, { lit: 0.5 }); g.at(0, 0, -0.035, PI, () => g.art(D.label("NEPTUNE'S\nKINGDOM", 1.4, 0.8, { fg: '#f0d890', bg: '#1e3a3a', font: 'deco', border: '#b89858' }), 0, 0, 0, 1.4, 0.8, { lit: 0.5 })); });
  });
}
