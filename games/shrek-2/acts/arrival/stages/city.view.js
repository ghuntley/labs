import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, part, Batch, Geo, xf, many } from '../art/stage.js';
import { terrain, sky, range, ribbon } from '../art/land.js';
import { plant, scatter } from '../art/flora.js';
import { SignAtlas, sign, put, canvasTex, fitText, halos, Decals } from '../art/dress.js';
import { hillsideSign, billboardTex } from '../art/kingdom.js';
import { shade, family } from '../art/mat.js';
import { PALMS, GATE_Z } from './city.js';
import { fbm, smooth, rng, clamp } from '../../../core/math.js';
import { rectOut } from '../lib/geo.js';

const SHOPS = ['Glass Slipper Repairs', 'Beanstalk & Co.', 'The Gilded Goose', 'Pixie Polish', 'Wigs of Wonder', 'Mirror Mirror Optics', 'Hoof Heaven Spa', 'Once Upon a Latte',
  'Rapunzel\'s Extensions', 'Sir Loin\'s Steaks', 'Troll Toll Insurance', 'Ever After Hours', 'The Poisoned Pear', 'Wandering Wands', 'Ye Olde Smoothie', 'Gingerbread Gym',
  'Seven League Sneakers', 'Frog Prince Dating', 'Cauldron Coffee', 'Knight Owl Books', 'Enchanted Escrow', 'Pumpkin Motors', 'Tiara Time', 'The Velvet Drawbridge',
  'Merlin\'s Mortgages', 'Fairy Floss & Fudge', 'Royal Flush Plumbing', 'Spellbound Spa', 'Golden Egg Brokers', 'Damsels in Distresswear', 'Big Bad Barbers', 'Crumb Trail Maps'];
const BOARDS = [['#2a3a2e', '#e8c870'], ['#5a1a24', '#f0d8a0'], ['#1e2a4a', '#f0e0b0'], ['#f0e6d0', '#6a2a2a'], ['#3a2440', '#f0c0e0'], ['#1a1a1a', '#e0b850']];

// Ground: flat through town, climbing to the palace hill in the north and rolling country in the south.
const PAL = [0, 30, -290], SIGN = [125, -440];
function H(x, z) {
  const ax = Math.abs(x);
  let y = -0.08;
  // climb to the palace
  const climb = smooth((-z - 142) / 140);
  y += PAL[1] * climb;
  const town = rectOut(x, z, -170, -400, 170, 128);
  if (z > 128) {
    const out = Math.max(0, ax - 28), south = smooth((z - 128) / 60);
    y += smooth(out / 140) * south * (6 + 45 * fbm(x / 160 + 2, z / 160, 3, 11)) + smooth((z - 280) / 250) * (20 + 30 * fbm(x / 200, 3.3, 2, 4));
  } else y += smooth(town / 160) * (10 + 50 * fbm(x / 200, z / 200 + 5, 3, 3));
  // shoulders of the palace hill
  if (z < -150) y += smooth((ax - 80) / 120) * climb * 18 * fbm(x / 90, z / 90, 2, 6);
  // wooded ridge behind, carrying the sign on its eastern flank
  const ridge = smooth((-z - 360 - 30 * fbm(x / 150, 1.7, 2, 9)) / 240), flank = 0.7 + 0.6 * smooth((x + 80) / 280);
  y += ridge * flank * (130 + 120 * fbm(x / 220, z / 220, 3, 8));
  return y;
}

export async function build(ctx) {
  const S = await setup(ctx, 'city'), night = S.variant === 'night', eve = S.variant === 'evening', lit = night || eve;
  const K = S.kit, r = rng(672);
  S.lamps(night ? 1 : eve ? 0.7 : 0.15, 1.4);
  await sky(S);

  await terrain(S, { bounds: [-1100, -1200, 1100, 900], focus: [-260, -560, 260, 320], cell: 7, height: H,
    layers: [{ set: 'grass', color: '#6c9a40', scale: 8 }, { set: 'dirt', color: '#a89470', scale: 6 }, { set: 'grass', color: '#3a7a50', scale: 16 }],
    splat: (x, z, y) => [z > 128 ? 1 - smooth((Math.abs(x) - 7.6) / 1.5) : 0, smooth((y - 45) / 30) * 0.9 + (z < -150 && Math.abs(x) > 60 ? 0.8 * fbm(x / 40, z / 40, 2, 3) : 0), 0.85 + 0.3 * fbm(x / 50, z / 50, 2, 2)] });
  range(S, { r: 1300, depth: 500, h: 300, y: 20, color: '#3e6a70', base: '#3a6448', seed: 6, sharp: 1.0, freq: 2 });

  // streets
  const G = new Geo();
  G.m('pave', '#c8b49c').box(0, -0.2, 50, 14.4, 0.2, 400).box(0, -0.2, 20, 420, 0.202, 14);
  const up = []; for (let z = -150; z >= PAL[2] + 8; z -= 5) up.push([Math.sin((-z - 150) / 45) * 8 * smooth((-z - 150) / 30) * smooth((z - PAL[2] - 10) / 30), z]);
  G.add(ribbon(up, 14.4, H, { lift: 0.12, tile: 1, across: 2 }));
  G.m('tile', '#d8ccb8');
  for (const f of [-1, 1]) {
    G.box(f * 9.9, -0.2, 73.5, 5.4, 0.23, 93).box(f * 9.9, -0.2, -66, 5.4, 0.23, 158);
    G.box(f * 110, -0.2, 28.8, 195, 0.23, 3.6).box(f * 110, -0.2, 11.2, 195, 0.23, 3.6);
  }
  G.m('lime', '#e0d6c4');
  for (const f of [-1, 1]) {
    G.box(f * 7.3, -0.2, 73.5, 0.3, 0.25, 93).box(f * 7.3, -0.2, -66, 0.3, 0.25, 158);
    G.box(f * 107, -0.2, 27, 200, 0.25, 0.3).box(f * 107, -0.2, 13, 200, 0.25, 0.3);
  }
  // palace forecourt
  G.m('lime', '#d8ccb4').box(0, PAL[1] - 12, PAL[2] - 25, 150, 12.3, 90).box(0, PAL[1] - 12, PAL[2] + 22, 40, 11.5, 8);

  // buildings
  const B = new Batch(), A = new SignAtlas(4, 8, 512, 72), cells = SHOPS.map((n, i) => A.label(n, { bg: BOARDS[i % 6][0], color: BOARDS[i % 6][1], style: i % 3 === 0 ? 'italic' : '' }));
  const E2 = new SignAtlas(4, 4, 256, 128);
  const blades = ['Cobbler', 'Beans', 'Gold', 'Polish', 'Wigs', 'Optics', 'Spa', 'Latte', 'Hair', 'Steaks', 'Tolls', 'Lounge', 'Pears', 'Wands', 'Juice', 'Gym'].map((n, i) => E2.label(n, { bg: BOARDS[i % 6][0], color: BOARDS[i % 6][1], style: 'italic' }));
  let si = 0, bi = 0; const order = [0, 4, 1, 3, 2, 5, 1, 0, 2, 4, 3, 1];
  const shop = (x, z, yaw, kind, sx = 1, blade = false) => {
    const id = kind ?? order[bi++ % order.length], c = Math.cos(yaw), s = Math.sin(yaw), at = (lx, y, lz) => [x + c * lx + s * lz, y, z - s * lx + c * lz];
    B.put(K, 'lib_shop' + id, xf(x, 0, z, yaw, [sx, 1, 1]));
    const n = si++; A.quad(cells[n % cells.length], at(0, 4.67, 0.375), 8.1 * sx, 1.12, yaw);
    if (blade) {
      const lx = (n % 2 ? 1 : -1) * 5.2, [px, , pz] = at(lx, 0, 1.5), cell = blades[n % 16];
      E2.quad(cell, at(lx + 0.06, 5.0, 1.5), 1.9, 0.95, yaw + Math.PI / 2); E2.quad(cell, at(lx - 0.06, 5.0, 1.5), 1.9, 0.95, yaw - Math.PI / 2);
      G.push(px, 0, pz, yaw).m('wood', '#4a3020').box(0, 4.47, 0, 0.1, 1.06, 2).m('metal', '#3a3a40').box(0, 5.65, -0.2, 0.06, 0.06, 2.6).box(0, 5.5, 0.6, 0.03, 0.2, 0.03).box(0, 5.5, -0.6, 0.03, 0.2, 0.03).pop();
    }
  };
  for (const f of [-1, 1]) {
    const yaw = -f * Math.PI / 2;
    for (let i = 0; i < 7; i++) shop(f * 12.4, 120 - (i + 0.5) * (90 / 7), yaw, [0, 4, 1, 3, 0, 4, 2, 3, 1, 5, 0, 2, 3, 1][i + (f > 0 ? 7 : 0)], 90 / 7 / 12, i % 2 === 0);
    B.put(K, 'lib_side', xf(f * 18.4, 0, 30, Math.PI)); B.put(K, 'lib_side', xf(f * 18.4, 0, 10, 0));
    // flat roofs carry a billboard in the east and, later in the story, a giant's distraction in the west
    for (let i = 0; i < 6; i++) shop(f * 12.4, 4 - i * 12, yaw, (f > 0 && i === 4) || (f < 0 && i === 3) ? 5 : (f > 0 && i === 1) ? 4 : [1, 3, 2, 0, 4, 0, 2, 1, 0, 3, 1, 2][i + (f > 0 ? 6 : 0)], 1, i % 2 === 1);
    for (let i = 0; i < 3; i++) { shop(f * (30.4 + i * 12), 30.4, Math.PI); shop(f * (30.4 + i * 12), 9.6, 0); }
    for (let i = 0; i < 2; i++) {
      const z = -80 - i * 32; B.put(K, 'lib_gatewall', xf(f * 13, 0, z, yaw)); B.put(K, 'lib_mansion' + ((i + (f > 0 ? 1 : 0)) % 2), xf(f * 32, 0, z, yaw));
      G.m('gravel', '#d8ccb0').box(f * 22, -0.2, z, 18, 0.22, 5);
    }
  }
  // billboard on a flat roof
  const bb = billboardTex(), bbm = shade(new THREE.MeshStandardMaterial({ map: bb, roughness: 0.6, emissive: '#ffffff', emissiveMap: bb, emissiveIntensity: lit ? 0.9 : 0.12 }), { lite: true });
  const bbg = new THREE.PlaneGeometry(13.4, 6);
  for (const [x, z, yaw] of [[18.5, -44, -0.75], [18.5, 120 - 2.5 * (90 / 7), -0.8]]) {
    B.put(K, 'billboard', xf(x, 13.8, z, yaw));
    const m = new THREE.Mesh(bbg, bbm); m.position.set(x + Math.sin(yaw) * 0.08, 13.8 + 6.25, z + Math.cos(yaw) * 0.08); m.rotation.y = yaw; S.add(m);
    put(S, sign('Ask for magic!', 6, 1.6, { bg: null, color: '#fff0c0', style: 'italic', glow: lit ? 0.9 : 0.1 }), x + Math.sin(yaw) * 0.14, 24, z + Math.cos(yaw) * 0.14, yaw);
  }
  S.onDispose(() => { bb.dispose(); bbm.dispose(); bbg.dispose(); });
  for (const z of [-35, -25]) B.put(K, 'lib_cafe', xf(11.2, 0, z, Math.PI / 2));
  B.put(K, 'lib_cafe', xf(-11.2, 0, 66, Math.PI / 2)); B.put(K, 'lib_cafe', xf(11.2, 0, 96, Math.PI / 2));
  S.add(B.build()); S.add(A.build({ glow: lit ? 0.5 : 0 })); S.add(E2.build({ glow: lit ? 0.5 : 0 }));

  // outer town
  const far = [[], [], []];
  for (let x = -240; x <= 240; x += 18) for (let z = -300; z < 112; z += 18) {
    const px = x + r.range(-4, 4), pz = z + r.range(-4, 4), ax = Math.abs(px);
    if (ax < 34 && pz > -66) continue; if (ax < 62 && pz <= -66 && pz > -140) continue; if (Math.abs(pz - 20) < 30 && ax < 82) continue; if (Math.abs(pz - 20) < 14) continue;
    if (ax < 26 || (pz < -240 && ax < 110)) continue;
    if (r() < (ax > 120 || pz < -160 ? 0.7 : 0.25) * (S.level < 2 ? 1.3 : 1)) continue;
    far[r.int(0, 2)].push([px, H(px, pz) - 0.5, pz, r.int(0, 3) * Math.PI / 2 + r.range(-0.1, 0.1), r.range(0.9, 1.35), r.pick(['#ffffff', '#f4e4d4', '#e4e4f0', '#f0f0e0'])]);
  }
  far.forEach((l, i) => many(S, 'lib_far' + i, l, { shadow: false }));

  // gate
  const gate = ['gate_e', 'gate_w', 'gate_arch'].map(n => put(S, part(K, n), 0, 0, GATE_Z));
  const WX = 13, WZ = 162, WY = -0.4, wel = put(S, part(K, 'welcome'), WX, 0, WZ, WY);
  const wt = canvasTex(512, 512, (x, w) => { fitText(x, 'Welcome to', w / 2, 120, 380, 80, { color: '#f8ecd0', style: 'italic', stroke: '#4a2a14' }); fitText(x, ['FAR FAR', 'AWAY'], w / 2, 270, 400, 220, { color: '#f8ecd0', stroke: '#4a2a14' }); });
  const wm = sign('', 3, 3, { map: wt, bg: null, glow: lit ? 0.4 : 0 }); wm.position.set(0, 4.3, 0.22); wel.add(wm);

  // palace and hillside sign
  put(S, part(K, 'palace_far', { shadow: false }), PAL[0], PAL[1] + 0.2, PAL[2], 0, 1.15);
  const hs = hillsideSign(S, 170, lit ? 1 : 0.2), sy = H(SIGN[0], SIGN[1]);
  hs.position.set(SIGN[0], sy + 18, SIGN[1] + 20); hs.rotation.y = -0.3; S.add(hs);
  
  // palms, lamps
  const yawOf = x => (x > 0 ? 0.3 : Math.PI - 0.3), PS = 1.3;
  const palms = await plant(S, 'palm', PALMS.map(([x, z]) => [x, 0, z, PS, yawOf(x)]), { variants: 2 });
  many(S, 'lib_planter', PALMS.map(([x, z]) => [x, 0, z]));
  const lamps = [];
  for (let z = 100; z > -130; z -= 32) for (const f of [-1, 1]) { const zz = z + (f > 0 ? 0 : 6); if (Math.abs(zz - 20) > 12 && Math.abs(zz) > 4 && Math.abs(zz + 30) > 6 && Math.abs(zz - 50) > 4 && Math.abs(zz - 74) > 3) lamps.push([f * 7.9, 0, zz, f > 0 ? Math.PI : 0]); }
  const lampMesh = many(S, 'lib_lamp', lamps);
  if (lit) {
    halos(S, lamps.map(([x, , z]) => [x, 4.8, z, 2.4]), { k: 0.4, flicker: 0.04 });
    for (const [x, , z] of lamps) S.light([x * 0.9, 5, z], '#ffc078', 70, 28);
    S.light([0, 8, GATE_Z + 8], '#ffb868', 80, 30); S.light([0, 8, GATE_Z - 8], '#ffb868', 60, 26); S.light([0, 9, 20], '#ffb868', 80, 34);
    halos(S, [[-40, 30, -20], [40, 30, -20], [0, 45, -30], [-20, 60, -40], [20, 60, -40]].map(([x, y, z]) => [x, PAL[1] + y, PAL[2] + z + 20, 22, '#ffb060']), { k: 0.12, flicker: 0 });
  }

  // greenery
  const cyp = [];
  for (const f of [-1, 1]) {
    for (let i = 0; i < 2; i++) for (const d of [-13, -9, -5.5, 5.5, 9, 13]) cyp.push([f * 16.5, 0, -80 - i * 32 + d, 1.1 + r() * 0.35]);
    for (let z = 142; z < 290; z += 13) cyp.push([f * 27, H(f * 27, z), z + (f > 0 ? 5 : 0), 1.2 + r() * 0.4]);
    for (let i = 2; i < up.length - 2; i += 3) { const [x, z] = up[i]; cyp.push([x + f * 11, H(x + f * 11, z) - 0.3, z, 1.5]); }
    for (let x = 24; x < 100; x += 7) cyp.push([f * x, 0, 131, 1.1 + r() * 0.4]);
  }
  const oaks = scatter(S, 220, [-520, -620, 520, 520], (x, z) => (z > 135 ? Math.abs(x) > 40 : Math.abs(x) > 170 || (z < -150 && Math.abs(x) > 24)) && rectOut(x, z, -90, PAL[2] - 90, 90, PAL[2] + 30) > 5 && Math.hypot((x - SIGN[0]) * 0.6, z - SIGN[1] - 30) > 60, { height: H, s: [1.6, 3.4], sink: 1 });
  for (const f of [-1, 1]) for (const [x, z] of [[24, -68], [26, -96], [24, -126], [50, -96], [36, -134]]) oaks.push([f * x, 0, z, 1.1 + r() * 0.3]);
  await plant(S, 'cypress', cyp, { variants: 2, lo: S.level < 3 });
  await plant(S, 'oak', oaks, { lo: true, shadow: false });
  await plant(S, 'bush', scatter(S, 60, [-70, 134, 70, 270], (x, z) => Math.abs(x) > 23 || (Math.abs(x) > 11 && z > 170), { height: H, s: [1, 2] }), { lo: true });
  S.cover('flowers', [-50, 132, 50, 240], { height: H, mask: x => Math.abs(x) > 10, count: 600 });
  S.cover('grass', [-40, 132, 40, 230], { height: H, mask: x => Math.abs(x) > 9.5, density: 0.5, max: 1500 });
  S.add(await G.build({ shadow: false }));

  const D = new Decals();
  for (let i = 0; i < 24; i++) D.add(i % 3 ? 'stain' : 'crack', [r.range(-6, 6), 0.01, r.range(-130, 190)], r.range(2, 4), undefined, 'up', i, 0.3);
  await D.build(S);

  // A giant on the road brings the gate arch down and flattens whatever stands in its way.
  const arch = gate[2], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), ax = new THREE.Vector3(), sc = new THREE.Vector3(), pv = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const topple = (x, z, t, yaw, s) => { ax.set(0, 0, x > 0 ? -1 : 1); q.setFromAxisAngle(ax, t * 1.45).multiply(q2.setFromAxisAngle(Y, yaw)); return m4.compose(pv.set(x, 0, z), q, sc.setScalar(s)); };
  const setAll = (list, i, m) => { for (const c of list) if (c) { c.setMatrixAt(i, m); c.instanceMatrix.needsUpdate = true; } };
  const things = [
    ...PALMS.map(([x, z], i) => ({ x, z, t: 0, set: t => setAll([palms.children[(i % 2) * 2], palms.children[(i % 2) * 2 + 1]], i >> 1, topple(x, z, t, yawOf(x), PS)) })),
    ...lamps.map(([x, , z, yaw], i) => ({ x, z, t: 0, set: t => setAll(lampMesh.children, i, topple(x, z, t, yaw, 1)) })),
    { x: WX, z: WZ, t: 0, set: t => { wel.rotation.set(0, WY, -t * 1.45, 'ZYX'); } },
  ];
  const chunk = new Geo(); chunk.m('lime', '#e0d4bc').box(0, -0.7, 0, 1.8, 1.4, 1.5);
  const N = 22, rubble = new THREE.InstancedMesh(chunk.geos()[0].geo, await family('lime'), N); rubble.userData.own = rubble.userData.keepUv = true; rubble.visible = false; rubble.frustumCulled = false; rubble.castShadow = rubble.receiveShadow = true; S.add(rubble);
  const bits = Array.from({ length: N }, () => ({ p: [(r() - 0.5) * 14, 11 + r() * 5, GATE_Z + (r() - 0.5) * 5], v: [(r() - 0.5) * 10, r() * 3, -4 - r() * 10], s: 0.6 + r() * 0.9, a: r() * 6 }));
  const eul = new THREE.Euler();
  const lay = t => bits.forEach((b, i) => {
    const fall = Math.sqrt((2 * b.p[1]) / 20), u = Math.min(t, fall), y = Math.max(0.5, b.p[1] - 10 * u * u);
    eul.set(b.a + u * 3, b.a * 2 + u * 2, u); rubble.setMatrixAt(i, m4.compose(pv.set(b.p[0] + b.v[0] * u, y, b.p[2] + b.v[2] * u), q.setFromEuler(eul), sc.setScalar(b.s)));
  });
  let broken = -1, plinth = null;
  const reset = () => { broken = -1; arch.visible = true; rubble.visible = false; for (const o of things) if (o.t) { o.t = 0; o.set(0); } if (plinth) plinth.visible = false; };
  // Something to stand a floating lure on when another act hangs one over the estates.
  const P2 = new Geo(); P2.m('lime', '#e8dcc4').cyl(0, 0, 0, 2.2, 1, 1.8, 14).m('paint', '#f6efe2').cyl(0, 0.93, 0, 3.2, 0.07, 3.4, 16);
  plinth = S.add(await P2.build()); plinth.visible = false;
  let seen = null;
  S.tick((dt, t, g) => {
    let giant = null; for (const a of g.actors.values()) if (a.height > 10 && a.visible) giant = a;
    if (seen !== g.gen) { seen = g.gen; reset(); }
    if (!giant) return;
    if (!plinth.visible) for (const p of g.props.values()) if (p.pos[1] > 8 && p.pos[2] < -64 && Math.abs(p.pos[0]) > 11 && p.id.startsWith('lure')) { plinth.position.set(p.pos[0] + Math.sign(p.pos[0]) * 1, 0, p.pos[2]); plinth.scale.set(1, p.pos[1], 1); plinth.visible = true; }
    if (broken < 0 && giant.pos[2] < GATE_Z + 9) { broken = giant.pos[2] < GATE_Z - 20 ? 5 : 0; arch.visible = false; rubble.visible = true; lay(broken); rubble.instanceMatrix.needsUpdate = true; }
    if (broken >= 0 && broken < 2) { broken += dt; lay(broken); rubble.instanceMatrix.needsUpdate = true; }
    for (const o of things) {
      if (!o.t && Math.hypot(giant.pos[0] - o.x, giant.pos[2] - o.z) < 6.5) o.t = 0.001;
      if (o.t && o.t < 1) { o.t = clamp(o.t + dt * 1.4); o.set(o.t * o.t); }
    }
  });
  return done(S, { cache: true, resume: reset });
}
