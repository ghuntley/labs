// Inside Red Coast Base: the monitoring and transmission halls.
import * as THREE from '../gfx/three.js';
import { PI, N, E, W, win, entry, item, frame, rng, smooth } from './common.js';
import { sign, lie, wallSign, strip, tube, bundle, tray, guide, pendant, batten, dado, frameBays, duct, sheets, stack, floorLine } from './redcoast_kit.js';
import { Land, conifers, fbm, ridged, cloudDeck } from './redcoast_land.js';
import { floorMark } from '../gfx/marks.js';

const WARM = 0xffc890, GREEN = 0x60ff90, AMBER = 0xffa040;
const ENAMEL = 0x7d8c84, SLATE = 0x66727c, SAGE = 0x8a9480;
const HALL = { wall: 'plaster', wc: 0xb4b2a4, floor: 'terrazzo', fc: 0x6e706a, ceil: 'concrete', cc: 0x77776f, trim: null };
const reels = (S, list) => S.tick((dt, t) => list.forEach((m, i) => { const P = m.obj.userData.parts, v = Math.sin(t * 0.7 + i * 2) > -0.3 ? 3 : 0; if (P.reell) { P.reell.rotation.z -= dt * v; P.reelr.rotation.z -= dt * v * 1.3; } }));
const loc = (x, z, a, lx, lz) => [x + lx * Math.cos(a) + lz * Math.sin(a), z - lx * Math.sin(a) + lz * Math.cos(a)];

// An operator's desk with live traces in its tubes.
function desk(S, x, z, a = 0, i = 0, { c = ENAMEL, chair = true, glow = 1.3 } = {}) {
  S.prop('rcdesk', x, z, a, c, { glow: glow / 1.3 });
  [-0.62, -0.18].forEach((o, j) => { const [X, Z] = loc(x, z, a, o, -0.068); sign(S, 'scope' + ((i + j * 2 + (i >> 1)) % 4), X, 1.285, Z, 0.25, a, { round: true, glow, tilt: 0.077 }); });
  if (chair) { const [X, Z] = loc(x, z, a, 0, 1.0); S.prop('rcchair', X, Z, a + PI + (chair === true ? ((i % 3) - 1) * 0.25 : 0), undefined, { solid: false }); }
  if (i % 2) { const [X, Z] = loc(x, z, a, 0.25, 0.3); S.on('rcheadset', X, 0.78, Z, a + i); } else { const [X, Z] = loc(x, z, a, 0.3, 0.28); S.on('mug', X, 0.78, Z, i); }
  const [X, Z] = loc(x, z, a, -0.1, 0.3); lie(S, i % 2 ? 'pap1' : 'pap3', X, 0.782, Z, 0.2, a + 0.2);
}
// A run of equipment racks from (x,z) along direction a (their fronts face a).
function racks(S, x, z, a, n, { c = SLATE, seed = 0, top = 3.2, kinds } = {}) {
  const [cx, cz] = loc(x, z, a, (n - 1) * 0.38, 0); S.solid(cx, cz, n * 0.76, 0.66, a);
  for (let i = 0; i < n; i++) {
    const [X, Z] = loc(x, z, a, i * 0.76, 0); S.prop(kinds?.[i] || 'rcrack' + (1 + (i + seed) % 3), X, Z, a, c, { solid: false });
    if (!S.dry && top && i % 2 === 0) { const [P, Q] = loc(X, Z, a, 0.15, -0.15), [P2, Q2] = loc(X, Z, a, 0.3, -0.1); bundle(S.k, [[P, 2.1, Q], [P, 2.5, Q], [P2, top - 0.2, Q2], [P2, top + 0.05, Q2]], 4, 0.016, 0.06, i + seed); }
  }
}
// Lamps on a board that come and go.
function blinkers(S, list, gain = 2) {
  S.after(() => {
    const g = new THREE.PlaneGeometry(1, 1), m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(gain, gain, gain) }), list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), R = rng(list.length), ph = list.map(() => [R() * 50, R.range(0.3, 2.5)]), C = new THREE.Color();
    list.forEach(([x, y, z, a, s], i) => { q.setFromEuler(new THREE.Euler(0, a, 0)); m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s))); m.setColorAt(i, C.set(0)); });
    m.name = 'glowlamps'; S.group.add(m); let last = -1;
    S.ticks.push((dt, t) => { const k = Math.floor(t * 6); if (k === last) return; last = k; list.forEach((l, i) => { const [p, f] = ph[i], on = Math.sin(t * f + p) + Math.sin(t * f * 0.37 + p * 3) > 0.2; m.setColorAt(i, C.set(l[5]).multiplyScalar(on ? 1 : 0.04)); }); m.instanceColor.needsUpdate = true; });
  });
}
// The mimic board, its lamps alive. (x,y,z) centre, w wide.
function mimicBoard(S, x, y, z, w, a, out) {
  const h = w / 2; sign(S, 'mimic', x, y, z, w, a, { frame: 0x24282a, depth: 0.12, c: 0xd0d0d0 });
  const P = (px, py, s, c) => { const [X, Z] = loc(x, z, a, (px / 1024 - 0.5) * w, 0.13); out.push([X, y + (0.5 - py / 512) * h, Z, a, s * w / 1024, c]); };
  for (let i = 0; i < 6; i++) { const cx = 90 + i * 168; for (let j = 0; j < 4; j++) P(cx - 33 + j * 22, 189, 13, j === 3 ? 0xff3020 : 0x50ff80); for (let j = 0; j < 3; j++) P(cx + 25, 333 + j * 62, 20, (i + j) % 4 ? 0xffa030 : 0xff3020); }
}
// A heavy steel door surround.
function blastDoor(S, r, s, at) {
  if (S.dry) return; const [x, z, a] = S.side(r, s, at);
  S.k.at(x, 0, z, a, k => { for (const q of [-1, 1]) k.box('steel', 0x5a625c, q * 0.68, 0, 0.08, 0.2, 2.4, 0.16); k.box('steel', 0x5a625c, 0, 2.25, 0.08, 1.56, 0.22, 0.16, { skip: '' }); for (let i = 0; i < 8; i++) k.box('matte', i % 2 ? 0x151515 : 0xc09a20, -0.7 + i * 0.2, 0.003, 0.4, 0.2, 0.004, 0.3, { skip: 'bfklr' }); });
}
// Punched tape spilling to the floor and wandering off.
function spill(S, x, y, z, dx, dz, seed = 1) {
  const R = rng(seed), pts = [[x, y, z], [x + dx * 0.15, y * 0.8, z + dz * 0.15], [x + dx * 0.25, 0.02, z + dz * 0.25]];
  for (let i = 1; i < 7; i++) pts.push([x + dx * (0.25 + i * 0.13) + R.range(-0.25, 0.25), 0.012 + (i % 2) * 0.02, z + dz * (0.25 + i * 0.13) + R.range(-0.25, 0.25)]);
  strip(S, 'tape', pts, 0.03, { side: [-dz, 0.3, dx], len: 0.5 });
}
function noticeBoard(S, r, s, at, y, w = 1.6, seed = 1) {
  if (S.dry) return; const [x, z, a] = S.side(r, s, at), R = rng(seed), h = w * 0.62;
  S.k.at(x, y, z, a, k => { k.box('wood', 0x8a6a4a, 0, -h / 2 - 0.04, 0.015, w + 0.08, h + 0.08, 0.03, { skip: 'k' }); k.box('fabric', 0x4a5a48, 0, -h / 2, 0.03, w, h, 0.01, { skip: 'k' }); });
  const n = Math.floor(w / 0.3);
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { if (R() < 0.15) continue; const [X, Z] = loc(x, z, a, -w / 2 + (i + 0.5) * w / n, 0.045 + i * 0.001); sign(S, R.pick(['pap0', 'pap1', 'pap3', 'pap2', 'pap5', 'pap3']), X, y + (j - 0.5) * h * 0.48 + R.range(-0.03, 0.03), Z, 0.24, a, { roll: R.range(-0.06, 0.06) }); }
}
function clockAt(S, n, x, y, z, a, d = 0.5) { if (S.dry) return; S.k.at(x, y, z, a, k => k.geo('satin', 0x2a2a2a, new THREE.CylinderGeometry(d * 0.54, d * 0.54, 0.07, 24).rotateX(PI / 2), 0, 0, 0.035)); const [X, Z] = loc(x, z, a, 0, 0.075); sign(S, n, X, y, Z, d, a, { round: true }); }
// A shallow instrument housing on a wall for a lit picture.
function wallScreen(S, n, x, y, z, w, a, { h, glow = 1.2, c = 0x2c3230 } = {}) {
  if (S.dry) return; h ||= w / 1.5;
  S.k.at(x, y, z, a, k => { k.box('satin', c, 0, -h / 2 - 0.1, 0.1, w + 0.2, h + 0.2, 0.2, { skip: 'k' }); k.box('satin', c, 0, h / 2 + 0.08, 0.25, w + 0.3, 0.05, 0.5, { skip: 'k' }); for (const s of [-1, 1]) k.box('satin', c, s * (w / 2 + 0.1), -h / 2 - 0.1, 0.2, 0.05, h + 0.2, 0.4, { skip: 'k' }); });
  const [X, Z] = loc(x, z, a, 0, 0.205); sign(S, n, X, y, Z, w, a, { h, glow });
}
function thermosCorner(S, x, z, a) {
  S.solid(x, z, 1.0, 0.5, a); S.need.add('thermos').add('mug'); if (S.dry) return;
  S.k.at(x, 0, z, a, k => { k.box('wood', 0x9a7a58, 0, 0.7, 0, 1.0, 0.04, 0.5, { skip: '' }); k.box('wood', 0x9a7a58, 0, 0.2, 0, 0.95, 0.03, 0.45, { skip: '' }); for (const i of [-1, 1]) for (const j of [-1, 1]) k.box('wood', 0x7a5a40, i * 0.46, 0, j * 0.21, 0.05, 0.7, 0.05); });
  [[-0.3, 0], [-0.12, -0.1], [0.05, 0.05]].forEach(([o, p], i) => { const [X, Z] = loc(x, z, a, o, p); S.on('thermos', X, 0.74, Z, i * 2); });
  for (let i = 0; i < 3; i++) { const [X, Z] = loc(x, z, a, 0.25 + (i % 2) * 0.12, -0.1 + i * 0.1); S.on('mug', X, 0.74, Z, i); }
}

// ---------------------------------------------------------------- monitoring
export function monitor(S, night) {
  S.setMood(night ? 'dark' : 'dim', night ? { fog: 0.012, sun: '#8098c0', exp: 1.9, wet: 0.12, field: 4 } : { fog: 0.008, sun: '#a8b8d0', sunK: 0.6, exp: 1.6, wet: 0.06, field: 3.4, amb: 0.6, sat: 1.1 });
  S.style('works', 0.3);
  const r = S.room(14, 12, 4.2, { ...HALL, cz: 0.5 }), k = S.k, lamps = [], dim = night ? 0.75 : 1;
  // r spans x -7..7, z -5.5..6.5
  dado(S, r, { c: 0x5f7f78, line: 0x34484a });
  frameBays(S, r, [-2.45, 2.45, -5.9, 5.9], { c: 0x8e8e86, sides: 's' });
  if (!S.dry) { k.box('concrete', 0x8e8e86, 0, 3.8, 0.5, 14, 0.4, 0.36, { skip: 't' }); for (const s of [-1, 1]) k.box('concrete', 0x8e8e86, s * 6.9, 0, 0.5, 0.2, 3.8, 0.4); }

  // the front wall: a continuous bench of desks under the plotting boards
  if (!S.dry) {
    k.box('satin', 0x3a4442, 0, 0, -5.2, 11, 1.5, 0.6); k.box('satin', 0x2e3634, 0, 1.5, -5.38, 11, 2.3, 0.24);
    k.box('plate', 0x777777, 0, 0, -3.75, 10.6, 0.012, 1.5, { skip: 'b' });
    k.box('satin', 0x4a5450, 0, 3.72, -5.1, 11.2, 0.12, 0.8, { skip: '' });
  }
  const xs = [-3.6, -1.2, 1.2, 3.6];
  xs.forEach((x, i) => { desk(S, x, -4.4, 0, i + (night ? 1 : 0), { glow: night ? 1.5 : 1.2, chair: 'set' }); if (!S.dry && i < 3) { k.box('satin', ENAMEL, x + 1.2, 0, -4.6, 0.36, 1.5, 0.5); sign(S, 'pan' + (i * 2 + 1), x + 1.2, 1.15, -4.345, 0.32, 0, { h: 0.5, sub: [0, 0, 0.33, 1] }); } });
  S.solid(0, -4.9, 11, 1.2);
  for (const s of [-1, 1]) { S.prop('rcrack' + (s > 0 ? 1 : 3), s * 5.05, -4.5, 0, SLATE, { solid: false }); }
  S.light(-2.4, 1.5, -3.5, GREEN, 4.5, 0.8, { p: 6 }); S.light(2.4, 1.5, -3.5, GREEN, 4.5, 0.8, { p: 6 });
  wallScreen(S, night ? 'term1' : 'scope1', 0, 2.65, -5.26, 2.7, 0, { h: 1.6, glow: night ? 1.3 : 1.1 });
  frame(S, 'tune', 0, 2.65, -4.95, 1.4, 0.85);
  wallScreen(S, 'skyplot', -3.5, 2.65, -5.26, 2.5, 0, { h: 1.6, glow: 1.1 * dim }); wallScreen(S, 'status', 2.75, 2.65, -5.26, 1.5, 0, { h: 1.5, glow: 0.6 * dim });
  wallScreen(S, 'term0', 4.4, 2.85, -5.26, 1.1, 0, { h: 0.82, glow: 1.1 });
  sign(S, 'lamp0', 4.4, 2.1, -5.25, 1.2, 0, { glow: 1.2 });
  S.light(-3.5, 2.6, -4.2, 0x60b0d0, 5, 0.6, { p: 4, real: false });

  // west: the tape store and main computer
  const M = []; for (let i = 0; i < 5; i++) M.push(S.live('mf' + i, 'mainframe', -5.6, 0, -2.5 + i, E)); S.solid(-5.9, -0.5, 1.4, 5);
  reels(S, M);
  if (!S.dry) { k.box('satin', 0x4a5450, -6.5, 0, -0.5, 1, 2.3, 5.2); k.box('satin', 0x3a4442, -5.75, 2.0, -0.5, 1.0, 0.3, 5.1, { skip: '' }); for (let i = 0; i < 5; i++) sign(S, 'lamp' + (i % 2), -5.245, 2.15, -2.5 + i, 0.8, E, { glow: 0.9 * dim, h: 0.18 }); }
  tray(k, -6.2, -5.4, -6.2, 6.4, 3.1, 4.2, 0.5, 3); tray(k, -6.2, -2.2, 6.2, -2.2, 3.35, 4.2, 0.4, 4);
  if (!S.dry) for (let i = 0; i < 5; i++) bundle(k, [[-6, 2.3, -2.5 + i], [-6.05, 2.7, -2.45 + i], [-6.2, 3.15, -2.3 + i]], 4, 0.018, 0.07, 20 + i);
  S.prop('rccomputer', -6.55, 3.6, E, SLATE); S.prop('rcpunch', -6.6, 4.75, E, SLATE); spill(S, -6.45, 1.04, 4.75, 1.3, 0.5, 3);
  S.prop('rctapetrolley', -5.3, 5.9, 0.1, ENAMEL);
  racks(S, -6.6, -3.6, E, 2, { seed: 1, top: 3.1 });

  // east: receiver racks, recorders and the cooled front end
  racks(S, 6.6, 1.9, W, 9, { seed: 2, top: 3.1, c: SAGE });
  tray(k, 6.5, -5.4, 6.5, 6.4, 3.1, 4.2, 0.5, 5);
  S.prop('dewar', 6.3, 2.9, PI); S.prop('dewar', 6.3, 3.9, PI);
  if (!S.dry) { tube(k, 'metal', 0xb87333, [[5.6, 1.9, 2.9], [5.5, 2.4, 2.9], [6.4, 2.8, 2.9], [6.9, 2.8, 2.9]], 0.035, { n: 6 }); tube(k, 'metal', 0xb87333, [[5.6, 1.9, 3.9], [5.5, 2.4, 3.9], [6.4, 2.8, 3.9], [6.9, 2.8, 3.9]], 0.035, { n: 6 }); k.box('satin', 0x8a1a14, 6.9, 1.2, 3.4, 0.1, 0.1, 2.4, { skip: '' }); }
  sign(S, 'warn', 6.98, 2.2, 3.4, 0.5, W);
  S.prop('rcrecorder', 4.6, -1.6, -1.9, ENAMEL); S.prop('rcrecorder', 4.9, -0.5, -1.6, ENAMEL);

  // the analysis island
  S.prop('rctyper', 3, 0.9, -0.6, 0x8a8c80); spill(S, 2.75, 0.9, 0.75, -0.6, 1.2, 5);
  desk(S, -3.4, 3.9, E, 5, { c: SAGE, glow: 1.1 * dim, chair: 'set' });
  if (!night) S.extra('soldier67', -2.65, 3.9, W, 'sit');
  stack(k, -3.5, 0, 5.3, 12, { seed: 4 }); stack(k, -3.1, 0, 5.35, 7, { seed: 5, a: 0.3 }); S.solid(-3.3, 5.3, 0.8, 0.45);
  if (!S.dry) { bundle(k, [[-3.9, 0.03, 3.9], [-4.6, 0.03, 3.6], [-5.6, 0.03, 2.6], [-6.2, 0.05, 2.1]], 4, 0.02, 0.06, 8); k.box('matte', 0x1c1c1c, 4.6, 0, 1.3, 3.2, 0.03, 0.3, { ry: 0.25 }); }
  S.prop('rcbench', 5.0, 6.05, PI, ENAMEL);

  // duty desk
  S.prop('wooddesk', -1.5, 1.2, 0); S.on('desklamp', -2, 0.785, 1.0, 0.5); S.light(-1.9, 1.5, 1.2, WARM, 5, 1, { p: 7 });
  S.on('rotary', -1.0, 0.785, 1.02, -0.3); S.on('mug', -1.75, 0.785, 1.38); sheets(S, -1.15, 0.787, 1.3, 4, 0.12, 3); stack(k, -2.55, 0, 1.2, 9, { c: [0x8a6a44, 0x6a2a24, 0x2a4060], w: 0.26, d: 0.34, t: 0.045 });
  S.prop('rcchair', -1.5, 0.45, 0.2, undefined, { solid: false });

  // overhead
  duct(k, -7, 5.6, 7, 5.6, 3.72, 0.6, 0.34); if (!S.dry) { S.pipes(-7, 3.55, -3.6, 7, -3.6, 3); }
  const lit = night ? 0.35 : 1;
  batten(S, -1.2, 4.2, -1.3, 0xe4ece0, { drop: 0.75, r: 8, p: night ? 3 : 9, i: night ? 0.5 : 1, gain: night ? 1.5 : 3 });
  batten(S, 3.6, 4.2, -1.3, 0xe4ece0, { drop: 0.75, r: 8, p: 8, on: !night });
  batten(S, -3.4, 4.2, 2.6, 0xe4ece0, { drop: 0.75, r: 8, p: 7, on: !night }); batten(S, 3.6, 4.2, 2.4, 0xe4ece0, { drop: 0.75, r: 8, p: night ? 3 : 8, i: 0.9 * (night ? 0.6 : 1), gain: night ? 1.5 : 3 });
  S.light(-4.6, 1.8, 0, AMBER, 4, 0.5 * lit + 0.2, { p: 3, real: night }); S.light(5.6, 1.8, -2, AMBER, 4, 0.6, { p: 3, real: false });

  // south wall
  entry(S, r, 's', 10, { c: 0x4a5a50, to: 0 }); blastDoor(S, r, 's', 10);
  wallSign(S, r, 's', 7, 3.3, 'slogan4', 4.2, { frame: 0x3a2a20 });
  clockAt(S, night ? 'clock2' : 'clock3', 1.2, 2.3, 6.5, PI, 0.55); clockAt(S, 'clock', 5.0, 2.8, 6.5, PI, 0.45);
  thermosCorner(S, 0.6, 6.2, PI);
  S.prop('rcextinguisher', 1.9, 6.35, 0, undefined, { solid: false });
  noticeBoard(S, r, 's', 3, 1.7, 1.8, 2); if (night) wallSign(S, r, 's', 5.9, 1.75, 'pap3', 1.0, { frame: 0x2a2420, h: 1.25 });
  for (let i = 0; i < 6; i++) floorLine(k, -4.9, -3 + i, -4.9, -2.4 + i);
  if (!S.dry) { floorMark(k, 'scuff', 0, 0.003, -2.5, 3, 2, 0, 0.5); }
  for (let i = 0; i < 18; i++) lamps.push([-5.2 + (i % 9) * 1.3 + (i > 8 ? 0.3 : 0), 3.66, -5.25, 0, 0.07, [0xff3020, 0x50ff80, 0xffa030][i % 3]]);
  blinkers(S, lamps);

  if (night) {
    S.spot('decoder', 1.2, -4.1, 1.3); S.spot('hide', -5.2, -0.5, 1.4); item(S, 'wipe', 'book', -1.4, 0.785, 1.25, 0.3, 0x6a2a24); S.spot('buffer', 3, 0.9, 1.1);
    S.extra('soldier67', -3.6, -3.65, N, 'sit', { slump: true });
    S.start(-0.8, -2.4, N);
  } else {
    item(S, 'log', 'book', -1.4, 0.785, 1.25, 0.3, 0x6a2a24); S.spot('dish2', 3.6, -4.1, 1.3);
    wallSign(S, r, 's', 5.9, 1.75, 'pap3', 1.0, { frame: 0x2a2420, h: 1.25 }); S.spot('sched', -1.1, 6.35, 1.7);
    S.extra('soldier67', -3.6, -3.65, N, 'sit'); S.extra('corpsf', 1.2, -3.65, N, 'sit'); S.extra('soldier67', -4.7, -1.6, W, 'idle');
    S.start(1, 3.2, N); S.mark('a', 0.2, 1.4); S.mark('b', 1.8, 1.6);
  }
  S.cam('open', [5.4, 2.9, 5.6], [-1.2, 1.3, -2.8], 54); S.L.amb = 'hum';
}

// ---------------------------------------------------------------- transmission
export function transmit(S, dawn) {
  S.setMood(dawn ? 'dawn' : 'sunset', { az: 180, el: dawn ? 6 : 7, inside: 1, fog: 0.0005, fall: 0.002, field: 2.6, fieldH: 6, amb: dawn ? 0.6 : 0.7, exp: 1.3, disc: 0, sunK: 1.5, cloud: 0.35 });
  S.suns = [[dawn ? 5 : 8, 0, 2.2, dawn ? '#ffb080' : '#ff7a40']]; S.skyAz = 180; S.style('works', 0.3);
  const r = S.room(14, 12, 4.6, { ...HALL, cz: 1.5, wc: 0xa8a698, floor: 'floor', fc: 0x77786f, holes: { n: [win(7, 9, 1.7, 3.6)] } }), k = S.k, lamps = [];
  // r spans x -7..7, z -4.5..7.5
  dado(S, r, { c: 0x58706a, line: 0x2e3e3c, h: 1.3 });
  frameBays(S, r, [-4.9, 4.9], { c: 0x86867e, w: 0.45, d: 0.5, pil: 0.3 }); frameBays(S, r, [1.6, 4.6], { c: 0x86867e, along: 'x', w: 0.4, d: 0.45, pil: 0.25 });
  if (!S.dry) {
    // deep reveal and a blast lintel round the window
    k.box('concrete', 0x8a8a82, 0, 3.6, -4.3, 10, 0.5, 0.4, { skip: 'k' }); k.box('concrete', 0x8a8a82, 0, 1.58, -4.35, 9.4, 0.12, 0.3, { skip: 'k' });
    for (const s of [-1, 1]) k.box('concrete', 0x8a8a82, s * 4.7, 0, -4.3, 0.4, 3.6, 0.4);
    for (let i = 0; i < 6; i++) k.box('metal', 0x2a2c2c, -4.5 + 0.75 + i * 1.5, 3.25, -4.55, 1.5, 0.04, 0.06, { raw: true, skip: '' });
  }
  [-3.6, -1.2, 1.2, 3.6].forEach((x, i) => { desk(S, x, -3.8, 0, i + 2, { chair: i === 2 ? false : 'set', c: 0x74867c }); if (!S.dry && i < 3) { k.box('satin', 0x74867c, x + 1.2, 0, -4.0, 0.36, 1.5, 0.5); sign(S, 'pan' + [3, 7, 0][i], x + 1.2, 1.15, -3.745, 0.32, 0, { h: 0.5, sub: [0, 0, 0.33, 1] }); } });
  S.light(-2.4, 1.5, -3.0, GREEN, 4.5, 0.7, { p: 4 }); S.light(2.4, 1.5, -3.0, GREEN, 4.5, 0.7, { p: 4 });
  S.prop('rckeydesk', 1.2, -2.6, 0, 0x6c7a70); S.spot('press', 1.2, -2.6, 1.0);
  if (!S.dry) { for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; k.box('matte', i % 2 ? 0x1a1a1a : 0xc09a20, 1.2 + Math.cos(a) * 0.62, 0.003, -2.6 + Math.sin(a) * 0.62, 0.3, 0.004, 0.08, { ry: -a + PI / 2, skip: 'bfklr' }); } bundle(k, [[1.2, 0.1, -2.85], [1.25, 0.03, -3.1], [1.3, 0.05, -3.5]], 3, 0.02, 0.05, 2); }
  sign(S, 'p_on', 0, 3.86, -4.09, 1.5, 0, { glow: 0.3, frame: 0x222222, depth: 0.03 });

  // the view from the window
  S.need.add('bigdish').add('rcmast');
  if (!S.dry) {
    const g = (x, z) => { const d = -z; const v = -110 + (fbm(x * 0.004, z * 0.004, 4) - 0.5) * 80; const side = smooth(0.25, 0.9, Math.abs(x) / Math.max(d, 50)); return v + smooth(500, 2600, d) * (150 + Math.max(0, fbm(x * 0.0008 + 3, z * 0.0012, 5) - 0.38) * 1100 + ridged(x * 0.002, z * 0.002, 3) * 90) * (0.6 + side * 0.8) + (1 - smooth(20, 90, d)) * 140; };
    new Land(S, g, { wood: 0x2a3020, wood2: dawn ? 0x4a4030 : 0x7a5424, crag: 0xa09890 }).grid({ cx: 0, cz: -300, n: 150, core: 200, size: 7000, lay: (x, y, z, ny, o) => { o[0] = 0.8; o[3] = dawn ? 1 - smooth(0.5, 0.56, fbm(x * 0.006 + 4, z * 0.006, 3)) : 1; } });
    conifers(S, 2500, -900, -1300, 900, -100, g, { s: 2, tint: dawn ? 0x808890 : 0xb0a080, avoid: dawn ? (x, z) => fbm(x * 0.006 + 4, z * 0.006, 3) > 0.53 : undefined });
    if (dawn) cloudDeck(S, -85, { amp: 60, scale: 1500, lit: 0xffb8a0, dark: 0x40486a, cover: 0.35, cz: -1500 });
    S.prop('bigdish', 105, -150, 2.9, undefined, { y: -26, solid: false, s: 1.5 }); k.cyl('concrete', 0x777777, 105, -170, -150, 26, 144, { r2: 18, n: 20 });
    S.prop('rcmast', -90, -110, 0, undefined, { y: -30, solid: false, s: 1.6 });
  }
  frame(S, 'sun', 0, 2.6, -4.4, 3.4, 0.75, PI, { sky: true });
  S.cam('track', [0, 2.2, -0.5], [0, 2.75, -4.4], 40);

  // west: power. Switchboards, then the amplifier stages behind a mesh guard.
  for (let i = 0; i < 4; i++) S.prop('rcswitchgear', -6.65, -2.6 + i * 1.08, E, 0x5e6a66);
  if (!S.dry) {
    for (let i = 0; i < 3; i++) k.box('metal', 0xc07040, -6.75, 2.55 + i * 0.12, -1, 0.02, 0.07, 4.6, { skip: '' });
    for (let i = 0; i < 5; i++) k.box('gloss', 0x6a2a1a, -6.85, 2.5, -3 + i, 0.2, 0.4, 0.06);
    sign(S, 'warn', -6.98, 3.3, -1, 0.6, E); k.box('matte', 0x1a1a1a, -5.9, 0.003, -1, 0.8, 0.012, 4.4);
  }
  for (const z of [2.9, 5.9]) S.prop('rcklystron', -5.9, z, E, 0x56645e, { solid: false });
  guide(k, [[-5.9, 2.95, 2.05], [-5.9, 3.75, 2.05], [-5.9, 3.75, -4.5]]);
  guide(k, [[-5.9, 2.95, 5.05], [-5.9, 3.45, 5.05], [-5.4, 3.45, 5.05], [-5.4, 3.45, -4.5]]);
  if (!S.dry) {
    for (let z = 2; z <= 7.01; z += 1.25) k.box('satin', 0xb08a20, -4.9, 0, z, 0.06, 2.1, 0.06);
    for (const y of [0.1, 1.1, 2.05]) k.box('satin', 0xb08a20, -4.9, y, 4.5, 0.05, 0.05, 5, { skip: '' });
    if (!k.lo) for (let z = 2.1; z < 7; z += 0.16) k.box('metal', 0x555555, -4.9, 0.1, z, 0.012, 1.95, 0.012, { raw: true, skip: 'tb' });
    for (let i = 0; i < 3; i++) tube(k, 'satin', i % 2 ? 0x7a2a20 : 0x2a4a6a, [[-6.85, 0.3 + i * 0.25, 7.4], [-6.85, 0.3 + i * 0.25, 2]], 0.06, { n: 8, seg: 2 });
  }
  S.solid(-5.9, 4.5, 2.1, 5); sign(S, 'warn', -4.86, 1.5, 3.9, 0.5, E);
  S.light(-4.6, 2.2, 4.2, 0xff8040, 5, 0.7, { p: 6 });

  // east: the three computers and the coding racks
  const M = [0, 1, 2].map(i => S.live('mf' + i, 'mainframe', 6.55, 0, -1 + i, W)); S.solid(6.55, 0, 0.7, 3); reels(S, M);
  racks(S, 6.6, -2.0, W, 3, { seed: 1, top: 3.3 });
  S.prop('rccomputer', 6.55, 3.0, W, SLATE); S.prop('rcpunch', 6.6, 5.25, W, SLATE); spill(S, 6.45, 1.04, 5.25, -1.4, 0.4, 7);
  S.prop('rctyper', 5.9, 6.6, -2.4, 0x8a8c80);
  tray(k, 6.5, -4.4, 6.5, 7.4, 3.3, 4.6, 0.5, 6); tray(k, -4.6, 3.1, 6.4, 3.1, 3.6, 4.6, 0.45, 7);
  if (!S.dry) for (let i = 0; i < 4; i++) bundle(k, [[6.6, i < 3 ? 2 : 1.85, i < 3 ? -1 + i : 3], [6.6, 2.6, (i < 3 ? -1 + i : 3) + 0.1], [6.5, 3.35, (i < 3 ? -1 + i : 3) + 0.2]], 4, 0.018, 0.07, 40 + i);

  // an aisle of cabinets down the middle of the hall, the trench the operators work in
  racks(S, -2.38, 3.1, PI, 3, { seed: 0, top: 3.6, c: SAGE }); racks(S, -3.9, 3.78, 0, 3, { seed: 2, top: 0, c: SAGE });
  racks(S, 4.3, 3.1, PI, 3, { seed: 1, top: 3.6, c: SAGE }); racks(S, 2.78, 3.78, 0, 3, { seed: 0, top: 0, c: SAGE });

  // south wall
  mimicBoard(S, -2.6, 2.3, 7.49, 3.6, PI, lamps); blinkers(S, lamps, 1.6);
  S.light(-2.6, 2.4, 6.3, 0xffd0a0, 5, 0.6, { p: 5 });
  wallSign(S, r, 's', 4.4, 3.65, 'slogan2', 2.6, { frame: 0x3a2a20 });
  clockAt(S, dawn ? 'clock' : 'clock3', 3.2, 2.7, 7.5, PI, 0.6);
  noticeBoard(S, r, 's', 10.4, 1.6, 1.5, 5); S.prop('rcextinguisher', 1.9, 7.35, 0, undefined, { solid: false });
  thermosCorner(S, 4.6, 7.2, PI);
  entry(S, r, 's', 7.5, { c: 0x4a5a50, name: 'c', to: 3.5, side: 0.5 }); blastDoor(S, r, 's', 7.5);
  duct(k, -4.5, 6.2, 6, 6.2, 3.75, 0.6, 0.36);

  const p = dawn ? 0.6 : 1;
  pendant(S, 0, 4.6, -0.6, 0xffd8b0, { drop: 1.0, r: 9, p: 12 * p, s: 1.3 }); pendant(S, -3.2, 4.6, 0.2, 0xffd8b0, { drop: 1.0, r: 7, p: 8 * p, i: 0.8, s: 1.3 }); pendant(S, 3.2, 4.6, 0.2, 0xffd8b0, { drop: 1.0, r: 7, p: 8 * p, i: 0.8, s: 1.3, on: !dawn });
  pendant(S, 0.5, 4.6, 5.4, 0xffd8b0, { drop: 1.0, r: 7, p: 8 * p, i: 0.8, s: 1.3 });
  for (let i = 0; i < 8; i++) floorLine(k, -4.4 + i * 1.2, -1.9, -3.8 + i * 1.2, -1.9);
  const A = S.light(0, 3, 0, 0xff2010, 10, 0, { p: 20 }); let alarm = 0; S.onCmd = (c, a) => { if (a[0] === 'transmit') alarm = 1; };
  if (!S.dry) for (const s of [-1, 1]) { k.cyl('satin', 0x222222, s * 4.7, 2.9, -4.0, 0.1, 0.08); k.cyl('gloss', 0x801010, s * 4.7, 2.98, -4.0, 0.08, 0.16); }
  S.tick((dt, t, cam, fx) => { if (!alarm) return; A.k = 1 + Math.sin(t * 6) * 0.6; const beacon = 0.5 + 0.5 * Math.sin(t * 6); if (fx) { for (const s of [-1, 1]) fx.sprite(s * 4.7, 3.06, -3.95, 0.9, 0xff2010, 1.5 * beacon); fx.sprite(0, 3.85, -4.0, 1.6, 0xff2010, 0.5); } });
  if (dawn) { S.seat('g2', -3.6, -2.8, PI, null); S.L.cast.guard2 = 'g2'; S.extra('soldier67', 3.6, -3.05, N, 'sit', { slump: true }); S.start(1.2, -1.85, N, { fixed: true }); S.cam('press', [-0.9, 1.8, -2.9], [1.2, 1.3, -2.15], 45); lie(S, 'pap5', -3.3, 0.783, -3.5, 0.3, 0.3); }
  else {
    S.spot('power', -6.3, 0.64, 1.4); S.spot('freq', -1.2, -3.6, 1.3); S.spot('target', 3.6, -3.6, 1.3);
    S.extra('soldier67', -3.6, -3.05, N, 'sit'); S.extra('soldier67', 5.6, 3.0, E, 'idle'); S.start(0, 1.8, N); S.mark('a', -1.2, 0.2); S.mark('b', 1.3, 0.3);
  }
  S.cam('open', [4.6, 2.7, 2.3], [-1.5, 1.5, -3.2], 60); S.L.amb = 'hum';
}
