// How set pieces look: where small things rest, tapes and threads, work in progress,
// and the camera for photographs and conversations.
import { Mesh } from './gfx/mesh.js';
import { propMesh } from './gfx/props.js';
import { trs } from './gfx/gl.js';
import { CAST } from './cast.js';
import { DIMS } from './propdims.js';
import { STYLES } from './themes.js';
import { T } from './tuning.js';
import { speakerOf, subjectOf } from './pieces.js';
import { HUNG } from './maps.js';
import { clamp, damp, lerp, smooth, dist, rng } from './util.js';

const meshes = {};
function mesh(R, k, make) { if (!meshes[k]) { const m = new Mesh(256); if (R.q.surf) m.shaped(0.35); make(m); meshes[k] = R.mesh(m); } return meshes[k]; }
const tapeCase = R => mesh(R, 'tape', m => { m.set(null, '#d9a520', { rough: 0.4 }); m.box(-0.06, 0, -0.06, 0.06, 0.12, 0.06, 0); m.set(null, '#222222'); m.box(-0.065, 0.03, -0.03, 0.065, 0.09, 0.03, 0); });
const tapeBlade = R => mesh(R, 'blade', m => { m.set(null, '#e0b020', { rough: 0.4, emis: 0.25 }); m.box(-0.025, 0, 0, 0.025, 0.006, 1, 4); });
const pillar = R => mesh(R, 'pillar', m => { m.set('ash', undefined, { gain: 2.4 }); m.box(-1.1, -0.5, -1.2, 1.1, 14, 0); });
const slab = R => mesh(R, 'slab', m => { m.set('ash', undefined, { gain: 2.6 }); m.cyl(0, 0, 0, 0.42, 0.34, 0.8, 7); m.cyl(0, 0.8, 0, 0.36, 0.36, 0.06, 7); });

const canvas = R => mesh(R, 'canvas', m => {
  m.set('cloth', '#a08a68', { emis: 0.6 });
  m.grid(8, 6, (i, j) => { const u = i / 8, v = j / 6, sag = Math.sin(u * Math.PI) * 0.08; return [(u - 0.5) * 3, 0.5 + v * 2.6 - sag * v, -Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.08, 0, 0, 1, u * 4, v * 4]; });
  m.set(null, '#55585c', { metal: 0.8, rough: 0.4 });
  for (const s of [-1.52, 1.52]) { m.cyl(s, 0, 0, 0.03, 0.03, 3.2, 6); m.tube([[s, 3.1, 0], [s * 1.5, 0, -0.8]], 0.008, 3); m.tube([[s, 3.1, 0], [s * 1.5, 0, 0.8]], 0.008, 3); }
});

const plank = R => mesh(R, 'plank', m => { m.set('planks', '#8a6a48'); m.box(-0.75, -0.09, 0, 0.75, 0.09, 0.04, 0); m.set(null, '#333333', { metal: 1 }); for (const s of [-0.6, 0.6]) m.box(s - 0.015, -0.015, 0.04, s + 0.015, 0.015, 0.05); });
const hole = R => mesh(R, 'hole', m => { m.set(null, '#050505', { rough: 1 }); m.at(0, 0, 0, 0, 1, Math.PI / 2); m.cyl(0, 0, 0, 0.045, 0.045, 0.012, 10); m.set(null, '#8a847a', { rough: 1 }); m.cyl(0, -0.004, 0, 0.075, 0.06, 0.01, 9); m.pop(); });

// Someone going up on the rope. Once the work is done they carry on into the dark.
function hoist(V, g, s, k, dt, hand) {
  const R = V.R, o = s.obj, P = o.place || o, done = s.state === 'done', seated = !!CAST[s.rider]?.chair, ROPE = [0.16, 0.13, 0.09];
  const ally = g.allies.find(a => a.who === s.rider);
  if (ally) ally.bench = !!s.on || k > 0;
  if (done) { if (s.rise === undefined) return; s.rise += dt * (s.rise < 12 ? 3 : 8); if (s.rise > 70) { s.rise = undefined; return; } }
  else s.rise = damp(s.rise || 0, k * 7, 3, dt);
  const up = s.rise, sway = up > 0.2 ? Math.sin(V.time * 1.3 + s.i) * 0.25 : 0, yaw = P.yaw + sway, y = o.y + up, fx = Math.sin(yaw), fz = Math.cos(yaw);
  const aboard = !seated || !ally || ally.bench;
  if (o.prop) R.draw(propMesh(R, o.prop), trs(V.mat(), o.x, y, o.z, yaw), g.step === s && !s.on && !V.clean ? { rim: [1, 0.72, 0.35, 0.3] } : null);
  const knot = [o.x, y + (seated ? 2.1 : 1.6), o.z];
  if (s.rider === 'shroud') R.draw(propMesh(R, 'sleepbag', '#5a5a50'), trs(V.mat(), o.x, y + 0.2, o.z, yaw, 0.75, 1.3, 0.92));
  else if (s.rider && aboard) {
    const e = s.body ||= { who: s.rider, speed: 0, stT: 1 };
    Object.assign(e, { x: o.x - (seated ? 0 : fx * 0.1), y: y + (seated ? 0 : 0.02), z: o.z - (seated ? 0 : fz * 0.1), yaw, st: seated ? (up > 0.5 ? 'cheer' : 'move') : 'supine' });
    const f = V.person('h' + s.i, e, dt, { hidden: true });
    if (seated && up > 0.5 && f) {
      const h = f.joint('handR'), fl = 0.85 + 0.15 * Math.sin(V.time * 31);
      R.sprite(h[0], h[1] + 0.15, h[2], 0.25, 3, 8, 4, 1, 0); R.sprite(h[0], h[1] + 0.15, h[2], 0.9, 0.2, 1.2, 0.45, 0.4 * fl, 0);
      R.lamp(h[0], h[1] + 0.6, h[2], 10, 0.5 * fl, 2 * fl, 0.9 * fl, 0);
      if (Math.random() < dt * 30) V.sparks(h[0], h[1] + 0.15, h[2], 1, [1, 6, 2], 2.5, null, 0.7);
    }
  }
  if (aboard) for (const [a, b] of seated ? [[-0.3, 0], [0.3, 0]] : [[-0.3, -0.8], [0.3, -0.8], [-0.3, 0.8], [0.3, 0.8]]) cord(R, [o.x + a * fz + b * fx, y + (seated ? 0.6 : 0.18), o.z - a * fx + b * fz], knot, 0.012, ROPE, 1, 0);
  if (g.si >= s.i || done) cord(R, aboard ? knot : [o.x, o.y + 0.1, o.z], [o.x, o.y + 90, o.z], 0.022, ROPE, 1, 0);
  if (s.on) { const h = hand(); cord(R, h, [o.x, o.y + 30, o.z], 0.02, ROPE, 1, 0); }
  if (!done && up > 0.2 && !seated) R.lamp(o.x + 1, y + 2.2, o.z + 1, 7, 0.9, 0.95, 1.1, 0);
}

// A sash window built across a doorway, with a low wall beneath it. Local +z faces into the room.
const SILL = 0.7, INSET = 0.3;
const sashFrame = (R, G) => mesh(R, 'sash', m => {
  const w = G.w / 2, h = G.h, d = G.dep / 2, z = INSET;
  m.set('plaster', '#8f8a70'); m.box(-w, 0, -d, w, SILL - 0.05, d);
  m.set('tile', '#8a8c8c'); m.box(-w, 0, d, w, SILL - 0.12, d + 0.012, 16);
  m.set('siding', '#b4b0a8', { gain: 1.25 }); m.box(-w, 0, -d - 0.01, w, SILL - 0.05, -d, 32);
  m.set(null, '#d8d2c4', { rough: 0.5, gain: 0.7 });
  m.box(-w, SILL - 0.12, d, w, SILL - 0.05, d + 0.03, 16);
  m.box(-w, SILL - 0.05, -d - 0.04, w, SILL, d + 0.08, 0);
  // casing and the stiles of the sash
  for (const s of [-1, 1]) m.box(s < 0 ? -w : w - 0.1, SILL, z - 0.06, s < 0 ? -w + 0.1 : w, h, z + 0.06, 4 | 8);
  m.box(-w, h - 0.1, z - 0.06, w, h, z + 0.06, 8); m.box(-w, SILL, z - 0.06, w, SILL + 0.08, z + 0.06, 4);
  // curtains drawn back
  m.set('cloth', '#8a6a58');
  for (const s of [-1, 1]) m.grid(10, 4, (i, j) => { const u = i / 10, v = j / 4, x = s * (w + 0.35 - u * (0.5 - 0.12 * Math.sin(v * 3))); return [x, 0.5 + v * (h - 0.3), d + 0.14 + Math.sin(u * 15) * 0.035, Math.cos(u * 15) * 0.6 * s, 0, 0.8, u, v * 2]; });
  m.set(null, '#6a5a40', { metal: 0.8, rough: 0.4 }); m.tube([[-w - 0.45, h + 0.22, d + 0.14], [w + 0.45, h + 0.22, d + 0.14]], 0.015, 6);
});
const sashBars = (R, G) => mesh(R, 'bars', m => {
  const w = G.w / 2 - 0.1, y0 = SILL + 0.08, y1 = G.h - 0.1, mid = (y0 + y1) / 2, z = INSET;
  m.set(null, '#d8d2c4', { rough: 0.5, gain: 0.7 });
  m.box(-w, mid - 0.035, z - 0.04, w, mid + 0.035, z + 0.04, 0);
  for (const x of [-0.5, 0, 0.5]) m.box(x * w - 0.014, y0, z - 0.018, x * w + 0.014, y1, z + 0.018, 4 | 8);
  for (const y of [(y0 + mid) / 2, (mid + y1) / 2]) m.box(-w, y - 0.014, z - 0.018, w, y + 0.014, z + 0.018, 1 | 2);
});
const sashShards = (R, G) => mesh(R, 'shards', m => {
  const w = G.w / 2 - 0.1, y0 = SILL + 0.08, y1 = G.h - 0.1, r = rng(77), d = G.dep / 2, z = INSET, mid = (y0 + y1) / 2;
  m.set(null, '#d8d2c4', { rough: 0.6, gain: 0.7 });
  m.at(-w, mid, z, 0, 1, 0, -0.25); m.box(0, -0.03, -0.035, 0.4, 0.03, 0.035, 0); m.pop();
  m.at(w, mid, z, 0, 1, 0, 0.5); m.box(-0.3, -0.03, -0.035, 0, 0.03, 0.035, 0); m.pop();
  m.set(null, '#6f8290', { rough: 0.1, metal: 0.5, emis: 0.08 });
  const tooth = (a, b, c) => m.face3([a[0], a[1], z], [b[0], b[1], z], [c[0], c[1], z], [0, 0, 1]);
  for (let x = -w; x < w - 0.05;) { const s = Math.min(w - x, r.range(0.08, 0.22)); if (r() < 0.8) tooth([x, y0], [x + s, y0], [x + s * r(), y0 + r.range(0.04, 0.28)]); if (r() < 0.5) tooth([x, y1], [x + s, y1], [x + s * r(), y1 - r.range(0.04, 0.2)]); x += s; }
  for (const s of [-1, 1]) for (let y = y0; y < y1 - 0.05;) { const k = Math.min(y1 - y, r.range(0.1, 0.25)); if (r() < 0.75) tooth([s * w, y], [s * w, y + k], [s * (w - r.range(0.04, 0.26)), y + k * r()]); y += k; }
  for (let i = 0; i < 40; i++) {
    const onSill = i < 6, x = r.range(-1.3, 1.3) * (onSill ? 0.7 : 1), q = onSill ? r.range(z + 0.1, d) : r.range(d + 0.1, d + 1.8), y = (onSill ? SILL : 0) + 0.012, s = r.range(0.02, 0.07), a = r() * 6;
    const P = k => [x + Math.cos(a + k * 2.1) * s * (k ? 1 : 1.6), y, q + Math.sin(a + k * 2.1) * s];
    m.face3(P(0), P(1), P(2), [0, 1, 0]);
  }
});
function drawSash(V, g, o, opt) {
  const R = V.R, G = o.glazed, yaw = Math.atan2(G.nx, G.nz), M = () => trs(V.mat(), G.x, G.y, G.z, yaw);
  const hw = G.w / 2 - 0.1, hh = (G.h - 0.1 - SILL - 0.08) / 2, cy = G.y + SILL + 0.08 + hh;
  R.draw(sashFrame(R, G), M(), opt);
  if (o.done) R.draw(sashShards(R, G), M());
  else {
    R.draw(sashBars(R, G), M(), opt);
    R.sprite(G.x + G.nx * INSET, cy, G.z + G.nz * INSET, hh, 0.3, 0.36, 0.45, 1, 24, 0.5, 0, o.hp < (g.steps[o.step].hits || 1) ? 1 : 0, 3, G.nz * hw, 0, -G.nx * hw);
  }
  // a little light on whoever waits outside
  R.lamp(G.x - G.nx * 0.6 + G.nz * 0.6, G.y + 2.3, G.z - G.nz * 0.6 - G.nx * 0.6, 4, 0.8, 0.68, 0.55, 0);
}

// ---------------------------------------------------------------- resting places
const ON_FLOOR = new Set(['marker', 'glowstick', 'flare', 'candles', 'rope', 'bones', 'sleepbag', 'cat', 'rubble', 'firepit', 'spool', 'pack', 'cache', 'penny', 'sample', 'dartgun', 'claws', 'papers', 'bookpile', 'thermos', 'tape', 'inkspill']);
const TOPS = { desk: 0.79, writingdesk: 0.77, table: 0.77, smalltable: 0.76, labbench: 0.93, counter: 0.92, cupboard: 0.92, workbench: 0.93, sidetable: 0.55, nightstand: 0.7, dresser: 0.94, console: 0.95, commode: 1.2, cabinet: 1.18, cedartrunk: 0.67, trunk: 0.67, crate: 0.35, crate2: 0.29, cardboard: 0.45, barrel: 0.93, winebarrel: 0.88, plinth: 1, stool: 0.47, boxes: 0.9, schooldesk: 0.75, picnic: 0.74, stump: 0.5, roundtable: 0.78, altar: 1.05, piano: 1.25, filing: 1.35 };
const SUPPORT = { museum: 'plinth', church: 'plinth', pearl: 'plinth', library: 'smalltable', lab: 'filing', office: 'filing', edit: 'crate2', garage: 'crate', store: 'crate', hull: 'crate', cabin: 'cedartrunk', tavern: 'winebarrel', attic: 'cedartrunk', bar: 'winebarrel', club: 'smalltable', hospital: 'nightstand', asylum: 'nightstand', ward: 'nightstand', school: 'schooldesk', ruin: 'crate', concrete: null, gym: 'crate' };

const BEDS = { cot: 0.6, gurney: 0.9, stretcher: 0.2 };
// Decide once per scene how each objective's prop sits in the world.
export function settle(g) {
  const L = g.L, used = [];
  // the bedridden lie in the nearest bed
  for (const n of g.npcs) if (n.st === 'lie') {
    let best = null, bd = 7;
    for (const q of L.props) if (BEDS[q.name] && (q.placed || q.name !== 'cot') && !used.includes(q) && dist(q, n) < bd) { bd = dist(q, n); best = q; }
    if (best) { used.push(best); n.bed = { x: best.x - Math.sin(best.yaw) * 0.1, y: best.y + BEDS[best.name] - 0.12, z: best.z - Math.cos(best.yaw) * 0.1, yaw: best.yaw }; }
  }
  // and whoever sits has something to sit on
  g.seats = [];
  for (const n of g.npcs) if (n.st === 'sit' && !CAST[n.who]?.chair && !CAST[n.who]?.beast) {
    const kid = CAST[n.who]?.kid, name = n.seat || (kid ? 'stool' : L.roomAt(n.x, n.z)?.out ? 'gardenbench' : 'woodchair'), s = kid ? 0.7 : 1;
    n.perch = { y: n.y + (kid ? 0.02 : -0.03) };
    g.seats.push({ name, s, x: n.x + Math.sin(n.yaw) * 0.06, y: n.y, z: n.z + Math.cos(n.yaw) * 0.06, yaw: n.yaw });
  }
  g.birds = L.props.filter(q => q.soar);
  for (const o of g.objs) {
    if (o.glazed) { const G = o.glazed; o.place = { x: G.x + G.nx * G.dep / 2, y: G.y, z: G.z + G.nz * G.dep / 2, yaw: 0, s: 1, pitch: 0, top: G.y + 1.7 }; continue; }
    if (!o.prop || o.kind === 'page') continue;
    const D = DIMS[o.prop], w = Math.max(D[3] - D[0], D[5] - D[2]), st = g.steps[o.step];
    const P = o.place = { x: o.x, y: o.y + o.lift, z: o.z, yaw: o.yaw, s: o.s, pitch: 0, top: o.y + o.lift + Math.min(D[4] * o.s, 3) };
    const room = L.roomAt(o.x, o.z);
    // flat things face the way they will be approached
    const prev = g.steps[o.step - 1], from = prev?.pos || prev?.objs?.[0] || L.start;
    if (!o.fixed && !o.wall && D[5] - D[2] < 0.3 && D[3] - D[0] > 0.8) P.yaw = Math.atan2(from.x - o.x, from.z - o.z);
    if (o.kind === 'choice') { const same = L.props.find(q => q.name === o.prop && dist(q, o) < 6); if (same) { Object.assign(P, { x: same.x, y: same.y, z: same.z, yaw: same.yaw, s: same.s, top: same.y + D[4] * same.s, shared: true }); continue; } }
    if (o.prop === 'door') { P.x -= Math.cos(P.yaw) * 0.5; P.z += Math.sin(P.yaw) * 0.5; }
    if (o.prop === 'floatwin' && !o.lift) { P.y += 1; P.top += 1; }
    if (o.hang) { const w = o.hang; Object.assign(P, { x: w.x + w.nx * 0.05, z: w.z + w.nz * 0.05, y: o.y + 1.1, yaw: w.yaw, top: o.y + 1.1 + D[4] * o.s }); continue; }
    if (o.on?.door) { const w = o.on, r = L.rooms[w.door.room], wide = Math.max(r.w, r.d); Object.assign(P, { x: w.x - w.nz * wide / 2, z: w.z + w.nx * wide / 2, yaw: Math.atan2(w.nx, w.nz), sx: wide / D[3], sy: r.h / D[4], top: o.y + 1.6 }); continue; }
    if (o.lift || o.ground) continue;
    if (L.void) { P.float = true; P.s = o.s * clamp(0.5 / Math.max(w, D[4]), 1, 2.5); P.y = o.y + 1.2; P.top = P.y + 0.4; continue; }
    if (o.prop === 'page') { P.pitch = -Math.PI / 2 + 0.08; P.y = o.y + 0.03; P.top = o.y + 0.2; continue; }
    if (HUNG.has(o.prop)) { P.s = o.s * clamp(1.5 / w, 0.6, 1.2); P.board = Math.max(0.5, (w * P.s + 0.2) / 2.5); P.y = o.y + 1.2 * P.board + (1.3 * P.board - D[4] * P.s) / 2; P.top = P.y + D[4] * P.s; continue; }
    const small = (D[4] < 0.6 && w < 0.8) || (o.take && D[4] < 1);
    if (!small || ON_FLOOR.has(o.prop) || o.kind === 'load') { if (small && w < 0.2) P.s = o.s * 1.6; continue; }
    P.s = o.s * clamp(0.3 / Math.max(w, D[4]), 1, 1.8);
    // a table already close by
    let near = null, nd = 2.4;
    for (const q of L.props) {
      const top = TOPS[q.name]; if (!top || q.far) continue;
      const d = dist(q, o); if (d < nd && !used.some(u => dist(u, q) < 0.5)) { nd = d; near = q; }
    }
    if (near && st.kind !== 'burn') {
      const Q = DIMS[near.name], off = used.filter(u => u.on === near).length * 0.4 - 0.15, c = Math.cos(near.yaw), s = Math.sin(near.yaw);
      const lx = clamp(off, Q[0] * 0.6, Q[3] * 0.6) * near.s, lz = Math.min(0.1, Q[5] * 0.4);
      P.x = near.x + lx * c + lz * s; P.z = near.z - lx * s + lz * c; P.y = near.y + TOPS[near.name] * near.s; P.on = near;
    } else if (room && !room.out && !L.spiral) {
      const sup = room.style in SUPPORT ? SUPPORT[room.style] : STYLES[room.style]?.bare ? null : 'sidetable';
      if (sup) { P.sup = sup; P.y = o.y + TOPS[sup]; }
      else if (STYLES[room.style]?.bare && !o.take && room.style === 'ash' && !['walkie', 'radio', 'book'].includes(o.prop)) { P.sup = 'slab'; P.y = o.y + 0.86; }
    } else if (room?.out && !o.take && ['book', 'letter', 'vase', 'locket', 'phone', 'radio', 'paperstack', 'projector', 'jewelbox'].includes(o.prop)) { P.sup = 'stump'; P.supS = 0.8; P.y = o.y + 0.42; }
    if (o.prop === 'locket' && P.y > o.y) { P.s = 0.7; }
    if (o.prop === 'ribbon') P.y += 0.05;
    P.top = P.y + D[4] * P.s;
    used.push(P);
  }
}

// Places that play uses, which loose clutter and wall fittings should keep off.
export function busySpots(g) {
  const walls = [], floor = [];
  for (const o of g.objs) {
    const D = o.prop && DIMS[o.prop], half = D ? Math.max(D[3] - D[0], D[5] - D[2]) * (o.s || 1) / 2 : 0;
    const w = o.hang || o.on;
    if (o.glazed) { walls.push({ x: o.glazed.x, z: o.glazed.z, r: 2.2 }); floor.push({ x: o.x, z: o.z, r: 1.8 }); continue; }
    if (w) { if (!w.door) walls.push({ x: w.x, z: w.z, r: Math.max(0.8, half + 0.2) }); }
    else if (D && half > 0.4) walls.push({ x: o.x, z: o.z, r: half });
    if (!o.npc || o.prop) floor.push({ x: o.x, z: o.z, r: Math.min(3, half + 0.6) });
  }
  for (const n of g.npcs) if (n.st !== 'move') floor.push({ x: n.x, z: n.z, r: 0.9 });
  for (const s of g.steps) if (s.type === 'measure') floor.push({ x: s.pos.x, z: s.pos.z, r: 0.6 });
  return { walls, floor };
}

export function drawThing(V, g, o, live) {
  const R = V.R, P = o.place, t = V.time, st = g.steps[o.step];
  if (P.sup) R.draw(P.sup === 'slab' ? slab(R) : propMesh(R, P.sup), trs(V.mat(), P.x, o.y, P.z, P.yaw, P.supS || 1));
  if (P.board) R.draw(propMesh(R, 'displayboard'), trs(V.mat(), P.x - Math.sin(P.yaw) * 0.03, o.y + 1.2 * P.board, P.z - Math.cos(P.yaw) * 0.03, P.yaw, P.board));
  if (o.glazed) return drawSash(V, g, o, live && !V.clean ? { rim: [1, 0.5, 0.3, 0.25 + 0.15 * Math.sin(t * 3)] } : null);
  if (o.done && (o.take || o.how === 'strike')) return;
  let y = P.y, yaw = P.yaw, s = P.s, opt = null;
  if (P.float) { y += Math.sin(t * 1.2 + o.id) * 0.12; yaw = t * 0.5 + o.id; }
  if (o.kind === 'work') {
    const k = clamp(st.got / st.beats, 0, 1);
    if (st.kind === 'haul') return;
    if (st.kind === 'burn' && o.prop === 'book') { if (st.state === 'done') return; s *= 1 - k * 0.5; }
    if (st.on) { const kick = Math.max(0, 1 - g.p.useT * 5); s *= 1 + kick * 0.04; }
  }
  if (live && !V.clean) { const pulse = 0.5 + 0.5 * Math.sin(t * 3); opt = { rim: [1, 0.72, 0.35, (g.focus === o ? 0.7 : 0.22) + pulse * 0.18] }; }
  if (o.shadow) {
    // lamplight thrown on a stretched canvas
    // seen from either side
    const e = V.view.eye, side = (e[0] - P.x) * Math.sin(yaw) + (e[2] - P.z) * Math.cos(yaw) < 0 ? -1 : 1;
    const fx = Math.sin(yaw) * side, fz = Math.cos(yaw) * side, k = ['frog', 'rabbit', 'dragon'].indexOf(o.shadow), h = 1.15 * s, on = live || g.usable(o) || (o.done && g.t - o.doneT < 6), cy = y + 1.85 * s;
    R.draw(canvas(R), trs(V.mat(), P.x, y, P.z, yaw, s), { emis: on ? (V.env.dark ? 0.9 : 0.6) : 0.15 });
    if (on) {
      R.sprite(P.x + fx * 0.08, cy, P.z + fz * 0.08, h, 0.02, 0.015, 0.01, 0.93, 14, 0, 0, k, 3, fz * h, 0, -fx * h);
      R.lamp(P.x + fx * 1.5, y + 1.5, P.z + fz * 1.5, 6, 1.2, 0.9, 0.6, 0);
    }
    return;
  }
  if (P.shared && !opt) return;
  if (P.sx) { R.draw(propMesh(R, o.prop, o.tint), trs(V.mat(), P.x, y, P.z, yaw, P.sx, P.sy, 1), opt); return; }
  R.draw(propMesh(R, o.prop, o.tint), trs(V.mat(), P.x, y, P.z, yaw, P.shared ? s * 1.01 : s, P.shared ? s * 1.01 : s, P.shared ? s * 1.01 : s, P.pitch), opt);
}

// ---------------------------------------------------------------- per frame
export function soar(q, t) {
  const r = q.soar, a = t * (q.soarV || 0.22) + q.yaw;
  return { x: q.x + Math.cos(a) * r, y: q.y + Math.sin(a * 1.7) * 0.8, z: q.z + Math.sin(a) * r, yaw: Math.atan2(-Math.sin(a), Math.cos(a)) };
}
function cord(R, a, b, w, c, al, add = 1) { R.sprite((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, w, c[0], c[1], c[2], al, 12, add, 0, 0, 1, (b[0] - a[0]) / 2, (b[1] - a[1]) / 2, (b[2] - a[2]) / 2); }

export function drawPieces(V, g, dt, cam) {
  const R = V.R, p = g.p, t = V.time, L = g.L, hero = V.figs.get('hero');
  const hand = (n = 'handR') => (hero && !hero.def.quad ? hero.joint(n) : [p.x, p.y + 1, p.z]);

  for (const q of g.seats || []) R.draw(propMesh(R, q.name), trs(V.mat(), q.x, q.y, q.z, q.yaw, q.s));
  for (const q of g.birds || []) {
    // circling on the air
    const b = soar(q, t);
    if (q.name === 'kite') { R.draw(propMesh(R, q.name, q.tint), trs(V.mat(), b.x, b.y, b.z, 0, q.s, q.s, q.s, -0.4, Math.sin(t * 1.3) * 0.25)); cord(R, [b.x, b.y, b.z], [q.x, 0.1, q.z + 6], 0.01, [0.8, 0.8, 0.8], 0.5); }
    else R.draw(propMesh(R, q.name), trs(V.mat(), b.x, b.y, b.z, b.yaw, q.s, q.s, q.s, 0, 0.3));
  }
  for (const s of g.steps) {
    if (s.type === 'measure' && s.i <= g.si) {
      const a = s.obj, b = s.on ? p : s.laid ? s.pos : null;
      if (!s.laser) {
        R.draw(tapeCase(R), trs(V.mat(), a.x, a.y, a.z, a.yaw));
        if (b) { const d = dist(a, b); if (d > 0.05) R.draw(tapeBlade(R), trs(V.mat(), a.x, a.y + 0.02, a.z, Math.atan2(b.x - a.x, b.z - a.z), 1, 1, d), { noShadow: true }); }
        if (s.on) R.draw(tapeCase(R), trs(V.mat(), p.x, p.y, p.z, p.yaw, 0.8));
      } else if (b) {
        const A = [a.x, a.y + 1.13, a.z], B = [b.x, b.y + 1.13, b.z];
        cord(R, A, B, 0.012, [6, 0.3, 0.2], 1); cord(R, A, B, 0.06, [1.5, 0.1, 0.05], 0.35);
        R.sprite(B[0], B[1], B[2], 0.18, 6, 0.4, 0.2, 1, 0);
      }
    }
    if (s.type === 'rhythm') {
      const o = s.obj, k = clamp(s.got / s.beats, 0, 1);
      if (s.kind === 'climb' && s.i >= g.si - 1) {
        const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw), reach = o.flush ? o.flush : 0.45, x = o.x + fx * reach, z = o.z + fz * reach;
        if (!o.flush) R.draw(pillar(R), trs(V.mat(), x, o.y, z, o.yaw + Math.PI));
        else R.lamp(o.x, o.y + 4, o.z, 9, 0.8, 1, 1.5, 0);
        for (let i = 0; i < (o.flush ? 6 : 2); i++) R.draw(propMesh(R, 'rungs'), trs(V.mat(), x, o.y + 0.3 + i * 6.4, z, o.yaw + Math.PI));
      }
      if (s.kind === 'haul') hoist(V, g, s, k, dt, hand);
      if (o.on && (s.wall === 'boards' || s.wall === 'hole')) {
        const w = o.on, yaw = Math.atan2(w.nx, w.nz), n = Math.ceil(k * 4 - 0.01);
        for (let i = 0; i < n; i++) {
          if (s.wall === 'boards') R.draw(plank(R), trs(V.mat(), w.x + w.nx * 0.11, o.y + 1.15 + i * 0.34, w.z + w.nz * 0.11, yaw, 1.1, 1.15, 1, 0, [0.1, -0.09, 0.07, -0.1][i]));
          else { const u = (i - 1.5) * 0.3; R.draw(hole(R), trs(V.mat(), w.x + w.nz * u + w.nx * 0.005, o.y + 1.25 + (i % 2) * 0.18, w.z - w.nx * u + w.nz * 0.005, yaw)); }
        }
      }
      if (s.kind === 'burn' && (s.on || (s.state === 'done' && o.prop !== 'book'))) {
        const P = o.place || o, f = 0.25 + k * 0.75;
        V.fire(P.x, P.y + 0.05, P.z, (o.prop === 'book' ? 0.45 : 1) * f);
        const I = f * (o.prop === 'book' ? 0.4 : 0.8); R.lamp(P.x, P.y + 0.8, P.z, 9, 4 * I, 1.7 * I, 0.5 * I, 0);
      }
      if (s.kind === 'tune' && s.on) { const P = o.place || o; R.sprite(P.x, P.y + 0.25, P.z, 0.5, 2, 1.3, 0.5, 0.3 + k * 0.5 + Math.sin(t * 20) * 0.1, 0); }
    }
  }
  // fishing line paid out behind
  if (g.thread) {
    const th = g.thread; let prev = [p.x, p.y + 0.9, p.z];
    for (let i = th.length - 1; i >= 0; i--) {
      const q = th[i], cur = [q.x, q.y + 0.04, q.z];
      if (Math.hypot(q.x - cam.eye[0], q.z - cam.eye[2]) < 40 && Math.hypot(cur[0] - prev[0], cur[2] - prev[2]) < 6) cord(R, prev, cur, 0.012, [0.9, 0.95, 1], 0.6);
      prev = cur;
    }
  }
  // a load in the arms
  if (p.carry?.load) {
    const D = DIMS[p.carry.load], w = Math.max(D[3] - D[0], D[5] - D[2]), s = Math.min(1, 0.5 / w), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    const h = hero && !hero.def.quad ? hero.joint('handL') : [p.x, p.y + 1, p.z];
    R.draw(propMesh(R, p.carry.load), trs(V.mat(), p.x + fx * 0.4, h[1] - 0.12, p.z + fz * 0.4, p.yaw, s));
  }
  const s = g.step;
  if (s?.watch && !s.watch.dead && !V.clean) {
    const f = s.watch, k = s.seenK;
    R.sprite(f.x, f.y + 0.07, f.z, 1, 1.4, lerp(0.7, 0.1, k), 0.1, 0.3 + k * 0.4, 13, 1, -f.yaw, T.watchSeeDeg * Math.PI / 360, 2, T.watchSeeM, T.watchSeeM);
    R.lamp(f.x, f.y + 3, f.z, 8, 1.2, 0.3, 0.2, 0);
  }
  if (s?.mods?.drift && s.started) for (let i = -2; i <= 2; i++) R.sprite(s.pos.x + i * 1.4, s.pos.y + 0.05, s.pos.z, 1, 0.8, 0.5, 0.4, 0.35, 17, 1, 0, 0, 2, 0.5, 4);
  if (s?.frame && !V.clean) for (const o of g.active(s)) {
    const S = o.subj ||= subjectOf(g, o);
    if (S.eyes && (g.framing?.o === o || Math.sin(t * 1.3) > 0.6)) for (const e of [-0.12, 0.12]) R.sprite(S.x + e, S.y, S.z, 0.07, 5, 4, 3, g.framing ? 0.5 : 0.8, 0);
    if (o.shadow || !V.env.dark) { continue; }
    if (S.arch) { if (g.framing?.o === o) V.reveal = smooth(g.framing.t / (T.frameSec * 0.7)); }
    else if (S.far) { if (g.framing?.o === o) { const k = smooth(g.framing.t / T.frameSec); R.lamp(lerp(p.x, S.x, 0.5), o.y + 5, lerp(p.z, S.z, 0.5), 40, 3 * k + 0.5, 1.4 * k + 0.4, 1 * k + 0.4, 0); } }
    else if (!S.shaft) V.glowAt(S.x, Math.max(o.y + 1, Math.min(S.y + 1.5, o.y + 6)), S.z, S.wide ? 22 : 7, 1.1, 1.1, 1.3, 0);
  }
  if (g.staged && V.env.dark) { const w = speakerOf(g, g.line) || p; V.glowAt(lerp(w.x, p.x, 0.5), p.y + 2.6, lerp(w.z, p.z, 0.5), 8, 1.3, 1.15, 1, 0); }

  // rolling shockwaves
  for (const w of g.waves) if (w.r > 0) {
    const c = w.src.D.rim, a = 1 - smooth((w.r - w.max * 0.7) / (w.max * 0.3));
    R.sprite(w.x, w.y + 0.1, w.z, 1, c[0] * 1.1 + 0.5, c[1] * 0.7 + 0.08, c[2] * 0.7 + 0.04, a * 0.7, 15, 1, 0, 0.5 / (w.r + 0.5), 2, w.r + 0.5, w.r + 0.5);
    // a low crest of thrown-up dust, lit from beneath
    const n = Math.floor((10 + w.r * 2.4) * Math.max(0.6, R.q.parts));
    for (let i = 0; i < n; i++) {
      const h = (i * 0.618) % 1, an = (i + h * 0.6) / n * 6.283, r = w.r - h * 0.5, x = w.x + Math.cos(an) * r, z = w.z + Math.sin(an) * r, s = 0.35 + h * 0.35;
      R.sprite(x, w.y + s * 0.7, z, s * 1.3, 0.16, 0.14, 0.13, 0.5 * a, 1, 0, i, i * 0.37);
      if (i % 2) R.sprite(x, w.y + 0.3, z, 0.6, c[0] * 1.2 + 0.4, c[1] * 0.8 + 0.1, c[2] * 0.8, 0.3 * a, 0);
    }
  }
  // things falling
  for (const d of V.falls || []) {
    d.t += dt;
    if (d.coin) {
      const y = Math.max(d.y, d.y + 12 - 30 * d.t * d.t) + (d.t > 0.63 ? Math.abs(Math.sin((d.t - 0.63) * 12)) * 0.3 * Math.max(0, 1 - (d.t - 0.63)) : 0);
      R.sprite(d.x, y + 0.05, d.z, 0.25, 5, 4.5, 3, 1 - smooth((d.t - 1.5) / 0.5), 11, 1, t * 8);
      if (d.t < 0.63) R.sprite(d.x, y + 1, d.z, 0.03, 3, 3, 2.5, 0.6, 2, 1, 0, 0, 1, 0, 1, 0);
      continue;
    }
    const k = Math.min(1, d.t / 0.7), x = lerp(d.fx, d.x, k), z = lerp(d.fz, d.z, k), fall = Math.max(0, d.t - 0.5);
    const y = d.y + 1.5 + Math.sin(k * Math.PI) * 1.2 - 4.5 * fall * fall - fall * 2, a = 1 - smooth((d.t - d.life + 1.5) / 1.5), c = d.c, fl = (0.85 + 0.15 * Math.sin(t * 30)) * a;
    R.sprite(x, y, z, 1.6, c[0] * 2, c[1] * 2, c[2] * 2, 0.6 * fl, 0); R.sprite(x, y, z, 0.4, 6, 5, 4, fl, 0);
    R.sprite(x, y + 1.5, z, 0.15, c[0] * 2, c[1] * 2, c[2] * 2, 0.5 * fl, 2, 1, 0, 0, 1, 0, 1.5, 0);
    R.lamp(x, y, z, 22, c[0] * 9 * fl, c[1] * 9 * fl, c[2] * 9 * fl, 0);
    if (Math.random() < dt * 40) V.sparks(x, y, z, 1, [c[0] * 5, c[1] * 5, c[2] * 5], 2, null, 0.6);
  }
  if (V.falls?.length) V.falls = V.falls.filter(d => d.t < d.life);
}

// ---------------------------------------------------------------- events
export function pieceEvent(V, g, e) {
  const p = g.p;
  switch (e.type) {
    case 'beat': {
      const o = e.o, P = o.place || o, k = e.step.kind, y = P.y + (P.y > o.y ? 0.15 : 0.3), good = e.grade !== 'miss';
      if (k === 'burn') V.sparks(P.x, y, P.z, good ? 18 : 5, [5, 2, 0.5], 3, null, 1);
      else if (k === 'dig') V.smoke(P.x, y, P.z, good ? 5 : 2, [0.25, 0.2, 0.15], 0.3, 1.5);
      else if (o.on) { const w = o.on, x = w.x + w.nx * 0.15, z = w.z + w.nz * 0.15; if (e.step.wall !== 'bare') V.sparks(x, o.y + 1.4, z, good ? 8 : 2, [3, 2.4, 1.6], 3); V.smoke(x, o.y + 1.35, z, good ? 2 : 1, [0.3, 0.28, 0.26], 0.12, 0.8); if (good) V.shake(0.1); }
      else if (k === 'knock') { V.sparks(o.x, o.y + 1.4, o.z, good ? 8 : 2, [3, 2.4, 1.6], 4); if (good) V.shake(0.12); }
      else if (k === 'tune') V.ring(P.x, o.y, P.z, 0.3, 2.5, 0.5, [1, 0.7, 0.3], 0.05);
      else if (k === 'haul' || k === 'climb') { if (good) V.smoke(o.x, o.y + (e.step.rise || V.climbY || 0) + 1, o.z, 2, [0.2, 0.2, 0.2], 0.3, 1); }
      else if (good) V.sparks(P.x, y, P.z, 6, [3, 2.4, 1.4], 2.5);
      if (e.grade === 'perfect') V.ring(o.x, o.y, o.z, 0.3, 1.6, 0.4, [1, 0.75, 0.4], 0.05);
      return;
    }
    case 'photo': V.flash(0.08, [0.9, 0.95, 1]); if (V.env.dark) V.strobe = { x: e.x + Math.sin(e.yaw) * 2, y: e.y + 1.8, z: e.z + Math.cos(e.yaw) * 2, t: 0.15, k: 0.12 }; return;
    case 'seekPulse': {
      const a = Math.atan2(e.o.x - p.x, e.o.z - p.z), k = clamp(1 - e.d / T.seekFarM, 0.2, 1);
      for (let i = 0; i < 5; i++) { const r = 1.5 + i * 0.7; V.add({ x: p.x + Math.sin(a) * r, y: p.y + 0.3 + i * 0.08, z: p.z + Math.cos(a) * r, vx: Math.sin(a) * 1.5, vy: 0.2, vz: Math.cos(a) * 1.5, life: 0.9 + i * 0.12, max: 0.9 + i * 0.12, s: 0.12, c: [0.8, 1.3, 3], a: 0.6 * k + 0.2, shape: 0, add: 1, drag: 1 }); }
      if (e.d < 14) V.ring(e.o.x, e.o.y, e.o.z, 0.3, 3, 1, [0.4, 0.6, 1], 0.05);
      return;
    }
    case 'measured': V.ring(e.step.pos.x, e.step.pos.y, e.step.pos.z, 0.3, 1.8, 0.5, [1, 0.75, 0.3]); return;
    case 'caught': V.shake(0.6); V.flash(0.3, [1, 0.15, 0.1]); return;
    case 'noticed': V.dread = Math.max(V.dread, 0.5); return;
    case 'blink': V.smoke(e.x, e.y + 1, e.z, 10, [0.05, 0.03, 0.08], 0.6, 2); V.ring(e.x, e.y, e.z, 1.5, 0.2, 0.3, e.f.D.rim); return;
    case 'hazard': V.smoke(e.x, g.L.floor(e.x, e.z) + 0.2, e.z, 5, [0.2, 0.18, 0.16], 0.5, 1.5); V.shake(0.15); return;
  }
}

export function pieceFx(V, g, k) {
  const p = g.p, L = g.L; V.falls ||= [];
  if (k === 'coin') { V.falls.push({ coin: true, x: p.x + Math.sin(p.yaw) * 1.5, y: p.y, z: p.z + Math.cos(p.yaw) * 1.5, t: 0, life: 2 }); return true; }
  if (k === 'glass') {
    const x = p.x + Math.sin(p.yaw) * 1.5, z = p.z + Math.cos(p.yaw) * 1.5;
    for (let i = 0; i < 40; i++) V.add({ x: x + (Math.random() - 0.5), y: p.y + 0.8 + Math.random() * 1.4, z: z + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 5, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 5, life: 1, max: 1, s: 0.05, c: [2, 2.4, 3], a: 1, shape: 8, add: 1, g: 9, rot: i });
    V.flash(0.2, [0.8, 0.9, 1]); V.shake(0.3); return true;
  }
  if (k === 'dropflare') {
    const pit = L.pits?.slice().sort((a, b) => dist(a, p) - dist(b, p))[0] || (L.spiral && { x: L.spiral.cx, z: L.spiral.cz, r: L.spiral.RI });
    const green = /stick/i.test(g.steps[g.si]?.text || '');
    let x = p.x + Math.sin(p.yaw) * 4, z = p.z + Math.cos(p.yaw) * 4;
    if (pit) { const d = dist(pit, p) || 1, r = Math.max(0, Math.min(pit.r - 2.5, d - 5)); x = pit.x + (p.x - pit.x) / d * r; z = pit.z + (p.z - pit.z) / d * r; V.gaze = { x, y: p.y - 10, z, t: 3.5 }; }
    V.falls.push({ fx: p.x, fz: p.z, x, y: p.y, z, t: 0, life: green ? 4.5 : 7, c: green ? [0.3, 1, 0.4] : [1, 0.25, 0.12] });
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- camera
const clear = (L, a, b) => L.void || L.spiral || L.sight(a[0], a[2], b[0], b[2]);
const height = e => { const C = CAST[e.who]; return C?.beast ? 0.7 : C?.kid ? 1.05 : C?.chair || e.st === 'sit' ? 1.2 : e.st === 'lie' ? 0.4 : e.st === 'crouch' ? 0.9 : 1.55; };

// Choose a shot of the speaker over the listener's shoulder.
function chooseShot(V, g) {
  const p = g.p, L = g.L, who = speakerOf(g, g.line);
  const others = [...g.allies, ...g.npcs.filter(n => !n.hidden && !n.gone)].filter(e => dist(e, p) < 8);
  const subj = who || others[0] || p, other = subj === p ? others[0] : p;
  const h = height(subj), at = [subj.x, subj.y + h - 0.18, subj.z];
  const base = other ? Math.atan2(other.x - subj.x, other.z - subj.z) : subj.yaw;
  const side = (V.shotN = (V.shotN || 0) + 1) % 2 ? 1 : -1, wide = !who;
  const want = wide ? 4.5 : 2.6;
  if (wide && other) { at[0] = (subj.x + other.x) / 2; at[2] = (subj.z + other.z) / 2; at[1] -= 0.2; }
  for (const off of wide ? [1.3, 1.0, 1.8, 0.6, 2.4] : [0.55, 0.8, 0.35, 1.1, 1.5]) for (const s of [side, -side]) for (const d of [want, want * 0.7]) {
    const a = base + off * s, eye = [at[0] + Math.sin(a) * d, at[1] + (wide ? 0.5 : 0.12), at[2] + Math.cos(a) * d];
    if (V.vast?.air ? !V.vast.air(...eye) || (L.at(eye[0], eye[2]) >= 0 && L.floor(eye[0], eye[2]) > eye[1] - 0.5) : !L.void && (L.at(eye[0], eye[2]) < 0 || !L.clear(eye[0], eye[2], 0.25))) continue;
    if (!clear(L, at, eye)) continue;
    if (other && !wide && Math.hypot(other.x - eye[0], other.z - eye[2]) < 0.7) continue;
    // how far either side of the focus the people in a two-shot stand
    const spread = wide && other ? Math.abs((other.x - subj.x) * Math.sin(a) + (other.z - subj.z) * Math.cos(a)) / 2 : 0;
    return { eye, at, fov: wide ? 0.85 : 0.62, who: subj, t: 0, spread, focus: [subj.x, subj.y, subj.z] };
  }
  return null;
}

// Returns a directed camera, or null to leave the follow camera alone.
export function direct(V, g, dt, follow) {
  const p = g.p, D = V.dir ||= { k: 0, shot: null, line: null };
  let want = null;
  if (g.framing) {
    const f = g.framing, C = CAST[p.who], E = f.eye || p, ey = f.eye?.y ?? p.y + (C?.chair ? 1.25 : C?.kid ? 1.1 : 1.6);
    let S = f.at;
    if (S.q?.soar) { const b = soar(S.q, V.time); S = { ...S, x: b.x, y: b.y, z: b.z }; }
    let dx = S.x - E.x, dz = S.z - E.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const back = f.eye ? 0 : d < 2.5 && !S.wide ? Math.min(2.5 - d, Math.max(0, g.L.ray(p.x, p.z, -dx, -dz, 3) - 0.4)) : -0.3;
    const k = smooth(f.t / T.frameSec), sway = (1 - k) * 0.05 * (V.opts.shake > 0 ? 1 : 0);
    const fov0 = S.q?.soar ? 0.7 : S.far ? 0.95 : S.wide ? (V.sim.L.roomAt(p.x, p.z)?.out ? 0.85 : 1.15) : S.near || S.span ? clamp(2 * Math.atan((1.0 + (S.span || 0) * 0.8) / Math.max(2, d)), 0.45, 1.0) : 0.85;
    // across the shaft, so that the turns below and the far wall are both in view
    const at = S.shaft ? [S.x + dx * 5 - dz * 5, p.y - 16, S.z + dz * 5 + dx * 5] : [S.x, S.y, S.z];
    want = { eye: [E.x - dx * back, ey, E.z - dz * back], at: [at[0] + Math.sin(V.time * 9) * sway * d * 0.3, at[1] + Math.cos(V.time * 7) * sway * d * 0.3, at[2]], fov: fov0 * lerp(1.15, 0.95, k), focus: [S.x, p.y, S.z], pov: true };
    // a long way from the follow camera: cut
    if (!D.shot?.pov && Math.hypot(want.eye[0] - follow.eye[0], want.eye[2] - follow.eye[2]) > 9) D.k = 1;
    D.shot = want; D.k = damp(D.k, 1, 14, dt);
  } else if (g.staged && V.opts.cine !== false) {
    const who = speakerOf(g, g.line);
    if (g.line && D.line !== g.line) {
      D.line = g.line;
      const cur = D.shot && !D.shot.pov ? D.shot : null;
      if (!cur || (cur.who !== who && cur.t > 1)) { const s = chooseShot(V, g); if (s) { s.who = who; D.shot = s; } }
    }
    if (D.shot && !D.shot.pov) {
      D.shot.t += dt; const s = D.shot, push = Math.min(0.12, s.t * 0.015) * (V.opts.shake > 0 ? 1 : 0);
      want = { eye: s.eye.map((v, i) => lerp(v, s.at[i], push)), at: s.at, fov: s.fov, focus: s.focus };
      D.last = want; D.k = 1;
    }
  } else if (D.k > 0.01) {
    D.k = damp(D.k, 0, D.shot?.pov ? 10 : 5, dt);
    if (D.shot?.pov && Math.hypot(D.shot.eye[0] - follow.eye[0], D.shot.eye[2] - follow.eye[2]) > 9) D.k = 0;
    want = D.shot?.pov ? D.shot : D.last;
  } else { D.k = 0; D.shot = D.last = D.line = null; }
  V.pov = !!(D.shot?.pov && D.k > 0.5);
  if (!want || D.k <= 0.01) return null;
  const k = smooth(D.k), asp = V.canvas.clientWidth / Math.max(1, V.canvas.clientHeight);
  const fov = asp < 1 ? Math.min(1.7, want.fov * (1 + (1 - asp) * 0.9)) : want.fov;
  return { eye: follow.eye.map((v, i) => lerp(v, want.eye[i], k)), at: follow.at.map((v, i) => lerp(v, want.at[i], k)), fov: lerp(follow.fov, fov, k), focus: want.focus };
}
