// 3 km of desert interstate running north. Traffic may use |x| < 13; the centre stays open.
import { place } from '../../morning/arch/kit.js';
import * as G from '../../morning/arch/green.js';
import { tower, needle, pyramid, mountains, terrain, ramp, roadPaint, billboard, ad, poles, FACADES } from '../../morning/arch/city.js';
import { fbm2, ridged } from '../../morning/arch/mats.js';
import { text } from '../../morning/arch/art.js';
import { random } from '../../../core/math.js';

const PI = Math.PI;

export const build = place(async (k, { def, R, THREE }) => {
  const r = random(15), L = def.road?.length || 3000, Z0 = 500, Z1 = -L - 700, CH = 400, dusk = k.dusk;
  const dens = k.lite ? 0 : k.lo ? 0.5 : 1;
  k.stretch(CH, k.lo ? 900 : 1300, k.lo ? 350 : 550);

  // ---- ground: a flat verge, rolling desert, and rocky hills that close in now and then
  const H = (x, z) => {
    const d = Math.abs(x); if (d < 16) return -0.06;
    const roll = (fbm2(x * 0.012 + 40, z * 0.012, 3) - 0.45) * 9 * ramp(16, 90, d);
    const pass = ramp(0.45, 0.7, fbm2(z * 0.0011 + (x > 0 ? 3 : 9), 7.7, 2));
    const hills = ridged(x * 0.004 + 11, z * 0.004, 4) * 150 * ramp(pass > 0.1 ? 260 - pass * 170 : 260, 800, d) + pass * ridged(x * 0.01, z * 0.01 + 5, 3) * 40 * ramp(60, 200, d);
    return -0.06 + roll - 0.5 * ramp(13, 20, d) * (1 - ramp(20, 30, d)) + hills;
  };
  const ground = k.m('sand', '#b09470', { scale: 3, vertexColors: true, edges: false });
  const sandC = new THREE.Color(1, 1, 1), rockC = new THREE.Color(0.5, 0.38, 0.34), dryC = new THREE.Color(0.72, 0.68, 0.56), c = new THREE.Color();
  const tint = (x, y, z, ny) => { c.copy(sandC).lerp(dryC, fbm2(x * 0.02, z * 0.02, 2)).lerp(rockC, Math.min(1, (1 - ny) * 4 + Math.max(0, y - 15) / 60)); return [c.r, c.g, c.b]; };
  const fx = u => { const s = u * 2 - 1; return Math.sign(s) * (Math.abs(s) ** 2.2) * 1300; };
  for (let z = Z0; z > Z1; z -= CH) k.in('noshadow', () => terrain(k, ground, 0, z - CH, 0, z, { n: k.lite ? 12 : k.lo ? 36 : 56, nz: k.lite ? 4 : k.lo ? 12 : 20, fx, H, tint }));

  // ---- carriageway
  const asph = k.m('asphalt', '#55534f', { scale: 1.6 }), gravel = k.m('gravel', '#a89a88', { edges: false });
  for (let z = Z0; z > Z1; z -= CH) {
    k.floor(asph, -11.5, z - CH, 11.5, z, 0);
    for (const s of [-1, 1]) k.grid(gravel, 1, 1, (u, v) => { const x = s * (11.5 + (s > 0 ? u : 1 - u) * 5); return [x, -0.01 - (Math.abs(x) - 11.5) * 0.03, z - v * CH]; }, 0, 0, (u, v, p) => [p[0], -p[2]]);
  }
  for (const x of [-1.7, 1.7]) roadPaint(k, x, Z0, Z1, { color: '#d8a820' });
  for (const x of [-5.4, 5.4]) roadPaint(k, x, Z0, Z1, { dash: 3.5, gap: 10 });
  for (const x of [-9.1, 9.1]) roadPaint(k, x, Z0, Z1);
  if (!k.lite) {
    // rumble strips and a hatched median
    const dk = k.c('#4a4846', 'matte'), yl = k.c('#d8a820', 'matte');
    if (!k.lo) for (let z = Z0; z > Z1; z -= 1.2) for (const s of [-1, 1]) if (z < 200 && z > -L - 200) k.floor(dk, s * 9.7 - 0.2, z, s * 9.7 + 0.2, z + 0.25, 0.01);
    for (let z = Z0; z > Z1; z -= 12) k.box(yl, 0.15, 0.004, 4.2, 0, 0.01, z, { ry: 0.9, b: 0, skip: 'bnsew' });
    for (let z = 100; z > -L - 100; z -= k.lo ? 90 : 35) { const x = r.pick([3.6, 7.2, -3.6, -7.2]); k.decal(r.pick(['crack', 'patch', 'oil', 'skid', 'crack2']), [x + r.range(-1, 1), 0.002, z], [0, 1, 0], { size: r.range(1.2, 3), opacity: 0.55 }); if (r() < 0.4) k.decal('sand_drift', [(r() < 0.5 ? -11 : 11), 0.002, z - 10], [0, 1, 0], { size: 3, opacity: 0.7 }); }
  }

  // ---- roadside
  const steel = k.c('#a0a4a8', 'metal');
  for (let z = Z0; z > Z1; z -= 50) for (const s of [-1, 1]) if (!(s > 0 && z > -20 && z < 10)) k.rep('post', () => { k.box(k.c('#e8e8e0'), 0.1, 1.2, 0.1, 0, 0, 0, 0); k.box(k.c('#e0a020', 'gloss'), 0.11, 0.2, 0.11, 0, 0.95, 0, 0); }, s * 13.2, -0.05, z);
  // guard rails on some stretches
  for (const [a, b, s] of [[-300, -620, 1], [-1250, -1500, -1], [-1900, -2300, 1], [-2500, -2700, -1]]) {
    for (let z = a; z > b; z -= 20) k.box(steel, 0.06, 0.32, 20, s * 13.6, 0.5, z - 10, 0);
    for (let z = a; z > b; z -= 4) k.rep('gp', () => k.box(k.c('#6a5a48', 'matte'), 0.16, 0.8, 0.16, 0, 0, 0, 0), s * 13.72, -0.1, z);
  }
  for (let z = Z0; z > Z1; z -= CH) poles(k, -48, z, -48, z - CH, 80, { y: H, h: 12, wires: false });
  // transmission towers far off
  for (let z = Z0; z > Z1; z -= 260) { const x = 260 + Math.sin(z / 700) * 40; k.rep('pylon', () => { const m = k.c('#7a7e82', 'metal'); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.rod(m, [a * 4, 0, b * 4], [a * 1, 30, b * 1], 0.25, 4); for (const y of [22, 28]) k.box(m, 16, 0.6, 0.8, 0, y, 0, 0); for (let y = 4; y < 28; y += 6) { const w = 4 - y / 10; k.rod(m, [-w, y, w], [w - 0.6, y + 6, w - 0.6], 0.12, 3); k.rod(m, [w, y, -w], [-w + 0.6, y + 6, -w + 0.6], 0.12, 3); } }, x, H(x, z) - 1, z); }

  // scrub, joshua trees, rocks
  const rock = k.m('rock', '#9a8474', { edges: false, relief: false }), jos = { bark: k.c('#6e5c48', 'matte'), leaf: k.c('#6a7040', 'leaf') };
  for (let z = Z0; z > Z1; z -= 4 / Math.max(dens, 0.3)) {
    if (k.lite) break;
    for (const s of [-1, 1]) {
      const x = s * (16 + r() ** 2.2 * 160), zz = z + r() * 4;
      G.many(k, 'scrub', x, H(x, zz) - 0.08, zz, r.range(1.0, 2.6));
      if (r() < 0.5) { const x5 = s * r.range(17, 70), z5 = zz + 2; G.many(k, 'scrub', x5, H(x5, z5) - 0.08, z5, r.range(0.8, 1.8)); }
      if (r() < 0.25) { const x2 = s * r.range(14, 40); G.many(k, 'grass', x2, H(x2, zz) - 0.05, zz, r.range(1, 2), { vars: 1 }); }
      if (r() < 0.035) { const x3 = s * r.range(25, 220); k.rep('joshua', () => k.piece('joshua', 0, 0, 0, 0, jos), x3, H(x3, zz) - 0.1, zz, r() * 6, r.range(0.8, 1.5)); }
      if (r() < 0.06) { const x4 = s * r.range(18, 200), sc = r() < 0.15 ? r.range(3, 8) : r.range(0.4, 1.5); k.rep('rock', () => k.piece('rock', 0, 0, 0, 0, { stone2: rock }), x4 + (sc > 3 ? s * 30 : 0), H(x4 + (sc > 3 ? s * 30 : 0), zz) - sc * 0.2, zz, r() * 6, sc); }
    }
  }

  // ---- signs, gantries, overpasses, billboards
  const green = (key, lines) => k.atlas.cell('g' + key, 512, 192, (c, w, h) => {
    c.fillStyle = '#0d6a3c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16);
    lines.forEach((l, i) => { const [a, b] = l.split('|'), y = h * (i + 0.5) / lines.length + 2, px = Math.min(54, 150 / lines.length); text(c, a, b ? 34 : w / 2, y, px, '#fff', { a: b ? 'left' : 'center', w: 600, max: b ? 330 : 450 }); if (b) text(c, b, w - 34, y, px, '#fff', { a: 'right', w: 600 }); });
  });
  const gantry = (z, a, b) => {
    for (const s of [-1, 1]) { k.box(steel, 0.5, 8.6, 0.5, s * 14, 0, z, 0); k.box(k.c('#a8a49c', 'matte'), 1.2, 0.8, 1.2, s * 14, -0.2, z, 0); }
    for (const y of [7.2, 8.4]) for (const d of [-0.4, 0.4]) k.rod(steel, [-14, y, z + d], [14, y, z + d], 0.08, 4);
    if (!k.lo) for (let x = -14; x < 14; x += 1.4) k.rod(steel, [x, 7.2, z + 0.4], [x + 1.4, 8.4, z + 0.4], 0.04, 3);
    k.box(steel, 7.2, 2.8, 0.1, 5.4, 6.3, z + 0.5, 0); k.pic(a, 7, 2.62, 5.4, 7.7, z + 0.56);
    k.box(steel, 7.2, 2.8, 0.1, -5.4, 6.3, z - 0.5, 0); k.pic(b, 7, 2.62, -5.4, 7.7, z - 0.56, PI);
  };
  gantry(-180, green(1, ['Las Vegas|212', 'Barstow|58']), green(2, ['Los Angeles|64']));
  gantry(-1100, green(3, ['Las Vegas|148', 'Baker|31']), green(4, ['Barstow|12', 'Los Angeles|128']));
  gantry(-2150, green(5, ['State Line|9', 'Las Vegas|52']), green(6, ['Baker|40', 'Los Angeles|224']));
  const conc = k.m('concrete', '#b8b0a2', { dirt: 1.3 });
  for (const z of [-760, -1650, -2650]) {
    k.box(conc, 90, 1.4, 11, 0, 6.4, z, 0.05); for (const d of [-1, 1]) k.box(conc, 90, 1.0, 0.4, 0, 7.8, z + d * 5.3, 0.05);
    for (const s of [-1, 1]) { for (const d of [-3, 3]) k.cyl(conc, 0.7, 6.6, s * 16, -0.2, z + d, { seg: 12 }); k.box(conc, 2, 1, 11, s * 16, 5.6, z, 0); k.box(conc, 1.5, 11, 12, s * 44, -4, z, 0); k.ext(k.m('sand', '#b8a080', { scale: 3 }), [[-30, -4], [30, -4], [7, 7.7], [-7, 7.7]], 90, s * 89.5, 0, z, { ry: PI / 2 }); k.floor(asph, s > 0 ? -45 : -125, z - 5, s > 0 ? 125 : 45, z + 5, 7.81); }
  }
  [[-420, 1, 0], [-980, -1, 7], [-1380, 1, 5], [-1780, 1, 6], [-2400, -1, 2], [-2850, 1, 1], [-560, -1, 3]].forEach(([z, s, i]) => { const x = s * 34; k.at(0, Math.min(0, H(x, z)), 0, 0, () => billboard(k, x, z, -s * 0.45, ad(k, i), { w: 16, y: 6 })); });
  const limit = k.atlas.sign('SPEED\nLIMIT\n70', { w: 128, h: 160, bg: '#f4f4f0', fg: '#111111', border: '#111111' });
  for (let z = -90; z > -L; z -= 700) { k.box(steel, 0.08, 2.4, 0.08, 14.5, 0, z, 0); k.pic(limit, 0.9, 1.12, 14.5, 2.6, z + 0.05); k.box(steel, 0.9, 1.12, 0.03, 14.5, 2.04, z + 0.02, 0); }
  // a lonely roadside stop
  k.at(70, H(70, -1450) - 0.3, -1450, -PI / 2, () => { k.box(k.c('#d8ccb4', 'matte'), 16, 4.5, 9, 0, 0, 0, 0); k.box(k.c('#b03a2a'), 16.4, 0.8, 9.4, 0, 4.5, 0, 0); k.box(k.c('#e8e0d0', 'matte'), 14, 0.8, 8, 0, 5, 14, 0); for (const x of [-5, 5]) k.box(steel, 0.4, 5, 0.4, x, 0, 14, 0); k.box(steel, 0.6, 22, 0.6, 14, 0, 16, 0); k.box(k.c('#f0c020'), 1, 5, 7, 14, 20, 16, 0); });

  // ---- distance
  k.chunk = 0;
  k.in('farfollow', () => k.floor(k.c('#b09a7c', 'far'), -2600, -2600, 2600, 2600, -8));
  mountains(k, { r: 1400, h: 300, depth: 800, seed: 15, layer: 'farfollow', low: '#8a7058', color: '#4a3c40', mask: a => 0.45 + 0.55 * ramp(0.05, 0.5, Math.abs(Math.sin(a))) });
  k.follow('farfollow', 0.92);
  // the city on the northern horizon, brought forward for the arrival
  k.in('farcity', () => {
    const q = random(4), o = { far: true, y: -5 };
    for (let i = 0; i < (k.lite ? 10 : 34); i++) tower(k, q.range(-420, 420), q.range(-250, 250), q.range(50, 100), 28, q.range(70, 190), FACADES[i % FACADES.length], { ...o, ry: q() * 3, neon: ['#ffcc66', '#ff4a8a', '#40c8ff', '#b070ff'][i % 4], strips: i % 2 === 0, shape: i % 3 ? 'slab' : 'step' });
    needle(k, -150, -5, -100, 330, o); pyramid(k, 220, -5, 150, 200, o);
  });
  let ahead = false;
  k.tick(() => { const l = k.layers.farcity; if (l) { l.position.z = ahead ? R.camera.position.z - 1500 : -L - 1500; l.visible = ahead || dusk; } });
  k.cues.skyline = v => { ahead = !!v; };

  if (!dusk && !k.lo && R.haze) { const hz = R.haze([0, 1, -120], 30, 0.6); k.tick(() => hz.set([0, 1.2, R.camera.position.z - 140], 0.6)); }
  return { env: { fog: { density: dusk ? 0.0009 : 0.0003 }, ...(k.look === 'desert_day' ? { sun: { az: 235, el: 40 }, exposure: -0.25, sat: 1.05, contrast: 1.18, haze: 0.0006, skySat: 1.1 } : {}) } };
});
