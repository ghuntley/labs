// Every place in the story: what stands where, and where each character stands.
import { Layout } from './world.js';
import { lookFor } from './looks.js';
import { Gut } from './gut.js';
import { qfromTo, qmul, qaxis, qrot } from './math.js';
import { fbm, smooth, lerp, clamp, course, FLIGHT_M, rng, hashStr } from './util.js';

const PI = Math.PI, N = PI, S = 0, E = PI / 2, W = -PI / 2;
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

// A window on a wall.
function win(L, x, z, ry, o = {}) {
  const y = o.y ?? 0.35, s = o.s || 1;
  L.put('window', x, z, { y, ry, s });
  if (o.drapes !== false) L.put('drapes', x, z, { y: y - 0.1, ry, s, tint: o.drapes });
  const fx = Math.sin(ry), fz = Math.cos(ry);
  if (o.shaft) L.shaft(x, y + 1.6 * s, z, x + fx * 3.4, 0, z + fz * 3.4, 0.9 * s, o.shaft, o.a ?? 0.07);
  if (o.light) L.light(x + fx * 0.8, 1.8, z + fz * 0.8, o.light, o.i ?? 6, 9);
}
const lamp = (L, x, z, h = 2.9, i = 10, c = 0xffc080) => { L.put('pendant', x, z, { y: h - 1 }); L.light(x, h - 1.1, z, c, i, 11); };
const stand = (L, x, z, ry = 0, i = 6) => { L.put('floorlamp', x, z, ry); L.light(x + Math.sin(ry) * 0.7, 1.55, z + Math.cos(ry) * 0.7, 0xffb870, i, 8); };
const bar = (L, x, y, z, c = 0xc8dcff, i = 10, range = 12, o = {}) => { L.put('lightbar', x, z, { y, ry: o.ry || 0 }); return L.light(x, y - 0.4, z, c, i, range, o); };
// A holographic window hanging in the air, turned toward (fx, fz).
const screenAt = (L, name, x, y, z, fx, fz, o = {}) => { const s = { name, x, y, z, ry: yawTo(x, z, fx, fz), w: o.w || 1.3, h: o.h || 0.8, kind: o.kind || 0, color: o.color }; L.extra('screen', s); (L.screens ||= {})[name] = s; return s; };

// ------------------------------------------------------------------ Theseus
// The drum's cross-section: a broad, gently curved deck that sweeps up into the hull.
export const DRUM = { r: 8, cy: 7.2, z0: -14, z1: 14 };
export function drumFloor(x) { const a = Math.abs(x); return a < 1.6 ? 0 : (a - 1.6) ** 2 * 0.075; }
export function drumSection(n = 96) {
  // points around the section, starting at the bottom centre and going toward +x
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n * 2 * PI, c = Math.sin(t), s = -Math.cos(t);
    const x = c * DRUM.r; let y = DRUM.cy + s * DRUM.r;
    // flatten the underside into the deck
    const k = smooth((-s - 0.55) / 0.4);
    y = lerp(y, drumFloor(x), k);
    pts.push([x, Math.max(y, 0)]);
  }
  return pts;
}

function theseus(L, look) {
  const alarm = look === 'alarm', night = look === 'night', wake = look === 'wake';
  L.inside(3.2, { speed: 1.05, reach: 2.1, surface: 'metal' }); L.amb = alarm ? 'alarm' : 'ship'; L.ship = true;
  const { z0: D0, z1: D1 } = DRUM;
  const key = alarm ? 0xff5030 : night ? 0x5070c0 : wake ? 0x90b0e0 : 0xc8dcff, warm = alarm ? 0xff5020 : night ? 0x8060c0 : 0xffc890;
  let nl = 0; const lo = (c, i, o = {}) => (alarm && ++nl % 3 === 0 ? [0x8090b0, i * 0.5, { flicker: true }] : [alarm ? 0xff4020 : night ? 0x4060b0 : c, alarm ? i * 0.8 : night ? i * 0.45 : i, alarm ? { pulse: true, ...o } : o]);
  const light = (x, y, z, c, i, r, o) => { const [cc, ii, oo] = lo(c, i, o); return L.light(x, y, z, cc, ii, r, oo); };
  const strip = (x, y, z, c, i, r, o) => { const [cc, ii, oo] = lo(c, i, o); return bar(L, x, y, z, cc, ii, r, oo); };
  L.height = (x, z) => (z > D0 && z < D1 ? drumFloor(x) : 0);
  L.noContact = true;

  // compartments along the axis, bow first
  const DOME = { x: 0, z: -40, r: 4.2 }, BR = [-35.5, -30], CR = [-30, -16], SP = [14, 34], FAB = [34, 46];
  const HULL = { wall: 'hull', tint: 0x9aa2ac, tile: 3, floor: 'deck', ftint: 0x8a9098, ftile: 2, ceil: 'hull', ctint: 0x70767e, trim: 0x50565e, trimMat: 'metal' };
  const bay = (hw, z0, z1, h, o = {}) => {
    L.shell(-hw, hw, z0, z1, h, { ...HULL, ...o, gaps: { n: o.n === false ? undefined : [[0, 2.6, 2.7]], s: o.s === false ? undefined : [[0, 2.6, 2.7]], ...(o.gaps || {}) } });
    // chamfered shoulders and ribs give the hull its section
    for (const s of [-1, 1]) {
      L.box('hull', s * (hw - 0.35), h - 0.42, (z0 + z1) / 2, 1.0, 0.12, z1 - z0, { rz: -s * PI / 4, tint: 0x7a8088 });
      L.box('glow', s * (hw - 0.62), h - 0.16, (z0 + z1) / 2, 0.04, 0.03, z1 - z0 - 0.6, { tint: alarm ? 0x801008 : night ? 0x101830 : 0x30404c });
      for (let z = z0 + 2; z < z1 - 1; z += 4) L.box('metal', s * (hw - 0.14), 0, z, 0.12, h, 0.25, { tint: 0x5a6068 });
    }
  };
  const gate = z => L.put('bulkhead', 0, z, { solid: false });

  L.regions([{ x: 0, z: DOME.z, r: DOME.r - 0.5 }, [-1.3, 1.3, -37.5, -34.5], [-3.4, 3.4, BR[0], BR[1]], [-1.3, 1.3, -31, -29], [-3.2, 3.2, CR[0], CR[1]], [-1.3, 1.3, -17, -13],
    [-5.2, 5.2, D0 + 0.2, D1 - 0.2], [-1.25, 1.25, 13, 35], [-1.7, 3.2, 22.1, 25.9], [-2.6, 2.6, 30.1, 33.9], [-5.4, 5.4, FAB[0], FAB[1]]]);

  // ---- observation dome
  L.cyl('deck', 0, -0.3, DOME.z, DOME.r + 0.2, 0.3, { n: 48, tint: 0x80868e, tile: 2 });
  L.cyl('metal', 0, -0.05, DOME.z, DOME.r + 0.35, 0.25, { n: 48, open: true, out: true, tint: 0x50565e });
  L.extra('dome', { x: 0, y: 0.2, z: DOME.z, r: DOME.r + 0.2 });
  L.box('deck', 0, -0.3, -36.2, 2.8, 0.3, 2.2, { tint: 0x8a9098 });
  for (const s of [-1, 1]) L.box('hull', s * 1.6, 0, -36.2, 0.4, 3.1, 1.6, { tint: 0x8a9098 });
  L.box('hull', 0, 2.9, -36.2, 3.6, 0.3, 1.6, { tint: 0x70767e });
  gate(-35.6);
  L.put('keypad', 1.9, -38.6, { ry: yawTo(1.9, -38.6, 0, -38) });
  L.mark('pad', 1.3, -38.1, [1.9, -38.6], { look: [1.9, 1.15, -38.6] });
  L.mark('dome', 0, -39.6, N, { look: [0, 3, -60] });
  L.mark('dome1', -1.3, -41.6, [0.6, -41.8]); L.mark('dome2', 0.9, -41.9, [-1.3, -41.6]);
  L.mark('eaves', 0.6, -35.0, [0, -42]);
  light(0, 0.6, DOME.z - 2.5, 0x6080c0, 4, 8);
  L.view('stars', 0, 6, -120);
  L.focus = { x: 0, y: 4, z: -100 };

  // ---- bridge
  bay(3.5, BR[0], BR[1], 3.2, { dress: 'ship' });
  for (const s of [-1, 1]) {
    L.put('console', s * 2.95, -32.8, s > 0 ? W : E);
    L.put('couch', s * 2.0, -32.8, { ry: s > 0 ? E : W, solid: 0.35 });
    L.put('wallscreen', s * 2.4, BR[0] + 0.11, { y: 1.7, s: 0.8 });
  }
  strip(0, 3.15, -32.8, 0x80a8ff, 8, 9);
  L.mark('bridge', 0, -32.6, [-3, -32.8], { look: [-3, 1.3, -32.8] });
  gate(-30);

  // ---- crypt
  bay(3.3, CR[0], CR[1], 3.4, { dress: 'crypt', tint: 0x8a96a6 });
  const pods = [[-1, -18.5], [1, -18.5], [-1, -20.5], [1, -20.5], [-1, -22.5]];
  pods.forEach(([s, z], i) => {
    const ry = s > 0 ? W : E, x = s * 2.75;
    L.put('pod', x, z, { ry });
    const out = s * 1.55;
    L.mark('pod' + (i + 1), out, z + (i === 0 ? 0 : 0), i === 0 ? [1.5, -19.5] : [-s * 2, z + 0.6], i === 0 ? { look: [2.6, 1.5, -19.2] } : { look: [x, 1.4, z] });
    L.emit('mist', s * 2.2, 0.2, z, 0.25, 0x8090b0);
  });
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = -24.5 - (i >> 1) * 2 + (s > 0 ? 2 : 0); L.put('podshut', s * 2.75, z, { ry: s > 0 ? W : E }); }
  L.put('podshut', 2.75, -28.5, { ry: W });
  for (const z of [-19, -23, -27]) strip(0, 3.35, z, 0x90b8ff, 8, 9);
  light(2.2, 1.4, -26, 0x40a0ff, 4, 6);
  L.mark('crypt', 0, -17.2, N);
  L.mark('backups', -0.4, -26, [-2.7, -26.5], { look: [-2.7, 1.4, -26.5] });
  gate(-16);
  // forward lock
  L.box('deck', 0, -0.3, -15, 3, 0.3, 2.2, { tint: 0x8a9098 }); L.box('hull', 0, 3, -15, 3.4, 0.3, 2.2, { tint: 0x70767e });
  for (const s of [-1, 1]) L.box('hull', s * 1.6, 0, -15, 0.4, 3.1, 2.2, { tint: 0x8a9098 });
  gate(-14.1);

  // ---- the drum
  L.extra('drum', { z0: D0, z1: D1, tint: alarm ? [1, 0.8, 0.8] : [1, 1, 1] });
  for (const z of [-7, 7]) L.put('bundle', 0, z, { y: DRUM.cy, s: 1, solid: false });
  L.view('bundle', 0.8, DRUM.cy - 0.6, -4);
  // things mounted around the hull, standing toward the axis
  const sec = drumSection(192);
  const mount = (m, a, z, o = {}) => {
    const i = Math.round(((a / (2 * PI)) % 1 + 1) % 1 * 192) % 192, [x, y] = sec[i], [x2, y2] = sec[(i + 2) % 192], [x1, y1] = sec[(i + 190) % 192];
    const tx = x2 - x1, ty = y2 - y1, l = Math.hypot(tx, ty), nx = -ty / l, ny = tx / l;
    const q = qmul(qfromTo([0, 1, 0], [nx, ny, 0]), qaxis(0, 1, 0, o.ry || 0));
    L.put(m, x + nx * (o.off || 0), z, { y: y + ny * (o.off || 0), q, s: o.s, solid: false, tint: o.tint, many: o.many });
  };
  const r = rng(11);
  for (let i = 0; i < 26; i++) {
    const a = 1.15 + (i / 26) * (2 * PI - 2.3) + r.range(-0.05, 0.05), z = r.range(D0 + 2, D1 - 2);
    const m = ['crate', 'lockers', 'rack', 'console', 'tent', 'tent2', 'crate', 'lockers'][i % 8];
    mount(m, a, z, { ry: r.pick([0, PI / 2, PI, -PI / 2]), off: -0.05, many: true });
  }
  for (const [a, z] of [[1.9, -9], [4.3, 6], [3.0, 10], [2.5, -2]]) mount('stairs', a, z, { ry: 0, s: 0.9 });
  for (let i = 0; i < 8; i++) mount('pipes', 1.3 + i * 0.52, D0 + 3 + (i * 7) % 22, { ry: PI / 2, many: true });

  // Commons
  const T = [0, -4];
  L.put('table', ...T); L.holo = { x: T[0], y: 1.5, z: T[1], r: 0.48 };
  L.view('table', T[0], 1.5, T[1]);
  const seats = [0, 1.25, -1.25, 2.5, -2.5];
  seats.forEach((a, i) => {
    const x = T[0] + Math.sin(a) * 1.75, z = T[1] + Math.cos(a) * 1.75;
    L.seat('s' + (i + 1), 'chair', x, z, T, { seat: 0.48 });
    L.marks['s' + (i + 1)].out = [T[0] + Math.sin(a) * 2.5, T[1] + Math.cos(a) * 2.5];
  });
  L.mark('table', T[0], T[1], N);
  // Sarasti hangs in the weightless core above the table
  L.mark('over', 0.6, -6.2, [0, -2.2], { y: 3.6, pose: 'float' });
  light(0, 4.2, -4, key, 16, 16);
  L.shaft(0, 6.2, -4, 0, 0, -4, 1.6, alarm ? 0xff4020 : 0x90b0e0, 0.05);

  // galley on the port side
  const G = [-3.6, 4.5];
  L.put('galley', G[0] - 0.6, G[1], { ry: E, y: drumFloor(G[0] - 0.2) - 0.05 });
  L.box('metal', G[0] - 0.6, 0, G[1], 1.1, drumFloor(G[0] - 0.2), 3, { tint: 0x40444a });
  L.cyl('metal', -2.0, 0, 6.6, 0.06, 0.74, { n: 10, tint: 0x60666e }); L.cyl('gloss', -2.0, 0.74, 6.6, 0.55, 0.05, { n: 28, tint: 0x8a9098, solid: true });
  L.litter('bulbs', -1.9, 6.5, 0, 0.79);
  L.seat('g1', 'stool', -2.0, 5.75, [-1.2, 3.5], { seat: 0.5 }); L.marks.g1.out = [-1.3, 5.6];
  L.put('stool', -1.15, 6.9, { solid: 0.2 });
  L.mark('g2', -1.2, 3.6, [-3.5, 4.5]);
  light(-2.8, 2.6, 4.8, warm, 10, 10);

  // BioMed on the starboard side
  const B = [3.9, -9.5];
  const plinth = (x, z, w, d) => { const h = drumFloor(Math.abs(x) - w / 2); if (h > 0.02) L.box('metal', x, 0, z, w, h, d, { tint: 0x40444a }); return Math.max(0, h); };
  L.put('biobench', B[0] + 0.5, B[1], { ry: W, y: plinth(B[0] + 0.5, B[1], 1, 2.7) });
  L.put('medbed', 3.0, -12.0, { ry: W, y: 0.02 });
  L.put('tank', 4.3, -6.9, { y: plinth(4.3, -6.9, 1, 1) });
  L.put('waldo', 3.2, -11.2, { y: 0.4, ry: W + 0.6, solid: false });
  L.mark('bio', 1.0, -8.6, [3, -9.6]); L.mark('bio1', 3.1, -9.4, [1, -8.8]);
  L.seat('bio2', 'stool', 2.6, -7.6, [1.2, -8.6], { seat: 0.5 }); L.marks.bio2.out = [2.0, -7.4];
  light(2.8, 3.2, -9.6, 0xa0e0ff, 12, 11);

  // quarters aft
  L.put('tent', 3.9, 9.5, { ry: W - 0.4, y: drumFloor(3.4), solid: 1.35 });
  L.put('tent2', -3.9, 10.5, { ry: E + 0.3, y: drumFloor(3.4), solid: 1.35 });
  L.put('tent2', -4.0, -10.5, { ry: E - 0.3, y: drumFloor(3.4), solid: 1.35 });
  L.mark('tentGang', 2.2, 8.6, [0, 6]);
  L.put('lockers', 4.6, 2.5, { ry: W, y: plinth(4.6, 2.5, 0.7, 2.1) });
  L.put('console', -4.4, -4, { ry: E, y: plinth(-4.4, -4, 0.8, 2) });
  L.put('crate', 4.2, 5.2, { ry: 0.3, y: drumFloor(4.2) - 0.05 });
  L.mark('deck1', 2.2, 3.2, [0, 0]); L.mark('deck2', -1.6, 1.0, [0, -4]); L.mark('deck3', 2.6, 6.4, [-1, 4]);
  L.mark('axis', 0, 11.5, N, { look: [0, 3, -6] });
  light(0, 4.5, 8, key, 14, 16); light(-3, 3.5, -9, 0x8090c0, 8, 12); light(0, 12, 0, 0x6080b0, 14, 18);
  for (const [m, x, z, ry] of [['duffel', 2.6, 11.6, 0.4], ['case', -2.4, 12.2, 1.2], ['medkit', 1.6, -12.8, 0.3], ['case', 1.2, 12.8, 2], ['duffel', -2.5, -12.4, 2.2], ['cablecoil', -1.8, -1.2, 1]]) L.litter(m, x, z, ry);
  for (const [k, x, z, s, a] of [['chevron', 0, 12, 1.6, 0.6], ['chevron', 0, -12.5, 1.6, 0.6], ['grate', 0, 3, 1.2, 0.9], ['grate', 0.4, -9, 1.2, 0.9], ['scuff', 0.5, 7, 2.2, 0.5], ['scuff', -0.6, -0.5, 2.4, 0.5], ['hazard', 0, 13.2, 1.4, 0.7], ['spill', -1.2, 5.5, 1, 0.4]]) L.decal(k, x, drumFloor(x) + 0.012, z, s, a, [0, 1, 0], k === 'scuff' ? x * 3 : 0);
  if (alarm) for (const [x, y, z] of [[3.5, 2.5, 6], [-3, 5, -6], [1, 6.4, 10]]) { L.emit('sparks', x, y, z, 1); L.emit('steam', x, y - 1, z + 1, 0.8); }

  // ---- spine
  gate(14.1);
  const tube = (a, b) => { for (let z = a + 2; z < b; z += 4) L.put('spine', 0, z, { solid: false }); };
  tube(14, 22); tube(26, 30);
  for (const z of [16, 20, 27]) light(0, 2.6, z, key, 6, 8);
  // Sarasti's alcove
  L.shell(-1.8, 5.6, 22, 26, 3.2, { ...HULL, tint: 0x6a6e76, gaps: { n: [[0, 2.6, 2.7]], s: [[0, 2.6, 2.7]] } });
  L.put('tent2', 4.3, 24, { ry: W, tint: [0.5, 0.45, 0.5], s: 0.9 });
  L.mark('tentSarasti', 2.3, 24, W);
  L.mark('spineM', -0.3, 25.6, [2.3, 24]);
  light(3, 2.4, 24, 0xff4030, 5, 7);
  // shuttle tubes
  bay(2.7, 30, 34, 3.2, {});
  for (const s of [-1, 1]) L.put('hatch', s * 2.58, 32, { ry: s > 0 ? W : E, s: 0.85 });
  L.mark('scylla', 1.0, 32, E, { look: [2.6, 1.2, 32] }); L.mark('charybdis', -0.6, 32, W, { look: [-2.6, 1.2, 32] }); L.mark('charybdis2', -1.7, 31.3, [0, 32]);
  L.decal('n07', 2.59, 2.75, 30.8, 0.6, 0.8, [-1, 0, 0]); L.decal('n12', -2.59, 2.75, 33.2, 0.6, 0.8, [1, 0, 0]);
  strip(0, 3.15, 32, 0xffb070, 6, 8);
  L.mark('spineF', 0, 15.8, S); L.mark('spineF4', 0.7, 18.9, [0.2, 18.2]); L.mark('deck4', 0.6, 7.5, [0, 11]); L.mark('over2', 0.3, 8.6, [0, 11.5], { y: 0.5, pose: 'float' }); L.mark('deck5', -1.2, 8.2, [0.3, 8.6]); L.mark('deck6', 1.6, 9.6, [0.3, 8.6]); L.mark('spineF2', 0.2, 18.2, N); L.mark('spineF3', -0.5, 20.6, N); L.mark('spineA', 0, 28.2, S);
  gate(34);

  // ---- Fab
  bay(5.5, FAB[0], FAB[1], 4.6, { s: false, dress: 'works', tint: 0x80868e });
  L.put('hatch', 0, FAB[1] - 0.11, { ry: N, s: 1.25 });
  L.mark('hatch', 0, 43.6, S, { look: [0, 1.6, 46] });
  light(0, 3.6, 44.5, 0xff7030, 8, 9);
  L.put('fab', -4.2, 40, { ry: E, solid: false }); L.solid(-4.6, 40, [0.8, 2.5]); L.solid(-3.3, 40, [0.8, 1.3]);
  L.emit('sparks', -2.7, 1.3, 39.6, 0.8); light(-2.2, 2.2, 40, 0xff8030, 12, 10, { flicker: true });
  L.mark('fab', -1.6, 40, W, { look: [-4, 1.6, 40] });
  L.put('tent', 3.9, 43.8, { ry: W - 0.6, s: 0.85 });
  L.put('machine', 4.7, 37.5, W); L.put('rack', 4.9, 40.2, W); L.put('pipes', 5.38, 41.5, { ry: W, y: 2.8 });
  L.put('crate', -4.4, 44.6, 0.2); L.put('crate', -4.5, 35.4, 1.2); L.put('crate', -4.5, 35.4, { y: 0.8, ry: 0.6, s: 0.8, solid: false });
  L.mark('fabP', 1.8, 42.6, [-1, 44]); L.mark('fab1', 1.2, 38.4, [0, 35]); L.mark('fab2', 2.8, 39.6, [0, 36]); L.mark('fab3', -0.6, 40.4, [0, 36]);
  L.view('range', 0, 2.2, 45);
  strip(-1.5, 4.55, 37, key, 10, 12); strip(1.5, 4.55, 41.5, key, 10, 12);
  L.decal('hazard', -2.2, 0.008, 40, 2.2, 0.7, [0, 1, 0], PI / 2); L.decal('n40', 3.6, 2.6, FAB[1] - 0.11, 1.4, 0.8, [0, 0, -1]); L.decal('n21', -3.6, 2.8, FAB[0] + 0.11, 1.2, 0.8, [0, 0, 1]);
  if (alarm) { L.emit('sparks', 0.8, 2.6, 19, 1); L.emit('steam', -1, 1.5, 27, 0.7); L.emit('sparks', 2, 2.8, -22, 1); }
}

// ------------------------------------------------------------------ Rorschach
// Bodies float with their eyes on the centre line.
export const FLOAT = 1.5;
const GUTS = {
  a: { mat: 'gut', vein: [1, 0.3, 0.18],
    nodes: { entry: [0, 0, 0, 3.2], p1: [0, 0, -13, 3.4], bell: [4, -1, -27, 5.2], p2: [-13, -2, -30, 3.2], p3: [19, 0, -36, 3.2], mid: [2, -3, -43, 3], p4: [-12, -4, -52, 3.2], deep: [10, -6, -62, 4] },
    links: [['entry', 'p1', 2.4, 1.5], ['p1', 'bell', 2.4, -2], ['bell', 'p2', 2.3, 3], ['bell', 'p3', 2.3, -3], ['bell', 'mid', 2.4, 1], ['mid', 'p4', 2.3, 2.5], ['mid', 'deep', 2.4, -3], ['p3', 'deep', 2.2, -5]],
    shelter: ['bell', 'mid'] },
  b: { mat: 'gut', vein: [1, 0.45, 0.15],
    nodes: { entry: [0, 0, 0, 3.2], bell: [-3, 0, -14, 5], p1: [13, 1, -22, 3.4], p2: [-14, -2, -30, 4.6], beyond: [-17, -2, -42, 3.2], p3: [6, -3, -42, 3.4], mid: [2, -2, -30, 3] },
    links: [['entry', 'bell', 2.4, -1], ['bell', 'p1', 2.3, 3], ['bell', 'p2', 2.4, -2], ['p2', 'beyond', 2.5, 0], ['bell', 'mid', 2.3, 1.5], ['mid', 'p3', 2.3, 2], ['p1', 'p3', 2.2, -4]],
    shelter: ['bell', 'mid', 'p1'] },
  c: { mat: 'gut2', vein: [1, 0.2, 0.25],
    nodes: { entry: [0, 0, 0, 3.2], j1: [3, -2, -14, 3], nexus: [0, -4, -32, 8], p1: [16, -4, -34, 3.4], p2: [-15, -5, -36, 3.2], s1: [-24, -7, -50, 3], s2: [-14, -9, -62, 3], deep: [0, -10, -60, 4.4], side: [12, -4, -20, 3] },
    links: [['entry', 'j1', 2.4, 1.5], ['j1', 'nexus', 2.5, -2], ['nexus', 'p1', 2.3, 2], ['nexus', 'p2', 2.3, -1.5], ['p2', 's1', 2.2, -3], ['s1', 's2', 2.2, -3], ['s2', 'deep', 2.3, -1], ['nexus', 'side', 2.2, 2]],
    shelter: ['j1', 'nexus', 's1'] },
  d: { mat: 'gut2', vein: [1, 0.25, 0.12],
    nodes: { entry: [0, 0, 0, 3.4], p1: [0, 0, -11, 3], p2: [14, -1, -24, 3.2], p3: [4, -3, -42, 3.2], deep: [-12, -4, -56, 5], back: [-12, -2, -30, 3] },
    links: [['entry', 'p1', 2.5, 0.5], ['p1', 'p2', 2.5, 2], ['p2', 'p3', 2.5, -4], ['p3', 'deep', 2.5, 2], ['deep', 'back', 2.5, 3], ['back', 'p1', 2.5, -2]],
    shelter: ['p2', 'back'] },
};
const guts = {};

function rorschach(L, look) {
  const id = GUTS[look] ? look : 'a', D = GUTS[id], G = guts[id] ||= new Gut('gut-' + id, D.nodes, D.links);
  L.net = G; L.float = true; L.inside(40, { speed: 1, reach: 2.6, surface: 'none' }); L.amb = 'gut'; L.noContact = true; L.vein = D.vein;
  L.area(G.box.x0, G.box.x1, G.box.z0, G.box.z1);
  L.height = (x, z) => G.height(x, z) - FLOAT;
  L.extra('gut', { mat: D.mat });
  L.shelters = D.shelter.map(k => ({ k, x: G.nodes[k].x, z: G.nodes[k].z }));
  const r = rng(hashStr('dress' + id));
  const ahead = n => { const e = n.adj[n.adj.length > 1 ? 1 : 0]; return [e.pts[2].x, e.pts[2].z]; };
  for (const n of G.list) L.mark(n.k, n.x, n.z, ahead(n));
  const off = (name, k, dx, dz, face) => { const n = G.nodes[k]; return L.mark(name, n.x + dx, n.z + dz, face || [n.x, n.z]); };
  const en = G.nodes.entry;
  L.mark('entry', en.x, en.z + 1.4, ahead(en));
  off('f1', 'entry', -1.0, -1.5, [0, 1.4]); off('f2', 'entry', 1.1, -2.0, [0, 1.4]); off('f3', 'entry', 0.1, -3.8, [0, 1.4]);
  if (G.nodes.bell) {
    const b = G.nodes.bell, inb = G.along('bell', b.adj[0].to.k, 0.1);
    L.put('bell', b.x, b.z, { y: b.y, ry: inb.yaw, tag: 'bell', solid: false });
    L.tags = { bell: false };
    const fx = Math.sin(inb.yaw), fz = Math.cos(inb.yaw), sx = fz, sz = -fx;
    L.mark('bell', b.x, b.z, inb.yaw);
    off('in1', 'bell', sx * 1.3 - fx * 0.5, sz * 1.3 - fz * 0.5); off('in2', 'bell', -sx * 1.3 - fx * 0.4, -sz * 1.3 - fz * 0.4);
    off('bellout', 'bell', fx * 3.7, fz * 3.7);
    L.light(b.x, b.y + 1.4, b.z, 0xffd8a0, 8, 9, { tag: 'bell' });
  }
  if (id === 'b') {
    const p = G.nodes.p2, s = G.along('p2', 'beyond', 0.5);
    L.put('septum', s.x, s.z, { y: s.y, ry: s.yaw + PI, s: 1.15, tag: 'septum', solid: false });
    L.tags = { ...L.tags, septum: false };
    L.view('septum', s.x, s.y, s.z);
    L.mark('p2', p.x + 0.5, p.z + 2.2, [s.x, s.z]);
    off('p2b', 'p2', -2.0, 0.2, [s.x, s.z]); off('p2c', 'p2', 0.6, -1.6, [p.x, p.z + 2]); off('p2d', 'p2', 2.2, 0.4, [s.x, s.z]);
    L.mark('beyond', G.nodes.beyond.x, G.nodes.beyond.z + 1.5, [p.x, p.z]);
    // a half-grown septum
    const p1 = G.nodes.p1; L.put('septum', p1.x + 2.2, p1.z - 1.2, { y: p1.y, ry: yawTo(p1.x + 2.2, p1.z - 1.2, p1.x, p1.z), s: 0.75, solid: false });
  }
  if (id === 'c') {
    const n = G.nodes.nexus, d = G.nodes.deep;
    L.put('pillar', n.x + 2.5, n.z - 2, { y: n.y, s: 1.5, solid: 1.0 }); L.put('pillar', n.x - 3.5, n.z + 1.5, { y: n.y, s: 1.4, ry: 2, solid: 0.9 });
    L.mark('nexus', n.x - 0.5, n.z + 1, [n.x, n.z - 5]);
    const p1 = G.nodes.p1;
    for (let i = 0; i < 4; i++) { const a = -0.6 + i * 0.9; L.put('web', p1.x + Math.cos(a) * 2.3, p1.z + Math.sin(a) * 2.3, { y: p1.y + (i % 2) * 0.6 - 0.3, ry: yawTo(Math.cos(a), Math.sin(a), 0, 0), s: 1.2, solid: false }); }
    for (let i = 0; i < 5; i++) { const a = i * 1.3; L.put('web', n.x + Math.cos(a) * 6.5, n.z + Math.sin(a) * 6.5, { y: n.y + 2, ry: -a, s: 1.6, solid: false }); }
    L.mark('deep', d.x - 2.2, d.z, E); off('deep2', 'deep', 2.8, 0, [d.x - 2, d.z]); off('deep3', 'deep', 0.5, 0.1, [d.x - 2, d.z]); off('deep4', 'deep', -1.2, 1.8, [d.x + 0.5, d.z]);
    L.view('deep2', d.x + 2.8, d.y, d.z);
    L.light(n.x, n.y - 3.5, n.z, 0xff4030, 30, 22, { pulse: true });
  }
  if (id === 'd') { L.mark('p1', 0, -9, N); }

  // growths along the walls
  const onWall = (m, x, y, z, dx, dy, dz, o = {}) => {
    const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    const w = G.wall(x, y, z, dx, dy, dz); if (w.t > 14) return;
    const nrm = [-dx, -dy, -dz], q = qmul(qfromTo(o.face ? [0, 0, 1] : [0, 1, 0], nrm), qaxis(o.face ? 0 : 0, o.face ? 0 : 1, o.face ? 1 : 0, o.spin ?? r() * 6.28));
    let k = o.sink ?? 0.1, s = o.s || 1;
    if (m === 'flakes') {
      // broad leaves belong on upright walls, rooted deep enough that their ends stay buried
      s *= 0.7;
      for (const [u, v] of [[-1.5, 0], [1.5, 0], [0, -0.9], [0, 0.9]]) { const e = qrot(q, [u * s, v * s, 0]); k = Math.max(k, 0.1 - G.sdf(w.x + e[0], w.y + e[1], w.z + e[2])); }
      if (Math.abs(dy) > 0.45 || k > 0.45) { onWall('nodules', x, y, z, dx, dy, dz, { s, spin: (o.spin || 0) * 10 }); return; }
    }
    L.put(m, w.x + dx * k, w.z + dz * k, { y: w.y + dy * k, q, s, many: true, solid: false, shadow: false });
  };
  for (const link of G.links) {
    for (let f = 4; f < link.len - 3; f += r.range(4, 7)) {
      const p = G.along(link.a.k, link.b.k, f / link.len);
      if (G.list.some(n => Math.hypot(n.x - p.x, n.z - p.z) < n.r + 0.5)) continue;
      if (id === 'b' && link.b.k === 'beyond') continue;
      const kind = r();
      if (kind < 0.45) L.put('gutrib', p.x, p.z, { y: p.y, ry: p.yaw, rz: r() * 0.6 - 0.3, s: p.r / 2.15 * 1.08, many: true, solid: false, shadow: false });
      else if (kind < 0.58 && id !== 'a') L.put('teeth', p.x, p.z, { y: p.y, ry: p.yaw, s: p.r / 2.2 * 1.12, many: true, solid: false, shadow: false });
      const a = r() * 6.28, sx = Math.cos(p.yaw), sz = -Math.sin(p.yaw), dx = sx * Math.cos(a), dy = Math.sin(a), dz = sz * Math.cos(a);
      const m = r.pick(['flakes', 'nodules', 'nodules', 'stalag', 'dashes', 'shard', 'flakes']);
      onWall(m, p.x, p.y, p.z, dx, dy, dz, { face: m === 'flakes' || m === 'dashes', s: m === 'stalag' ? 0.6 : r.range(0.7, 1.2), spin: m === 'flakes' ? r.range(-0.3, 0.3) : undefined });
      if (r() < 0.35) { const w = G.wall(p.x, p.y, p.z, 0, 1, 0); L.put('tendrils', w.x, w.z, { y: w.y + 0.1, ry: r() * 6, s: 0.55, many: true, solid: false, shadow: false }); }
      if (r() < 0.5) L.put(r.pick(['chips', 'spores']), p.x + dx * 1.3, p.z + dz * 1.3, { y: p.y + dy * 1.1, ry: r() * 6, many: true, solid: false, shadow: false });
    }
  }
  for (const n of G.list) {
    const cnt = Math.round(n.r * 2.2);
    for (let i = 0; i < cnt; i++) {
      const a = r() * 6.28, e = r.range(-0.9, 0.9), dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e);
      const w = G.wall(n.x, n.y, n.z, dx, dy, dz); if (w.t > n.r * 1.25) continue;
      const m = r.pick(id === 'c' || id === 'd' ? ['nodules', 'stack', 'stalag', 'dashes', 'shard', 'nodules'] : ['flakes', 'nodules', 'stalag', 'dashes', 'shard', 'flakes']);
      onWall(m, n.x, n.y, n.z, dx, dy, dz, { face: m === 'flakes' || m === 'dashes', s: (m === 'stalag' ? 0.7 : 1) * r.range(0.8, 1.3) * (n.r > 6 ? 1.6 : 1), spin: m === 'flakes' ? r.range(-0.3, 0.3) : undefined });
    }
    if (n.r > 4) for (let i = 0; i < 4; i++) { const w = G.wall(n.x + r.range(-2, 2), n.y, n.z + r.range(-2, 2), 0, 1, 0); L.put('tendrils', w.x, w.z, { y: w.y + 0.2, ry: r() * 6, s: 0.8, many: true, solid: false, shadow: false }); }
    const c = [0xff4a30, 0xff7040, 0xc04060, 0x8060c0][n.i % 4];
    L.light(n.x + r.range(-1, 1), n.y + n.r * 0.4, n.z + r.range(-1, 1), c, 5 + n.r * 1.5, n.r * 3.5, n.i % 2 ? { pulse: true } : {});
  }
  // the way in: a bored shaft ringed with human hardware
  const back = G.wall(en.x, en.y, en.z, 0, 0, 1);
  L.put('hatch', en.x, back.z - 0.3, { y: en.y - 1.3, ry: N, solid: false });
  L.light(en.x, en.y + 0.5, back.z - 1.2, 0x80c0ff, 8, 10);
  for (const k of D.shelter) { const n = G.nodes[k]; if (k === 'bell') continue; const w = G.wall(n.x, n.y, n.z, 0.3, -1, 0.2); L.put('beacon', w.x, w.z, { y: w.y, s: 2, solid: false }); L.light(w.x, w.y + 1, w.z, 0x40ff90, 5, 8); }
  for (const link of G.links) { const p = G.along(link.a.k, link.b.k, 0.5), w = G.wall(p.x, p.y, p.z, Math.cos(p.yaw), -0.6, -Math.sin(p.yaw)); L.put('beacon', w.x, w.z, { y: w.y + 0.2, s: 1.2, many: true, solid: false, shadow: false }); }
}

// ------------------------------------------------------------------ open space
// The eye rests at the origin looking toward -z. Flights run on along the same axis.
function space(L, look) {
  L.area(-4000, 4000, -6000, 4000); L.float = true; L.space = true; L.amb = 'cosmos'; L.noContact = true;
  L.mark('eye', 0, 0, N, { y: -FLOAT });
  const r = rng(hashStr(look));
  const fly = { comet: 'comet', ben: 'ben', approach: 'storm', drop: 'thorns', escape: 'escape' }[look];
  if (fly) { L.flight = { len: FLIGHT_M, course: fly }; L.amb = 'flight'; L.extra('dust', { n: 2600, r: 110, len: FLIGHT_M + 200, color: look === 'comet' ? 0xa0b8ff : 0xffa080 }); }
  else L.extra('dust', { n: 700, r: 160, color: 0xa0b0d0 });
  const field = (models, n, box, s0, s1, keep = 0) => {
    for (let i = 0; i < n; i++) {
      const d = r.range(box[2], box[3]), c = fly ? course(fly, d) : { x: 0, y: 0, z: -d };
      const a = r() * 6.28, rad = keep + r() * box[0], x = c.x + Math.cos(a) * rad, y = c.y + Math.sin(a) * rad * (box[1] || 0.7);
      L.put(r.pick(models), x, c.z, { y, s: r.range(s0, s1), rx: r() * 6, ry: r() * 6, rz: r() * 6, many: true, solid: false, shadow: false });
    }
  };
  const end = fly ? course(fly, FLIGHT_M) : { x: 0, y: 0, z: 0 };
  const crown = (x, y, z, s, o = {}) => { L.extra('crown', { x, y, z, s, ...o }); L.focus = { x, y, z }; L.view('crown', x, y, z); };
  switch (look) {
    case 'kuiper':
      field(['asteroid', 'asteroid2'], 70, [260, 0.6, -100, 500], 1, 6, 30);
      L.put('probe', -9, -26, { y: -4, ry: 2.6, s: 3, solid: false });
      L.focus = { x: 20, y: 10, z: -400 };
      break;
    case 'comet':
      field(['asteroid', 'asteroid2', 'asteroid2'], 160, [220, 0.7, 0, FLIGHT_M + 300], 1.5, 7, 55);
      L.extra('body', { m: 'comet', x: 150, y: 20, z: -FLIGHT_M * 0.62, s: 11, spin: 0.02 });
      L.extra('coma', { x: 180, y: 20, z: -FLIGHT_M * 0.62, r: 160 });
      L.focus = { x: 150, y: 20, z: -FLIGHT_M * 0.62 };
      break;
    case 'comet2':
      field(['asteroid', 'asteroid2'], 50, [300, 0.6, 50, 600], 1, 5, 90);
      L.extra('body', { m: 'comet', x: -20, y: 0, z: -170, s: 6, spin: 0.03, id: 'comet' });
      L.extra('coma', { x: 0, y: 0, z: -170, r: 90 });
      for (const [x, y, z] of [[-40, -14, -70], [42, -8, -80]]) L.put('probe', x, z, { y, ry: yawTo(x, z, 0, -170), s: 4, solid: false });
      L.focus = { x: 0, y: 0, z: -170 };
      break;
    case 'ben':
      field(['asteroid'], 90, [240, 0.6, 0, FLIGHT_M + 300], 1.5, 6, 60);
      L.extra('herd', { n: 14, x: 0, y: -260, z: -1200, r: 900, s: 3 });
      L.extra('body', { m: 'skimmer', x: 0, y: -60, z: -FLIGHT_M - 200, s: 5, id: 'skimmer', hidden: true });
      L.focus = { x: 0, y: -300, z: -FLIGHT_M - 800 };
      break;
    case 'mirror':
      for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; L.put('mirror', Math.cos(a) * 70, -120 - (i % 3) * 30, { y: Math.sin(a) * 40, rx: 1.2 + r() * 0.5, rz: r(), s: 2.2, solid: false }); }
      crown(0, 10, -520, 16, { hidden: true });
      L.extra('herd', { n: 8, x: 0, y: -400, z: -900, r: 700, s: 3 });
      break;
    case 'approach':
      field(['asteroid'], 60, [260, 0.7, 0, FLIGHT_M], 1.5, 6, 60);
      crown(end.x, end.y + 20, end.z - 650, 34, { hidden: true });
      L.extra('herd', { n: 8, x: 0, y: -450, z: -1200, r: 900, s: 3 });
      break;
    case 'orbit':
      crown(10, 10, -420, 15);
      L.extra('body', { m: 'theseus', x: -75, y: -22, z: -110, s: 1.1, ry: 2.5, rx: 0.1, id: 'theseus' });
      L.view('wound', -10, 15, -330);
      L.extra('herd', { n: 8, x: 0, y: -450, z: -900, r: 700, s: 3 });
      break;
    case 'drop':
      for (let d = 60; d < FLIGHT_M + 200; d += 22) {
        const c = course(fly, d);
        for (let k = 0; k < 3; k++) {
          const a = r() * 6.28, s = r.range(2.2, 4.5), rad = 62 + s * 16 + r() * 70, x = c.x + Math.cos(a) * rad, y = c.y + Math.sin(a) * rad * 0.8;
          const inward = [-Math.cos(a) + r.range(-0.4, 0.4), -Math.sin(a) + r.range(-0.4, 0.4), r.range(-0.6, 0.6)], l = Math.hypot(...inward);
          L.put(r() < 0.6 ? 'spire' : 'spire2', x, c.z, { y, q: qmul(qfromTo([0, 1, 0], inward.map(v => v / l)), qaxis(0, 1, 0, r() * 6)), s, many: true, solid: false, shadow: false });
        }
        if (Math.round(d / 22) % 9 === 4) L.put('arch', c.x, c.z, { y: c.y - 50, s: 8, rz: r.range(-0.3, 0.3), ry: r.range(-0.3, 0.3), many: true, solid: false, shadow: false });
      }
      crown(end.x, end.y - 150, end.z - 500, 40);
      break;
    case 'battle':
      crown(0, 30, -520, 20);
      L.put('gun', -7, -11, { y: -6.9, ry: PI + 0.12, rz: 0.2, s: 1.5, solid: false }); L.put('gun', 7, -11, { y: -6.9, ry: PI - 0.12, rz: -0.2, s: 1.5, solid: false });
      L.cyl('shell', 0, -61, 0, 35, 40, { rx: PI / 2, n: 96, tile: 8, tint: 0x70767e });
      L.extra('herd', { n: 10, x: 0, y: -300, z: -900, r: 700, s: 3 });
      break;
    case 'escape':
      field(['debris', 'asteroid', 'debris'], 110, [200, 0.7, 0, FLIGHT_M], 1.5, 5, 55);
      L.extra('crown', { x: end.x - 500, y: 100, z: end.z + 900, s: 30 });
      L.extra('body', { m: 'theseus', x: end.x - 420, y: 80, z: end.z + 700, s: 3, ry: -1.2, id: 'theseus' });
      L.extra('herd', { n: 12, x: 0, y: -200, z: -1200, r: 800, s: 3 });
      L.focus = { x: end.x, y: end.y, z: end.z - 800 };
      break;
    case 'title':
      crown(170, 45, -420, 16);
      L.extra('body', { m: 'theseus', x: 30, y: -30, z: -125, s: 0.75, ry: 2.3, rx: 0.15, rz: 0.15, id: 'theseus' });
      L.extra('herd', { n: 10, x: 0, y: -400, z: -900, r: 700, s: 3 });
      break;
  }
}

// ------------------------------------------------------------------ the rest
const SETS = {
  theseus, rorschach, space,

  yard(L) {
    L.area(-16, 16, -16, 14); L.amb = 'meadow'; L.reach = 2.2; L.speed = 0.95;
    const pit = (x, z) => 1 - smooth((Math.hypot((x) / 11, (z + 3) / 9) - 0.8) / 0.3);
    L.land({ amp: 8, flat: 40, bumps: 0.12, rim: 40, rimAt: 300, tex: { a: 'grass', b: 'soil', rock: 'rock', tintA: [0.62, 1.05, 0.6], tintB: [1.3, 1.25, 1.2], mask: pit, forest: 0.6, size: 1200 },
      grass: { color: 0x4a6a28, tip: 0xb0b060, tall: 0.22, density: 0.9, mask: (x, z) => 1 - pit(x, z) } });
    const C = [0, -4];
    L.mark('gate', 0, 11, N); L.mark('near', 0.5, 0.6, C);
    L.mark('fight', 0, -4, [0.5, 0]);
    L.mark('b1', 0.2, -5.2, C); L.mark('b2', 1.3, -3.6, C); L.mark('b3', -1.3, -3.8, C); L.mark('b4', -1.0, -5.3, C);
    L.mark('away', -12, -12, N); L.mark('back', -0.6, -5.6, [1, -3]);
    L.put('stone', 3.6, 0.8, { s: 1.6, tag: 'rock' }); L.tags = { rock: true };
    L.mark('rock', 3.6, 0.8, [3.6, 0.8], { look: [3.6, 0.1, 0.8] }); L.marks.rock.yaw = N;
    L.put('swings', -8, -8, 0.3); L.put('climber', 8, -9); L.put('slide', 9, 3, -0.6);
    L.put('bench', -7, 6, 2.4); L.put('bench', 6.5, 9, N + 0.3);
    for (let x = -16.5; x <= 16.5; x += 3) { if (Math.abs(x) > 2) L.put('fence', x, 14.5, { many: true }); }
    for (let z = -15; z < 14; z += 3) for (const s of [-1, 1]) L.put('fence', s * 18, z, { ry: E, many: true });
    L.put('school', 0, -30, { y: -0.3 });
    L.box('paving', 0, -0.3, -20.5, 40, 0.36, 5, { tile: 3, tint: 0xc0b8b0 });
    for (const [x, z, s] of [[-22, -8, 1.1], [23, 2, 1], [-21, 10, 0.9], [22, -16, 1.2], [-24, -22, 1], [12, 20, 1], [-13, 21, 1.1]]) L.put(x > 0 ? 'tree' : 'tree2', x, z, { s, ry: x });
    L.scatter('bush', 24, [-26, 26, -24, 22], { skip: (x, z) => Math.abs(x) < 17 && z > -17 && z < 15, ghost: true });
    L.scatter('treefar', 160, [-260, 260, -260, 260], { skip: (x, z) => Math.hypot(x, z) < 45, s0: 1, s1: 1.8, shadow: false, ghost: true });
    L.scatter('tufts', 60, [-18, 18, -18, 16], { skip: (x, z) => pit(x, z) > 0.3, shadow: false });
    for (const [x, z] of [[-120, -260], [-60, -300], [40, -280], [130, -240], [200, -150]]) L.put(['tower1', 'tower2', 'tower3'][Math.abs(x) % 3], x, z, { y: -5, s: 0.8, ry: x, solid: false, shadow: false });
    L.put('boulder', -13, 2, { s: 0.7 }); L.put('boulder', 13.5, -3, { s: 0.6, ry: 2 });
    L.focus = { x: 0, y: 1, z: -4 };
  },

  heaven(L, look) {
    if (look === 'ward') {
      L.room(12, 26, 4.2, { wall: 'wallpanel', tint: 0xe8ecf0, tile: 3, floor: 'terrazzo', ftint: 0xd0d4d8, ftile: 3, ceil: 'wallpanel', ctint: 0xd8dce0, trim: 0xa0a8b0, trimMat: 'metal', dress: 'clinic', surface: 'stone', speed: 0.9 });
      L.amb = 'clinic';
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
        const z = 9 - i * 2.8, mine = s > 0 && i === 6;
        L.put(mine ? 'wardbed' : 'wardfull', s * 4.4, z, { ry: s > 0 ? W : E, many: !mine });
        if (i % 2 === 0) L.box('glow', s * 5.88, 2.6, z - 1.4, 0.03, 0.05, 4, { tint: 0x304860 });
      }
      for (let z = 10; z > -12; z -= 5) { L.box('glow', 0, 4.15, z, 1.2, 0.04, 3, { tint: 0x707880 }); L.light(0, 3.6, z, 0xd8e8ff, 10, 12); }
      for (const s of [-1, 1]) L.box('wallpanel', s * 2.4, 3.9, 0, 0.4, 0.3, 26, { tint: 0xc8ccd0 });
      L.put('door', 0, 12.89, N); L.put('visitor', 2.9, -6.4, W);
      L.mark('door', 0, 11.5, N);
      L.mark('bed', 4.3, -7.8, W, { seat: 0.66 });
      L.mark('bedside', 3.0, -9.0, [4.3, -7.8]);
      L.mark('beds', -2.6, 3.4, W, { look: [-4.4, 0.8, 3.4] });
      L.shaft(0, 4.1, -7.8, 3.5, 0, -7.8, 1.2, 0xc0d8ff, 0.05);
      return;
    }
    // the visiting room: a seamless sphere
    const abs = look === 'abstract';
    L.inside(8, { surface: 'soft' }); L.circle = 5; L.area(-6, 6, -6, 6); L.amb = 'heaven'; L.noContact = true;
    L.extra('sphere', { r: 9, abstract: abs });
    L.mark('me', 0, 2.2, N); L.mark('jim', -1.5, 0.8, [0.3, -1.5]); L.mark('helen', 0.4, -1.6, [0, 2]);
    L.light(2, 4, 2, 0xfff0e0, 10, 14); L.light(-3, 3, -3, abs ? 0xc080ff : 0xffe0c0, 8, 12);
    L.focus = { x: 0, y: 2, z: -8 };
  },

  street(L) {
    L.area(-22, 22, -26, 12); L.amb = 'city'; L.surface = 'stone'; L.reach = 3.2; L.speed = 1.1;
    L.box('slabs', 0, -0.3, 2, 80, 0.3, 24, { tint: 0x90949c, tile: 4 });
    L.box('asphalt', 0, -0.3, -16, 400, 0.28, 12, { tile: 6 });
    L.box('paving', 0, -0.3, -26, 400, 0.32, 8, { tint: 0x9098a0, tile: 3 });
    for (const z of [-10, -22]) L.box('concrete', 0, -0.1, z, 400, 0.16, 0.3, { tint: 0x80848a });
    L.extra('plain', { y: -0.2, color: 0x15171c });
    L.put('heaven', 0, 24, { ry: N, solid: false });
    L.light(0, 4, 13, 0xffe0b0, 30, 26);
    L.mark('gate', 0, 10, N); L.mark('jim', 1.4, 9.4, [0, 10]);
    L.mark('plaza', 0, -6, N, { look: [0, 40, -60] });
    L.view('sky', 5, 55, -80);
    L.mark('across', 4, -13.5, W); L.mark('away', -20, -14, W);
    for (let x = -60; x <= 60; x += 15) for (const [z, ry] of [[-9.4, N], [-22.6, S]]) { L.put('streetlamp', x + (z < -20 ? 7 : 0) + 6, z, { ry, many: true }); if (Math.abs(x) < 30) L.light(x + (z < -20 ? 7 : 0) + 6, 5.6, z + (ry ? -2 : 2), 0xffc890, 40, 24); }
    for (const x of [-14, -8, 8, 14]) L.put('planter', x, 4, 0);
    L.put('kiosk', -5, -7.5, 0.3); L.put('kiosk', 11, -7.8, -0.2);
    L.put('car', -13, -19, { ry: E }); L.put('car', 16, -19.2, { ry: E, tint: [1.2, 0.6, 0.5] }); L.put('car', 18, -12.5, { ry: W, tint: [0.5, 0.7, 1.1] });
    for (let x = -20; x <= 20; x += 4) if (Math.abs(x) > 3) L.litter('bollard', x, -9.5);
    const r = rng(5);
    for (let i = -8; i <= 8; i++) { if (Math.abs(i) < 2) continue; L.put(['tower1', 'tower2', 'tower3'][(i + 9) % 3], i * 32 + r.range(-3, 3), -70 - (8 - Math.abs(i)) * 8 - r.range(0, 20), { s: r.range(0.5, 0.9), ry: 0, many: true, solid: false, shadow: false }); }
    for (let i = 0; i < 50; i++) { const a = r() * 6.28, d = r.range(220, 600); L.put(r.pick(['tower1', 'tower2', 'tower3']), Math.cos(a) * d, Math.sin(a) * d, { s: r.range(0.7, 1.5), ry: r() * 3, many: true, solid: false, shadow: false }); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) L.put(i % 2 ? 'tower2' : 'tower1', s * (40 + i * 32), 26, { ry: N, many: true, solid: false, shadow: false });
    [[-6, -4], [-9, -1], [7, -2], [10, -5], [-3, -8], [13, 0], [-12, -6], [6, 6], [-4, 2], [2, -24], [-8, -24], [9, -25]].forEach(([x, z], i) => L.person(i % 2 ? 'civ1' : 'civ2', x, z, r() * 6.28, { gawk: true, tint: [0xffffff, 0xc0c8e0, 0xe0c8c0, 0xc8e0c8][i % 4], keep: i < 5 }));
    for (let x = -60; x < 60; x += 6) L.decal('line', x, -0.012, -16, 2.4, 0.5, [0, 1, 0], PI / 2);
    L.extra('firefall', {});
    L.focus = { x: 0, y: 50, z: -80 };
  },

  flat(L, look) {
    const day = look === 'day', H = 3;
    L.room(8, 7, H, { wall: 'plaster', tint: 0xb8bcc0, floor: 'floor', ftint: 0xa89888, ceil: 'plaster', ctint: 0xc0c0c0, trim: 0x50504c, dress: 'flat', speed: 0.8, reach: 1.6 });
    L.amb = 'room';
    for (const x of [-2.3, 0, 2.3]) win(L, x, -3.39, S, { drapes: false, y: 0.4, s: 1.05, shaft: day ? 0xfff0d8 : 0x6080c0, a: day ? 0.08 : 0.04 });
    L.light(0, 2, -2.6, day ? 0xe0ecff : 0x5070c0, day ? 10 : 6, 10);
    L.put('sofa', -3.3, 0.6, E); L.put('coffeetable', -2.1, 0.6, E); L.put('rug', -2.2, 0.6, { ry: E, s: 1.2 });
    L.put('desk', 3.45, -0.6, W); L.put('dchair', 2.8, -0.6, { ry: E + 0.3, solid: false });
    L.put('shelf', 3.7, 1.8, W); L.put('sideboard', -1.5, 3.1, N); L.put('art', -1.5, 3.39, { y: 1.7, ry: N });
    L.put('door', 1.8, 3.39, N); L.put('houseplant', -3.5, -2.9); L.put('houseplant', 3.5, -2.9, { s: 0.8 });
    stand(L, -3.5, 2.4, 2.2, day ? 2 : 7);
    L.mark('me', 0.4, 1.6, N);
    const F = [0.3, 1.2];
    screenAt(L, 'w1', -1.9, 1.6, -1.9, ...F, { kind: 0, color: 0xff8060 }); screenAt(L, 'w2', 0.2, 1.75, -2.5, ...F, { kind: 1, color: 0x70c0ff }); screenAt(L, 'w3', 2.2, 1.6, -1.9, ...F, { kind: 2, color: 0xffc060 });
    L.mark('w1', -1.3, -1.0, [-1.9, -1.9], { look: [-1.9, 1.6, -1.9] }); L.mark('w2', 0.2, -1.4, [0.2, -2.5], { look: [0.2, 1.75, -2.5] }); L.mark('w3', 1.6, -1.0, [2.2, -1.9], { look: [2.2, 1.6, -1.9] });
    L.mark('call', 0.3, 0.9, [0.3, -1], { look: [0.3, 1.55, -1.0] });
    L.mark('holo', 0.3, -1.0, [0.4, 1.6], { holo: true });
    L.holo = { x: 0.3, y: 1.55, z: -1.0, r: 0.6 };
    L.view('call', 0.3, 1.6, -1.0);
    L.light(0.3, 1.8, -0.6, 0x60a0ff, 4, 6);
    L.focus = { x: 0, y: 1.5, z: -3 };
  },

  lounge(L, look) {
    const q = look === 'qubit', H = 3.6, tint = q ? [0.5, 1.3, 1.4] : undefined;
    L.room(13, 11, H, { wall: 'darkwood', tint: q ? [0.6, 0.9, 1.2] : 0xa08080, tile: 2, floor: 'marble', ftint: 0x40404a, ftile: 3, ceil: 'plaster', ctint: 0x302830, trim: 0x806040, trimMat: 'steel', dress: 'lounge', surface: 'stone' });
    L.amb = 'lounge';
    L.put('bar', -4.7, 0.5, { ry: E, tint });
    const B = [2.5, -3.6];
    L.put('booth', ...B, { tint }); L.solid(B[0], B[1], 0.7);
    for (let i = 0; i < 7; i++) { const a = -1.6 + i * 0.53; L.solid(B[0] - Math.sin(a) * 1.4, B[1] - Math.cos(a) * 1.4, 0.35); }
    L.seat('booth', null, B[0] - 0.75, B[1] - 0.9, [B[0] + 0.5, B[1] + 0.6], { seat: 0.5 });
    L.seat('booth2', null, B[0] + 0.95, B[1] - 0.55, [B[0] - 0.75, B[1] - 0.9], { seat: 0.5 }); L.marks.booth2.out = [B[0] + 0.8, B[1] + 0.9];
    L.put('booth', -2.2, -3.6, { tint }); L.solid(-2.2, -4.2, [1.6, 1.1]);
    L.put('booth', 4.6, 2.2, { ry: W, tint }); L.solid(5.2, 2.2, [1.1, 1.6]);
    L.put('neon', 6.39, -1.5, { y: 2.2, ry: W, tint }); L.put('neon', 0.2, -5.39, { y: 2.4, s: 0.8, tint });
    for (const [x, z] of [[2.5, -3.6], [-2.2, -3.4], [0, 1.5], [4.5, 2.2], [-1.5, 3.5]]) L.put('orbs', x, z, { y: 2.3, ry: x, tint, solid: false });
    L.put('hightable', 0.2, 1.6); L.put('hightable', -1.4, 3.6); L.put('hightable', 2.2, 3.4);
    const c1 = q ? 0x30c0ff : 0xff5060, c2 = q ? 0x8060ff : 0x5060ff, c3 = q ? 0x60e0e0 : 0xffa060;
    L.light(B[0], 2.3, B[1] + 0.3, c3, 9, 8); L.light(-2.2, 2.3, -3, c1, 8, 8); L.light(-3.5, 2.4, 0.5, c1, 10, 9); L.light(0, 2.6, 2, c2, 8, 10); L.light(5.5, 2.2, -1.5, c2, 6, 7);
    L.put('door', 0.5, 5.39, N); L.mark('door', 0.5, 4.6, [2.5, -3.6]);
    L.person('civ1', -0.4, 1.5, E, { talk: true, keep: true }); L.person('civ2', 0.8, 1.9, W - 0.4, { talk: true, keep: true });
    L.person('civ2', -3.6, -0.8, W, { tint: 0xd0c0e0 }); L.person('civ1', -2.6, -4.5, 0.4, { pose: 'sit', seat: 0.5 }); L.person('civ2', 2.8, 3.6, W, { tint: 0xc0e0e0 });
    L.person('civ1', 5.6, 2.0, W, { pose: 'sit', seat: 0.5, tint: 0xe0d0c0 });
  },

  studio(L, look) {
    const night = look === 'night', H = 3.3;
    L.room(8, 8, H, { wall: 'plaster', tint: 0xd8ccc0, floor: 'floor', ftint: 0xd8c0a0, ceil: 'plaster', ctint: 0xe0d8d0, trim: 0xb0a090, dress: 'studio' });
    L.amb = 'room';
    for (const x of [-1.8, 1.8]) win(L, x, -3.89, S, { y: 0.5, drapes: [1.1, 1.0, 0.9], shaft: night ? 0x6070c0 : 0xffd8a0, a: night ? 0.04 : 0.09 });
    L.light(0, 2.2, -3, night ? 0x5060b0 : 0xffd8b0, night ? 6 : 12, 10);
    L.put('divan', -1.6, -0.6, { ry: 0.9 });
    L.mark('couch', -1.75, -0.75, 0.9 + 0.5, { eye: 1.05 });
    L.put('chime', -1.4, -0.8, { y: H, tag: 'sway1' }); L.put('chime', 1.8, -2, { y: H, tag: 'sway2', s: 0.8 });
    L.put('rug', 0, 0, { s: 1.5, tint: [1.1, 1.0, 0.95] });
    L.put('loungechair', 2.4, -1.6, -0.9); L.put('sidetable', 3.3, -0.6, W); L.light(3.2, 1.3, -0.6, 0xffb070, 6, 7);
    L.put('shelf', 3.7, 1.8, W); L.put('sideboard', -3.6, 1.8, E); L.put('art', -3.89, 1.8, { y: 1.8, ry: E });
    L.put('houseplant', -3.4, -3.3, { s: 1.2 }); L.put('houseplant', 3.4, -3.4); L.put('houseplant', 0, -3.5, { s: 0.7 });
    L.put('door', 1.5, 3.89, N);
    L.extra('aura', { x: 0, y: 1.6, z: -3.7, r: 1.2, color: night ? 0x8060ff : 0x60e0b0 });
    L.light(0, 2.6, 1, night ? 0x9070c0 : 0xffe0c0, night ? 5 : 6, 9);
    L.mark('me', 0.6, 1.8, [0.4, -0.6]); L.mark('her', 0.5, -0.7, [0.6, 1.8]);
  },

  home(L) {
    const H = 2.8, o = { wall: 'plaster', tint: 0xc8c0b0, floor: 'floor', ftint: 0xb09880, ceil: 'plaster', trim: 0xd0c8b8 };
    L.inside(H, { speed: 0.75, reach: 1.5 }); L.area(-5, 5, -3.5, 3.5); L.amb = 'room';
    L.shell(-5, 0, -3.5, 3.5, H, { ...o, floor: 'terrazzo', ftint: 0xb0a898, dress: 'kitchen', gaps: { e: [[2.2, 1.6, 2.3]] } });
    L.shell(0, 5, -3.5, 3.5, H, { ...o, tint: 0xa8b0a8, dress: 'flat', gaps: { w: null } });
    L.put('kitchen', -2.6, -3.05, S); L.put('fridge', -0.65, -3.0, S);
    L.put('bin', -4.55, -2.4); L.mark('bin', -4.0, -1.9, [-4.55, -2.4], { look: [-4.55, 0.4, -2.4] });
    L.emit('steam', -3.15, 1.05, -3.0, 0.35);
    L.put('dining', -2.8, 0.6, E); for (const [x, z, ry] of [[-3.6, 0.2, E], [-3.6, 1.0, E], [-2.0, 0.3, W + 0.3]]) L.put('dchair', x, z, { ry, solid: 0.2 });
    lamp(L, -2.8, 0.6, H, 9);
    L.put('door', -4.89, 2.6, E); L.mark('door', -4.2, 2.6, [-3, -2], { look: [-2.8, 1.0, -3] });
    win(L, -4.89, -0.6, E, { y: 0.9, s: 0.6, drapes: false, light: 0x8090c0, i: 4 });
    L.mark('corner', 0.5, 2.1, [2.8, -0.8]);
    L.mark('living', 2.2, -0.9, [3.4, -0.5]); L.mark('living2', 3.4, -0.5, [2.2, -0.9]);
    L.put('sofa', 2.8, -2.9, S); L.put('coffeetable', 2.8, -1.9, { solid: [0.5, 0.25] }); L.put('rug', 2.8, -1.4, { s: 1.2 });
    L.put('armchair', 4.3, 1.2, W - 0.4); L.put('shelf', 0.3, -1.8, E); L.put('sideboard', 3, 3.1, N); L.put('art', 3, 3.39, { y: 1.7, ry: N });
    win(L, 4.89, -1.2, W, { y: 0.5, s: 0.9, shaft: 0xffb070, a: 0.07, light: 0xffa060, i: 8 });
    stand(L, 4.5, -3.0, -0.8, 6); L.put('houseplant', 0.6, -3.1, { s: 0.8 });
  },

  cell(L) {
    L.room(5, 5.5, 3, { wall: 'formwork', tint: 0x8a8c88, tile: 3, floor: 'concrete', ftint: 0x707270, ftile: 3, ceil: 'concrete', ctint: 0x606260, dress: 'cell', surface: 'stone' });
    L.amb = 'cell';
    L.put('celltable', 0, 0); L.put('cellstool', 0, 1.0, { solid: false }); L.put('cellstool', 0.5, -1.0, { solid: false, ry: 1 });
    L.put('cagelamp', 0, 0, { y: 2.2 }); L.light(0, 2.0, 0, 0xffe0b0, 9, 8); L.shaft(0, 2.05, 0, 0, 0, 0, 0.9, 0xffe0b0, 0.08);
    L.put('celldoor', 1.2, -2.64, S);
    L.box('mirror', -2.39, 1.0, 0, 0.03, 1.1, 2.2, { tint: 0x404850 });
    L.mark('me', 0, 1.05, N, { eye: 1.2 }); L.mark('her', -0.2, -1.2, [0, 1]);
    L.light(1.5, 2.5, -2, 0x8090a0, 2, 6);
  },

  shuttle(L) {
    L.room(3.6, 6, 2.6, { wall: 'padding', tint: 0x8a9098, tile: 1.6, floor: 'deck', ftint: 0x80868c, ftile: 2, ceil: 'hull', ctint: 0x70767c, trim: 0x40444a, trimMat: 'metal', surface: 'metal' });
    L.amb = 'shuttle';
    for (let z = -2.5; z <= 2.5; z += 1.25) { L.box('metal', 0, 2.45, z, 3.6, 0.15, 0.12, { tint: 0x50565e }); for (const s of [-1, 1]) L.box('metal', s * 1.66, 0, z, 0.1, 2.6, 0.12, { tint: 0x50565e }); }
    L.put('console', 0, -2.5, S); L.put('hatch', 0, 2.89, { ry: N, s: 0.8 });
    L.seat('c1', 'couch', -1.2, -0.9, E, { seat: 0.5 }); L.seat('c2', 'couch', 1.2, -1.2, W, { seat: 0.5 }); L.seat('c3', 'couch', -1.2, 0.6, E, { seat: 0.5 });
    L.put('couch', 1.2, 1.3, { ry: W, solid: false });
    L.mark('me', 1.15, 1.3, [-0.8, -0.6], { eye: 1.25 });
    bar(L, 0, 2.42, -0.6, 0xff9060, 6, 7); L.light(0, 1.6, -2, 0x60a0ff, 4, 5);
    L.litter('case', 0.9, -2.2, 0.3); L.litter('duffel', -1.1, 2.2, 1.4);
  },

  tent(L, look) {
    const sar = look === 'sarasti', dark = look === 'dark';
    L.inside(3, { speed: 0.6, reach: 1.5, surface: 'soft' }); L.circle = 2.3; L.area(-3, 3, -3, 3); L.amb = 'tent'; L.noContact = true;
    L.extra('blister', { r: 3.2, h: 3.0, tint: sar ? [0.5, 0.45, 0.48] : dark ? [0.6, 0.6, 0.65] : [0.95, 0.9, 0.82] });
    L.cyl('rubber', 0, -0.2, 0, 3.3, 0.2, { n: 40, tint: 0x50545a, tile: 1.5 });
    L.mark('me', 0, 1.3, N, sar ? {} : { eye: 1.2 });
    if (sar) {
      L.mark('him', 0, -1.2, S);
      L.holo = { x: 1.5, y: 1.6, z: -0.6, r: 0.45 };
      L.light(0, 2.5, 0.5, 0xff5040, 6, 7); L.light(-1.8, 1.2, -1.5, 0x6080ff, 2.5, 6);
      L.put('console', -1.9, -1.6, { ry: 0.9, s: 0.8, solid: false });
    } else {
      L.box('padding', -1.6, 0, 0.6, 0.9, 0.25, 2, { tint: 0x60708a, ry: 0.3, tile: 1 });
      L.litter('duffel', 1.8, 0.8, 1.2); L.litter('case', 1.7, -0.6, 0.4); L.litter('bulbs', -1.2, -1.4);
      const F = [0, 0.8];
      screenAt(L, 'w1', -1.6, 1.35, -1.3, ...F, { kind: 1, w: 1.1, h: 0.7, color: 0x70c0ff }); screenAt(L, 'w2', 1.6, 1.35, -1.3, ...F, { kind: 2, w: 1.1, h: 0.7, color: 0xffb060 }); screenAt(L, 'w3', 0, 1.45, -2.1, ...F, { kind: 3, w: 1.3, h: 0.8, color: 0x90e0c0 });
      L.mark('w1', -0.9, -0.6, [-1.6, -1.3], { look: [-1.6, 1.35, -1.3] }); L.mark('w2', 0.9, -0.6, [1.6, -1.3], { look: [1.6, 1.35, -1.3] }); L.mark('w3', 0, -1.0, N, { look: [0, 1.45, -2.1] });
      L.holo = { x: 0, y: 1.4, z: -1.2, r: 0.5 };
      L.light(0, 2.4, 0, dark ? 0x5070c0 : 0xffc890, dark ? 3 : 7, 7); L.light(0, 1.4, -1.2, 0x60a0ff, 3, 5);
    }
    L.focus = { x: 0, y: 1.4, z: -2 };
  },

  pens(L) {
    L.room(12, 10, 4.4, { wall: 'hull', tint: 0x70767e, tile: 3, floor: 'deck', ftint: 0x70767c, ftile: 2, ceil: 'greeble', ctint: 0x80848a, trim: 0x40444a, trimMat: 'metal', dress: 'works', surface: 'metal' });
    L.amb = 'pens';
    for (const [s, k] of [[-1, 'pen1'], [1, 'pen2']]) {
      L.put('cage', s * 2.3, -1.8);
      L.mark(k, s * 2.3, -1.8, [0, 3], { y: 1.7 - FLOAT });
      L.extra('field', { x: s * 2.3, y: 1.7, z: -1.8, s: 2.9, color: 0xff4030 });
      L.light(s * 2.3, 2.9, -1.0, 0xff8060, 9, 8);
      L.put('waldo', s * 4.6, -1.5, { y: 0.8, ry: s > 0 ? W : E, solid: false });
      L.put('tank', s * 5.2, -4.2); L.put('rack', s * 5.4, 1.5, s > 0 ? W : E);
      L.put('pipes', s * 2.5, -4.89, { y: 3.0 });
    }
    L.put('console', -3.6, 2.6, 2.4); L.put('console', 3.6, 2.6, -2.4);
    bar(L, 0, 4.35, 2, 0x8098c0, 8, 12);
    L.mark('me', 0, 3.2, N); L.focus = { x: 0, y: 1.7, z: -1.8 };
    L.holo = { x: 0, y: 1.6, z: 0.6, r: 0.4 };
  },

  void(L, look) {
    L.area(-5, 5, -5, 5); L.float = true; L.space = true; L.amb = 'void'; L.noContact = true;
    L.mark('me', 0, 0, N, { y: -FLOAT });
    L.extra('mind', { alien: look === 'alien' });
    L.extra('dust', { n: 900, r: 30, color: look === 'alien' ? 0xff8060 : 0x90a8ff });
    L.focus = { x: 0, y: 0, z: -20 };
  },

  hull(L) {
    L.area(-5, 5, -34, 4); L.amb = 'eva'; L.surface = 'metal'; L.speed = 0.85; L.reach = 3; L.float = false; L.eva = true; L.noContact = true;
    const R = 16; L.height = x => Math.sqrt(R * R - x * x) - R;
    L.cyl('shell', 0, -R - 40, -15, R, 80, { rx: PI / 2, n: 64, tile: 8, tint: 0xa0a8b0 });
    for (const z of [8, -10, -28, -46]) L.cyl('metal', 0, -R - 0.4, z, R + 0.12, 0.8, { rx: PI / 2, n: 64, tint: 0x50565e });
    // walkway
    for (let z = 4; z > -34; z -= 4) { L.box('tread', 0, -0.02, z - 2, 1.6, 0.06, 3.8, { tint: 0x80868c, tile: 1.2 }); for (const s of [-1, 1]) L.box('glow', s * 0.85, 0, z - 2, 0.05, 0.05, 0.4, { tint: 0x204060 }); }
    L.box('hull', 0, -0.5, 6.5, 5, 4, 3, { tint: 0x9098a0 }); L.put('hatch', 0, 4.99, { ry: N });
    L.light(0, 3, 3.5, 0xffa060, 12, 12);
    const r = rng(3);
    for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, x = s * r.range(3.2, 9), z = 2 - i * 2.6 + r.range(-1, 1); if (z < -24 && Math.abs(x) < 6) continue; L.put(r.pick(['machine', 'crate', 'rack', 'crate']), x, z, { y: L.height(x) - 0.2, rz: -Math.asin(x / R), ry: 0, s: r.range(0.7, 1.2), solid: Math.abs(x) < 6 ? 0.8 : false }); }
    L.put('gun', -6.5, -14, { y: L.height(6.5) - 0.2, rz: 0.42, ry: 0.6, s: 1.3 }); L.put('gun', 7, -6, { y: L.height(7) - 0.2, rz: -0.45, ry: -0.8, s: 1.3 });
    L.put('strut', 8, -24, { y: -2.5, rz: -0.5 }); L.put('strut', -8, -2, { y: -2.5, rz: 0.5 });
    L.put('wreck', 3.5, -38, { y: 2.2, ry: 0.5, s: 1.3, solid: false });
    for (let i = 0; i < 8; i++) L.put('debris', r.range(-8, 10), r.range(-46, -32), { y: r.range(2, 10), rx: r() * 3, ry: r() * 3, s: r.range(0.3, 0.7), solid: false });
    L.emit('sparks', 3, 2.5, -36, 1.5); L.light(1, 4, -30, 0xff7040, 25, 18, { flicker: true });
    L.mark('lock', 0, 2.5, N); L.mark('mid', 0, -14, N); L.mark('near', 0, -26, [0.5, -31]);
    L.mark('wreck', -1.5, -30.5, [0, -26], { y: 0.8, pose: 'float' }); L.mark('away', 14, -60, [30, -90], { y: 8 });
    L.extra('crown', { x: -260, y: 160, z: -520, s: 22 });
    L.extra('herd', { n: 8, x: 200, y: -200, z: -700, r: 600, s: 3 });
    L.view('kiss', -260, 160, -520);
    L.focus = { x: -100, y: 60, z: -300 };
    for (let i = 0; i < 10; i++) { const x = r.range(-1.5, 1.5) + (i % 2 ? 2.2 : -2.2), z = -i * 3; L.decal(r.pick(['burn', 'scuff', 'access', 'hazard']), x, L.height(x) + 0.03, z, r.range(1, 2), 0.7, [x / R, 1, 0], r() * 6); }
  },

  pod(L) {
    L.inside(2.6, { surface: 'metal' }); L.area(-1.5, 1.5, -2, 2); L.amb = 'pod'; L.noContact = true;
    L.extra('capsule', {});
    L.mark('me', 0, 0.6, N, { eye: 1.2 });
    L.extra('planet', { tex: 'earth', x: 4, y: 3, z: -160, r: 14, clouds: true });
    L.light(0.8, 1.8, 0, 0xffb080, 3, 5); L.light(-0.8, 1.0, -0.8, 0x6090ff, 3, 5);
    L.focus = { x: 2, y: 2, z: -160 };
    L.holo = { x: -0.7, y: 1.2, z: -0.6, r: 0.25 };
  },
};

export const SET_NAMES = Object.keys(SETS);
export function buildLayout(set, look = 'default') {
  const L = new Layout(set, look);
  if (!SETS[set]) throw new Error('Unknown set ' + set);
  SETS[set](L, look);
  L.env = lookFor(set, look);
  for (const [t, on] of Object.entries(L.tags || {})) L.toggle(t, on);
  return L;
}
