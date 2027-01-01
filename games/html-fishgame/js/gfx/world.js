// Assembles the island's static scenery from the shared layout.
import * as THREE from 'three';
import { Kit, col, mixc, mulc } from './kit.js';
import * as P from './props.js';
import { WOOD, WOOD_D, WOOD_L, WOOD_G } from './props.js';
import * as I from '../island.js';
import { ZONES } from '../content.js';
import { rng, fbm, noise, sstep, lerp, TAU } from '../util.js';
import { grassAt } from './sea.js';
import { worldMat, swayDepth } from './mat.js';
import { Signs } from './signs.js';

const H = I.height;

export function buildWorld(scene, q = 1) {
  for (let i = I.COLLIDERS.length - 1; i >= 0; i--) if (I.COLLIDERS[i].extra) I.COLLIDERS.splice(i, 1);
  const R = rng(4242), detail = q < 0.7 ? 0.6 : 1;
  const chunks = new Map();
  const at = (x, z, far) => { const key = far ? 'far' : `${Math.floor((x + 60) / 30)},${Math.floor((z + 60) / 30)}`; let k = chunks.get(key); if (!k) chunks.set(key, (k = new Kit({ detail }))); k.reset(); return k; };
  const signs = new Signs();
  const out = { flames: [], lights: [], smoke: [], group: new THREE.Group(), bobbers: [], flags: [] };
  const W = (k, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(k.m);

  // ground-contact darkening for built things
  const groundAO = (x, y, z) => 0.68 + 0.32 * sstep(-0.1, 1.4, y - H(x, z));

  // ---------------- vegetation and rocks
  for (const p of I.PROPS.palms) P.palm(at(p.x, p.z), p, H(p.x, p.z));
  for (const r of I.PROPS.rocks) {
    const k = at(r.x, r.z), y = H(r.x, r.z); P.rock(k, r.x, y, r.z, r.s, r.seed, { rot: r.rot });
    for (let i = 0; i < 2; i++) { const a = R() * TAU, d = r.s * 1.15; const x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d; P.rock(k, x, H(x, z), z, r.s * R.range(0.2, 0.4), r.seed + i + 1, { n: 7 }); }
  }
  I.PROPS.bushes.forEach((b, i) => { if (q < 0.7 && i % 2) return; P.bush(at(b.x, b.z), b, H(b.x, b.z)); });
  // jungle trees inland (visual mass on the hill flanks, kept off paths)
  let trees = 0;
  for (let i = 0; i < 300 && trees < 14; i++) {
    const a = R.range(1.2, 5.1), [x, z] = I.polar(a, -R.range(13, 24)), y = H(x, z);
    if (y > 7.5 || grassAt(x, z, y) < 0.8 || I.blocked(x, z, 2.2) || Math.hypot(x - I.LIGHTHOUSE.x, z - I.LIGHTHOUSE.z) < 10 || I.PROPS.caches.some(c => Math.hypot(c.x - x, c.z - z) < 3)) continue;
    P.broadleaf(at(x, z), x, y, z, R.range(0.8, 1.25), i + 1); trees++;
    I.COLLIDERS.push({ x, z, r: 0.35, h: 3, tag: 'tree', extra: 1 });
  }

  // ---------------- the shop
  {
    const k = at(I.SHOP.x, I.SHOP.z), y = H(I.SHOP.x, I.SHOP.z);
    k.push(I.SHOP.x, y, I.SHOP.z, I.SHOP.rot); k.ao = groundAO;
    shop(k, signs, R, out, W); k.ao = null; k.pop();
  }
  // ---------------- pier
  pier(at(I.PIER.x, 28), signs, R, out);
  // ---------------- lighthouse
  { const { x, z } = I.LIGHTHOUSE, k = at(x, z); k.push(x, H(x, z), z, 0.6); lighthouse(k, R, out, W); k.pop(); }
  // ---------------- camp
  { const { x, z } = I.CAMP, k = at(x, z); camp(k, x, H(x, z), z, R, out); }
  // ---------------- hut
  { const h = I.PROPS.hut, k = at(h.x, h.z); k.push(h.x, H(h.x, h.z), h.z, h.rot); k.ao = groundAO; hut(k, signs, R, out, W); k.ao = null; k.pop(); }
  // ---------------- wreck
  { const w = I.PROPS.wreck, k = at(w.x, w.z); k.push(w.x, H(w.x, w.z) - 0.6, w.z, w.rot, 0.08, 0.32); wreck(k, R); k.pop(); }
  // ---------------- trophy board
  { const t = I.TROPHY, k = at(t.x, t.z); k.push(t.x, H(t.x, t.z), t.z, t.rot); trophyBoard(k, signs, R); out.trophy = k.m.clone(); k.pop(); }
  // ---------------- range
  range(at(I.RANGE.x, I.RANGE.z), signs, R);
  // ---------------- loose props
  for (const c of I.PROPS.crates) P.crate(at(c.x, c.z), c.x, H(c.x, c.z) - 0.03 + c.lvl * 0.98, c.z, c.s, c.rot, R);
  for (const b of I.PROPS.barrels) P.barrel(at(b.x, b.z), b.x, H(b.x, b.z) - 0.05, b.z);
  for (const t of I.PROPS.torches) { const y = H(t.x, t.z); P.torch(at(t.x, t.z), t.x, y, t.z); out.flames.push({ x: t.x, y: y + 2.25, z: t.z, s: 0.35 }); }
  { const b = I.PROPS.boat, k = at(b.x, b.z); k.push(b.x, H(b.x, b.z) - 0.12, b.z, b.rot, -0.05, 0.12); P.rowboat(k); k.pop();
    P.rope(k, [b.x + Math.sin(b.rot) * 2.1, H(b.x, b.z) + 0.8, b.z + Math.cos(b.rot) * 2.1], [b.x + 3.2, H(b.x + 3.2, b.z - 1) + 0.5, b.z - 1], 0.3);
    k.mat(WOOD_D, 'wood').rod([b.x + 3.2, H(b.x + 3.2, b.z - 1) - 0.3, b.z - 1], [b.x + 3.2, H(b.x + 3.2, b.z - 1) + 0.7, b.z - 1], 0.08); }
  { const r = I.PROPS.rack, k = at(r.x, r.z); k.push(r.x, H(r.x, r.z), r.z, r.rot); fishRack(k, R); k.pop(); }
  { const h = I.PROPS.hammock, k = at(h.x, h.z); k.push(h.x, H(h.x, h.z), h.z, h.rot); hammock(k); k.pop(); }

  // beach clutter
  const put = (x, z, ry, fn) => { const k = at(x, z); k.push(x, H(x, z), z, ry); fn(k); k.pop(); };
  put(-19, 11, 2.2, k => { P.umbrella(k, 0, 0, 0, '#ff5a4a', '#fff4e0'); P.chair(k, 0.9, 0, 0.3, 0.3, '#2fa8c8'); P.chair(k, -0.6, 0, 0.9, -0.2, '#ffb02a'); });
  put(24, 14.5, 1.2, k => { for (let i = 0; i < 6; i++) k.mat(i % 2 ? '#ff6a8a' : '#fff0f0', 'cloth').box(0, 0.04, -0.8 + i * 0.32, 1, 0.03, 0.32); });
  put(-6.2, 9.2, 0.9, k => { P.surfboard(k, 0, 0, 0, 0, -0.15, '#ffcf3a', '#e8452f'); P.surfboard(k, 0.7, 0, -0.1, 0.3, -0.2, '#3ac8c0', '#ffffff'); });
  put(-8.2, 24.6, 2.2, k => { // beware sign
    k.mat(WOOD_D, 'wood'); k.box(-0.6, 0.7, 0, 0.1, 1.8, 0.1); k.box(0.6, 0.7, 0, 0.1, 1.8, 0.1); signs.backed(k, 'beware', 0, 1.45, 0.08, 1.7, 0, true); });
  put(-3.2, 6.5, 0.3, k => { k.mat(WOOD_D, 'wood').box(0, 0.9, 0, 0.12, 2.2, 0.12); signs.backed(k, 'arrow', 0, 1.8, 0.09, 1.6, 0, true); });
  put(17.5, 19.5, 0.5, k => sandcastle(k));
  put(-16.5, 2, 1, k => { P.anchor(k, 0, -0.1, 0, 0.4, 1.3, 0.35); P.ropeCoil(k, 1.2, 0, 0.5, 0.35); });
  put(25, 3, 0.2, k => { for (let i = 0; i < 3; i++) lobsterPot(k, (i % 2) * 1.0 + (i === 2 ? 0.5 : 0), i === 2 ? 0.6 : 0, 0, i * 0.3); });
  // driftwood, shells, starfish, pebbles
  const nClutter = q < 0.7 ? 60 : 160;
  for (let i = 0; i < nClutter; i++) {
    const a = R.range(-Math.PI, Math.PI), [x, z] = I.polar(a, -R.range(0.8, 9)), y = H(x, z);
    if (I.deckAt(x, z, 1) || y < 0.05) continue;
    if (Math.hypot(x - I.SPAWN.x, z - I.SPAWN.z) < 6) continue;
    const k = at(x, z), t = R();
    if (t < 0.12) P.starfish(k, x, y + 0.03, z, R.range(0.7, 1.3), R.pick(['#ff7a4a', '#e8506a', '#f0a030', '#a070d0']), R() * 6);
    else if (t < 0.4) k.mat(R.pick(['#fff0e0', '#f0c8b0', '#e8d8c0']), 'flat', { r: 0.5 }).ball(x, y + 0.02, z, 0.08, 0.05, 0.07, 6, { t0: 0.5 });
    else if (t < 0.5) { const b = R() * 6, L = R.range(0.8, 2.2); k.mat('#b8a890', 'wood').tube([[x, y + 0.05, z], [x + Math.cos(b) * L * 0.5, y + 0.12, z + Math.sin(b) * L * 0.5], [x + Math.cos(b + 0.3) * L, y + 0.06, z + Math.sin(b + 0.3) * L]], t2 => 0.09 - t2 * 0.05, 5, { sub: 5 }); }
    else if (t < 0.56) k.mat('#6b4a2a', 'skin').ball(x, y + 0.12, z, 0.15, 0.14, 0.15, 7);
    else k.mat(mixc('#8a8078', '#c0b0a0', R()), 'rock').ball(x, y, z, R.range(0.08, 0.22), 0.08, R.range(0.08, 0.2), 6, { t0: 0.4 });
  }
  // rope fence along the path up from the beach
  P.fence(at(-4, 4), [[-5.5, 6.5], [-6.8, 3.5], [-7.6, 0.5], [-8.6, -2.4]], H, R);

  // coral in the reef band
  const nCoral = q < 0.7 ? 30 : 90;
  for (let i = 0; i < nCoral; i++) {
    const a = i < nCoral * 0.6 ? R.range(-1.2, 1.2) : R.range(-3.14, 3.14), [x, z] = I.polar(a, R.range(8, 24)), y = H(x, z);
    if (I.deckAt(x, z, 2) || y > -2.2) continue;
    coral(at(x, z), x, y, z, R);
  }

  // ---------------- offshore: stacks, arch, far islands
  for (const s of I.PROPS.stacks) stack(at(0, 0, true), s, R);
  farIsles(at(0, 0, true), R);

  let tris = 0;
  for (const [key, k] of chunks) {
    if (k.empty) continue;
    const m = new THREE.Mesh(k.geometry(), worldMat());
    m.castShadow = key !== 'far'; m.receiveShadow = key !== 'far'; m.customDepthMaterial = swayDepth(); m.matrixAutoUpdate = false;
    tris += k.I.length / 3; out.group.add(m);
  }
  out.group.add(signs.mesh());
  out.tris = tris;

  // instanced grass
  out.grass = grass(q, R); out.group.add(out.grass);
  scene.add(out.group);
  return out;
}

function grass(q, R) {
  const k = new Kit(); P.tuft(k, rng(5), '#ffffff', 0.5, q < 0.7 ? 5 : 7);
  const geo = k.geometry(), n = Math.round(2000 * q * q);
  const mesh = new THREE.InstancedMesh(geo, worldMat(), n), m = new THREE.Matrix4(), c = new THREE.Color(), qq = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let i = 0;
  for (let t = 0; t < n * 6 && i < n; t++) {
    const x = R.range(-42, 42), z = R.range(-42, 42), y = H(x, z);
    if (y < 0.6) continue;
    const g = grassAt(x, z, y), dune = g < 0.3 && I.offshore(x, z) < -7 && noise(x * 0.3, z * 0.3) > 0.62;
    if ((g < 0.5 && !dune) || I.blocked(x, z, 0.3)) continue;
    if (Math.hypot(x - I.SHOP.x, z - I.SHOP.z) < 6) continue;
    const sc = R.range(0.7, 1.5) * (dune ? 1.3 : 1);
    m.compose(p.set(x, y - 0.03, z), qq.setFromAxisAngle(up, R() * 6.3), s.set(sc, sc * R.range(0.8, 1.3), sc));
    mesh.setMatrixAt(i, m); mesh.setColorAt(i, c.set(dune ? '#b8b060' : R() < 0.5 ? '#5f9e34' : '#7aa83a').multiplyScalar(R.range(0.85, 1.15))); i++;
  }
  mesh.count = i; mesh.receiveShadow = true; mesh.castShadow = false; mesh.computeBoundingSphere();
  return mesh;
}

// ------------------------------------------------------------------ shop
function shop(k, signs, R, out, W) {
  const teal = '#3aa6a0', cream = '#f3e6c8', coralC = '#e8604a';
  // floor deck
  k.mat(WOOD_L, 'planks', { s: 0.8 }).box(0, 0.05, -0.6, 7.2, 0.3, 4.6, 0.03);
  k.mat(WOOD, 'planks').box(0, -0.02, 2.1, 6, 0.16, 1.0);
  // walls: back and sides. Interior back at z=-2.7
  const wallH = 3.0;
  P.plankWall(k, -3.3, 3.3, 0.2, wallH, -2.75, teal, R);
  for (const s of [-1, 1]) { k.push(s * 3.3, 0, -1.2, Math.PI / 2); P.plankWall(k, -1.55, 1.55, 0.2, wallH, 0, teal, R, { hole: x => (Math.abs(x) < 0.5 ? [1.2, 2.2] : null) });
    k.mat(cream, 'wood'); k.box(0, 1.38, 0, 1.2, 0.1, 0.16); k.box(0, 2.42, 0, 1.2, 0.1, 0.16); k.box(-0.52, 1.9, 0, 0.1, 1.1, 0.16); k.box(0.52, 1.9, 0, 0.1, 1.1, 0.16); k.box(0, 1.9, 0, 0.05, 1, 0.05);
    k.mat('#ffcf80', 'flat', { e: 0.8, f: 2 }).box(0, 1.9, 0, 1, 1, 0.02); k.pop(); }
  // front partial wall beside the opening
  P.plankWall(k, -3.3, -2.6, 0.2, wallH, 0.35, teal, R); P.plankWall(k, 2.6, 3.3, 0.2, wallH, 0.35, teal, R);
  // interior lining so the inside reads warm
  k.mat('#b88a5a', 'planks', { s: 0.9 }).box(0, 1.7, -2.68, 6.5, 3, 0.04);
  // posts and beams
  k.mat(cream, 'wood');
  for (const x of [-3.3, 3.3]) for (const z of [-2.75, 0.35]) k.box(x, 1.7, z, 0.22, 3.2, 0.22, 0.02);
  for (const x of [-2.75, 2.75]) { k.box(x, 1.5, 1.75, 0.18, 3.0, 0.18, 0.02); }
  k.box(0, 3.2, 0.35, 6.9, 0.24, 0.24, 0.02); k.box(0, 3.2, -2.75, 6.9, 0.24, 0.24, 0.02); k.box(0, 2.95, 1.75, 5.9, 0.18, 0.18, 0.02);
  // gables
  for (const s of [-1, 1]) { k.push(s * 3.3, 3.2, -1.2, Math.PI / 2); k.mat(coralC, 'paint').extrude([[-1.6, 0], [1.6, 0], [0, 1.35]], 0.1); k.pop(); }
  k.push(0, 0, -1.2); P.gableRoof(k, 6.8, 3.3, 3.25, 1.5, 0.55, '#c8452f', 'tin', 0.1); k.pop();
  // striped awning
  const nS = 10;
  for (let i = 0; i < nS; i++) {
    k.mat(i % 2 ? cream : coralC, 'cloth', { s: 1.5, r: 0.9 });
    const x0 = -3.1 + (i * 6.2) / nS, w = 6.2 / nS;
    k.sheet(1, 4, (u, v) => [x0 + u * w, 3.35 - v * 0.42 - Math.sin(v * Math.PI) * 0.06, 0.5 + v * 2.0]);
    k.swayF = (x, y, z, lx, ly) => Math.max(0, 2.93 - ly) * 0.15;
    k.sheet(4, 1, (u, v) => [x0 + u * w, 2.93 - v * (0.18 + Math.sin(u * Math.PI) * 0.14), 2.5]);
    k.swayF = null;
  }
  // big sign on the roof
  k.mat(WOOD_D, 'wood'); for (const x of [-1.8, 1.8]) k.box(x, 4.1, -0.25, 0.14, 1.6, 0.14);
  signs.backed(k, 'shop', 0, 4.55, -0.12, 4.8);
  // giant fish on the roof ridge
  k.push(0.2, 5.95, -0.2, Math.PI / 2, -0.1); P.simpleFish(k, 0, 0, 0, 3.6, 0, 0, '#ff8a2a', '#fff0c0'); k.pop();
  k.mat('#333', 'metal', { m: 0.6, r: 0.5 }); k.rod([-0.7, 5.1, -0.2], [-0.7, 5.8, -0.2], 0.04); k.rod([0.9, 5.1, -0.2], [0.9, 5.8, -0.2], 0.04);

  // counter
  k.push(0, 0, 1.25);
  P.plankWall(k, -2.6, 2.6, 0.1, 0.95, 0.36, coralC, R);
  k.mat(WOOD_D, 'wood').box(0, 0.55, 0, 5.2, 0.95, 0.66);
  k.mat('#d8b080', 'wood', { r: 0.5 }).box(0, 1.08, 0, 5.5, 0.1, 0.95, 0.03);
  k.mat(cream, 'wood').box(0, 0.2, 0.41, 5.25, 0.14, 0.04);
  signs.add(k, 'pier', -1.5, 0.66, 0.42, 1.3);
  P.lifebuoy(k, 1.5, 0.62, 0.48, 0, 0.27);
  // counter clutter: register, bell, jars, ammo
  k.push(1.7, 1.13, 0, -0.3);
  k.mat('#b08a3a', 'metal', { m: 0.8, r: 0.35 }).box(0, 0.1, 0, 0.5, 0.2, 0.42, 0.02); k.slab([[-0.2, 0.2], [0.2, 0.2], [0.2, 0.26], [-0.05, 0.42], [-0.2, 0.42]], 0.46, 0.02);
  k.mat('#222', 'flat').box(0, 0.5, -0.13, 0.3, 0.14, 0.06); k.mat('#7f7', 'flat', { e: 1.5 }).box(0, 0.5, -0.098, 0.24, 0.08, 0.01);
  k.mat('#f4f0e0', 'flat'); for (let i = 0; i < 12; i++) k.box(-0.15 + (i % 4) * 0.1, 0.29 + Math.floor(i / 4) * 0.045, 0.15 - Math.floor(i / 4) * 0.07, 0.06, 0.03, 0.05);
  k.pop();
  k.mat('#e0b040', 'metal', { m: 1, r: 0.25 }).ball(0.9, 1.14, 0.25, 0.08, 0.08, 0.08, 10, { t0: 0.5 }); k.mat('#333').cyl(0.9, 1.13, 0.25, 0.1, 0.1, 0.015, 10);
  for (let i = 0; i < 3; i++) { const x = -2.2 + i * 0.36; k.mat(['#c86a5a', '#e8a040', '#7ab0c8'][i], 'skin', { r: 0.3 }).cyl(x, 1.13, 0.05, 0.13, 0.13, 0.24, 10); k.mat('#c0c0c0', 'metal', { m: 0.8, r: 0.3 }).cyl(x, 1.37, 0.05, 0.14, 0.14, 0.05, 10); k.mat(cream, 'flat').cyl(x, 1.2, 0.05, 0.133, 0.133, 0.1, 10, false); }
  P.ammoBox(k, -1.0, 1.13, -0.1, 0.2);
  k.mat('#d8a040', 'metal', { m: 1, r: 0.3 }); for (let i = 0; i < 6; i++) k.cyl(-0.55 + (i % 3) * 0.05, 1.13, 0.2 + Math.floor(i / 3) * 0.06, 0.018, 0.014, 0.1, 6);
  k.pop();

  // back wall: shelves left (rods & tackle), gun wall right
  k.mat(WOOD_D, 'wood'); for (const y of [1.0, 1.6, 2.2]) k.box(-1.9, y, -2.45, 2.4, 0.06, 0.45);
  for (let s = 0; s < 3; s++) for (let i = 0; i < 7; i++) {
    const x = -2.9 + i * 0.33, y = 1.03 + s * 0.6, c = R.pick(['#e8452f', '#f0b030', '#3a8ad8', '#58b868', '#f4f0e6', '#a060c0']);
    if ((i + s) % 3 === 0) P.buoy(k, x, y + 0.13, -2.42, c, 0.55);
    else if ((i + s) % 3 === 1) { k.mat(c, 'flat', { r: 0.5 }).box(x, y + 0.14, -2.45, 0.24, 0.28, 0.2, 0.02); k.mat(cream).box(x, y + 0.15, -2.345, 0.16, 0.1, 0.01); }
    else P.bottle(k, x, y, -2.42, c);
  }
  k.mat('#c8a070', 'wood').box(1.75, 1.85, -2.63, 2.7, 1.7, 0.05);
  for (let i = 0; i < 4; i++) gunProp(k, 1.75 + (i % 2) * 0.1 - 0.05, 1.3 + i * 0.38, -2.55, i);
  signs.backed(k, 'guns', 1.75, 2.93, -2.6, 1.2); signs.backed(k, 'bait', -1.9, 2.93, -2.6, 1.2);
  // rods leaning in a barrel, left of counter inside
  P.barrel(k, -2.85, 0.2, -0.4, 0.8);
  for (let i = 0; i < 6; i++) { const a = i * 1.1; k.mat(['#c8a050', '#333a44', '#d84a3a', '#3a7ad8', '#e8e8e8', '#58a868'][i], 'flat', { r: 0.4 }).rod([-2.85 + Math.cos(a) * 0.1, 0.8, -0.4 + Math.sin(a) * 0.1], [-2.85 + Math.cos(a) * 0.45, 3.0, -0.4 + Math.sin(a) * 0.45], 0.025, 0.01, 5); }
  // hanging lanterns and lure strings
  for (const x of [-1.6, 1.6]) { k.mat('#222').rod([x, 3.2, 0.9], [x, 2.75, 0.9], 0.01, 0.01, 3, false); P.lantern(k, x, 2.28, 0.9, 1.05); out.lights.push(W(k, x, 2.45, 1.2)); }
  k.mat('#ffd9a0', 'flat', { e: 1.2, f: 2 }).box(0, 3.05, -1.2, 3, 0.04, 0.3);
  // bunting of little floats under the awning
  for (let i = 0; i < 9; i++) { const x = -2.4 + i * 0.6; if (Math.abs(x) < 1) continue; const L = 0.25 + ((i * 7) % 3) * 0.12; k.mat('#eee').rod([x, 2.9, 1.8], [x, 2.9 - L, 1.8], 0.006, 0.006, 3, false); k.sway = 0.03; k.mat(i % 2 ? '#ff4a3a' : '#ffd23a', 'flat', { r: 0.3 }).ball(x, 2.86 - L, 1.8, 0.06, 0.08, 0.06, 8); k.sway = 0; }

  // outside left: bait table with fish on ice
  k.push(-4.1, 0, 0.6, -0.5);
  P.table(k, 0, 0, 0, Math.PI / 2, 1.7, 0.9, 0.85);
  k.mat('#3a7ab8', 'wood').box(0, 0.98, 0, 0.95, 0.2, 1.6, 0.02); k.mat('#e8f6ff', 'rock', { r: 0.3, s: 3 }).box(0, 1.08, 0, 0.85, 0.06, 1.5);
  for (let i = 0; i < 6; i++) P.simpleFish(k, (i % 2 ? 0.2 : -0.2), 1.15, -0.5 + Math.floor(i / 2) * 0.5, 0.5, 1.57 + (i % 2) * 3.14 + 0.3, 0, ['#e8604a', '#4a90c8', '#f0c030', '#58b898', '#c87ab0', '#8aa0b0'][i], '#f0f0f0', 1.57);
  signs.backed(k, 'bait', -0.5, 0.55, 0, 1.0, -Math.PI / 2);
  k.pop();
  P.bucket(k, -3.6, 0, 1.9, '#c84a3a', '#4a6a7a'); P.bucket(k, -4.6, 0, 1.7);
  // outside right: ammo stack and a target
  P.crate(k, 4.0, 0, 0.4, 0.9, 0.2, R); P.ammoBox(k, 4.0, 0.9, 0.4, 0.5); P.ammoBox(k, 3.95, 1.27, 0.4, 0.1, '#6a5a3a'); P.ammoBox(k, 4.1, 0, 1.25, -0.3);
  k.push(4.9, 0, 1.3, 0.5); k.mat(WOOD_D, 'wood'); k.rod([-0.4, 0, 0], [0, 1.9, -0.2], 0.04); k.rod([0.4, 0, 0], [0, 1.9, -0.2], 0.04); k.rod([0, 0, -0.8], [0, 1.8, -0.2], 0.04);
  k.push(0, 1.35, -0.08, 0, Math.PI / 2 - 0.1); k.mat('#d8c080', 'thatch').cyl(0, -0.08, 0, 0.5, 0.5, 0.1, 16); k.pop(); signs.add(k, 'target', 0, 1.355, -0.05, 0.95, 0, -0.1); k.pop();
  // wanted poster and menu board
  signs.add(k, 'wanted', -2.95, 1.9, 0.41, 0.55);
  signs.backed(k, 'open', 2.95, 2.2, 0.43, 0.6);
  k.push(2.9, 0, 2.9, -0.5); k.push(0, 0.6, 0.12, 0, -0.2); k.mat(WOOD_D, 'wood').box(0, 0, 0, 0.72, 0.9, 0.04); signs.add(k, 'menu', 0, 0, 0.025, 0.68); k.pop(); k.push(0, 0.6, -0.12, 0, 0.2); k.box(0, 0, 0, 0.72, 0.9, 0.04); k.pop(); k.pop();
  P.net(k, -3.42, 2.9, -1.2, -Math.PI / 2, 2.4, 1.5);
  for (let i = 0; i < 3; i++) P.buoy(k, 3.5, 2.6 - i * 0.1, -2.3 + i * 0.25 + (i === 2 ? 1.9 : 0), ['#ff7a3a', '#ffd23a', '#3ac88a'][i], 0.8);
  P.stool(k, -2.2, 0, 2.6);
  // stovepipe
  k.mat('#555a60', 'metal', { m: 0.7, r: 0.5 }); k.cyl(-2.3, 3.6, -2.0, 0.14, 0.14, 1.6, 8); k.cyl(-2.3, 5.3, -2.0, 0.26, 0.02, 0.18, 8);
  out.smoke.push(W(k, -2.3, 5.4, -2.0));
}

function gunProp(k, x, y, z, i) {
  // wall-hanger silhouettes, barrel along +x
  k.push(x, y, z, Math.PI / 2, 0, 0, [1.5, 1.5, 1.35, 1.25][i]);
  const metal = () => k.mat('#3a3e46', 'metal', { m: 0.7, r: 0.4 }), wood = () => k.mat('#9a5a2a', 'wood', { r: 0.5 });
  const L = [0.45, 0.75, 0.95, 0.9][i];
  metal(); k.box(0, 0, 0, 0.05, 0.09, L * 0.5); k.rod([0, 0.01, L * 0.25], [0, 0.01, L * 0.55], 0.016, 0.016, 6);
  k.slab([[-0.08, -0.04], [-0.02, -0.04], [-0.05, -0.17], [-0.11, -0.17]], 0.04);
  if (i === 1) { wood(); k.slab([[-L * 0.25, 0.03], [-L * 0.25, -0.04], [-L * 0.55, -0.1], [-L * 0.55, 0.0]], 0.045); k.box(0, 0, L * 0.3, 0.055, 0.07, 0.16); metal(); k.slab([[0.04, -0.04], [0.1, -0.04], [0.16, -0.2], [0.1, -0.22]], 0.03); }
  else { k.slab([[0.03, -0.04], [0.08, -0.04], [0.09, i === 2 ? -0.14 : -0.22], [0.03, i === 2 ? -0.14 : -0.22]], i === 2 ? 0.1 : 0.03); k.rod([0, 0, -L * 0.25], [0, -0.03, -L * 0.5], 0.02, 0.035, 5); }
  if (i === 3) for (let j = 0; j < 5; j++) { const a = j * 1.256; k.rod([Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.1], [Math.cos(a) * 0.04, Math.sin(a) * 0.04, 0.55], 0.014, 0.014, 5); }
  k.pop();
}

// ------------------------------------------------------------------ pier
function pier(k, signs, R, out) {
  const { x, z0, z1, w, y, headW, headL } = I.PIER;
  for (let z = z0; z < z1; z += 0.34) {
    const ww = z > z1 - headL ? headW : w;
    k.mat(mulc(mixc(WOOD_L, WOOD_G, R() * 0.7), R.range(0.8, 1.05)), 'wood');
    k.push(x + R.range(-0.04, 0.04), y - 0.04 + R.range(-0.008, 0.008), z + 0.16, R.range(-0.012, 0.012)); k.box(0, 0, 0, ww + R.range(-0.05, 0.1), 0.08, 0.31); k.pop();
  }
  k.mat(WOOD_D, 'wood');
  for (const s of [-1, 1]) k.box(x + s * (w / 2 - 0.3), y - 0.2, (z0 + z1) / 2, 0.16, 0.24, z1 - z0);
  for (const s of [-1, 1]) k.box(x + s * (headW / 2 - 0.3), y - 0.2, z1 - headL / 2, 0.16, 0.24, headL);
  k.box(x, y - 0.2, z1 - 0.2, headW, 0.24, 0.16); k.box(x, y - 0.2, z1 - headL + 0.2, headW, 0.24, 0.16);
  const post = (px, pz, tall = 1) => {
    k.mat((lx, ly, lz, u, v, wp) => mixc('#4a4a38', WOOD_G, sstep(0.1, 0.9, wp.y)), 'wood').cyl(px, -4, pz, 0.16, 0.14, 4 + y + tall, 8);
    k.mat('#c8b088', 'rope', { s: 4 }).cyl(px, y + tall - 0.25, pz, 0.165, 0.165, 0.14, 8, false);
    return [px, y + tall - 0.18, pz];
  };
  for (const s of [-1, 1]) {
    let prev = null;
    for (let z = z0 + 3; z <= z1 - headL + 0.1; z += 3) { const p = post(x + s * (w / 2 + 0.1), z, 0.95); if (prev && s < 0) P.rope(k, prev, p, 0.25, 0.03); if (prev && s > 0 && z < z1 - headL - 2) P.rope(k, prev, p, 0.25, 0.03); prev = p; }
    post(x + s * (headW / 2 + 0.05), z1 - headL, 0.5); post(x + s * (headW / 2 + 0.05), z1, 0.5);
  }
  // entrance arch
  k.mat(WOOD_D, 'wood');
  for (const s of [-1, 1]) k.cyl(x + s * (w / 2 + 0.25), y - 1, z0 + 0.6, 0.14, 0.12, 4.4, 8);
  k.box(x, y + 3.3, z0 + 0.6, w + 1.4, 0.2, 0.2, 0.02);
  signs.backed(k, 'html', x, y + 2.85, z0 + 0.6, 2.6, Math.PI, true);
  for (const s of [-1, 1]) { P.lantern(k, x + s * (w / 2 + 0.6), y + 2.72, z0 + 0.6); }
  // lamp post at the end
  const lx = x - headW / 2 + 0.4, lz = z1 - headL + 0.4;
  k.mat(WOOD_D, 'wood').cyl(lx, y, lz, 0.09, 0.07, 3, 6); k.box(lx + 0.35, y + 2.9, lz, 0.9, 0.1, 0.1);
  P.lantern(k, lx + 0.7, y + 2.35, lz, 1.2); out.lights.push(new THREE.Vector3(lx + 0.7, y + 2.5, lz));
  P.crate(k, x + headW / 2 - 0.6, y, z1 - headL + 0.6, 0.7, 0.3, R); P.bucket(k, x + headW / 2 - 1.3, y, z1 - headL + 0.4, '#d8a030', '#3a6a8a');
  P.ropeCoil(k, x - headW / 2 + 0.6, y, z1 - 0.7, 0.3);
  P.lifebuoy(k, x - w / 2 - 0.28, y + 0.55, z0 + 9, -Math.PI / 2, 0.3);
  // a little moored dinghy is animated elsewhere; remember the spot
  out.moor = new THREE.Vector3(x + headW / 2 + 2.2, 0, z1 - 3);
}

// ------------------------------------------------------------------ lighthouse
function lighthouse(k, R, out, W) {
  k.mat('#8a8078', 'stone', { s: 0.5 }).turned([[3.6, -1.5], [3.6, 0.5], [3.3, 0.7], [0, 0.7]], 16, { su: 12 });
  const Ht = 13, r0 = 2.7, r1 = 1.75, n = 6;
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n;
    k.mat(i % 2 ? '#f4efe6' : '#d23a2e', 'stone', { s: 0.35, r: 0.7 }).lathe([[lerp(r0, r1, a), 0.6 + a * Ht], [lerp(r0, r1, b), 0.6 + b * Ht]], 20, { su: 14 });
  }
  const top = 0.6 + Ht;
  k.mat('#2e3a44', 'metal', { m: 0.5, r: 0.5 }).turned([[r1, top - 0.4], [2.7, top], [2.75, top + 0.25], [0, top + 0.25]], 20);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; k.rod([Math.cos(a) * 2.6, top + 0.25, Math.sin(a) * 2.6], [Math.cos(a) * 2.6, top + 1.25, Math.sin(a) * 2.6], 0.035, 0.035, 4, false); }
  k.torus(0, top + 1.25, 0, 2.6, 0.045, 24, 4); k.torus(0, top + 0.75, 0, 2.6, 0.03, 24, 4);
  k.cyl(0, top + 0.25, 0, 1.5, 1.5, 0.8, 16);
  k.mat('#ffe9a8', 'flat', { e: 4, f: 2 }).cyl(0, top + 1.05, 0, 1.15, 1.15, 1.9, 12);
  k.mat('#2e3a44', 'metal', { m: 0.5, r: 0.5 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.rod([Math.cos(a) * 1.4, top + 1, Math.sin(a) * 1.4], [Math.cos(a) * 1.4, top + 3, Math.sin(a) * 1.4], 0.06, 0.06, 4, false); }
  k.mat('#c8322a', 'metal', { m: 0.3, r: 0.5 }).lathe([[1.85, top + 2.95], [1.8, top + 3.1], [1.3, top + 3.7], [0.6, top + 4.3], [0.15, top + 4.6], [0.001, top + 4.65]], 16);
  k.disc(0, top + 2.95, 0, 1.85, 16, -1);
  k.mat('#2e3a44', 'metal', { m: 0.6, r: 0.4 }).ball(0, top + 4.8, 0, 0.25); k.rod([0, top + 4.8, 0], [0, top + 6.2, 0], 0.04, 0.02, 4);
  out.lamp = W(k, 0, top + 2, 0);
  // door and windows
  k.mat('#2f6f8a', 'paint').box(0, 1.75, r0 - 0.02, 1.2, 2.1, 0.3, 0.03);
  k.mat('#e8e0d0', 'stone').box(0, 2.95, r0, 1.7, 0.3, 0.5, 0.04); for (const s of [-1, 1]) k.box(s * 0.72, 1.75, r0, 0.25, 2.2, 0.45);
  k.mat('#e0b040', 'metal', { m: 1, r: 0.3 }).ball(0.35, 1.7, r0 + 0.15, 0.06);
  for (let i = 0; i < 4; i++) { const t = 0.3 + i * 0.18, r = lerp(r0, r1, t); k.push(0, 0.6 + t * Ht, 0, i * 1.9 + 0.8); k.mat('#f4efe6', 'stone').box(0, 0, r, 0.8, 1.2, 0.2, 0.03); k.mat('#ffcf80', 'flat', { e: 1.2, f: 2 }).box(0, 0, r + 0.1, 0.5, 0.9, 0.04); k.pop(); }
  P.barrel(k, 2.2, 0.7, 2.3, 0.8); P.crate(k, -2.3, 0.7, 2.0, 0.7, 0.5, R);
}

// ------------------------------------------------------------------ camp, hut, etc
function camp(k, x, y, z, R, out) {
  for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; k.mat(mulc('#8a8480', R.range(0.7, 1.1)), 'rock').blob(x + Math.cos(a) * 0.85, y + 0.1, z + Math.sin(a) * 0.85, 0.24, 0.2, 0.22, { n: 7, seed: i }); }
  k.mat('#2a2220', 'rock').disc(x, y + 0.03, z, 0.8, 12);
  k.mat('#ff6a20', 'flat', { e: 3 }).ball(x, y + 0.05, z, 0.45, 0.1, 0.45, 8);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; k.mat((lx, ly, lz, u, v, w) => mixc('#ff7a2a', '#3a2618', sstep(0.1, 0.5, Math.hypot(w.x - x, w.z - z))), 'bark').rod([x + Math.cos(a) * 0.6, y + 0.08, z + Math.sin(a) * 0.6], [x + Math.cos(a) * 0.08, y + 0.75, z + Math.sin(a) * 0.08], 0.08, 0.06, 6); }
  out.flames.push({ x, y: y + 0.35, z, s: 1.1 }); out.fire = new THREE.Vector3(x, y + 1, z); out.smoke.push(new THREE.Vector3(x, y + 1.6, z));
  // tripod and kettle
  k.mat('#2a2a2e', 'metal', { m: 0.6, r: 0.5 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.3; k.rod([x + Math.cos(a) * 1.1, y, z + Math.sin(a) * 1.1], [x, y + 2.1, z], 0.025, 0.025, 4); }
  k.rod([x, y + 2.1, z], [x, y + 1.45, z], 0.01, 0.01, 3);
  k.push(x, y + 1.05, z); k.lathe([[0.001, 0], [0.2, 0.02], [0.27, 0.15], [0.22, 0.32], [0.24, 0.35]], 12); k.pop();
  // log seats and stumps
  for (const [a, d] of [[0.6, 2.7], [2.4, 2.8], [4.1, 2.7]]) {
    const lx = x + Math.cos(a) * d, lz = z + Math.sin(a) * d, tx = -Math.sin(a), tz = Math.cos(a), ly = H(lx, lz) + 0.25;
    k.mat('#7a5a3c', 'bark').rod([lx - tx, ly, lz - tz], [lx + tx, ly, lz + tz], 0.28, 0.26, 10, false);
    k.mat('#d8b888', 'wood'); for (const s of [-1, 1]) { k.along([lx + tx * s, ly, lz + tz * s], [lx + tx * s * 2, ly, lz + tz * s * 2]); k.disc(0, 0, 0, 0.27, 10); k.pop(); }
  }
  // tent
  const tx = x + 3.6, tz = z - 4.6; k.push(tx, H(tx, tz), tz, -0.7 + Math.PI);
  k.mat('#e8a040', 'cloth', { s: 1.5 });
  for (const s of [-1, 1]) k.sheet(4, 3, (u, v) => [s * v * 1.4, 1.9 * (1 - v) - Math.sin(v * Math.PI) * 0.12 - 0.05, (u - 0.5) * 3]);
  k.mat('#c8802a', 'cloth', { s: 1.5 }).sheet(1, 1, (u, v) => [(u - 0.5) * 2.8 * (1 - v), v * 1.9 - 0.05, -1.5]);
  for (const s of [-1, 1]) k.sheet(1, 1, (u, v) => [s * (1.4 - u * 0.8) * (1 - v), v * 1.9 - 0.05, 1.5 + u * 0.2]);
  k.mat('#3a5a8a', 'cloth').box(0.3, 0.08, 0, 0.8, 0.14, 1.9, 0.06);
  k.mat(WOOD_D, 'wood'); k.rod([0, 0, 1.55], [0, 2.1, 1.55], 0.04); k.rod([0, 0, -1.55], [0, 2.1, -1.55], 0.04);
  k.pop();
  I.COLLIDERS.push({ x: tx, z: tz, r: 1.4, h: 1.8, tag: 'tent', extra: 1 });
  // cooler and guitar-ish odds
  k.push(x - 2.6, y, z - 1.8, 0.6); k.mat('#d8402f', 'flat', { r: 0.4 }).box(0, 0.25, 0, 0.8, 0.5, 0.5, 0.04); k.mat('#f4f4f0', 'flat', { r: 0.4 }).box(0, 0.55, 0, 0.84, 0.12, 0.54, 0.04); P.bottle(k, 0.2, 0.61, 0, '#3a8a4a'); k.pop();
  for (let i = 0; i < 6; i++) k.mat('#7a5a3c', 'bark').rod([x + 1 + (i % 3) * 0.24 - 4.5, y + 0.12 + Math.floor(i / 3) * 0.2, z + 1.5], [x + 1 + (i % 3) * 0.24 - 4.5, y + 0.12 + Math.floor(i / 3) * 0.2, z + 2.5], 0.11, 0.11, 7);
}
function hut(k, signs, R, out, W) {
  k.mat('#8a8078', 'stone').box(0, 0, 0, 5.4, 0.8, 4.8, 0.05);
  const c = '#e8c070';
  P.plankWall(k, -2.5, 2.5, 0.4, 2.6, 2.2, c, R, { hole: x => (Math.abs(x + 0.9) < 0.55 ? [0, 2.1] : Math.abs(x - 1.2) < 0.5 ? [1, 1.9] : null) });
  P.plankWall(k, -2.5, 2.5, 0.4, 2.6, -2.2, c, R);
  for (const s of [-1, 1]) { k.push(s * 2.5, 0, 0, Math.PI / 2); P.plankWall(k, -2.2, 2.2, 0.4, x => 2.6 + (1 - Math.abs(x) / 2.2) * 1.7, 0, c, R); k.pop(); }
  k.mat('#4a3020', 'wood').box(0, 1.7, 0, 4.8, 2.6, 4.2);
  k.mat('#3a7a5a', 'paint').box(-0.9, 1.45, 2.2, 1.05, 2.1, 0.1);
  k.mat('#ffcf80', 'flat', { e: 1, f: 2 }).box(1.2, 1.85, 2.2, 1, 0.9, 0.06);
  k.mat('#f4ecd8', 'wood'); k.box(1.2, 1.85, 2.25, 0.06, 0.95, 0.06); k.box(1.2, 1.85, 2.25, 1.05, 0.06, 0.06); k.box(1.2, 1.36, 2.3, 1.3, 0.1, 0.25);
  for (const s of [-1, 1]) k.mat('#3a7a5a', 'paint').box(1.2 + s * 0.78, 1.85, 2.27, 0.4, 0.95, 0.05);
  k.mat('#f4ecd8', 'wood'); for (const x of [-2.5, 2.5]) for (const z of [-2.2, 2.2]) k.box(x, 1.7, z, 0.2, 2.7, 0.2);
  P.gableRoof(k, 5, 4.4, 3.0, 1.9, 0.7, '#d8b060', 'thatch', 0.3);
  k.mat('#8a8078', 'stone').box(1.5, 4.2, -1, 0.7, 2.6, 0.7, 0.03); out.smoke.push(W(k, 1.5, 5.6, -1));
  k.mat(WOOD, 'planks').box(-0.9, 0.2, 2.8, 1.8, 0.3, 0.9);
  // flower box
  k.mat(WOOD_D, 'wood').box(1.2, 1.2, 2.42, 1.2, 0.22, 0.3);
  for (let i = 0; i < 6; i++) { k.mat('#4c9a35', 'foliage').ball(0.72 + i * 0.19, 1.36, 2.42, 0.13, 0.1, 0.13, 6); k.mat(i % 2 ? '#ff5a7a' : '#ffd23a').ball(0.72 + i * 0.19, 1.46, 2.47, 0.06, 0.06, 0.06, 5); }
  P.lantern(k, -1.75, 2.0, 2.4); signs.add(k, 'wanted', -2.05, 1.6, 2.26, 0.5);
  P.simpleFish(k, 0.2, 2.72, 2.32, 1.3, Math.PI / 2, 0, '#3a8ad8');
}
function wreck(k, R) {
  const L = 13, Wd = 4.6, D = 3, Hh = P.hull(L, Wd, D);
  const broken = (i, j) => { const u = i / 14, v = j / 20; const n = noise(i * 0.7, j * 0.45); return (v > 0.55 && v < 0.85 && u > 0.62 && n > 0.35) || (Math.abs(u - 0.5) > 0.36 && n > 0.6) || (v > 0.3 && v < 0.42 && u < 0.3 && u > 0.12); };
  k.mat((x, y, z, u, v) => { const e = Math.abs(u - 0.5) * 2; return mulc(e > 0.8 ? '#7a3a2a' : e > 0.72 ? '#c8b890' : e < 0.4 ? '#4a5a48' : '#7a5a40', 0.8 + 0.3 * noise(x, z)); }, 'planks', { s: 0.8 });
  k.grid(14, 20, Hh.f(0), { su: 5, sv: 10, skip: broken });
  k.mat('#5a4030', 'planks').grid(14, 20, Hh.f(0.12), { flip: true, su: 5, sv: 10, skip: broken });
  k.mat('#4a3424', 'wood');
  for (let j = 1; j < 20; j += 1.5) { const pts = []; for (let i = 0; i <= 10; i++) pts.push(Hh.f(0.18)(i / 10, j / 20)); k.tube(pts, 0.1, 5, { sub: 10 }); }
  for (const s of [0, 1]) { const pts = []; for (let i = 0; i <= 8; i++) pts.push(Hh.f(0.05)(s, i / 14 + 0.02)); k.tube(pts, 0.12, 5); }
  // deck remnants and cabin
  for (let i = 0; i < 16; i++) { const v = 0.12 + i * 0.03; if (R() < 0.2) continue; k.mat(mulc(WOOD_G, R.range(0.6, 0.9)), 'wood').box(0, D * 0.92, (v - 0.5) * L, Hh.half(v) * 1.9, 0.1, 0.36); }
  k.mat('#6a8a8a', 'paint').box(0, D + 0.9, -3, 2.4, 1.8, 2.6, 0.05); k.mat('#7a3a2a', 'wood').box(0, D + 1.9, -3, 2.8, 0.2, 3, 0.04);
  k.mat('#1a1a20', 'flat', { r: 0.2 }); for (const s of [-1, 1]) for (const z of [-3.6, -2.4]) k.box(s * 1.21, D + 1.1, z, 0.04, 0.6, 0.6);
  // snapped mast and rigging
  k.mat('#5a4030', 'wood').rod([0, 1, 1], [0.3, 9, 1.6], 0.25, 0.16, 8); k.rod([-2.5, 7, 1.2], [2.8, 7.8, 1.8], 0.1, 0.1, 6); k.rod([0, D + 0.6, 5.5], [0, D + 2, 9.5], 0.16, 0.08, 6);
  k.swayF = (x, y, z, lx, ly) => Math.max(0, 7.4 - ly) * 0.08;
  k.mat('#d8ccb0', 'cloth'); k.sheet(8, 6, (u, v) => [lerp(-2.3, 2.6, u), 7.4 + (u - 0.5) * 0.7 - v * (2.2 + noise(u * 7, 3) * 2.2), 1.5 + Math.sin(v * 2.5) * 0.5 + (u - 0.5) * 0.5], { skip: (i, j) => noise(i * 1.3, j * 1.1) > 0.72 });
  k.swayF = null;
  P.rope(k, [0.3, 8.8, 1.6], [0, D + 1.9, 9.3], 0.5, 0.03); P.rope(k, [0.3, 8.8, 1.6], [1.5, D + 0.5, -5], 0.6, 0.03); P.rope(k, [0.3, 8.8, 1.6], [-1.5, D + 0.5, -5], 0.6, 0.03);
}
function trophyBoard(k, signs, R) {
  k.mat(WOOD_D, 'wood'); for (const x of [-2.6, 2.6]) { k.box(x, 1.6, 0, 0.24, 3.8, 0.24, 0.03); k.cyl(x, 3.5, 0, 0.2, 0.02, 0.3, 4); }
  k.push(0, 0, 0); for (let i = 0; i < 6; i++) k.mat(mulc(WOOD_L, R.range(0.8, 1)), 'wood').box(0, 0.95 + i * 0.36, 0, 5.1, 0.34, 0.1, 0.01); k.pop();
  signs.backed(k, 'board', 0, 3.35, 0.05, 3.0, 0, true);
  k.push(0, 3.75, 0); P.gableRoof(k, 5.6, 0.5, 0, 0.35, 0.25, '#3a7a8a', 'tin', 0.06); k.pop();
  // five plaques
  for (let i = 0; i < 5; i++) { k.push(-2 + i, 1.95, 0.08); k.mat(WOOD_D, 'wood', { r: 0.5 }).extrude([[-0.36, 0.5], [0.36, 0.5], [0.4, -0.1], [0, -0.55], [-0.4, -0.1]], 0.08, 0.02); k.mat(ZONES[i].color, 'flat', { e: 0.4 }).box(0, -0.78, 0, 0.6, 0.12, 0.04); k.pop(); }
}
function range(k, signs, R) {
  const T = I.PROPS.targets, x = T[0].x;
  const za = T[0].z - 0.8, zb = T[5].z + 0.8;
  for (let i = 0; i < 6; i++) { const t = T[i], g = H(t.x, t.z); k.mat(WOOD_G, 'wood').box(t.x, (g + t.y - 0.2) / 2 - 0.1, t.z, 0.14, t.y - 0.2 - g + 0.2, 0.14); k.box(t.x, t.y - 0.22, t.z, 0.3, 0.05, 1.22); }
  for (const z of [za, zb]) { const g = H(x, z); k.mat('#d8c070', 'thatch').box(x + 1.5, g + 0.4, z + (z === za ? 1.5 : -1.5), 1, 0.9, 1.6, 0.1); k.box(x + 1.6, g + 0.4, (za + zb) / 2 + (z === za ? -0.8 : 0.8), 1, 0.9, 1.6, 0.1); }
  k.box(x + 1.6, H(x + 1.6, (za + zb) / 2) + 1.25, (za + zb) / 2, 1, 0.8, 1.6, 0.1);
  const sx = I.RANGE.x - 5, sz = I.RANGE.z, g = H(sx, sz);
  P.table(k, sx, g, sz, Math.PI / 2, 2.2, 0.7, 0.95); P.ammoBox(k, sx, g + 0.99, sz - 0.6, 1.4); P.ammoBox(k, sx, g + 0.99, sz + 0.5, 1.8, '#7a4a3a');
  k.mat(WOOD_D, 'wood'); k.box(sx, g + 1.2, sz - 2, 0.12, 2.8, 0.12); k.box(sx, g + 1.2, sz - 3.6, 0.12, 2.8, 0.12);
  signs.backed(k, 'range', sx, g + 2.3, sz - 2.8, 2.0, -Math.PI / 2, true);
  for (let i = 0; i < 5; i++) k.mat('#c8b088', 'cloth', { s: 2 }).ball(sx + 1.2, g + 0.15 + (i > 2 ? 0.25 : 0), sz + 1.8 + (i % 3) * 0.6 + (i > 2 ? 0.3 : 0), 0.3, 0.18, 0.36, 8);
}
function fishRack(k, R) {
  k.mat(WOOD_G, 'wood');
  for (const s of [-1.3, 1.3]) { k.rod([s, -0.2, -0.5], [s, 2.1, 0], 0.05); k.rod([s, -0.2, 0.5], [s, 2.1, 0], 0.05); }
  k.rod([-1.6, 2.05, 0], [1.6, 2.05, 0], 0.045); k.rod([-1.4, 1.2, 0.22], [1.4, 1.2, 0.22], 0.035);
  for (let i = 0; i < 7; i++) { k.sway = 0.04; const x = -1.05 + i * 0.35; P.simpleFish(k, x, 1.68, 0, 0.55, i, Math.PI / 2, R.pick(['#8aa0b0', '#c87a5a', '#a0a890']), '#e0d8c8'); }
  for (let i = 0; i < 5; i++) P.simpleFish(k, -0.9 + i * 0.45, 0.9, 0.24, 0.45, i * 2, Math.PI / 2, '#b89a70', '#e8dcc0');
  k.sway = 0;
}
function hammock(k) {
  k.mat(WOOD_D, 'wood'); for (const s of [-1, 1]) k.rod([s * 2, -0.4, 0], [s * 2.1, 2, 0], 0.1, 0.08);
  for (let i = 0; i < 6; i++) { k.mat(i % 2 ? '#f4e6c8' : '#e8604a', 'cloth', { s: 2 }); k.sheet(1, 8, (u, v) => { const w = 0.15 + Math.sin(v * Math.PI) * 0.75; return [lerp(-1.5, 1.5, v), 1.5 - Math.sin(v * Math.PI) * 0.75 + Math.abs((i + u) / 6 - 0.5) * 0.3 * Math.sin(v * Math.PI), (((i + u) / 6) - 0.5) * w * 1.2]; }); }
  for (const s of [-1, 1]) P.rope(k, [s * 1.5, 1.5, 0], [s * 2.05, 1.8, 0], 0.02);
}
function sandcastle(k) {
  k.mat('#dcc08a', 'sand', { s: 2 });
  k.box(0, 0.15, 0, 1.1, 0.5, 1.1, 0.05); k.cyl(0, 0.4, 0, 0.3, 0.25, 0.5, 10); k.cyl(0, 0.9, 0, 0.3, 0, 0.35, 10);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { k.cyl(a * 0.55, -0.1, b * 0.55, 0.22, 0.18, 0.75, 8); k.cyl(a * 0.55, 0.65, b * 0.55, 0.22, 0, 0.3, 8); }
  k.mat(WOOD_D).rod([0, 1.2, 0], [0, 1.6, 0], 0.01, 0.01, 3); k.sway = 0.03; k.mat('#e8402a').sheet(1, 1, (u, v) => [u * 0.25, 1.6 - v * 0.14 * (1 - u) - u * 0.07, 0]); k.sway = 0;
  k.push(1.1, 0, 0.3, 0, 0, 0.3); k.mat('#3a9ae8', 'flat', { r: 0.4 }).lathe([[0.001, 0], [0.12, 0], [0.16, 0.25], [0.15, 0.25], [0.11, 0.02]], 10); k.pop();
}
function lobsterPot(k, x, y, z, r) {
  k.push(x, y, z, r); k.mat(WOOD_G, 'wood').box(0, 0.03, 0, 0.9, 0.06, 0.6);
  for (let i = 0; i < 4; i++) { const pts = []; for (let j = 0; j <= 8; j++) { const a = (j / 8) * Math.PI; pts.push([-0.42 + i * 0.28, Math.sin(a) * 0.55, Math.cos(a) * 0.3]); } k.tube(pts, 0.02, 4, { sub: 8 }); }
  k.mat('#6a8a7a', 'rope', { s: 6 }); for (let j = 1; j < 8; j++) { const a = (j / 8) * Math.PI; k.rod([-0.45, Math.sin(a) * 0.55, Math.cos(a) * 0.3], [0.45, Math.sin(a) * 0.55, Math.cos(a) * 0.3], 0.012, 0.012, 3, false); }
  k.pop();
}
function coral(k, x, y, z, R) {
  const c = R.pick(['#ff6a7a', '#ff9a4a', '#c86ae8', '#ffd24a', '#ff5aa8', '#6ad8a0']), t = R.int(0, 2), s = Math.min(R.range(0.7, 1.5), (-y - 1.2));
  k.mat((lx, ly, lz, u, v, w) => mulc(c, lerp(0.6, 1.2, sstep(y, y + s, w.y))), 'skin', { s: 2 });
  if (t === 0) for (let i = 0; i < 6; i++) { const a = R() * TAU, d = R() * 0.6 * s; k.tube([[x, y - 0.1, z], [x + Math.cos(a) * d * 0.5, y + s * 0.4, z + Math.sin(a) * d * 0.5], [x + Math.cos(a) * d, y + s * R.range(0.6, 1), z + Math.sin(a) * d]], q => 0.09 * s * (1 - q * 0.5), 5, { sub: 4 }); }
  else if (t === 1) k.blob(x, y + 0.1, z, 0.6 * s, 0.45 * s, 0.6 * s, { n: 9, amp: 0.15, seed: x });
  else for (let i = 0; i < 5; i++) k.cyl(x + R.range(-0.3, 0.3) * s, y - 0.1, z + R.range(-0.3, 0.3) * s, 0.1 * s, 0.14 * s, R.range(0.4, 1) * s, 6, false);
  if (R() < 0.3 && y < -3) { k.swayF = (wx, wy) => Math.max(0, wy - y) * 0.15; k.mat('#3a8a4a', 'leaf', { f: 1 }); const h = Math.min(1.6, -y - 1.5); if (h > 0.5) for (let i = 0; i < 3; i++) k.sheet(1, 5, (u, v) => [x + 0.8 + u * 0.25 + Math.sin(v * 5 + i) * 0.15, y + v * h, z + i * 0.3]); k.swayF = null; }
}
function stack(k, s, R) {
  const n = 18, m = 16;
  const f = (u, v) => {
    const a = u * TAU, y = lerp(-12, s.h, v), ledge = Math.floor(v * 6 + noise(a * 2, s.seed) * 0.8), taper = 1.15 - v * v * 0.6 + 0.1 * (noise(ledge * 3.1, s.seed) - 0.5) - 0.12 * Math.exp(-(((y - 1) / 2.5) ** 2));
    const r = s.s * taper * (0.6 + 0.8 * fbm(Math.cos(a) * 1.8 + s.seed, Math.sin(a) * 1.8 + v * 1.5, 3)) * (0.9 + 0.2 * noise(a * 5 + s.seed, v * 3)) * (v > 0.97 ? 0.55 : 1) + (v < 0.4 ? (0.4 - v) * s.s : 0);
    return [s.x + Math.cos(a) * r * 1.5 + v * s.s * 0.3, y + (v > 0.9 ? (noise(a * 3, s.seed) - 0.5) * 2 : 0), s.z - Math.sin(a) * r];
  };
  k.mat((x, y, z, u, v, w, nn) => { let c = mixc('#7a6a62', '#b8a48c', noise(y * 0.7, s.seed + x * 0.1)); c = mulc(c, lerp(0.5, 1, sstep(-1, 5, y))); return mixc(c, '#5a8a3a', sstep(0.55, 0.8, nn.y + (v > 0.9 ? 0.5 : 0))); }, 'rock', { s: 0.25 });
  k.grid(n, m, f, { wrap: true, su: s.s * 6, sv: s.h });
  k.grid(n, 1, (u, v) => { const p = f(u, 1); return v ? [s.x + s.s * 0.2, s.h + 0.5, s.z] : p; }, { wrap: true });
  const d = k.detail; k.detail = 0.5;
  for (let i = 0; i < 2; i++) P.palm(k, { x: s.x + s.s * 0.2 + i * 1.5 - 0.7, z: s.z + i - 0.5, h: 6 + i * 2, lean: 1.5, dir: R() * 6, seed: s.seed + i }, s.h - 0.5);
  k.swayF = null; k.detail = d;
  for (let i = 0; i < 3; i++) { const a = R() * TAU; P.rock(k, s.x + Math.cos(a) * s.s * 1.2, -0.5, s.z + Math.sin(a) * s.s * 1.2, s.s * 0.45, s.seed + i, { n: 8, moss: 0 }); }
}
function farIsles(k, R) {
  const isles = [[0.45, 640, 150, 55], [-0.55, 700, 200, 80], [1.9, 640, 180, 55], [-2.2, 680, 240, 100], [2.9, 620, 140, 45], [1.25, 700, 110, 40]];
  for (const [a, d, r, h] of isles) {
    const cx = Math.sin(a) * d, cz = Math.cos(a) * d, sd = a * 10;
    k.mat((x, y, z) => mixc(mixc('#c8c0a8', '#5a7a78', sstep(2, 10, y)), '#7a8494', sstep(h * 0.4, h * 0.9, y)), 'flat');
    k.grid(28, 10, (u, v) => { const t = u * TAU, rr = r * (1 - v); const px = cx + Math.cos(t) * rr * 1.4, pz = cz - Math.sin(t) * rr; const n = fbm(px * 0.012 + sd, pz * 0.012, 4); return [px, -4 + (h * Math.pow(v, 1.3) * (0.5 + n)) , pz]; }, { wrap: true });
  }
}
