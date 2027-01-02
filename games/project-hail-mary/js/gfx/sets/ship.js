// Aboard the Hail Mary and in the tunnel between the ships.
import * as THREE from 'three';
import { model } from '../models.js';
import { cabin, spot, prop, sub, adrift, pipes, cable, ladder, enclosure, breeder, nannybot, glowPool } from '../scenery.js';
import { clearMat } from '../rocky.js';
import { vessel, tube, chamber, plinth, slab, warmAir, collar, XFRAME, XDARK, XLITE } from '../xeno.js';
import { loadCreature, creature, creatureClaw } from '../creature-skin.js';
import { rng, TAU } from '../../util.js';

const PI = Math.PI;
const STEEL = '#9aa0a6:steel', WHITE = '#d4d6d6:plastic';

function cabinLook(k, o) {
  const L = { light: '#e8f0ff', lightK: 2.2 };
  if (o.red) Object.assign(L, { light: '#ff4030', lightK: 2.5 });
  if (o.dark) L.light = false;
  if (o.dim || o.dark2 || o.night) Object.assign(L, { light: o.night ? '#6080ff' : '#ffb070', lightK: 0.7 });
  if (o.wreck) Object.assign(L, { tint: '#c8c0b4' });
  if (o.night) k.over = { sunC: '#7090ff', sunI: 0.7, sky: '#405080', rim: [0.35, 0.5, 1] };
  if (o.dark2) k.over = { sunC: '#8090b0', sunI: 0.7, sky: '#506080', rim: [0.4, 0.5, 0.8], sat: 0.8 };
  if (o.wreck) { k.weather = 'smoke,sparks'; k.roll = 0.06; }
  return L;
}
const lampK = o => (o.dark ? 0 : o.dim || o.dark2 || o.night ? 0.4 : 1);
const scr = (o, n) => (o.red ? 'alert' : n);
function wreckage(k, R, seed) {
  const r = rng(seed);
  for (let i = 0; i < 9; i++) { const a = r.r(-2, 2), d = R * r.r(0.55, 0.9), x = Math.sin(a) * d, z = -Math.cos(a) * d; k.box(r.pick([WHITE, '#8c9298:hull', '#30343a:smooth']), x, 0.02, z, r.r(0.3, 0.7), 0.04, r.r(0.2, 0.5), { ry: r() * 6, rx: r.r(-0.3, 0.3), rz: r.r(-0.2, 0.2) }); }
  for (let i = 0; i < 5; i++) { const a = r.r(-1.6, 1.6), x = Math.sin(a) * (R - 0.2), z = -Math.cos(a) * (R - 0.2); cable(k, [[x, 3, z], [x * 0.9, 2.4, z * 0.9], [x * 0.85 + 0.1, 1.9 - r() * 0.6, z * 0.85]], 0.015, i % 2 ? '#a03020:smooth' : '#1a1a1c:smooth'); }
}
function clutterFloat(k, n, R, seed) {
  const r = rng(seed), names = ['clip', 'wrench', 'mug', 'tape', 'medkit', 'drill', 'hammer', 'toolbox'];
  for (let i = 0; i < n; i++) { const a = r.r(-1.8, 1.8), d = R * r.r(0.3, 0.8); adrift(k, model(names[i % names.length]), Math.sin(a) * d, r.r(0.6, 2.5), -Math.abs(Math.cos(a)) * d - 0.3, { a: 0.15, sp: r.r(0.1, 0.4), ph: i }); }
}
function holes(k, C, angs) { for (const a of angs) C.on(a, 0.02, () => { k.box('#1a1c20:smooth', 0, 0.5, 0, 0.7, 1.3, 0.03); for (let i = 0; i < 4; i++) k.bit('#b08a50:steel', -0.3 + i * 0.2, 0.5, 0.03, 0.05, 1.3, 0.04); }); }

// ------------------------------------------------------------------ dormitory
function dorm(k, o) {
  const R = 3.1, H = 3.3, C = cabin(k, R, H, { ...cabinLook(k, o), style: 'dorm', seed: 3 });
  C.keep(-0.95, 1.1, 0, 1.2); if (!o.rocky) C.keep(1.15, 1.1, 0, 2.4); C.keep(0.3, 0.7, 1.0, 2.0);
  const lk = lampK(o);
  // Grace's bunk on the left, the other two stacked on the right
  const [bx, bz, bry] = C.at(-0.95, 0.75);
  k.put('bunk', bx, 0, bz, bry);
  const fx = Math.sin(bry), fz = Math.cos(bry);
  spot(k, 'bed', bx + fx * 0.75, bz + fz * 0.75, bry, { lie: [bx, 0.62, bz, bry + PI / 2], sit: [bx + fx * 0.12, 0.14, bz + fz * 0.12, bry] });
  k.bot = nannybot(k, bx * 0.8, H, bz * 0.8);
  k.on.arms = () => { k.bot.userData.stir = 1; };
  C.put('stowage', -1.75, 0.35); C.screen('status', -0.95, 1.75, 0.9, { off: o.dark, k: 1.1 });
  C.on(-0.2, 0.25, () => { ladder(k, 0, 0, H, 0); });
  const hatch = k.put('hatch', ...(([x, z]) => [x, H - 0.05, z])(C.at(-0.2, 0.75))); hatch.rotation.x = PI / 2;
  { const [x, z] = C.at(-0.2, 0.75); spot(k, 'ladder', x, z, 0.3); }
  { const [x, z, ry] = C.at(0.35, 0.9); spot(k, 'wall', x - 0.5, z, 0.2); const [wx, wz, wry] = C.at(0.3, 0.06); const m = sub(k, s => s.pic('math', 0, 0, 0, 1.3, 0.98), wx, 1.0, wz, wry); prop(k, 'scrawl', m); }
  if (o.rocky) {
    // Rocky's quarters: a clear enclosure filling the right of the room
    const ex = 1.75, ez = -0.55;
    slab(k, ex, ez, 2.0, 2.4, 0.12, 0.42);
    chamber(k, ex, 0.12, ez, 1.95, 2.15, 2.35, { chamfer: 0.4, shoulder: 0.4, roof: 0.7 });
    tube(k, [[ex, 2.2, ez - 0.2], [ex, 2.7, ez - 0.2], [ex - 0.1, H + 0.1, ez - 0.3]], 0.42, { step: 0.5 });
    // handholds and a shelf of his own
    for (let i = 0; i < 4; i++) k.beam(XLITE, [ex + 0.85, 0.6 + i * 0.4, ez - 0.5], [ex + 0.85, 0.6 + i * 0.4, ez + 0.3], 0.018, { seg: 6, loose: true });
    k.beam(XFRAME, [ex - 0.6, 1.75, ez - 1.0], [ex + 0.6, 1.75, ez - 1.0], 0.02, { seg: 6, loose: true });
    k.put('ebench', ex + 0.3, 0.12, ez - 0.65, 0.4, 0.7); k.put('egadget', ex + 0.6, 0.12, ez + 0.8);
    k.put('duffel', ex + 0.55, 0.12, ez + 0.2, 0.3, 0.8);
    // the small airlock at its front
    const lx = 0.35, lz = ez - 0.55;
    chamber(k, lx, 0.12, lz, 0.95, 1.1, 1.0, { chamfer: 0.12, shoulder: 0.12, roof: 0.9, frame: XLITE, r: 0.016 }); k.box(XDARK, lx, 0, lz, 0.95, 0.12, 1.0);
    k.beam(XFRAME, [lx - 0.2, 1.22, lz - 0.3], [lx - 0.2, 1.4, lz - 0.3], 0.04, { square: true, loose: true }); k.beam(XFRAME, [lx - 0.2, 1.4, lz - 0.3], [ex - 0.9, 1.4, lz - 0.3], 0.04, { square: true, loose: true });
    k.put('valve', lx - 0.46, 0.9, lz - 0.2, -PI / 2, 0.8);
    if (lk) { k.lamp(ex, 1.8, ez, '#ffb070', 5 * lk, 5); warmAir(k, ex, 1.1, ez, 1.0, 0.05 * lk); }
    spot(k, 'right', ex - 0.2, ez + 0.4, -1.1, { y: 0.12, lock: true, scale: 0.9 });
    spot(k, 'inlock', lx, lz, -0.8, { y: 0.12, lock: true, scale: 0.58 });
    spot(k, 'lock', lx - 1.0, lz + 0.5, 1.9);
    prop(k, 'box', k.put('drillbox', lx - 0.75, 0, lz - 0.15, PI / 2, 0.9));
    spot(k, 'left', -0.45, 0.6, 1.1);
    k.touch = [0.8, 1.0, 0.2];
  } else {
    for (const [a, y] of [[1.15, 0], [1.15, 1.25]]) {
      const [x, z, ry] = C.at(a, 0.7); k.put('bunk', x, y, z, ry);
      if (o.bodies) k.put('shroud', x, y + 0.64, z, ry);
    }
    C.on(1.15, 0.25, () => { for (const s of [-1, 1]) k.box(STEEL, s * 1.1, 0, 0, 0.08, 2.2, 0.5); });
    const [x, z] = C.at(1.15, 1.6); spot(k, 'beds', x, z + 0.2, 1.9);
    const [cx, cz] = C.at(1.15, 0.7); k.cams.beds = { x: cx * 0.95, y: 1.25, z: cz, size: 1.35, yaw: -0.75, pitch: 0.12 };
    spot(k, 'left', -0.8, 0.4, 0.8); spot(k, 'right', 0.8, 0.4, -0.8);
  }
  if (o.holes) holes(k, C, [1.0, 1.5]);
  if (o.bags) { const r = rng(4); for (let i = 0; i < 9; i++) adrift(k, model('duffel'), r.r(0.2, 2.2), r.r(1.7, 2.7), r.r(-2.0, -0.8), { a: 0.12, sp: 0.15, ph: i * 2 }); }
  if (o.wreck) wreckage(k, R, 3);
  C.put('locker', 1.95, 0.3);
  C.on(0.75, 0.1, () => pipes(k, [-0.1, 0, 0], [-0.1, H, 0], 3, { step: [0.12, 0, 0] }));
  spot(k, 'floor', -0.3, 0.5, 0.35); spot(k, 'float', -0.7, 0.5, 0.6, { y: 0.4 }); spot(k, 'bags', 0.9, 0.5, -0.8, { y: 0.5 });
  if (lk) { k.lamp(0, 2.8, -0.5, o.night ? '#6080ff' : '#e8f0ff', 7 * lk, 7); glowPool(k, 0, 0.01, 0, 4, 4, '#c0d0ff', 0.06 * lk); }
  k.wide = { y: 1.5, z: -0.5, size: 2.0, half: 3.2, pitch: 0.18 }; k.swing = 0.8;
  if (o.wake) { k.over = { exp: 1.05, bloom: 0.7 }; 
    // seen from the bunk, looking up at the arms and the light
    const ex = bx + fx * 0.5, ez = bz + fz * 0.5 + 0.9, tx = bx * 0.75, tz = bz * 0.9 - 0.2, dy = 1.55, dh = Math.hypot(ex - tx, ez - tz);
    k.lids = { x: tx, y: 2.6, z: tz, yaw: Math.atan2(ex - tx, ez - tz), pitch: -Math.atan2(dy, dh), dist: Math.hypot(dy, dh) }; }
}

// ------------------------------------------------------------------ laboratory
function lab(k, o) {
  const R = 3.3, H = 3.3, C = cabin(k, R, H, { ...cabinLook(k, o), style: 'lab', seed: 5 }), lk = lampK(o);
  C.put('sem', -1.75, 0.45); C.put('mill', -1.05, 0.5); C.put('printer', -0.5, 0.4); C.put('chamber', 1.85, 0.45);
  C.on(0.05, 0.25, () => ladder(k, 0, 0, H));
  const h1 = k.put('hatch', ...(([x, z]) => [x, H - 0.05, z])(C.at(0.05, 0.75))); h1.rotation.x = PI / 2;
  C.screen(scr(o, 'cells'), -1.4, 2.3, 0.8, { off: o.dark }); C.screen(o.rocky ? 'wave' : 'screen', 0.6, 2.35, 0.9, { off: o.dark });
  C.put('locker', 1.25, 0.3);
  C.on(-0.78, 0.1, () => pipes(k, [0, 0, 0], [0, H, 0], 2, { step: [0.12, 0, 0] }));
  // the central bench
  const tx = -0.35, tz = -0.75;
  k.put('labtable', tx, 0, tz, 0);
  k.put('scope', tx - 0.6, 0.92, tz, 0.5); k.put('instr', tx + 0.65, 0.92, tz - 0.15, -0.3);
  if (!o.zero) { k.put('chem', tx + 0.05, 0.92, tz - 0.2, 0, 0.7); k.put('autoclave', ...(([x, z]) => [x, 0, z])(C.at(0.75, 0.5)), -0.75); }
  prop(k, 'cylinder', k.put('canister', tx + 0.1, 1.07, tz + 0.2));
  prop(k, 'starmap', k.put('starmap', tx + 0.35, 1.1, tz + 0.2, 0, 1.2));
  const lt = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = model(i === 1 ? 'laptop2' : 'laptop'); m.position.set(i * 0.5 - 0.5, i % 2 * 0.3, -i * 0.1); m.rotation.set(0.2 * i, -0.4 + i * 0.5, 0.1); lt.add(m); } lt.position.set(0.6, 1.3, -0.2); k.root.add(lt); k.tick((dt, t) => { lt.position.y = 1.3 + Math.sin(t * 0.6) * 0.04; }); prop(k, 'laptops', lt);
  const gb = k.put('glovebox', tx + 0.1, 0.92, tz + 0.1); { const g = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.56, 0.54), clearMat()); g.position.y = 0.38; g.userData.ownGeo = g.userData.ownMat = true; gb.add(g); } prop(k, 'glovebox', gb);
  prop(k, 'bin', k.put('supplybin', 1.3, 0, -0.4, -0.5));
  prop(k, 'alarm', k.put('alarmbox', tx + 0.3, 0.92, tz + 0.25, -0.2, 1.3));
  if (o.rocky) {
    // Rocky's run along the ceiling and down the right wall
    plinth(k, 1.72, -0.72, 0.78, 0.5);
    vessel(k, 1.72, 0.5, -0.72, [[0.78, 0], [0.86, 0.6], [0.76, 1.2], [0.42, 1.6]], { sides: 8, a0: 0.39 });
    tube(k, [[1.72, 2.08, -0.72], [1.72, 2.4, -0.75], [1.6, 2.75, -1.0], [1.0, 2.85, -1.5], [-0.6, 2.85, -1.75], [-1.3, 2.95, -1.6], [-1.5, H + 0.1, -1.5]], 0.4, { step: 0.8 });
    collar(k, new THREE.Vector3(1.72, 2.1, -0.72), new THREE.Vector3(0, 1, 0), 0.43, 0.1);
    spot(k, 'tube', 1.7, -0.7, -1.0, { y: 0.5, lock: true, scale: 0.85 });
    spot(k, 'bench', 1.7, -0.7, -1.0, { y: 0.5, lock: true, scale: 0.85 });
    k.put('egadget', 2.15, 0.5, -0.4, 0, 0.7);
    if (lk) { k.lamp(1.7, 1.8, -0.7, '#ffb070', 4 * lk, 4); warmAir(k, 1.72, 1.2, -0.72, 0.78, 0.05 * lk); }
    k.touch = [1.0, 1.1, -0.4];
  }
  if (o.tanks) {
    const r = rng(8);
    for (let i = 0; i < 10; i++) { const [x, z, ry] = C.at(-2.1 + (i % 5) * 0.16 + (i > 4 ? 2.75 : 0), 0.3); const y = i > 4 ? 0 : 0; const b = breeder(r.pick(['#2a6a60', '#3a5a70', '#4a7a50', '#24343a']), r.r(0.6, 0.95)); b.position.set(x, y, z); b.rotation.y = ry; k.root.add(b); }
    for (let i = 0; i < 3; i++) { const b = breeder('#2f7a6a', 0.8); b.position.set(tx - 0.2 + i * 0.3, 0.92, tz - 0.22); b.scale.setScalar(0.6); k.root.add(b); }
  }
  if (o.holes) holes(k, C, [0.9, 1.6]);
  if (o.bins) for (let i = 0; i < 8; i++) { const [x, z, ry] = C.at(0.4 + (i % 4) * 0.33, 0.25); k.at(x, 0.3 + (i >> 2) * 0.75, z, ry, () => { k.box('glass:#c0d8e8:0.25', 0, 0, 0, 0.7, 0.55, 0.4); k.box('#909498:steel', 0, 0.27, 0.2, 0.72, 0.06, 0.01); k.box('#909498:steel', 0, 0, 0.2, 0.06, 0.55, 0.01); k.box('#3a4048:steel', 0, 0.08, 0, 0.3, 0.35, 0.25); }); }
  if (o.mess) clutterFloat(k, 16, R, 5);
  if (o.wreck) wreckage(k, R, 9);
  if (o.party) { const cols = ['#ff6080', '#ffc040', '#60e0a0', '#60a0ff', '#c080ff']; for (let i = 0; i < 24; i++) { const a = -2 + i / 23 * 4, [x, z] = C.at(a, 0.3); k.ball(`glow:${cols[i % 5]}:3`, x, 2.6 - Math.abs(Math.sin(i * 0.8)) * 0.25, z, 0.05); } k.lamp(-1, 2.4, 0, '#ff80a0', 5, 6); k.lamp(1, 2.4, 0.5, '#60c0ff', 5, 6); }
  { const [x, z] = C.at(0.05, 0.8); spot(k, 'ladder', x + 0.9, z + 1.2, -0.3); }
  spot(k, 'table', tx - 0.2, tz + 0.85, 0.5, o.zero ? { y: 0.3 } : {});
  spot(k, 'float', -0.6, 0.5, 0.6, { y: 0.4 }); spot(k, 'ball', 1.0, 0.5, -0.8, { y: 0.5 });
  spot(k, 'floor', -0.4, 0.6, 0.7);
  if (lk) k.lamp(-0.3, 2.8, -0.3, o.dim ? '#ffb070' : '#e0ecff', 7 * lk, 7);
  k.wide = { y: 1.5, z: -0.6, size: 2.0, half: 3.3, pitch: 0.16 }; k.swing = 0.8;
}

// ------------------------------------------------------------------ control room
function cockpit(k, o) {
  const R = 2.7, H = 3.0, C = cabin(k, R, H, { ...cabinLook(k, o), style: 'cockpit', seed: 9, tint: '#a8aeb6', floor: 'flooring:#b0b4ba', taper: 0.12 }), lk = lampK(o);
  const off = !!o.dark, main = o.red ? 'alert' : o.adrian ? 'planetview' : o.dark2 ? 'scope' : 'status';
  const names = [main, o.zero && !o.rocky ? 'radar' : 'nav', 'screen', o.rocky ? 'wave' : 'scope', 'status', 'nav'];
  [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].forEach((a, i) => { C.screen(o.red && i % 2 ? 'alert' : names[(i + 4) % 6], a, 1.75, 1.25, { off, k: o.dark2 || o.dim ? 0.6 : 1.3 }); C.screen(names[(i + 1) % 6], a + 0.0, 2.5, 0.8, { off: off || o.dark2, k: 0.9 }); });
  C.put('console', -1.2, 0.45); C.put('console', -0.55, 0.45); if (!o.rocky) C.put('console', 0.75, 0.45); else C.put('console', 0.1, 0.45);
  C.pic('crest', -1.95, 1.5, 0.6, 0.6, 0.05);
  const sx = -0.45, sz = -0.2, sry = 1.0;
  const seat = k.put('seat', sx, 0, sz, sry);
  if (o.wreck) { seat.rotation.z = 1.3; seat.position.y = 0.3; seat.position.x -= 0.5; wreckage(k, R, 2); }
  spot(k, 'seat', sx + 0.05, sz + 0.03, sry, { lock: true, pose: 'sit', y: 0.02 });
  spot(k, 'float', -0.5, 0.7, 0.6, { y: 0.35 }); spot(k, 'ball', 1.0, 0.4, -0.9, { y: 0.4 });
  spot(k, 'floor', -0.3, 0.9, PI / 2 + 0.3); spot(k, 'near', 0.9, 0.5, -1.2);
  if (o.rocky) {
    // Rocky's bulb
    const bx = 1.25, bz = -0.55;
    plinth(k, bx, bz, 0.66, 0.55);
    if (o.wreck) { for (let i = 0; i < 8; i++) k.box('glass:#d8c8b0:0.3', bx + Math.cos(i) * 0.6, 0.55, bz + Math.sin(i) * 0.6, 0.3, 0.3 + (i % 3) * 0.2, 0.02, { ry: -i + PI / 2, rz: 0.3 }); }
    else { vessel(k, bx, 0.55, bz, [[0.66, 0], [0.8, 0.5], [0.74, 1.0], [0.45, 1.34], [0.12, 1.46]], { sides: 8, a0: 0.39, cap: true }); k.cyl(XDARK, bx, 1.98, bz, 0.16, 0.08, { r1: 0.1, seg: 10 }); }
    spot(k, 'bulb', bx, bz, -1.1, { y: 0.55, lock: true, scale: 0.8 });
    if (lk) { k.lamp(bx, 1.7, bz, '#ffb070', 3.5 * lk, 4); if (!o.wreck) warmAir(k, bx, 1.2, bz, 0.72, 0.05 * lk); }
    const tp = k.put('texturepad', bx - 0.35, 0.75, bz + 0.35, -1.1, 1.1); tp.rotation.order = 'YXZ'; tp.rotation.x = 0.6; prop(k, 'texture', tp);
  }
  prop(k, 'cylinder', adrift(k, model('canister'), 0.3, 1.5, 0.8, { sp: 0.5 }));
  let smoke = false; prop(k, 'smoke', null, on => { smoke = on; });
  k.fx = fx => fx.stream(10, () => { if (smoke || o.wreck) fx.alpha.add(0.9 + Math.random() * 0.4 - 0.2, 0.5, 0.5 + Math.random() * 0.3, 0.05, 0.5, 0, 3, 0.2, 0.9, 0.1, 0.09, 0.08, 0.4, 1); });
  if (lk) { k.lamp(-0.8, 1.8, -1.4, o.red ? '#ff4030' : o.adrian ? '#70e0a0' : '#60a0ff', 6 * lk, 6); k.lamp(0.8, 2.2, -1.6, o.red ? '#ff6030' : '#80b0ff', 4 * lk, 6); }
  if (o.red) k.tick((dt, t) => { if (k.lamps[0]) k.lamps[k.lamps.length - 1].i = 3 + 3 * Math.sin(t * 5); });
  k.wide = { y: 1.4, z: -0.5, size: 1.8, half: 2.8, pitch: 0.16 }; k.swing = 0.7; k.shotK = 0.95;
}

// ------------------------------------------------------------------ airlock
function airlock(k, o) {
  const R = 2.0, H = 2.7, C = cabin(k, R, H, { ...cabinLook(k, o), style: 'airlock', seed: 4, tint: '#c0c4c8', floor: 'grate', span: 2.4, bays: 6 });
  C.on(0.35, 0.1, () => { C.keep(0.35, 1.0); k.box('#8c9298:hull', 0, 0, -0.05, 2.0, 2.5, 0.2); k.pic('hazard', 0, 2.3, 0.06, 1.8, 0.15); });
  C.put('hatch', 0.35, 0.22, 1.25, 1.55);
  C.put('valve', -0.45, 0.15, 1.3, 1.3); C.screen(scr(o, 'status'), -0.45, 1.85, 0.6); 
  C.on(-1.5, 0.3, () => { k.box('#70767c:hull', 0, 0, 0, 1, 2.1, 0.4); });
  C.put('evashell', -1.5, 0.65, 1.3, 1); C.put('helmet', -1.5, 0.65, 1.8, 1);
  C.on(1.3, 0.2, () => { for (let i = 0; i < 3; i++) k.cyl(i === 1 ? '#3a7a4a:smooth' : '#c8c8c8:smooth', -0.3 + i * 0.3, 0.3, 0, 0.12, 1.3, { seg: 14 }); pipes(k, [-0.6, 2, 0], [0.6, 2, 0], 2); });
  const [hx, hz] = C.at(0.35, 0.3); k.fxAt.vent = [hx, 1.25, hz];
  spot(k, 'door', -0.35, 0.3, 0.9, o.zero ? { y: 0.3 } : {});
  k.lamp(0, 2.4, 0, o.red ? '#ff4030' : '#d0e0ff', 5, 6);
  k.wide = { y: 1.4, z: -0.3, size: 1.7, half: 2.4 }; k.swing = 0.6;
}

// ------------------------------------------------------------------ the tunnel
function tunnel(k, o) {
  const big = o.big || o.shop, R = big ? 2.0 : 1.7, cy = R * 0.8, L = 7, N = 10, r = rng(11);
  const cols = ['#7a6650:xeno', '#6a5c50:xeno', '#8a7a66:xeno', '#5e5650:xeno', '#84705a:xeno'];
  // faceted tube along x, open on the camera side
  const P = (i, rr = R) => { const a = (i / N) * TAU + PI / N; return [Math.cos(a) * rr, cy + Math.sin(a) * rr]; };
  for (let i = 0; i < N; i++) {
    const [z0, y0] = P(i), [z1, y1] = P(i + 1), zm = (z0 + z1) / 2, ym = (y0 + y1) / 2;
    if (zm > R * 0.3 && ym > cy - R * 0.75) continue; // cut away
    const w = Math.hypot(z1 - z0, y1 - y0), ang = Math.atan2(y1 - y0, z1 - z0);
    for (let x = -L; x < L; x += 1.4) {
      k.box(r.pick(cols), x + 0.7, ym - (w + 0.02) / 2, zm, 1.38, w + 0.02, 0.12, { rx: PI / 2 - ang, ao: false, cast: ym < cy, bev: 0.02 });
    }
    if (z0 > R * 0.6) continue; k.beam('#4e463e:xeno', [-L, y0, z0], [L, y0, z0], 0.05, { seg: 5, loose: true });
  }
  for (let x = -L; x <= L; x += 1.4) for (let i = 0; i < N; i++) { const [z0, y0] = P(i), [z1, y1] = P(i + 1); if ((z0 + z1) / 2 > R * 0.3 && (y0 + y1) / 2 > cy - R * 0.75) continue; k.beam('#4e463e:xeno', [x, y0, z0], [x, y1, z1], Math.abs(x) < 0.01 ? 0.09 : 0.04, { seg: 5, loose: true }); }
  const floorY = cy - R * Math.cos(PI / N) + 0.06;
  // end caps
  const cap = (x, key) => { const pts = []; for (let i = 0; i < N; i++) { const [z, y] = P(i, R + 0.1); pts.push([z, y]); } k.wallShape(key, pts, x, 0, 0, 0.2, { ry: PI / 2, ao: false }); };
  cap(-L, '#8c9298:hull'); cap(L, '#3a322c:xeno');
  k.put('hatch', -L + 0.15, cy, 0, PI / 2, 1.4);
  // the divider, turned a little so that both sides read
  const W = 0;
  const ring = []; for (let i = 0; i < N; i++) ring.push(P(i));
  for (let i = 0; i < N; i++) { const [z0, y0] = ring[i], [z1, y1] = ring[(i + 1) % N]; if ((z0 + z1) / 2 > R * 0.5 && !o.hex) continue; k.beam('#a08a6a:xeno', [W, y0, z0], [W, y1, z1], 0.06, { seg: 6 }); }
  if (o.hex) {
    const hc = ['#8a6a40:xeno', '#6a6a70:rock', '#5a7a68:gloss', '#7a5040:xeno', '#9a9080:rock', '#4a4a50:xeno'];
    let n = 0;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) {
      const z = (i + (j & 1) * 0.5) * 0.52, y = cy + j * 0.45; if (Math.hypot(z, y - cy) > R - 0.1) continue;
      if (i === 0 && j === 0) { const g = new THREE.Mesh(new THREE.CircleGeometry(0.28, 6).rotateY(PI / 2).rotateX(0), clearMat('#c0d0d0', 0.1)); g.position.set(W, y, z); g.userData.ownGeo = g.userData.ownMat = true; k.root.add(g); continue; }
      k.add(hc[(n++ * 7 + j * 3 + 12) % 6], new THREE.CylinderGeometry(0.29, 0.29, 0.1 + r() * 0.06, 6).rotateZ(PI / 2), { x: W, y, z, ao: false });
    }
    cap(1.2, '#15110e');
  } else {
    const s = new THREE.Shape(ring.map(([z, y]) => new THREE.Vector2(z, y)));
    const g = new THREE.Mesh(new THREE.ShapeGeometry(s), clearMat('#d8d0c0', 0.07)); g.rotation.y = PI / 2; g.renderOrder = 5; g.userData.ownGeo = g.userData.ownMat = true; k.root.add(g);
    for (const i of [4, 6]) { const [z, y] = P(i); k.beam('#a08a6a:xeno', [W, y, z], [W, cy + (y - cy) * 0.72, z * 0.72], 0.03, { seg: 5, loose: true }); }
  }
  if (o.lock || o.shop) { // the little pass-through airlock
    const lz = -0.75, ly = cy - 0.75;
    enclosure(k, W, ly, lz, 0.5, 0.5, 0.5, { a: 0.12, r: 0.02 });
  }
  if (o.laptops || o.shop) { adrift(k, model('laptop2'), -0.5, cy + 0.75, -0.8, { sp: 0.03, a: 0.03 }).rotation.y = -1.2; adrift(k, model('laptop'), -2.4, cy + 0.6, -0.9, { sp: 0.05, a: 0.04 }); }
  // work lamps on Grace's side
  for (const [x, y] of [[-2.6, cy + 0.9], [-4.2, cy + 0.6]]) { k.box('#30343a:smooth', x, y, -R * 0.7, 0.3, 0.2, 0.15); k.box('glow:#fff0d8:3', x, y + 0.03, -R * 0.7 + 0.08, 0.24, 0.14, 0.02); }
  k.lamp(-2.2, cy + 0.8, 0.2, '#ffe8d0', 6, 7);
  cable(k, [[-L, floorY + 0.1, -0.5], [-4, floorY + 0.05, -0.2], [-2.8, floorY + 0.3, -0.9], [-2.6, cy + 0.9, -R * 0.7]], 0.02, '#c08020:smooth');
  if (!o.hex) {
    k.lamp(1.8, cy + 0.7, 0.3, '#ff9a50', 7, 7); k.lamp(4.5, cy, -0.5, '#ff7030', 6, 7);
    glowPool(k, L - 0.2, cy, 0, R * 2, R * 2, '#ff8030', 0.5, { upright: true, ry: -PI / 2 });
    for (let i = 0; i < 5; i++) { const [z, y] = P(3 + (i % 4), R - 0.1); const m = k.put('epylon', 3.5 + i * 0.7, y, z, i, 0.5); m.rotation.set(Math.atan2(-z, cy - y), 0, 0); }
  }
  if (o.shop) {
    k.put('ebench', 2.6, floorY, -0.6, 0.3); k.put('egadget', 2.2, floorY, 0.5); k.put('duffel', 3.6, floorY, 0.3, 1); k.put('duffel', 3.9, floorY, -0.5, 0.4);
    for (let i = 0; i < 6; i++) adrift(k, model(i % 2 ? 'egadget' : 'canister'), 2.5 + i * 0.5, cy + 0.6 + (i % 3) * 0.3, -0.9 + (i % 2) * 0.5, { sp: 0.1, ph: i });
    // Astrophage shielding packed into the walls
    for (let i = 0; i < 8; i++) { const [z, y] = P(4 + (i % 3), R - 0.15); k.box('#141210:gloss', 1.5 + i * 0.6, y - 0.2, z, 0.5, 0.4, 0.2); }
  }
  // props
  const claw = new THREE.Group(); claw.rotation.z = PI / 2; claw.position.set(0.62, cy, 0); claw.scale.setScalar(1.3); k.root.add(claw); prop(k, 'claw', claw);
  if (o.hex) (k.pending ||= []).push(loadCreature().then(() => { if (creature()) claw.add(creatureClaw()); }));
  prop(k, 'figurines', sub(k, s => { s.cyl('#b0a080:xeno', 0, 0, 0, 0.04, 0.16, { r1: 0.01, seg: 8 }); s.ball('#c0b090:xeno', 0.12, 0.12, 0, 0.03); s.cyl('#c0b090:xeno', 0.12, 0, 0, 0.025, 0.1, { seg: 6 }); }, 0.2, cy - 0.12, 0.08));
  prop(k, 'beads', sub(k, s => { for (const c of [-0.1, 0.1]) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; s.ball('#d0b080:xeno', 0, Math.sin(a) * 0.08, c + Math.cos(a) * 0.08, 0.022, { seg: 8, rings: 6 }); } }, 0.25, cy + 0.55, 0.3));
  prop(k, 'clock', sub(k, s => { s.add('pic:clock', new THREE.CircleGeometry(0.16, 24), { ry: -PI / 2 + 0.6 }); s.cyl('#303030:smooth', 0.01, 0, -0.01, 0.17, 0.03, { rz: PI / 2, ry: 0.6 }); }, -0.12, cy + 0.5, 0.45));
  prop(k, 'eclock', k.put('eclock', 0.25, cy + 0.35, 0.55, -1.0, 1.4));
  prop(k, 'vial', sub(k, s => { s.cyl('#0a0a0a:gloss', 0, 0, 0, 0.03, 0.14); s.cyl('glass:#c0d0e0:0.3', 0, 0, 0, 0.04, 0.18); s.cyl(STEEL, 0, 0.18, 0, 0.045, 0.03); s.ball('glow:#ff4020:3', 0, 0.07, 0, 0.012); }, -0.3, cy + 0.2, 0.4));
  prop(k, 'ball', sub(k, s => s.ball('#8a8078:steel', 0, 0, 0, 0.06), -0.35, cy + 0.1, 0.4));

  const gy = floorY + 0.05, ry = floorY + (o.hex ? 0 : 0.55);
  spot(k, 'near', -1.35, 0.1, 1.25, { y: gy, lock: true }); spot(k, 'wall', -0.75, 0.1, 1.35, { y: gy, lock: true });
  spot(k, 'far', 1.25, 0.0, -1.2, { y: ry, lock: true, air: true }); spot(k, 'wall2', 0.85, 0.0, -1.35, { y: ry, lock: true, air: true });
  if (big) { k.spots.far.y = floorY; k.spots.far.air = false; k.spots.wall2.y = floorY + 0.3; }
  k.touch = [0.05, cy + 0.1, 0.1]; k.wing = [6, 0]; k.fxAt.knock = [0, cy, 0]; k.fxAt.hiss = [0.3, cy - 0.5, -0.7];
  k.zero = true; k.height = () => floorY; k.theme = 'none'; k.dress = { age: 0.5 };
  k.yaw = o.hex ? -0.75 : -0.18; k.swing = 0.6; k.pitch = 0.08; k.shotK = 1.05; k.noClose = false;
  k.wide = { x: 0, y: cy, z: 0, size: 2.0, half: 3.4, pitch: 0.1 };
  k.fog = [8, 30]; k.keyI = 3; k.bakeBox = [[-5.5, floorY + 0.08, -R * 0.85], [5.5, cy + R * 0.8, R * 0.8]]; k.pano = [-1.5, cy, 0];
}

export const SHIP = {
  dorm: { mood: 'cabin', r: 4, theme: 'ship', amb: 'air', weather: 'motes', build: dorm },
  lab: { mood: 'lab', r: 4, theme: 'ship', amb: 'air', weather: 'motes', build: lab },
  cockpit: { mood: 'cockpit', r: 3.5, theme: 'ship', amb: 'hum', weather: 'motes', build: cockpit },
  airlock: { mood: 'cabin', r: 3, theme: 'ship', amb: 'hum', build: airlock },
  tunnel: { mood: 'tunnel', r: 5, theme: 'none', amb: 'hum', weather: 'motes', build: tunnel },
};
