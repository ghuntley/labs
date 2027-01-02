import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, part, Batch, Geo, xf, many } from '../art/stage.js';
import { terrain, sky, range, ribbon } from '../art/land.js';
import { plant, scatter, woodland } from '../art/flora.js';
import { SignAtlas, sign, put, canvasTex, fitText, halos, Decals } from '../art/dress.js';
import { hillsideLetters, billboardTex } from '../art/kingdom.js';
import { shade, family } from '../art/mat.js';
import { PALMS, GATE_Z } from './city.js';
import { fbm, smooth, rng, clamp } from '../../../core/math.js';
import { rectOut } from '../lib/geo.js';

// Trades of the ten house styles in the kit: board colour, lettering, blade word and names.
const TRADES = [
  ['#243c2a', '#e8cc80', 'Couture', ['Damsels in Distresswear', 'The Velvet Drawbridge', 'Versarchery', 'Ever After Atelier']],
  ['#2c4654', '#f0d890', 'Potions', ['Pixie Polish', 'Spellbound Spa', 'Hoof Heaven Spa', 'The Poisoned Pear']],
  ['#a03e5e', '#fff0e0', 'Cakes', ['Fairy Floss & Fudge', 'Gingerbread Gym', 'The Gilded Goose', 'Let Them Eat Cake']],
  ['#4a201c', '#e8c070', 'Books', ['Knight Owl Books', 'Crumb Trail Maps', 'Once Upon a Tome', 'Chapter & Curse']],
  ['#5a1822', '#f0d080', 'Gifts', ['Wandering Wands', 'Tiara Time', 'Golden Egg Brokers', 'Wigs of Wonder']],
  ['#243e78', '#f4e4b0', 'China', ['Mirror Mirror Optics', 'Enchanted Escrow', "Merlin's Mortgages", 'Royal Flush Plumbing']],
  ['#4e2c18', '#f0d8a0', 'Cobbler', ['Glass Slipper Repairs', 'Seven League Sneakers', 'Big Bad Barbers', 'Pumpkin Motors']],
  ['#6a2222', '#f8e8c0', 'Café', ['Once Upon a Latte', 'Cauldron Coffee', "Sir Loin's Steaks", 'Ye Olde Smoothie']],
  ['#4e3270', '#f8e0f0', 'Flowers', ['Beanstalk & Co.', "Rapunzel's Extensions", 'Frog Prince Dating', 'Briar Rose Blooms']],
  ['#7a2420', '#f0c860', 'Armour', ['Troll Toll Insurance', 'Ever After Hours', 'Knights in Shining', 'Excalibur & Sons']],
];
const ESTATES = ['Chateau Charming', 'Villa Goldilocks', 'Casa Cinderella', 'Manderley Manor'];

// Ground: flat through town, climbing to the palace hill in the north and rolling country in the south.
const PAL = [0, 30, -290], SIGN = [185, -470];
function H0(x, z) {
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
  // gullies break up the slopes
  if (ridge > 0) y -= ridge * 26 * (1 - Math.abs(fbm(x / 70, z / 160, 2, 21) * 2 - 1)) ** 3;
  return y;
}
// a level shelf for the sign
const SHELF = H0(SIGN[0], SIGN[1]);
function H(x, z) {
  const y = H0(x, z), dx = x - SIGN[0], dz = z - SIGN[1], a = Math.abs(dx * 0.94 + dz * 0.34), f = dz * 0.94 - dx * 0.34;
  const k = (1 - smooth((a - 85) / 50)) * (1 - smooth((Math.abs(f) - 6) / 45));
  return k > 0 ? y + (SHELF - f * 0.9 - y) * k : y;
}
const woods = (x, z, y) => smooth((y - 35) / 25) * 0.9 + smooth((fbm(x / 90, z / 90, 3, 31) - 0.42) * 5) * 0.7;

export async function build(ctx) {
  const S = await setup(ctx, ['city', 'kingdom']), night = S.variant === 'night', eve = S.variant === 'evening', lit = night || eve, rich = S.level >= 2;
  const [K, F] = S.kits, r = rng(672);
  S.lamps(night ? 1 : eve ? 0.7 : 0.15, 1.4); S.lit = night ? 1 : eve ? 0.7 : 0; S.paneGain = 1.5;
  await sky(S);

  const tc = new THREE.Color(), dry = new THREE.Color(1.25, 1.08, 0.75), lush = new THREE.Color(0.85, 1.0, 0.85), deep = new THREE.Color(0.42, 0.56, 0.46);
  await terrain(S, { bounds: [-1100, -1200, 1100, 900], focus: [-260, -560, 260, 320], cell: 7, height: H,
    layers: [{ set: 'grass', color: '#6a8c3c', scale: 8 }, { set: 'dirt', color: '#a08a68', scale: 6 }, { set: 'grass', color: '#3e6a44', scale: 16 }],
    splat: (x, z, y) => [z > 128 ? 1 - smooth((Math.abs(x) - 7.6) / 1.5) : 0, smooth((y - 45) / 30) * 0.9 + (z < -150 && Math.abs(x) > 60 ? 0.8 * fbm(x / 40, z / 40, 2, 3) : 0)],
    colorAt: (x, z, y) => { tc.copy(lush).lerp(dry, smooth((fbm(x / 60, z / 60, 3, 5) - 0.45) * 4)); tc.lerp(deep, clamp(woods(x, z, y) - 0.3)); return tc.multiplyScalar(0.85 + 0.3 * fbm(x / 25, z / 25, 2, 2)); } });
  range(S, { r: 1300, depth: 500, h: 300, y: 20, color: '#4a6a84', base: '#3a5c50', seed: 6, sharp: 1.0, freq: 2 });
  range(S, { r: 1000, depth: 300, h: 150, y: 10, color: '#3e5e5a', base: '#34503e', seed: 12, sharp: 1.2, freq: 3, a0: 3.4, a1: 6.0 });

  // streets: fan-laid setts, worn paler down the wheel tracks and darker in the gutters
  const G = new Geo();
  const wear = (across, along) => { const a = Math.abs(across), track = Math.exp(-((a - 2.6) ** 2) / 1.2) + Math.exp(-((a - 4.4) ** 2) / 1.2); return (0.9 + 0.12 * track - 0.22 * smooth((a - 5.8) / 1.3)) * (0.9 + 0.2 * fbm(across / 6, along / 9, 2, 7)); };
  G.m('setts', '#f0e2d0').floor(-7.2, -150, 7.2, 250, 0, 1.2, { shade: v => wear(v.x, v.z), along: rich ? 4 : 10 });
  for (const f of [-1, 1]) G.floor(f > 0 ? 7.2 : -210, 13, f > 0 ? 210 : -7.2, 27, 0, rich ? 3 : 7, { shade: v => wear(v.z - 20, v.x) });
  const up = []; for (let z = -150; z >= PAL[2] + 8; z -= 5) up.push([Math.sin((-z - 150) / 45) * 8 * smooth((-z - 150) / 30) * smooth((z - PAL[2] - 10) / 30), z]);
  G.add(ribbon(up, 14.4, H, { lift: 0.12, tile: 1, across: 2 }));
  G.m('slabs', '#d8ccbc');
  const walk = (d, along) => (0.95 - 0.3 * smooth((d - 3.6) / 1.6)) * (0.92 + 0.16 * fbm(along / 7, d, 2, 3));
  for (const f of [-1, 1]) {
    const [x0, x1] = f > 0 ? [7.2, 12.6] : [-12.6, -7.2];
    for (const [z0, z1] of [[27, 120], [-145, 13]]) G.floor(x0, z0, x1, z1, 0.03, 1.35, { shade: v => walk(Math.abs(v.x) - 7.2, v.z), along: 6 });
    for (const [z0, z1, e] of [[27, 30.6, 27], [9.4, 13, 13]]) G.floor(f > 0 ? 12.6 : -208, z0, f > 0 ? 208 : -12.6, z1, 0.03, 1.8, { shade: v => walk(Math.abs(v.z - e) * 1.4, v.x) });
  }
  G.m('trim', '#b8ae9e');
  for (const f of [-1, 1]) {
    G.box(f * 7.3, -0.2, 73.5, 0.3, 0.25, 93).box(f * 7.3, -0.2, -66, 0.3, 0.25, 158);
    G.box(f * 107, -0.2, 27, 200, 0.25, 0.3).box(f * 107, -0.2, 13, 200, 0.25, 0.3);
  }
  // palace forecourt
  G.m('masonry', '#d8ccb4', 2).box(0, PAL[1] - 12, PAL[2] - 25, 150, 12.3, 90).box(0, PAL[1] - 12, PAL[2] + 22, 40, 11.5, 8);
  G.m('trim', '#e8dcc8');
  for (let x = -72; x <= 72; x += 6) if (Math.abs(x) > 20) G.box(x, PAL[1] + 0.3, PAL[2] + 19.5, 3.4, 1.8, 1);
  for (const f of [-1, 1]) G.box(f * 47.5, PAL[1] + 0.3, PAL[2] + 19.5, 55, 0.8, 1);

  // buildings
  const B = new Batch(), A = new SignAtlas(4, 12, 512, 72), E2 = new SignAtlas(4, 4, 256, 128);
  const board = (text, bg, fg, i) => A.cell((x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, bg); g.addColorStop(1, '#' + new THREE.Color(bg).multiplyScalar(0.6).getHexString()); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = fg; x.globalAlpha = 0.7; x.lineWidth = 2; x.strokeRect(7, 7, w - 14, h - 14); x.globalAlpha = 1;
    const o = { style: i % 3 === 0 ? 'italic' : '', max: 50 }, t = i % 3 === 1 ? text.toUpperCase() : text;
    fitText(x, t, w / 2 + 2, h / 2 + 5, w - 90, h - 22, { ...o, color: 'rgba(0,0,0,0.55)' }); fitText(x, t, w / 2, h / 2 + 2, w - 90, h - 22, { ...o, color: fg });
    x.fillStyle = fg; for (const s of [-1, 1]) { x.beginPath(); x.arc(w / 2 + s * (w / 2 - 26), h / 2, 5, 0, 7); x.fill(); }
  });
  const cells = TRADES.map(([bg, fg, , names], k) => names.map((n, i) => board(n, bg, fg, k + i)));
  const blades = TRADES.map(([bg, fg, word]) => E2.label(word, { bg, color: fg, style: 'italic' }));
  const used = TRADES.map(() => 0), order = [3, 7, 0, 8, 6, 1, 9, 2, 5, 4];
  let bi = 0, si = 0;
  const shop = (x, z, yaw, kind, sx = 1, blade = false, dress = false, lo = false) => {
    const id = kind ?? order[bi++ % order.length], c = Math.cos(yaw), s = Math.sin(yaw), at = (lx, y, lz) => [x + c * lx + s * lz, y, z - s * lx + c * lz];
    const n = si++, k = used[id]++;
    B.put(K, 'lib_shop' + id, xf(x, 0, z, yaw, [sx, 1, 1]), k ? ['#ffffff', '#f6eee6', '#eef0f6', '#f8f4ea'][k % 4] : undefined, lo);
    A.quad(cells[id][k % 4], at(0, 4.67, 0.375), 8.1 * sx, 1.12, yaw);
    if (blade) {
      const lx = (n % 2 ? 1 : -1) * 5.6 * sx, cell = blades[id];
      B.put(K, 'lib_blade', xf(...at(lx, 0, 0), yaw));
      E2.quad(cell, at(lx + 0.06, 5.0, 1.5), 1.9, 0.95, yaw + Math.PI / 2); E2.quad(cell, at(lx - 0.06, 5.0, 1.5), 1.9, 0.95, yaw - Math.PI / 2);
    }
    if (dress) {
      const side = n % 2 ? 1 : -1, put_ = (name, lx, lz = 0.2, turn = 0) => B.put(K, name, xf(...at(lx, 0.03, lz), yaw + turn));
      if (id === 8) put_('lib_stall', side * 3.4);
      else if (id === 2 || id === 7) { put_('lib_cafe', side * 3.4, 1.5); put_('lib_board', -side * 2.6, 1.1, 0.4); }
      else if (id === 6 || id === 9 || id === 1) put_('lib_goods', (id === 6 ? -2.5 : side * 3.6), 0.15);
      else if (id === 3) put_('lib_bench', side * 3.4, 0.1);
      else if (id === 5) put_('lib_trough', side * 3.4, 0.1);
      else if (rich) put_('lib_board', side * 3.2, 1.0, -0.5);
    }
  };
  const SOUTH = { '-1': [9, 2, 6, 4, 7, 0, 3], 1: [1, 8, 0, 7, 5, 3, 4] }, NORTH = { '-1': [8, 1, 9, 5, 2, 4], 1: [6, 4, 7, 2, 5, 0] };
  for (const f of [-1, 1]) {
    const yaw = -f * Math.PI / 2;
    for (let i = 0; i < 7; i++) shop(f * 12.4, 120 - (i + 0.5) * (90 / 7), yaw, SOUTH[f][i], 90 / 7 / 12, i % 2 === 0, (rich || i % 2 === 0) && !(f > 0 && i === 0) && !(f < 0 && i === 5));
    for (const [z, yw] of [[30, Math.PI], [10, 0]]) { B.put(K, 'lib_side', xf(f * 18.4, 0, z, yw)); A.quad(cells[7][(f > 0 ? 2 : 0) + (z > 20 ? 1 : 0)], [f * 18.4, 4.67, z + Math.cos(yw) * 1.125], 8.1, 1.12, yw); }
    // flat roofs carry a billboard in the east and, later in the story, a giant's distraction in the west
    for (let i = 0; i < 6; i++) shop(f * 12.4, 4 - i * 12, yaw, NORTH[f][i], 1, i % 2 === 1, (rich || i % 2 === 1) && i > 1);
    for (let i = 0; i < (rich ? 3 : 2); i++) { shop(f * (30.4 + i * 12), 30.4, Math.PI, undefined, 1, false, false, i > 0 || S.level < 3); shop(f * (30.4 + i * 12), 9.6, 0, undefined, 1, false, false, i > 0); }
    for (let i = 0; i < 2; i++) {
      const z = -80 - i * 32, e = i + (f > 0 ? 2 : 0), gw = f > 0 && i === 0 ? 0 : (i + (f > 0 ? 0 : 1)) % 2;
      B.put(K, 'lib_gatewall' + gw, xf(f * 13, 0, z, yaw)); B.put(K, 'lib_mansion' + [0, 1, 2, 1][e], xf(f * 32, 0, z, yaw));
      A.quad(board(ESTATES[e], gw ? '#2a362a' : '#52261f', '#f0d890', 0), [f * 12.87, 5.32, z], 4.4, 0.9, yaw);
      G.m('gravel', '#c8bca0').box(f * 22, -0.2, z, 18, 0.22, 5);
    }
    B.put(K, 'lib_kiosk', xf(f * 11.2, 0.03, f > 0 ? 33 : 7, f));
    B.put(K, 'lib_post', xf(f * 11.6, 0.03, f > 0 ? 55.7 : -2, yaw));
  }
  // billboards on flat roofs
  const bb = billboardTex(), bbm = shade(new THREE.MeshStandardMaterial({ map: bb, roughness: 0.6, emissive: '#ffffff', emissiveMap: bb, emissiveIntensity: lit ? 0.9 : 0.12 }), { lite: true });
  const bbg = new THREE.PlaneGeometry(13.4, 6);
  for (const [x, z, yaw] of [[18.5, -44, -0.75], [18.5, 120 - 4.5 * (90 / 7), -0.8]]) {
    B.put(F, 'billboard', xf(x, 13.8, z, yaw));
    const m = new THREE.Mesh(bbg, bbm); m.position.set(x + Math.sin(yaw) * 0.08, 13.8 + 6.25, z + Math.cos(yaw) * 0.08); m.rotation.y = yaw; S.add(m);
    put(S, sign('Ask for magic!', 6, 1.6, { bg: null, color: '#fff0c0', style: 'italic', glow: lit ? 0.9 : 0.1 }), x + Math.sin(yaw) * 0.14, 24, z + Math.cos(yaw) * 0.14, yaw);
  }
  S.onDispose(() => { bb.dispose(); bbm.dispose(); bbg.dispose(); });
  for (const z of [-35, -25]) B.put(K, 'lib_cafe', xf(11.2, 0, z, Math.PI / 2));

  // landmarks rising behind the shopfronts
  const MARKS = [[0, -52, -30, 1], [1, 62, 70, 1], [2, -70, 78, 1.1], [2, 58, -48, 1], [0, 96, -150, 1.2], [1, -110, -170, 1.3], [0, -150, -40, 1.3], [2, 150, -100, 1.4]];
  for (const [k, x, z, s] of MARKS.slice(0, rich ? 8 : 5)) B.put(K, 'lib_mark' + k, xf(x, H(x, z) - 1, z, x > 0 ? -Math.PI / 2 + 0.5 : Math.PI / 2 - 0.5, s));
  // low walls along the approach
  for (const f of [-1, 1]) for (let z = 175; z < 280; z += 10) B.put(K, 'lib_verge', xf(f * 11, H(f * 11, z), z, Math.PI / 2));
  const town = S.add(B.build());
  // small fittings add little to the shadow maps
  if (S.level < 3) for (const m of town.children) if ((rich ? /gold|gloss|cards|deco|paint$|leaf/ : /gold|gloss|cards|deco|paint|leaf|metal|wood/).test(m.userData.fam)) m.castShadow = false;
  S.add(A.build({ glow: lit ? 0.5 : 0 })); S.add(E2.build({ glow: lit ? 0.5 : 0 }));

  // outer town
  const far = [[], [], [], [], []], yard = [];
  for (let x = -260; x <= 260; x += 17) for (let z = -330; z < 112; z += 17) {
    const px = x + r.range(-4, 4), pz = z + r.range(-4, 4), ax = Math.abs(px);
    if (ax < 34 && pz > -66) continue; if (ax < 58 && pz <= -66 && pz > -140) continue; if (Math.abs(pz - 20) < 28 && ax < (rich ? 70 : 56)) continue; if (Math.abs(pz - 20) < 14) continue;
    if (ax < 26 || (pz < -240 && ax < 110)) continue;
    if (MARKS.some(([k, mx, mz, s]) => Math.hypot(mx - px, mz - pz) < (k ? 18 : 10) * s)) continue;
    const y = H(px, pz);
    if (r() < (ax > 130 || pz < -170 ? 0.65 : 0.25) * (rich ? 1 : 1.4)) { yard.push([px, y - 0.5, pz, r.range(1.2, 1.9)]); continue; }
    far[r.int(0, 4)].push([px, y - 0.5, pz, r.int(0, 3) * Math.PI / 2 + r.range(-0.15, 0.15), r.range(0.9, 1.3), r.pick(['#ffffff', '#f4e4d4', '#e4e4f0', '#f0f0e0'])]);
  }
  far.forEach((l, i) => many(S, 'lib_far' + i, l, { kit: F, shadow: false }));

  // gate
  const gate = ['gate_e', 'gate_w', 'gate_arch'].map(n => put(S, part(K, n), 0, 0, GATE_Z));
  const ins = canvasTex(1024, 160, (x, w, h) => { const o = { max: 120, font: '"Trajan Pro", Georgia, serif' }; fitText(x, 'FAR FAR AWAY', w / 2 + 3, h / 2 + 9, w - 60, h - 30, { ...o, color: '#fff8e8' }); fitText(x, 'FAR FAR AWAY', w / 2, h / 2 + 6, w - 60, h - 30, { ...o, color: '#6a5038' }); });
  for (const s of [1, -1]) { const m = sign('', 9, 1.4, { map: ins, bg: null }); m.position.set(0, 15.5, s * 3.62); m.rotation.y = s > 0 ? 0 : Math.PI; gate[2].add(m); }
  const WX = 13, WZ = 162, WY = -0.4, wel = put(S, part(K, 'welcome'), WX, 0, WZ, WY);
  const wt = canvasTex(512, 512, (x, w) => { fitText(x, 'Welcome to', w / 2, 130, 340, 80, { color: '#f8ecd0', style: 'italic', stroke: '#4a2a14' }); fitText(x, ['FAR FAR', 'AWAY'], w / 2, 270, 360, 200, { color: '#f8ecd0', stroke: '#4a2a14' }); });
  const wm = sign('', 3, 3, { map: wt, bg: null, glow: lit ? 0.4 : 0 }); wm.position.set(0, 4.3, 0.22); wel.add(wm);

  // palace and hillside sign
  put(S, part(F, 'palace_far', { shadow: false }), PAL[0], PAL[1] + 0.2, PAL[2], 0, 1.15);
  hillsideLetters(S, { x: SIGN[0], z: SIGN[1], w: 170, yaw: -0.35, height: H, lit: lit ? 1 : 0.1, lift: 1 });

  // palms, lamps
  const yawOf = x => (x > 0 ? 0.3 : Math.PI - 0.3), PS = 1.3;
  const palms = await plant(S, 'palm', PALMS.map(([x, z]) => [x, 0, z, PS, yawOf(x)]), { variants: 2 });
  many(S, 'lib_planter', PALMS.map(([x, z]) => [x, 0, z]));
  const lamps = [];
  for (let z = 100; z > -130; z -= 32) for (const f of [-1, 1]) { const zz = z + (f > 0 ? 0 : 6); if (Math.abs(zz - 20) > 12 && Math.abs(zz) > 4 && Math.abs(zz + 30) > 6 && Math.abs(zz - 50) > 4 && Math.abs(zz - 74) > 3) lamps.push([f * 7.9, 0, zz, f > 0 ? Math.PI : 0]); }
  const lampMesh = many(S, 'lib_lamp', lamps);
  if (lit) {
    halos(S, lamps.map(([x, , z]) => [x, 5.1, z, 2.8]), { k: 0.4, flicker: 0.04 });
    for (const [x, , z] of lamps) S.light([x * 0.9, 5, z], '#ffc078', 70, 28);
    S.light([0, 8, GATE_Z + 8], '#ffb868', 80, 30); S.light([0, 8, GATE_Z - 8], '#ffb868', 60, 26); S.light([0, 9, 20], '#ffb868', 80, 34);
    halos(S, [[-40, 30, -20], [40, 30, -20], [0, 45, -30], [-20, 60, -40], [20, 60, -40]].map(([x, y, z]) => [x, PAL[1] + y, PAL[2] + z + 20, 22, '#ffb060']), { k: 0.12, flicker: 0 });
  }

  // greenery
  const cyp = [];
  for (const f of [-1, 1]) {
    for (let i = 0; i < 2; i++) for (const d of [-12, -6.5, 6.5, 12]) cyp.push([f * 17.5, 0, -80 - i * 32 + d, 1.0 + r() * 0.4]);
    for (let z = 142; z < 290; z += 11) cyp.push([f * (26 + r() * 3), H(f * 27, z), z + (f > 0 ? 5 : 0) + r() * 2, [1.3, 1.3 + r() * 0.7, 1.3]]);
    for (let i = 2; i < up.length - 2; i += 3) { const [x, z] = up[i]; cyp.push([x + f * 11, H(x + f * 11, z) - 0.3, z, 1.5]); }
    for (let x = 26; x < 100; x += 5.5) if (Math.abs(x - 50) > 5 && Math.abs(x - 90) > 5) cyp.push([f * x, 0, 132 + r() * 2, [1.2, 1.1 + r() * 0.6, 1.2]]);
  }
  const clear = (x, z) => rectOut(x, z, -90, PAL[2] - 90, 90, PAL[2] + 30) > 5 && !(Math.abs((x - SIGN[0]) * 0.94 + (z - SIGN[1]) * 0.34) < 92 && Math.abs((z - SIGN[1]) * 0.94 - (x - SIGN[0]) * 0.34 - 12) < 22);
  const oaks = scatter(S, 120, [-300, -420, 300, 400], (x, z) => (z > 135 ? Math.abs(x) > 36 : Math.abs(x) > 170 || (z < -150 && Math.abs(x) > 24)) && clear(x, z), { height: H, s: [1.4, 2.6], sink: 1 });
  for (const f of [-1, 1]) for (const [x, z] of [[24, -66], [27, -96], [24, -128], [50, -96], [36, -136]]) oaks.push([f * x, 0, z, 1.1 + r() * 0.3]);
  oaks.push(...yard.filter(([x, , z]) => Math.abs(x) < 120 && z > -220).slice(0, rich ? 60 : 20));
  await plant(S, 'cypress', cyp, { variants: 2, lo: S.level < 3 });
  await plant(S, 'oak', oaks, { lo: true, shadow: false });
  // woodland over the hills
  const wood = yard.filter(([x, , z]) => Math.abs(x) >= 120 || z <= -220).map(([x, y, z]) => [x, y, z, r.range(10, 16), r() < 0.25]);
  const NW = [600, 1500, 3200, 4500, 6000][S.level] ?? 3000;
  for (let i = 0; i < NW * 4 && wood.length < NW; i++) {
    const north = r() < 0.75, x = r.range(-600, 600), z = north ? r.range(-640, -150) : r.range(-150, 560), ax = Math.abs(x);
    if (z > 128 ? ax < 45 : ax < 250 && z > -150 || ax < 30 || (ax < 200 && z > -330 && r() < 0.7)) continue;
    if (!clear(x, z)) continue;
    const y = H(x, z); if (r() > woods(x, z, y) + 0.15) continue;
    wood.push([x, y, z, r.range(16, 28) * (rich ? 1 : 1.4), r() < (y > 160 ? 0.55 : 0.15)]);
  }
  woodland(S, wood);
  const bushes = scatter(S, 70, [-70, 134, 70, 270], (x, z) => Math.abs(x) > 23 || (Math.abs(x) > 12.5 && z > 170), { height: H, s: [1, 2] });
  for (const f of [-1, 1]) for (let x = 24; x < 70; x += 4.5) bushes.push([f * x + r(), 0, 133.5 + r() * 2, 1.2 + r()]);
  for (const [x, z] of [[15.5, 160], [11.5, 164.5], [16, 164], [-21, 150], [-21.5, 160], [21, 148]]) bushes.push([x, 0, z, 0.8 + r() * 0.5]);
  await plant(S, 'bush', bushes, { lo: !rich });
  S.cover('flowers', [-50, 132, 50, 240], { height: H, mask: (x, z) => Math.abs(x) > 12.5 || (z < 170 && Math.abs(x) > 10), count: 600 });
  S.cover('grass', [-40, 132, 40, 230], { height: H, mask: x => Math.abs(x) > 8.5, density: 0.8, max: rich ? 3000 : 1500 });
  if (rich) S.cover('tallgrass', [-40, 131, 60, 200], { height: H, mask: (x, z) => Math.abs(x) > 22 || (z < 136 && Math.abs(x) > 14), count: 500, clump: 0.6 });
  S.add(await G.build({ shadow: false }));

  const D = new Decals();
  for (let i = 0; i < 24; i++) D.add(i % 3 ? 'stain' : 'crack', [r.range(-6, 6), 0.01, r.range(-130, 190)], r.range(2, 4), undefined, 'up', i, 0.3);
  if (rich) for (let i = 0; i < 16; i++) D.add(i % 2 ? 'leaves' : 'petals', [(i % 4 < 2 ? 1 : -1) * r.range(4.5, 6.8), 0.01, r.range(-60, 115)], r.range(1.5, 3), undefined, 'up', i, 0.6);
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
