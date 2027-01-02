// Outdoors.
import * as THREE from './three.js';
import { N, S, E, W, ridged } from './kit.js';
import { outdoor, cool } from './looks.js';

const AUT = ['gold', 'red', 'gold'];
const SHOPS = [['DELI GROCERY', '#fff', '#1a6a3a'], ['LIQUORS', '#fff', '#8a1a1a'], ['CLEANERS', '#fff', '#1a4a8a'], ['PHARMACY', '#fff', '#a02020'], ['BOOKS', '#f0e0c0', '#3a2a1a'], ['BANK', '#fff', '#20304a'], ['COFFEE', '#fff', '#4a3020'], ['FLOWERS', '#fff', '#6a3a6a']];

// A ribbon of light through the air: a life seen from outside.
export function ribbon(k, pts, c = '#ffc870', w = 0.04, e = 3) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 8, w, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(e), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  return k.add(m);
}
function scatter(k, n, R, f, avoid = 2) {
  const A = k.L.areas[0], cx = (A[0] + A[2]) / 2, cz = (A[1] + A[3]) / 2; n = Math.round(n * (k.d ? 1 : 0.5));
  for (let i = 0; i < n; i++) { const x = cx + k.r.range(-R, R), z = cz + k.r.range(-R, R); if (x > A[0] - avoid && x < A[2] + avoid && z > A[1] - avoid && z < A[3] + avoid) continue; f(x, z, k.H ? k.H(x, z) : 0, i); }
}
function path(k, pts, w, mat = 'gravel', c = '#8a8070') {
  const g = k.g; g.set(mat, c);
  for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), nx = -dz / l * w / 2, nz = dx / l * w / 2; g.quad([x0 - nx, 0.02, z0 - nz], [2 * nx, 0, 2 * nz], [dx, 0, dz]); g.disc(x1, 0.021, z1, w / 2, 12); }
}
function doomGlow(k, x, y, z, s = 200) { const a = k.halo(x, y, z, '#ffb070', s, 1.5), b = k.halo(x, y, z, '#ffffff', s * 0.4, 2); k.tick(t => { const q = 1 + Math.sin(t * 0.8) * 0.05; a.scale.setScalar(s * q); b.scale.setScalar(s * 0.4 * q); }); k.spots.doom = [a, b]; }

export const SETS3 = {
  cafe(k) {
    const { g, r, v } = k, frozen = v === 'frozen'; k.amb = frozen ? 'void' : 'cafe';
    if (frozen) { outdoor(k, 'night', { sky: { top: '#020308', hor: '#141a2a', stars: 1.5, cl: 0, si: 0.8, sk: 0 }, fogD: 0.01, grade: { sat: 0.3 } }); k.frozen = true; }
    else outdoor(k, 'autumn');
    g.set('planks', '#c8b8a8').box(-12, -0.5, -10, 12, 0, 10, 'y');
    k.rail(-12, -10, 12, -10, 0, 1.05, '#2a2e30'); k.rail(-12, -10, -12, 10, 0, 1.05, '#2a2e30');
    k.water(-1200, -1200, 1200, -10, -3, frozen ? '#020204' : '#2a3c48', { wave: frozen ? 0 : 0.35, scale: 0.5 });
    g.set('grass', '#56603a').floor(-300, 10, 300, 300, -0.3, { seg: 1e9 }).floor(12, -10, 300, 10, -0.3, { seg: 1e9 }).floor(-300, -10, -12, 10, -0.3, { seg: 1e9 }); g.set('concrete', '#666').box(-300, -4, -10.5, 300, -0.3, -10, 'y', { seg: 1e9 });
    // far shore
    g.set('rock', '#6a645c').grid(-900, -700, 900, -480, 60, 6, (x, z) => (z > -500 ? -5 : 30 + 25 * Math.sin(x * 0.01) + 10 * Math.sin(x * 0.05)));
    k.skyline(-500, -450, 50, 300, 30, { y: 0, h0: 30, h1: 120, on: frozen ? 0.2 : 0, c: '#8a8e94', mat: 'facade' });
    for (const b of k.L.blocks) {
      const [x, z] = b; k.rtable(x, z, 0.5, 0.76, '#e8e4dc');
      const main = x === 0 && z === 0;
      if (main) { k.sitAt('seatA', 'chair'); k.sitAt('seatB', 'chair'); k.chair(0, -0.95, S, 0, 'chair'); g.plain('#fff', 0.2).cyl(-0.25, 0.76, 0, 0.13, 0.015, 16).cyl(0.25, 0.76, 0, 0.13, 0.015, 16); k.m('mug', -0.2, 0.76, 0.25); k.m('mug', 0.2, 0.76, -0.25); }
      else {
        const a = r() * 3; for (const s of [0, Math.PI]) { const cx = x + Math.sin(a + s) * 0.85, cz = z + Math.cos(a + s) * 0.85; k.chair(cx, cz, a + s + Math.PI, 0, 'chair'); if (r() < 0.75) k.extra(cx, cz, a + s + Math.PI, 'sit'); }
        k.m('mug', x + 0.15, 0.76, z); if (r() < 0.6) if (z < 0) k.m('umbrella', x, 0, z, r() * 3, 1, { tint: '#a8b8a8' });
      }
    }
    k.extra(2.5, -4, 2, '', frozen ? { clip: 'walk', clipT: 0.3 } : {});
    // the café itself and the old oak
    k.house(-2, 16, N, { w: 16, d: 8, h: 3.5, c: '#d8d0c0', mat: 'siding', lit: 0.5 });
    k.sign(k.atlas.label('RIVERSIDE CAFÉ', '#f0e8d0', '#2a4a3a'), -2, 3.1, 11.9, 4, 0.8, N, 0.2);
    g.set('bark').cyl(11, -0.3, -5, 0.6, 6, 12, 0.4); for (let i = 0; i < 5; i++) g.tube([[11, 3.5, -5], [11 + Math.cos(i * 1.3) * 1.5, 5, -5 + Math.sin(i * 1.3) * 1.5], [11 + Math.cos(i * 1.3) * 3, 6.5, -5 + Math.sin(i * 1.3) * 3]], 0.22, 6, 0.06);
    for (let i = 0; i < 9; i++) k.tree(11 + r.range(-3, 3), -5 + r.range(-3, 3), 10, 2.5, '#fff', r.pick(AUT));
    g.plain('#a08050').rod([9.5, 4.6, -4], [9.5, 0.6, -4], 0.015).rod([9.5, 4.6, -4.5], [9.5, 0.6, -4.5], 0.015); g.set('planks').cbox(9.5, 0.6, -4.25, 0.25, 0.04, 0.6);
    for (let i = 0; i < 30; i++) { const s = i % 2 ? 1 : -1; k.tree(s * r.range(16, 60), r.range(-8, 40), r.range(8, 14), -0.3, '#fff', r.pick(AUT)); }
    for (let x = -10; x <= 10; x += 5) k.m('plant', x, 0, -9.5, x, 0.9);
    // string lights
    for (const z of [-6, 0, 6]) { g.plain('#111').cable([-12, 3.4, z], [12, 3.4, z], 0.6); for (let i = 1; i < 24; i++) { const t = i / 24; g.glow('#ffc880', frozen ? 4 : 1.5).sphere(-12 + 24 * t, 3.35 - 2.4 * t * (1 - t), z, 0.05, 6); } }
    for (const s of [-1, 1]) for (const z of [-6, 0, 6]) g.plain('#2a2e30', 0.5, 0.6).rod([s * 12, 0, z], [s * 12, 3.5, z], 0.05);
    // the butterfly
    const bf = k.obj('butterfly', -0.3, 0.78, -0.2, 0.5, 1.3); if (!frozen) k.tick(t => { bf.scale.x = 1.3 * (0.4 + 0.6 * Math.abs(Math.sin(t * 3))); });
    if (frozen) {
      k.lamp(0, 3, 0, '#a0b8ff', 4, 14); k.lamp(0, 3, -8, '#a0b8ff', 3, 12);
      const trunk = [[0, 1, 0], [-3, 3, 2], [-8, 6, 6], [-14, 10, 14], [-20, 16, 30], [-30, 25, 60]];
      ribbon(k, trunk, '#ffd090', 0.06);
      ribbon(k, [[-7.5, 1.2, -1], [-9, 4, -2], [-14, 9, -6], [-24, 16, -10], [-40, 22, -20]], '#60e0e0', 0.05);
      for (let i = 0; i < 3; i++) ribbon(k, [[7.5, 1.2, 1], [9 + i, 3 + i, 1 - i], [11 + i * 1.5, 5 + i, -i * 2]], '#ff8060', 0.04);
      for (let i = 0; i < 5; i++) { const P = []; for (let j = 0; j <= 16; j++) { const a = j / 16 * 6.283; P.push([-6 - i * 1.5 + Math.cos(a) * (2 + i), 1.5 + j * 0.3 + i * 2, 6 + i * 2 + Math.sin(a) * (2 + i)]); } ribbon(k, P, ['#ffb060', '#a0d0ff', '#c0ff90', '#ff90c0', '#ffffff'][i], 0.04); }
      ribbon(k, [[-2, 1, -9], [-2, 2, -30], [5, 6, -80], [0, 15, -200]], '#ffffff', 0.08);
      k.weather('motes', 500, '#c0d0ff', 30);
    } else {
      k.layer('echo', g => { k.m('firepit', -6, 0, -5, 0, 1); g.glow('#ff8030', 4).sphere(-6, 0.3, -5, 0.3, 8); g.set('fabric', '#c06030').prism([[-9, -7], [-6.5, -7], [-7.7, -5]], 0, 0.1); g.cyl(-8, 0, -3.5, 1.4, 1.6, 4, 0); });
      k.weather('ash', 120, '#ff9040', 24);
    }
    k.vista = { pos: [2.2, 1.7, 6.5], at: [-0.5, 1.3, -6] };
  },

  park(k) {
    const { g, r, v } = k, doom = v === 'doom'; k.amb = doom ? 'doom' : 'park';
    outdoor(k, doom ? 'doom' : 'autumn', { fogD: doom ? 0.006 : 0.006 });
    k.terrain('grass', doom ? '#6a6a40' : '#6a7a3a', { amp: 8, soft: 30 });
    if (!doom) { path(k, [[-30, 12], [-8, 8], [6, 9], [30, 4]], 2.5, 'asphalt', '#6a6a6a'); }
    scatter(k, doom ? 60 : 260, doom ? 70 : 60, (x, z, y) => { if (Math.abs(z - 8) < 3 && !doom) return; k.tree(x, z, r.range(9, 16), y - 0.3, '#fff', doom ? 'tree' : r.pick(AUT)); }, doom ? 14 : -9);
    if (!doom) { g.set('bark').cyl(-1.2, 0, 1.2, 0.45, 6, 12, 0.3); for (let i = 0; i < 6; i++) k.tree(-1.2 + r.range(-2.5, 2.5), 1.2 + r.range(-2.5, 2.5), 10, 3.5, '#fff', r.pick(AUT)); }
    k.grass(-30, -30, 30, 30, 500, 0.6, doom ? '#c0b080' : '#d0c090', k.H);
    for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = r.range(8, 25); k.m('rock', Math.cos(a) * d, -0.3, Math.sin(a) * d, r() * 6, r.range(1, 3)); }
    if (!doom) { k.m('bench', 4, 0, 7, N); k.m('bench', -6, 0, 6.3, N); k.m('slamp', 8, 0, 7.5); k.weather('ash', 200, '#ff8030', 24); for (let i = 0; i < 5; i++) k.extra(r.range(-12, 12), 8.5 + r.range(-0.5, 0.5), r() < 0.5 ? E : W, '', { walk: 'x' }); }
    else { doomGlow(k, 60, 60, -500, 400); k.weather('embers', 200, '#ffa060', 24); k.m('gull', 1.5, 0.12, -1.5, 2.5, 0.5); }
    if (doom) k.skyline(0, 0, 300, 400, 40, { h0: 60, h1: 180, on: 0, c: '#4a3a38', mat: 'facade', y: -5, a0: 0, a1: 3.2 }); else k.skyline(0, 0, 300, 400, 40, { h0: 60, h1: 180, on: 0, c: '#7a7c80', mat: 'facade', y: -5 });
    k.vista = { pos: [3, 1.6, 7], at: [-1, 2, -6] };
  },

  street(k) {
    const { g, r, v } = k, day = v === 'bend' || v === 'fire', lit = day ? 0.3 : 1; k.amb = v === 'rain' ? 'rain' : v === 'snow' ? 'snow' : v === 'fire' ? 'fire' : 'street';
    if (day) outdoor(k, v === 'fire' ? 'overcast' : 'day', { fogD: v === 'bend' ? 0.0016 : 0.004, sky: v === 'bend' ? { dir: [0.5, 0.8, 0.6] } : {} });
    else outdoor(k, v === 'snow' ? 'snow' : 'city', { wet: v === 'snow' ? 0.5 : 1, refl: 0, reflK: 0.9, fogD: v === 'snow' ? 0.022 : v === 'poe' ? 0.005 : 0.014 });
    k.open = false; k.camAreas = [[-7.5, -60, 7.5, 20]]; k.h = 30;
    if (v === 'snow') k.weather('snow', 2500, '#ffffff', 26); if (v === 'rain') k.weather('rain', 2200, '#90a0c0', 24);
    g.set('asphalt', v === 'snow' ? '#6a6a70' : '#4a4a50').floor(-4, -200, 4, 60);
    for (const s of [-1, 1]) { g.set(v === 'snow' ? 'snow' : 'paving', v === 'snow' ? '#c8c8d0' : '#b0b0b0').box(s < 0 ? -8 : 4, 0, -200, s < 0 ? -4 : 8, 0.12, 60, 'y'); k.lift(s < 0 ? -9 : 4, -200, s < 0 ? -4 : 9, 60, 0.12); }
    g.plain('#c8a030', 0.7); for (let z = 50; z > -200; z -= 6) g.floor(-0.08, z, 0.08, z + 3, 0.01, { seg: 1e9 });
    let i = 0;
    const endZ = v === 'bend' || v === 'poe' ? -70 : -160;
    for (const s of [-1, 1]) for (let z = 40; z > endZ;) {
      const w = 10, cz = z - w / 2; z -= w; i++;
      const x = s * 7.6, ry = s > 0 ? W : E, mat = r.pick(['brick', 'brick', 'stone', 'facade']), c = mat === 'facade' ? r.pick(['#8a8478', '#7a7068', '#6a6c70']) : '#d0c8c0';
      const special = s > 0 && (v === 'snow' || v === 'rain');
      if (special && cz < -3 && cz > -13) { k.front(x, cz, ry, w, 16, { kind: 'shop', mat: 'brick', c, i, goods: false, glow: '#ffc890', neon: "McLACHLAN'S", nc: '#ff2010' }); k.neon('OPEN 24 HRS', '#ff3020', x - 0.15, 2.2, cz + 2.5, 0.35, W, { light: 2 }); continue; }
      if (special && cz < -28 && cz > -38) { // the gothic tower and its ramp
        g.set('rstone', '#6a6660').box(x, 0, cz - 5, x + 20, 90, cz + 5, 'y', { seg: 6 });
        for (let y = 8; y < 88; y += 6) for (const o of [-3, 0, 3]) k.win(x, y, cz + o, 1.2, 3.5, W, '#ffb060', { e: 0.8, on: 0.3 });
        for (const o of [-5, 5]) g.set('rstone', '#5a5650').cbox(x, 0, cz + o, 1.2, 95, 1.2);
        g.set('shutter', '#3a3c40').box(x - 0.08, 0, cz - 2.2, x, 3.6, cz + 2.2, 'Xy'); g.plain('#111').box(x - 0.3, 3.6, cz - 2.6, x, 4.2, cz + 2.6, 'X');
        k.m('cam', x - 0.4, 3.9, cz + 2.8, W, 1.5); k.lamp(x - 1.5, 4, cz, '#ffb060', 3, 8); g.glow('#ffb060', 4).cbox(x - 0.3, 3.9, cz, 0.1, 0.1, 1.5);
        continue;
      }
      const sh = SHOPS[i % 8], h = r.range(14, 30) * (endZ > -100 && cz < -40 ? 0.6 : 1);
      k.front(x, cz, ry, w, h, { kind: special && cz < -13 && cz > -28 ? 'shutter' : r() < 0.7 ? 'shop' : r() < 0.5 ? 'door' : 'shutter', mat, c, i, lit, sign: r() < 0.7 ? sh : null, awning: r() < 0.35 ? r.pick(['#6a1a1a', '#1a4a2a', '#1a2a4a']) : null, glow: '#ffd0a0' });
      if (r() < 0.5 && endZ < -100) k.tower(x + s * 14, cz, 16, 10, r.range(40, 110), { on: day ? 0 : 0.4, c: day ? '#80848a' : '#2a2c32', mat: 'facade' });
    }
    for (let z = 20; z > endZ + 20; z -= 22) { if (day) { k.m('lamppost', -4.3, 0.12, z, E); k.m('lamppost', 4.3, 0.12, z - 11, W); } else { k.post(-4.3, z, E, 6); k.post(4.3, z - 11, W, 6); } }
    for (let z = -4; z > Math.max(-110, endZ); z -= r.range(7, 14)) { if (Math.abs(z + 33) < 5 || (v === 'fire' && z < 10 && z > -15) || (v === 'bend' && z < -8 && z > -30)) continue; k.car(r() < 0.5 ? -2.9 : 2.9, z, r() < 0.5 ? 0 : N); }
    k.m('hydrant', 4.4, 0.12, -2); k.m('bin', -4.5, 0.12, -12); k.trash(7, -24, 3); k.m('signal', -4.4, 0.12, -48, E);
    k.steam.push([-1, 0, -14]);
    if (endZ > -100) { g.set('asphalt', '#4a4a50').floor(-300, -90, 300, -70, 0.005, { seg: 1e9 }); g.set('grass', '#4a5a34').floor(-400, -700, 400, -90, 0, { seg: 1e9 }); for (let i = 0; i < 40; i++) k.tree(r.range(-150, 150), r.range(-200, -95), r.range(10, 16), 0, '#fff', r.pick(AUT)); k.skyline(0, -500, 150, 400, 40, { a0: -3, a1: -0.1, h0: 80, h1: 240, on: day ? 0 : 0.4, c: day ? '#80848a' : '#2a2c32', mat: 'facade' }); }
    if (v === 'bend') { k.m('bigbend', 0, 0, -420, 0, [1.5, 1.15, 1.5]); k.crowd = 16; k.gaze = [0, 200, -420]; k.reveal = 68; }
    else if (v === 'poe') { g.set('stone', '#ffffff', { e: 0.12 }).box(-22, 0, -260, 22, 170, -216, 'y', { seg: 1e9 }); g.set('win', '#ffe0b0', { e: 1.4, r: 0.5, w: 3 }).panel(0, 85, -215.8, 40, 160, S, [0, 0, 12, 44]); g.glow('#c0e0ff', 2).cbox(0, 170, -238, 28, 14, 28); k.gaze = [0, 110, -216]; }
    else k.skyline(0, -300, 60, 250, 30, { h0: 60, h1: 220, on: day ? 0 : 0.4, c: day ? '#80848a' : '#2a2c32', mat: 'facade' });
    if (v === 'poe' || v === 'fire') {
      for (const [x, z, a] of [[-1.5, -6, 0.4], [1.8, -12, -0.3]]) { k.car(x, z, a, 'cruiser'); const A = k.halo(x - 0.3, 1.8, z, '#ff1010', 3, 2), B = k.halo(x + 0.3, 1.8, z, '#1040ff', 3, 2); k.tick(t => { A.visible = (t * 2.5 + x) % 1 < 0.5; B.visible = !A.visible; }); }
      k.lamp(0, 2, -8, '#ff3020', 4, 12); k.lamp(1, 2, -12, '#3050ff', 4, 12);
    }
    if (v === 'fire') { k.car(0, -24, 0.2, 'firetruck'); for (let j = 0; j < 6; j++) { k.flames.push([-7.2, 8.2 + (j % 2) * 3.2, -26 + j * 2.4, 2.2]); k.halo(-6.8, 9 + (j % 2) * 3.2, -26 + j * 2.4, '#ff6020', 7, 1.5); } k.gaze = [-7, 10, -20]; k.lamp(-4, 12, -10, '#ff6020', 12, 30, { f: 0.02 }); k.weather('ash', 300, '#c0a090', 24); k.crowd = 4; }
    if (v === 'snow' || v === 'rain') k.crowd = 3;
    k.umbrellas = v === 'rain';
    k.vista = { pos: [1.5, 2, 14], at: [0, k.gaze ? 14 : 4, -40] };
  },

  suburb(k) {
    const { g, r } = k; k.amb = 'suburb';
    outdoor(k, 'night', { fogD: 0.015 });
    g.set('grass', '#3a4a2a').floor(-200, -200, 200, 200, -0.02, { seg: 1e9 });
    g.set('asphalt', '#4a4a50').floor(-4, -200, 4, 100);
    for (const s of [-1, 1]) g.set('paving', '#a0a0a0').box(s < 0 ? -6.5 : 4, 0, -200, s < 0 ? -4 : 6.5, 0.1, 100, 'y');
    k.lift(4, -200, 7, 100, 0.1); k.lift(-7, -200, -4, 100, 0.1);
    for (const s of [-1, 1]) for (let z = 30; z > -120; z -= 18) {
      if (s < 0 && z < -10 && z > -30) continue;
      k.house(s * 16, z + r.range(-2, 2), s > 0 ? W : E, { c: r.pick(['#b0a898', '#8a98a8', '#a8b098', '#c0b0a0']), lit: 0.6, floors: r() < 0.5 ? 2 : 1 });
      k.m('mailbox', s * 7, 0, z + 4, s > 0 ? W : E); k.tree(s * 9, z - 6, r.range(8, 12), 0, '#c0c0c0', r.pick(AUT));
      if (r() < 0.5) k.car(s * 9.5, z + 6.5, E, 'sedan');
    }
    k.front(-7, -20, E, 10, 5, { kind: 'shop', mat: 'brick', c: '#d0c0b0', neon: 'ICE CREAM', nc: '#ff70b0', upper: false, awning: '#c06080', glow: '#ffe0f0' });
    for (let z = 20; z > -100; z -= 26) if (z !== -6) k.post(6.8, z, W, 7);
    k.post(6.8, -6.6, W, 8);
    g.set('leaves').floor(6.5, -60, 12, 30, 0.01);
    k.vista = { pos: [1, 1.8, 4], at: [4, 1.4, -10] };
  },

  rig(k) {
    const { g, r, v } = k, storm = v === 'storm'; k.amb = storm ? 'storm' : 'sea';
    outdoor(k, v === 'day' ? 'day' : storm ? 'storm' : 'overcast', { fogD: storm ? 0.02 : 0.0025, refl: -30 });
    if (storm) k.weather('rain', 3000, '#a0b0c0', 26);
    k.water(-1400, -1400, 1400, 1400, -30, storm ? '#1a2428' : '#16303c', { wave: storm ? 1.2 : 0.6, scale: 0.2, foam: storm ? 0.5 : 0 });
    g.set('cfloor', '#6a6e72').box(-18, -1.5, -18, 18, 0, 18, '');
    g.set('planks', '#b0a898').floor(-4, -12, 4, 16, 0.01);
    for (const x of [-14, 14]) for (const z of [-14, 0, 14]) { g.set('rust', '#c0a080').cyl(x, -40, z, 1.8, 39, 12); g.rod([x, -25, z], [-x, -3, z], 0.4); }
    for (const [a, b, c, d] of [[-17.5, -17.5, 17.5, -17.5], [-17.5, 17.5, 17.5, 17.5], [-17.5, -17.5, -17.5, 17.5], [17.5, -17.5, 17.5, 17.5]]) k.rail(a, b, c, d, 0, 1.1, '#c8a020', 2.5);
    // helipad
    g.plain('#3a4a40', 0.8).disc(0, 0.02, 12, 5, 32); g.plain('#e8e8e0', 0.8).lathe(0, 0.03, 12, [[4.4, 0], [4.1, 0]], 32).floor(-1.2, 10.5, -0.8, 13.5, 0.03).floor(0.8, 10.5, 1.2, 13.5, 0.03).floor(-1, 11.8, 1, 12.2, 0.03);
    if (v === 'overcast') { k.m('heli', -11, 0, 11, 2.2); k.m('rotor', -11 + Math.sin(2.2) * -0.2, 3.2, 11 + Math.cos(2.2) * -0.2, 0.4); }
    // pool
    g.set('tiles', '#fff').box(-12.2, 0, -8.2, -5.8, 0.5, 0.2, 'yY'); k.water(-12, -8, -6, 0, 0.4, '#1a7a9a', { wave: 0.2, scale: 2 });
    g.plain('#d8d8d0').box(-12.3, 0.5, -8.3, -5.7, 0.56, -8, '').box(-12.3, 0.5, 0, -5.7, 0.56, 0.3, '').box(-12.3, 0.5, -8, -12, 0.56, 0, '').box(-6, 0.5, -8, -5.7, 0.56, 0, '');
    g.plain('#333', 0.4, 0.8); for (const x of [-12.5, -5.5]) for (const z of [-8.5, -4, 0.5]) g.rod([x, 0, z], [x, 3.5, z], 0.06);
    g.set('fabric', '#e0dcd0').box(-12.7, 3.5, -8.7, -5.3, 3.6, 0.7, '');
    for (let i = 0; i < 3; i++) k.m('poolchair', -14, 0, -6 + i * 2, E);
    // greenhouse
    g.set('glass', '#a0c0c0').box(5, 0, -10, 13, 3, -2, 'y'); g.plain('#e0e0e0', 0.4, 0.5);
    for (let x = 5; x <= 13; x += 2) for (const z of [-10, -2]) g.rod([x, 0, z], [x, 3, z], 0.04).rod([x, 3, z], [x, 4.5, -6], 0.04);
    g.rod([5, 4.5, -6], [13, 4.5, -6], 0.05).rod([5, 3, -10], [13, 3, -10], 0.05).rod([5, 3, -2], [13, 3, -2], 0.05);
    for (let i = 0; i < 14; i++) k.m(r.pick(['plant', 'plant2', 'fern', 'shrub']), r.range(5.8, 12.2), 0, r.range(-9.2, -2.8), r() * 6, 1.2);
    // court
    g.plain('#8a4a3a', 0.8).floor(9, 2, 16, 12, 0.015); g.plain('#eee').floor(9, 6.95, 16, 7.05, 0.02).floor(9, 2, 9.1, 12, 0.02).floor(15.9, 2, 16, 12, 0.02);
    k.m('hoop', 12.5, 0, 2.5, S); k.m('hoop', 12.5, 0, 11.5, N);
    // superstructure
    g.set('concrete', '#b8bcc0').box(-8, 0, -17.5, 8, 12, -12, 'y', { ao: 0.3 }); g.set('concrete', '#a0a4a8').box(-5, 12, -17, 5, 17, -13, 'y');
    for (let y = 3.8; y < 12; y += 3.5) { g.plain('#c8a020', 0.5, 0.5).box(-8.2, y, -12, 8.2, y + 0.15, -11, ''); k.rail(-8.2, -11, 8.2, -11, y, 1, '#c8a020', 2); }
    k.pipes([-7.5, 0, -11.8], [-7.5, 12, -11.8], 3, '#8a5040', 0.12);
    for (let y = 5; y < 16; y += 3.5) for (let x = -6; x <= 6; x += 2.4) if (y < 12 || Math.abs(x) < 4.5) k.win(x, y, y < 12 ? -12 : -13, 1.6, 1.4, S, '#ffe0b0', { e: 1, on: storm ? 0.7 : 0.2 });
    k.door(0, -12, S, { w: 1.8, h: 2.5, double: true, c: '#c0602a', light: '#40ff80' }); k.sign(k.atlas.label('FAWKES STATION', '#1a2a3a', '#e8e8e0'), 0, 3.2, -11.98, 4, 0.9, S, 0.2);
    g.plain('#c8c8c8', 0.5, 0.6).rod([2, 17, -15], [2, 28, -15], 0.15); g.glow('#ff2010', 8, 0.4).sphere(2, 28, -15, 0.3, 8); g.plain('#eee').sphere(-2, 18.5, -15, 1.5, 14);
    k.m('derrick', 20, -2, -6, 2.6); g.set('rust').cbox(20, -3, -6, 5, 1, 5);
    k.m('buoy', 17.4, 0.6, 4, W); k.m('buoy', -17.4, 0.6, 4, E); k.crates(6, -15, 5); k.m('barrel', -10, 0, -15); k.m('barrel', -10.8, 0, -15.5);
    if (storm) { g.plain('#e0c020').cable([0, 1.2, -11], [-15, 1.2, -14], 0.3, 0.02); for (const [x, z] of [[-8, -12], [-16, -16], [8, -12]]) { g.glow('#ffd090', 6).cbox(x, 6, z, 0.5, 0.3, 0.5); k.lamp(x, 5, z + 1, '#ffc080', 8, 20, { f: 0.05 }); } g.plain('#444').rod([-16, 0, -16], [-16, 6, -16], 0.1); }
    else { for (let i = 0; i < 4; i++) { const b = k.obj('gull', 0, 0, 0, 0, 1.5); k.tick(t => { const a = t * 0.2 + i * 1.7; b.position.set(Math.cos(a) * (25 + i * 4), 12 + i * 3, Math.sin(a) * (25 + i * 4)); b.rotation.y = -a; }); } k.extra(11, 6, 1, 'idle2'); k.extra(-3, -8, 2.5, 'talk', { body: 'tech' }); }
    k.vista = { pos: [6, 3, 17], at: [-2, 3, -10] };
  },

  desert(k) {
    const { g, r } = k; k.amb = 'desert';
    outdoor(k, 'morning', { grade: { sat: 1.05 } });
    k.terrain('desert', '#e8c8a8', { amp: 14, soft: 50 });
    k.peaks(700, 160, '#6a5048'); k.peaks(450, 70, '#5a4438', { a0: 2, a1: 5 });
    k.house(0, 12, N, { w: 14, d: 8, h: 3.4, mat: 'clay', c: '#b88a68', roof: '#c08060' });
    g.set('paving', '#c8a888').floor(-4, -3, 4, 8, 0.02);
    k.rtable(0, 0, 0.5, 0.74, '#6a4a30'); k.sitAt('seatA', 'poolchair', -0.04); k.sitAt('seatB', 'poolchair', -0.04); k.m('mug', -0.2, 0.74, 0.1); k.m('mug', 0.2, 0.74, -0.1);
    path(k, [[0, -3], [3, -14], [-2, -30], [-4, -45]], 1.6, 'sand', '#9a7a5c');
    scatter(k, 70, 90, (x, z, y) => { if (z > -6 && Math.abs(x) < 12 || Math.abs(x - 1) < 5 && z > -40) return; k.m('saguaro', x, y - 0.2, z, r() * 6, r.range(0.7, 1.4)); }, -9);
    scatter(k, 60, 50, (x, z, y) => Math.abs(x - 1) > 6 && k.m(r() < 0.5 ? 'cactus' : 'drock', x, y - 0.1, z, r() * 6, r.range(0.6, 1.6)), -10);
    for (let i = 0; i < 6; i++) k.m('drock', -8 + i * 2.5 + r(), -0.3, -35 - r() * 3, r() * 6, r.range(1.5, 2.5));
    k.grass(-30, -40, 30, 10, 300, 0.6, '#d8c090', k.H);
    k.vista = { pos: [3, 1.7, 5], at: [-1, 2, -20] };
  },

  glade(k) {
    const { g, r } = k; k.amb = 'forest'; outdoor(k, 'day');
    k.terrain('grass', '#56663e', { amp: 25, soft: 60 }); k.peaks(700, 260, '#6a7080', { snow: '#f0f0f8' });
    scatter(k, 160, 90, (x, z, y) => k.m('pine', x, y - 0.3, z, r() * 6, r.range(0.8, 1.6)), 3);
    k.grass(-25, -25, 25, 25, 700, 0.7, '#ffffff', k.H);
    k.house(-14, 6, E + 0.4, { mat: 'planks', c: '#c0a080', w: 8, d: 6 }); k.car(8, 6, 2.6, 'jeep');
    for (let i = 0; i < 6; i++) k.m('rock', r.range(-12, 12), -0.2, r.range(-14, -6), r() * 6, r.range(0.6, 1.5));
    k.vista = { pos: [-3, 1.7, 5], at: [1, 2, -10] };
  },

  ash(k) {
    const { g, r } = k; k.amb = 'doom'; outdoor(k, 'ash', { grade: { sat: 0.7, contrast: 1.1 } });
    g.set('burnt', '#a09088').floor(-300, -300, 300, 300, 0, { seg: 30 }); g.set('asphalt', '#3a3634').floor(-5, -200, 5, 60, 0.02);
    for (const b of k.L.blocks) { k.car((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0.3, 'sedan', '#302a28'); k.flames.push([(b[0] + b[2]) / 2, 1.2, (b[1] + b[3]) / 2, 1.2]); k.lamp((b[0] + b[2]) / 2, 2.5, (b[1] + b[3]) / 2, '#ff6020', 6, 12); }
    for (let i = 0; i < 40; i++) { const s = i % 2 ? 1 : -1, x = s * r.range(12, 40), z = r.range(-90, 30), h = r.range(2, 9); g.push(x, 0, z, r() * 3); g.set('brick', '#6a5a50'); for (let j = 0; j < 6; j++) g.box(-3 + j, 0, -0.3, -2 + j, h * (1 - j * 0.13) * r.range(0.7, 1.1), 0.3, 'y'); for (let j = 0; j < 4; j++) g.box(-3, 0, j * 1.2, -2.4, h * (0.8 - j * 0.18), j * 1.2 + 1.2, 'y'); g.plain('#1a1614', 0.8).rod([-2, 0, 1], [2, h * 0.7, 3], 0.12).rod([1, 0, 4], [-1, h * 0.5, 0.5], 0.1); g.set('rubble', '#807068').sphere(0, -0.5, 2, 3.5, 8, 0.4); g.pop(); if (i % 6 === 0) k.flames.push([x, 1, z, 2.5]); }
    for (let i = 0; i < 12; i++) k.car(r.range(-4, 4) + (i % 2 ? 9 : -9), r.range(-80, 20), r() * 6, undefined, '#2a2624');
    // the firehouse
    g.set('brick', '#6a5048').box(-8, 0, -52, 8, 9, -41, 'y'); g.set('stone', '#5a5450').box(-8.3, 9, -52.3, 8.3, 9.8, -40.7, '');
    for (const x of [-4, 4]) g.set('shutter', '#5a2a24').box(x - 2.2, 0, -41, x + 2.2, 4.5, -40.9, 'zy');
    k.door(0, -41, S, { c: '#3a3a3a' }); for (const x of [-5, 0, 5]) k.win(x, 6.8, -41, 1.6, 2, S, '#ff8040', { e: 0.6, on: 0.3 });
    doomGlow(k, -150, 80, -500, 500);
    k.weather('ash', 1500, '#a09890', 26); k.weather('embers', 300, '#ff8030', 26);
    k.vista = { pos: [2, 1.8, 8], at: [0, 3, -30] };
  },

  highlands(k) {
    const { g, r } = k; k.amb = 'moor'; outdoor(k, 'dawn', { fogD: 0.006, sky: { dir: [0.5, 0.15, -1] } });
    k.terrain('grass', '#5a6a40', { amp: 40, soft: 80, R: 500 }); k.peaks(800, 260, '#5a6070');
    path(k, [[0, 8], [1, -12], [0, -29]], 1.8, 'gravel', '#6e665a');
    k.house(0, -33, S, { mat: 'rstone', c: '#c8c0b8', w: 8, d: 6, lit: 1 }); k.lamp(0, 2.5, -28.5, '#ffb060', 4, 9);
    k.house(6, 14, N, { mat: 'rstone', c: '#c8c0b8', w: 14, d: 8, floors: 2, lit: 0.7 });
    for (const s of [-1, 1]) { g.set('rstone', '#a8a098'); for (let z = -40; z < 10; z += 2) { const h = 0.9 + r() * 0.2; g.box(s * 9 - 0.3, -0.5, z, s * 9 + 0.3, h, z + 2, 'y'); if (k.d) for (let i = 0; i < 6; i++) g.box(s * 9 - 0.26, h, z + i / 3 + 0.02, s * 9 + 0.26, h + 0.12 + r() * 0.1, z + i / 3 + 0.31, 'y', { bevel: 0 }); } }
    k.grass(-30, -45, 30, 15, 900, 0.7, '#c8c0a0', k.H);
    scatter(k, 25, 60, (x, z, y) => k.m('sheep', x, y, z, r() * 6), 4);
    scatter(k, 30, 80, (x, z, y) => k.m('pine', x, y - 0.3, z, r() * 6, r.range(0.8, 1.3)), 15);
    scatter(k, 20, 40, (x, z, y) => k.m('rock', x, y - 0.3, z, r() * 6, r.range(0.5, 1.5)), 2);
    k.weather('rain', 500, '#a0a8b8', 24);
    k.vista = { pos: [-2, 1.8, 8], at: [0, 2.5, -30] };
  },

  hill(k) {
    const { r } = k; k.amb = 'moor'; outdoor(k, 'night', { sky: { stars: 1, si: 0.9, hor: '#2a2434' }, fogD: 0.002 });
    k.terrain('grass', '#4a5a3a', { R: 500, fn: (x, z, d, w) => -Math.min(130, d * 1.2) * (z < 0 ? 1 : 0.3) + w * 3 * Math.min(1, d / 20) });
    k.grass(-20, -20, 20, 20, 600, 0.7, '#a0a890', k.H);
    k.water(-1400, -1400, 1400, -100, -110, '#060a12', { scale: 0.2 });
    k.m('bridge', -120, -110, -480, 0.5, 0.8, { tint: '#ff7050' });
    k.skyline(250, -800, 50, 300, 60, { y: -110, h0: 30, h1: 200, on: 0.6, e: 2 });
    for (let i = 0; i < 300; i++) k.g.glow(r() < 0.8 ? '#ffc080' : '#c0d8ff', 3).cbox(r.range(-900, 900), -108, r.range(-1300, -900), 4, 2, 4);
    doomGlow(k, -120, -40, -520, 220); k.gaze = [-60, -20, -480]; k.halo(400, -80, -700, '#ffc090', 200, 1.2);
    for (let i = 0; i < 8; i++) k.tree(r.range(-30, 30), r.range(12, 30), 10, k.H(0, 20) - 1, '#808080');
    k.lamp(0, 4, -6, '#ffb080', 3, 16, { f: 0.1 });
    k.vista = { pos: [-2, 2, 5], at: [0, 0, -30] };
  },

  ice(k) {
    const { g, r } = k; k.amb = 'ice'; k.open = true;
    k.sky('aurora', { top: '#02040a', hor: '#0c1a2a', bot: '#0c1a2a', p: [1.6, 0, 0, 0] });
    k.night = true; k.look = { out: true, age: 0.4, env: 'night', envI: 0.15, bg: '#0c1a2a', fog: ['#0c1a2a', 0.004], sun: ['#80c0c0', 1.4, [0.3, 0.6, 0.6]], bake: 2.5, rim: ['#60ffa0', 0.6], fill: ['#90b0e0', 0.25], amb: '#5070a0', ambI: 0.5, shadowR: 20, grade: { exposure: 1.2, bloom: 0.1, contrast: 1.05, vig: 0.4 } };
    k.terrain('snow', '#b8c8e0', { amp: 10, soft: 80, R: 600 }); k.peaks(900, 120, '#8090b0', { snow: '#e0e8ff', mat: 'snow' });
    k.m('polar', 0, 0, 40, N, 1); k.lamp(0, 6, 30, '#ffc080', 10, 40, { f: 0.02 });
    for (let z = 0; z > -36; z -= 6) { g.plain('#333').rod([3, 0, z], [3, 1.6, z], 0.02); g.plain('#d02a20', 0.6).box(3, 1.3, z, 3.4, 1.6, z + 0.01, ''); }
    k.m('marker', 0, 0, -38, S, 1.2); k.lamp(0.5, 2.5, -35.5, '#a0c8ff', 3, 10); g.glow('#ffc070', 5).sphere(0.6, 0.15, -37.6, 0.05, 8); k.lamp(0.6, 0.5, -37.4, '#ffb060', 2, 4);
    for (let i = 0; i < 20; i++) k.m('rock', r.range(-60, 60), -0.5, r.range(-120, -50), r() * 6, r.range(2, 6), { tint: '#a0c0ff' });
    k.weather('snow', 500, '#c0d0ff', 26);
    k.vista = { pos: [2, 1.6, 6], at: [0, 8, -40] };
  },

  void(k) {
    const line = k.v === 'line'; k.amb = 'void'; k.open = true; k.float = true;
    k.sky('mind', { top: '#010208', hor: line ? '#1a1430' : '#06101e', bot: line ? '#c08040' : '#1a4a80', sun: '#ffd8a0', p: [line ? 0.6 : 0.3, 0, 0, 0] });
    k.look = cool({ env: 'night', envI: 0.1, fog: null, rim: [line ? '#ffc080' : '#60a0ff', 0.9], fill: ['#8090c0', 0.3], sun: [line ? '#ffc890' : '#7090ff', 1.2, [0.3, 0.8, 0.5]] });
    k.weather('motes', 800, line ? '#ffd090' : '#80b0ff', 30);
    if (line) for (let i = 0; i < 6; i++) { const P = []; for (let j = 0; j < 12; j++) P.push([Math.sin(j * 0.7 + i) * (4 + i * 2), Math.cos(j * 0.5 + i * 2) * 3 + 1, 20 - j * 15]); ribbon(k, P, i % 2 ? '#ffc070' : '#80b0ff', 0.03, 2); }
    k.vista = { pos: [0, 1.6, 5], at: [0, 1.4, -5] };
  },

  // Brief establishing views before a journey.
  sea(k) { k.amb = 'sea'; outdoor(k, 'overcast', { fogD: 0.003 }); k.water(-1400, -1400, 1400, 1400, -20, '#16303c', { wave: 0.7, scale: 0.2 }); k.m('heli', 0, -1, 0, N); const ro = k.obj('rotor', 0, 2.2, 0.2); k.tick((t, dt) => { ro.rotation.y += dt * 25; }); k.hideP = true; k.vista = { pos: [9, 3, 10], at: [0, 0.5, -4] }; },
  coast(k) {
    const { g, r } = k; k.amb = 'sea'; outdoor(k, 'day', { fogD: 0.0022 }); k.hideP = true;
    const edge = z => -9 + Math.sin(z * 0.02) * 3;
    k.terrain('grass', '#7a7a48', { R: 500, fn: (x, z, d, w) => { const e = edge(z); return x < e ? Math.max(-40, (x - e) * 2.2 + ridged(x * 0.08, z * 0.08) * 4 - 2) : Math.max(0, x - 10) * 0.45 + (w * 3 + ridged(x * 0.02, z * 0.02) * 25) * Math.min(1, Math.max(0, x - 10) / 60); } });
    g.set('asphalt', '#555').floor(-4, -400, 4, 400, 0.04, { seg: 50 }); g.set('grass', '#7a7a48').floor(-6, -400, 12, 400, -0.03, { seg: 50 });
    g.plain('#d8c060', 0.7); for (let z = -300; z < 100; z += 9) g.floor(-0.08, z, 0.08, z + 4, 0.06, { seg: 1e9 });
    g.plain('#d8d8d0', 0.7); for (const x of [-3.6, 3.6]) g.floor(x - 0.07, -300, x + 0.07, 100, 0.06, { seg: 50 });
    g.set('metal', '#a0a4a8').box(-5.1, 0.55, -300, -5.02, 0.85, 100, '', { seg: 50, bevel: 0 }); g.plain('#4a4440', 0.8); for (let z = -200; z < 60; z += 4) g.cbox(-5.15, 0, z, 0.14, 0.85, 0.14);
    k.water(-1400, -1400, -5, 1400, -35, '#16384a', { scale: 0.2, wave: 0.5 });
    for (let i = 0; i < 14; i++) { const z = -20 - i * 30 - r() * 20; k.m('rock', edge(z) - r.range(22, 60), -38, z, r() * 6, r.range(5, 14)); }
    k.car(2, -6, N, 'jeep');
    scatter(k, 70, 110, (x, z, y) => { if (x > 14) k.m('pine', x, y - 0.8, z, r() * 6, r.range(1, 1.8)); });
    k.grass(5, -40, 25, 15, 250, 0.8, '#d0c8a0', k.H);
    k.vista = { pos: [-3, 3.2, 8], at: [-6, 0, -30] };
  },
  farm(k) { k.amb = 'moor'; outdoor(k, 'dusk'); k.terrain('grass', '#7a7a40', { amp: 6 }); k.peaks(700, 200, '#5a5470', { snow: '#f0d0c0', a0: 3.3, a1: 6 }); k.g.set('gravel', '#8a7868').floor(-3, -300, 3, 300, 0.03, { seg: 50 }); k.car(1.5, -5, N, 'truck'); k.house(18, 5, W, { c: '#d8d0c0', floors: 2, lit: 1 }); k.house(-22, -10, E, { mat: 'siding', c: '#8a2a20', w: 12, d: 10, h: 5 }); for (let z = 20; z > -100; z -= 4) for (const s of [-1, 1]) k.g.set('planks').cbox(s * 6, 0, z, 0.12, 1.2, 0.12); for (const s of [-1, 1]) k.g.set('planks').box(s * 6 - 0.03, 0.9, -100, s * 6 + 0.03, 1, 20, ''); k.vista = { pos: [5, 2, 6], at: [0, 1.5, -20] }; },
  cove(k) { k.amb = 'sea'; outdoor(k, 'mist'); k.water(-1400, -1400, 1400, 1400, 0, '#2a3a40', { wave: 0.2, scale: 0.6 }); k.terrain('rock', '#5a5c60', { R: 400, fn: (x, z, d, w) => { const q = Math.max(Math.abs(x) - 40, -z - 120); return q < 0 ? -5 : Math.min(12, q * 0.5) + w * 2; } }); scatter(k, 120, 200, (x, z, y) => { if (y > 3) k.m('pine', x, y - 0.5, z, 0, 1.4); }); k.house(10, -150, S, { c: '#8a8e90', y: 11, floors: 2, lit: 1 }); k.m('kayak', 0, 0.05, -3, N); k.float = false; k.hideP = true; k.vista = { pos: [3, 1.5, 4], at: [0, 2, -30] }; },
};
