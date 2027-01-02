// Look-development sets. Each exercises part of the renderer and stands in for a film location.
import { MATERIALS } from '../../../../games/the-matrix/core/vocab.js';
import { RoundedBoxGeometry } from '../../../../games/the-matrix/vendor/addons/geometries/RoundedBoxGeometry.js';

function kit({ R, THREE, root }) {
  const K = {
    R, THREE, root,
    m: (id, p) => (id && id.isMaterial ? id : R.material(id, p || {})),
    add(geo, mat, x = 0, y = 0, z = 0, o = {}) {
      const m = new THREE.Mesh(geo, K.m(mat, o.p)); m.position.set(x, y, z); m.castShadow = o.cast ?? true; m.receiveShadow = true;
      if (o.ry) m.rotation.y = o.ry; if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz; if (o.s) m.scale.set(...o.s);
      (o.parent || root).add(m); return m;
    },
    // box standing on y
    box: (mat, x, y, z, sx, sy, sz, o) => K.add(o?.r ? new RoundedBoxGeometry(sx, sy, sz, 2, o.r) : new THREE.BoxGeometry(sx, sy, sz), mat, x, y + sy / 2, z, o),
    cyl: (mat, x, y, z, r, h, o) => K.add(new THREE.CylinderGeometry(o?.r2 ?? r, r, h, o?.n || 24), mat, x, y + h / 2, z, o),
    ball: (mat, x, y, z, r, o) => K.add(new THREE.SphereGeometry(r, 40, 24), mat, x, y, z, o),
    floor: (mat, x, y, z, sx, sz, o) => K.add(new THREE.PlaneGeometry(sx, sz), mat, x, y, z, { rx: -Math.PI / 2, cast: false, ...o }),
    plane: (mat, x, y, z, w, h, ry = 0, o) => K.add(new THREE.PlaneGeometry(w, h), mat, x, y, z, { ry, ...o }),
    room(x0, z0, x1, z1, h, floor, wall, ceil, skip = '') {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, t = 0.2;
      K.floor(floor, cx, 0, cz, w, d);
      if (ceil) K.box(ceil, cx, h, cz, w + 0.4, t, d + 0.4);
      if (!skip.includes('n')) K.box(wall, cx, 0, z0 - t / 2, w + 0.4, h, t);
      if (!skip.includes('s')) K.box(wall, cx, 0, z1 + t / 2, w + 0.4, h, t);
      if (!skip.includes('w')) K.box(wall, x0 - t / 2, 0, cz, t, h, d);
      if (!skip.includes('e')) K.box(wall, x1 + t / 2, 0, cz, t, h, d);
    },
    // wall along X at z (or along Z at x when alongZ) with rectangular openings [c, w, y0, y1]
    wall(mat, a0, a1, at, h, holes, alongZ = false, t = 0.25) {
      const seg = (s0, s1, y0, y1) => { if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return; const c = (s0 + s1) / 2; alongZ ? K.box(mat, at, y0, c, t, y1 - y0, s1 - s0) : K.box(mat, c, y0, at, s1 - s0, y1 - y0, t); };
      let a = a0; for (const [c, w, y0, y1] of holes) { seg(a, c - w / 2, 0, h); seg(c - w / 2, c + w / 2, 0, y0); seg(c - w / 2, c + w / 2, y1, h); a = c + w / 2; } seg(a, a1, 0, h);
    },
    light: d => R.addLight(d),
    lamp(x, y, z, color, i, range = 10, o = {}) { K.box(K.m('emissive', { color, emit_k: o.k ?? 5 }), x, y, z, o.w ?? 1.2, 0.04, o.d ?? 0.3, { cast: false }); return R.addLight({ pos: [x, y - 0.25, z], color, intensity: i, range, radius: 0.3, ...o.l }); },
    chair(x, z, ry, mat = 'leather_red') {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g); const o = { parent: g, r: 0.06 };
      K.box(mat, 0, 0.15, 0, 0.8, 0.3, 0.8, o); K.box(mat, 0, 0.3, -0.38, 0.9, 0.95, 0.22, o); K.box(mat, -0.45, 0.15, 0, 0.2, 0.55, 0.85, o); K.box(mat, 0.45, 0.15, 0, 0.2, 0.55, 0.85, o);
      return g;
    },
    table(x, z, w, d, h = 0.75, mat = 'wood_dark') { K.box(mat, x, h - 0.05, z, w, 0.05, d); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(mat, x + a * (w / 2 - 0.06), 0, z + b * (d / 2 - 0.06), 0.06, h - 0.05, 0.06); },
  };
  return K;
}
const rng = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);

function street(K, night) {
  const r = rng(11);
  K.floor(night ? 'asphalt_wet' : 'asphalt', 0, 0, 0, 14, 400);
  for (const s of [-1, 1]) {
    K.box('pavement', s * 9, 0, 0, 4, 0.15, 400);
    K.box('concrete', s * 7.05, 0, 0, 0.15, 0.16, 400);
    let z = -200;
    while (z < 200) {
      const d = 14 + r() * 18, h = 14 + r() * (r() < 0.3 ? 90 : 30), f = ['facade_brick', 'facade_old', 'facade_office', 'facade_glass', 'facade_brick'][Math.floor(r() * 5)];
      K.box(f, s * 21, 0, z + d / 2, 20, h, d - 0.3, { p: { seed: Math.floor(r() * 50) } });
      K.box(r() < 0.5 ? 'granite_dark' : 'wood_dark', s * 10.9, 0, z + d / 2, 0.3, 0.6, d - 0.3);
      K.box('metal_painted', s * 10.8, 3.4, z + d / 2, 0.6, 0.5, d - 0.3, { p: { tint: ['#2c3a34', '#4a2a24', '#33363c'][Math.floor(r() * 3)] } });
      for (let k = 2; k < d - 3; k += 5) K.plane('window', s * 10.98, 2, z + k + 1.5, 3.6, 2.6, -s * Math.PI / 2, { p: { lit: night ? 0.8 : 0.3, seed: z + k, bay: [3.6, 2.6], offset: [1.8, -0.7] } });
      z += d + (r() < 0.25 ? 12 : 0);
    }
    for (let z = -120; z <= 120; z += 24) {
      const zz = z + (s > 0 ? 12 : 0);
      K.cyl('metal_dark', s * 7.5, 0, zz, 0.08, 6.5); K.box('metal_dark', s * 6.7, 6.4, zz, 1.7, 0.08, 0.08);
      if (night) { K.box(K.m('emissive', { color: '#ffd9a0', emit_k: 12 }), s * 6, 6.3, zz, 0.5, 0.1, 0.25); K.light({ type: 'spot', pos: [s * 6, 6.2, zz], target: [s * 5, 0, zz], color: '#ffcf90', intensity: 160, range: 22, angle: 1.0, penumbra: 0.8, radius: 0.2 }); }
    }
    for (let i = 0; i < 9; i++) { // parked cars
      const z = -60 + i * 13 + r() * 4, c = K.m('paint', { tint: ['#1c2024', '#5a1414', '#8a8c88', '#20304a', '#2a3a2c'][Math.floor(r() * 5)], rough: 0.25 });
      K.box(c, s * 5.6, 0.3, z, 1.8, 0.65, 4.4, { r: 0.15 }); K.box(c, s * 5.6, 0.9, z - 0.2, 1.55, 0.5, 2.3, { r: 0.15 });
      K.box(K.m('plastic', { tint: '#0a0c0e', rough: 0.08 }), s * 5.6, 0.98, z - 0.2, 1.58, 0.32, 2.0, { r: 0.05 });
      for (const a of [-0.85, 0.85]) for (const b of [-1.4, 1.4]) K.add(new K.THREE.CylinderGeometry(0.33, 0.33, 0.25, 16), 'rubber', s * 5.6 + a, 0.33, z + b, { rz: Math.PI / 2 });
    }
  }
  for (let z = -190; z < 190; z += 6) K.floor(K.m('paint', { tint: '#b8b090' }), 0, 0.005, z, 0.12, 3);
  for (let i = 0; i < 12; i++) K.box(i % 2 ? 'facade_glass' : 'facade_office', -150 + i * 28, 0, 260 + r() * 60, 24, 80 + r() * 120, 24);
  K.box(K.m('emissive', { color: '#ff3020', emit_k: 8 }), -10.6, 4.2, 14, 0.1, 0.5, 2.5);
  K.box(K.m('emissive', { color: '#30ffb0', emit_k: 8 }), 10.6, 4.4, 22, 0.1, 0.6, 3);
  if (night) { K.light({ pos: [-9.5, 4, 14], color: '#ff3020', intensity: 25, range: 14 }); K.light({ pos: [9.5, 4, 22], color: '#30ffb0', intensity: 25, range: 14 }); }
}

const S = {
  materials: {
    look: 'neutral', bounds: [-20, -1, -20, 20, 10, 20], env: { sky: 'overcast', sun: { dir: [0.5, 0.8, 0.6], intensity: 2.5 }, gi: 0 },
    cam: [0, 6.5, 9, 0, 0, -1, 50], cast: [],
    build(K, o) {
      const ids = o.ids ? o.ids.split(',') : MATERIALS, cols = Math.ceil(Math.sqrt(ids.length * 1.8)), rows = Math.ceil(ids.length / cols);
      K.floor(K.m('concrete_dark'), 0, -0.01, 0, 80, 80);
      ids.forEach((id, i) => {
        const x = ((i % cols) - (cols - 1) / 2) * 2.2, z = (Math.floor(i / cols) - (rows - 1) / 2) * 2.6;
        const big = id.startsWith('facade');
        K.box(id, x - 0.3, 0, z, 1.3, 1.3, 0.3, { p: big ? { scale: 0.25, lit: 0.5 } : {} });
        K.ball(id, x + 0.65, 0.4, z + 0.6, 0.4, { p: big ? { scale: 0.25 } : {} });
      });
    },
  },
  swatch: {
    look: 'neutral', bounds: [-10, -1, -10, 10, 10, 10], env: { sky: 'overcast', sun: { dir: [-0.7, 0.6, 0.5], intensity: 3 } }, cam: [1.2, 1.5, 3.2, 0, 1, 0, 50], cast: [],
    build(K, o) { const id = o.mat || 'brick'; K.floor(id, 0, 0, 0, 12, 12, { p: o.p }); K.box(id, 0, 0, -2, 8, 5, 0.3, { p: o.p }); K.ball(id, 0.6, 0.6, 0, 0.6, { p: o.p }); K.box(id, -1, 0, 0.2, 0.9, 0.9, 0.9, { r: 0.05, ry: 0.5, p: o.p }); },
  },
  street: { look: 'matrix-day', bounds: [-30, -1, -80, 30, 40, 80], cam: [3, 1.7, -8, -1, 3, 20, 55], cast: [['neo', 1.5, 0, -3, 2.6], ['reddress', -1.5, 0, 2, 3.0], ['morpheus', 0.2, 0, 6, 3.3]], build: K => street(K, false) },
  night: { look: 'matrix-night', bounds: [-30, -1, -80, 30, 40, 80], cam: [3, 1.4, -8, -1, 2.5, 20, 55], cast: [['trinity', 1.5, 0, -3, 2.8], ['neo', -1, 0, 1, 2.4]], build: K => street(K, true) },
  rain: { look: 'matrix-rain', bounds: [-30, -1, -80, 30, 40, 80], cam: [3, 1.2, -8, -1, 2.5, 20, 55], cast: [['neo', 1.5, 0, -3, 2.8]], build: K => street(K, true) },

  lobby: {
    look: 'lobby', bounds: [-9, -1, -16, 9, 8, 16], env: { interior: true }, cam: [2.5, 1.6, -13, -1, 2.2, 10, 55], cast: [['neo:coat', 0.8, 0, -6, 2.9], ['trinity', -1.2, 0, -3, 2.6], ['guard', 3, 0, 4, 3.4]],
    build(K) {
      K.room(-8, -15, 8, 15, 7, 'granite_dark', 'marble_dark', K.m('plaster', { tint: '#8a908c' }));
      for (let z = -10; z <= 10; z += 5) for (const s of [-1, 1]) {
        K.box('granite', s * 4.5, 0, z, 1.1, 7, 1.1, { r: 0.03 });
        K.box('metal_brushed', s * 7.95, 0, z + 2.5, 0.1, 2.6, 1.6);
        K.box(K.m('emissive', { color: '#e8fff8', emit_k: 6 }), s * 7.9, 3.2, z, 0.08, 1.6, 0.25);
      }
      for (let z = -12; z <= 12; z += 4) for (const x of [-2, 2]) K.lamp(x, 6.95, z, '#e0fff6', 70, 16, { w: 1.6, d: 0.5, l: { type: 'spot', target: [x, 0, z], angle: 1.1, penumbra: 0.9 } });
      for (let z = -10; z <= 10; z += 10) for (const s of [-1, 1]) K.light({ pos: [s * 7.3, 4, z], color: '#d8fff4', intensity: 12, range: 8 });
      K.box('marble', 0, 0, 9, 5, 1.1, 1, { r: 0.03 }); K.box('wood_dark', 0, 1.1, 9, 5.2, 0.06, 1.2);
      for (const x of [-1.5, 1.5]) { K.box('metal_brushed', x - 0.5, 0, 3, 0.1, 2.2, 0.6); K.box('metal_brushed', x + 0.5, 0, 3, 0.1, 2.2, 0.6); K.box('metal_brushed', x, 2.2, 3, 1.1, 0.2, 0.6); }
      K.box('glass', -6.2, 0, -8, 0.05, 3, 5);
    },
  },
  noir: {
    look: 'matrix-noir', bounds: [-3, -1, -15, 3, 4, 15], env: { interior: true }, cam: [0.6, 1.6, -11, -0.3, 1.3, 5, 50], cast: [['cop', -0.5, 0, 2, 3.0], ['trinity', 0.5, 0, -5, 0.6]],
    build(K) {
      K.room(-1.6, -14, 1.6, 14, 3.2, 'carpet_dirty', 'wallpaper_old', 'plaster_dirty');
      for (let z = -10; z <= 10; z += 4) for (const s of [-1, 1]) { K.box('wood_worn', s * 1.58, 0, z + s, 0.08, 2.2, 1.0); K.box('wood_dark', s * 1.57, 0, z, 0.06, 0.9, 4); }
      K.light({ type: 'spot', pos: [-0.3, 1.4, 1.6], target: [0.6, 1.0, -6], color: '#fff0d0', intensity: 60, range: 20, angle: 0.28, penumbra: 0.5, shadow: true });
      K.light({ type: 'spot', pos: [0.8, 1.5, 6], target: [-1.5, 1.2, -2], color: '#e0f0ff', intensity: 40, range: 20, angle: 0.22, penumbra: 0.5, shadow: true });
      K.lamp(0, 3.15, 10, '#ffd9a0', 6, 8, { w: 0.3, d: 0.3, l: { flicker: 'fluorescent' } });
      K.lamp(0, 3.15, -8, '#ffd9a0', 3, 7, { w: 0.3, d: 0.3 });
      K.box(K.m('emissive', { color: '#ff2010', emit_k: 5 }), 0, 2.6, 13.9, 0.5, 0.2, 0.05); K.light({ pos: [0, 2.6, 13.4], color: '#ff2010', intensity: 4, range: 6 });
    },
  },
  hotel: {
    look: 'matrix-interior', bounds: [-6, -1, -6, 6, 5, 6], env: { interior: true, sun: { dir: [-0.8, 0.55, 0.25], intensity: 5, color: '#f0f4e0' }, vol: { density: 0.03, sun: 1 } },
    cam: [3.5, 1.6, -3.6, -1.5, 1.1, 1, 55], cast: [['morpheus', -1.2, 0, 1.6, 1.2], ['neo', 1.0, 0, 0.2, -1.6]],
    build(K) {
      K.room(-5, -4.5, 5, 4.5, 4, 'wood_worn', 'wallpaper_old', 'plaster_peeling', 'w');
      K.wall('wallpaper_old', -4.6, 4.6, -5.1, 4, [[-2, 1.6, 0.8, 3.3], [1.5, 1.6, 0.8, 3.3]], true);
      for (const z of [-2, 1.5]) { for (let y = 2.0; y < 3.3; y += 0.12) K.box('wood_dark', -5.1, y, z, 0.08, 0.05, 1.6); K.box('wood_dark', -5.1, 0.8, z, 0.1, 2.5, 0.06); K.box('curtain', -4.85, 0.1, z - 1.05, 0.08, 3.4, 0.5); K.box('curtain', -4.85, 0.1, z + 1.05, 0.08, 3.4, 0.5); }
      K.chair(-2.4, -0.6, 1.3); K.chair(-0.2, -1.8, -0.6); K.table(-1.4, -1.6, 0.6, 0.6, 0.55);
      K.box('wood_dark', 1, 0, 4.2, 2.4, 1.2, 0.5); K.box('brick_dark', 1, 0, 4.18, 1.2, 0.8, 0.5);
      const mir = K.box('mirror', 1, 1.5, 4.45, 1.6, 1.4, 0.04); K.R.addReflector(mir, { normal: [0, 0, -1] });
      K.cyl('brass', 3.8, 0, 3.5, 0.03, 1.5); K.cyl(K.m('emissive', { color: '#ffc890', emit_k: 3 }), 3.8, 1.4, 3.5, 0.25, 0.3, { r2: 0.15 }); K.light({ pos: [3.8, 1.5, 3.3], color: '#ffc080', intensity: 5, range: 7 });
      K.floor('asphalt', -20, -0.5, 0, 30, 60); K.box('facade_brick', -40, -5, 0, 10, 14, 60);
    },
  },
  office: {
    look: 'office', bounds: [-10, -1, -10, 10, 4, 10], env: { interior: true }, cam: [0.3, 1.7, -8.5, 0, 1.1, 5, 55], cast: [['neo', 0.2, 0, -4, 2.8], ['smith', -0.4, 0, 3, 3.1]],
    build(K) {
      K.room(-9, -9, 9, 9, 3, 'carpet', K.m('paint', { tint: '#9aa8a4' }), 'ceiling_tile');
      for (let x = -6; x <= 6; x += 3) for (let z = -6; z <= 6; z += 3) K.lamp(x, 2.96, z, '#d8fff4', 9, 8, { w: 0.6, d: 1.2, k: 4 });
      for (const s of [-1, 1]) for (let z = -6; z <= 6; z += 2.4) {
        K.box('fabric_office', s * 1.4, 0, z, 0.06, 1.4, 2.4); K.box('fabric_office', s * 2.6, 0, z + 1.2, 2.4, 1.4, 0.06);
        K.box('plastic_beige', s * 2.6, 0.72, z + 0.8, 2.2, 0.04, 0.7);
        K.box('plastic_beige', s * 2.8, 0.76, z + 0.85, 0.42, 0.38, 0.4, { r: 0.02 }); K.plane('screen', s * 2.8, 0.96, z + 0.645, 0.34, 0.26, Math.PI, { p: { seed: z } });
      }
      for (let x = -7; x <= 7; x += 2.8) K.box(K.m('emissive', { color: '#d0f0ea', emit_k: 2.2 }), x, 0.8, 8.97, 2.5, 1.8, 0.02);
    },
  },
  ship: {
    look: 'real-world', bounds: [-8, -1, -8, 8, 6, 8], env: { interior: true }, cam: [4.5, 1.8, -5, -1, 1.4, 2, 60], cast: [['neo', 1.5, 0, -1.5, 2.4], ['tank', -2.5, 0, 1.5, 1.2]],
    build(K) {
      K.room(-7, -7, 7, 7, 5.5, 'metal_diamond', 'metal_dark', 'metal_rust');
      K.cyl('metal_rust', 0, 0, 0, 1.2, 5.5); for (let y = 0.8; y < 5; y += 1.1) K.cyl('metal_dark', 0, y, 0, 1.5, 0.25);
      K.cyl(K.m('emissive', { color: '#60b0ff', emit_k: 6 }), 0, 2.3, 0, 1.25, 0.12);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3, x = Math.cos(a) * 4, z = Math.sin(a) * 4;
        K.box('leather_black', x, 0.5, z, 0.7, 0.15, 1.8, { ry: -a + Math.PI / 2, r: 0.05 }); K.cyl('metal_brushed', x, 0, z, 0.12, 0.5);
        K.add(new K.THREE.CylinderGeometry(0.04, 0.04, 4.5, 8), 'rubber', x * 0.6, 3.2, z * 0.6, { rz: 0.9, ry: -a });
      }
      for (let i = -6; i <= 6; i += 3) { K.add(new K.THREE.CylinderGeometry(0.15, 0.15, 14, 12), 'metal_rust', i, 5.1, 0, { rx: Math.PI / 2 }); K.box('metal_dark', i, 0, 6.8, 0.3, 5.5, 0.4); K.box('corrugated', 6.9, 0.5, i, 0.1, 3, 2.4); }
      K.box('metal_grate', -4, 2.8, 4, 5, 0.05, 2);
      for (let i = 0; i < 5; i++) { K.box('metal_dark', -3 + i * 0.7, 1.0 + (i % 2) * 0.1, 6.5, 0.6, 0.5, 0.4); K.plane('screen', -3 + i * 0.7, 1.25 + (i % 2) * 0.1, 6.29, 0.5, 0.38, Math.PI, { p: { mode: 'code', seed: i } }); }
      K.light({ pos: [-1.6, 1.4, 5.6], color: '#40ff90', intensity: 6, range: 6, flicker: 'tv' });
      K.light({ type: 'spot', pos: [3, 5.2, -3], target: [2, 0, -1], color: '#a8ccff', intensity: 60, range: 12, angle: 0.7, shadow: true });
      K.light({ type: 'spot', pos: [-4, 5.2, 0], target: [-3, 0, 1], color: '#a8ccff', intensity: 50, range: 12, angle: 0.7, shadow: true });
      K.light({ type: 'spot', pos: [4, 5.2, 4], target: [3, 0, 3], color: '#80b0ff', intensity: 40, range: 12, angle: 0.6 });
      K.light({ pos: [0, 2.3, -1.8], color: '#60b0ff', intensity: 6, range: 6 });
    },
  },
  dojo: {
    look: 'dojo', bounds: [-9, -1, -7, 9, 6, 7], env: { interior: true }, cam: [2.5, 1.5, -5, -1, 1.3, 2, 60], cast: [['neo:dojo', 1, 0, -0.5, -1.6], ['morpheus:dojo', -1.2, 0, -0.3, 1.6]],
    build(K) {
      K.room(-8, -6, 8, 6, 5, 'wood_floor', 'paper_screen', 'wood_dark');
      for (let x = -8; x <= 8; x += 2) for (const z of [-5.95, 5.95]) { K.box('wood_dark', x, 0, z, 0.14, 5, 0.14); for (let y = 0.5; y < 4; y += 0.5) K.box('wood_light', x + 1, y, z, 2, 0.025, 0.05); for (let k = 0.4; k < 2; k += 0.4) K.box('wood_light', x + k, 0, z, 0.025, 4, 0.05); }
      for (let z = -6; z <= 6; z += 2) for (const x of [-7.95, 7.95]) { K.box('wood_dark', x, 0, z, 0.14, 5, 0.14); for (let y = 0.5; y < 4; y += 0.5) K.box('wood_light', x, y, z + 1, 0.05, 0.025, 2); }
      for (const z of [-5.9, 5.9]) { K.box('wood_dark', 0, 3.6, z, 16, 0.2, 0.2); K.box('wood_dark', 0, 0, z, 16, 0.5, 0.12); }
      for (let x = -6; x <= 6; x += 3) K.box('wood_dark', x, 4.4, 0, 0.25, 0.3, 12);
      for (const x of [-4.5, 4.5]) for (const z of [-3.5, 3.5]) K.box('wood_dark', x, 0, z, 0.3, 5, 0.3, { r: 0.02 });
      K.floor('tatami', 0, 0.01, 0, 7.2, 5.4);
    },
  },
  home: {
    look: 'oracle', bounds: [-5, -1, -5, 5, 4, 5], env: { interior: true }, cam: [2.8, 1.6, -3, -1.5, 1.1, 2, 55], cast: [['oracle', -1, 0, 1.5, 0.8], ['neo', 0.8, 0, -0.6, -2.2]],
    build(K) {
      K.room(-4, -4, 4, 4, 2.9, 'linoleum', K.m('wallpaper', { tint: '#b89a60' }), 'plaster');
      K.box('wood_light', -1, 0, 3.65, 5, 0.9, 0.65); K.box(K.m('plastic', { tint: '#c8b890' }), -1, 0.9, 3.65, 5.05, 0.04, 0.7); K.box('wood_light', -1, 1.5, 3.8, 5, 0.8, 0.4);
      K.box('tile_green', -1, 0.94, 3.98, 5, 0.56, 0.02);
      K.box(K.m('plastic', { tint: '#d8d0b0', rough: 0.3 }), 2.6, 0, 3.55, 0.9, 1.8, 0.8, { r: 0.08 });
      K.box(K.m('emissive', { color: '#fff0d0', emit_k: 3 }), -3.97, 1.0, 0.5, 0.02, 1.3, 1.6); K.box(K.m('curtain', { tint: '#c8a060' }), -3.9, 0.9, -0.5, 0.06, 1.6, 0.5); K.box(K.m('curtain', { tint: '#c8a060' }), -3.9, 0.9, 1.5, 0.06, 1.6, 0.5);
      K.light({ type: 'area', pos: [-3.6, 1.7, 0.5], target: [0, 0.8, 0.5], color: '#ffe0b0', intensity: 22, range: 10, radius: 0.7 });
      K.R.addVolume({ type: 'shaft', pos: [-3.9, 1.65, 0.5], dir: [1, -0.45, 0.1], size: [1.5, 1.2], length: 5, color: '#ffd8a0', intensity: 1.5 });
      K.cyl('wood_light', 0.5, 0.72, 1.2, 0.6, 0.04); K.cyl('chrome', 0.5, 0, 1.2, 0.05, 0.72);
      K.cyl('copper', 0.6, 0.76, 1.2, 0.1, 0.15); K.ball('chrome', 0.3, 0.84, 1.3, 0.08);
      K.lamp(0.5, 2.85, 1.2, '#ffd8a0', 8, 8, { w: 0.4, d: 0.4 });
      K.box(K.m('fabric', { tint: '#6a5a30' }), -3.4, 0, -2.6, 0.9, 0.8, 2, { r: 0.1 });
    },
  },
  roof: {
    look: 'rooftop', bounds: [-20, -1, -20, 20, 10, 20], cam: [-3, 2.2, -12, 3, 2.0, 10, 60], cast: [['neo:coat', 0, 0, -6, 3.4], ['jones', 3, 0, 1, 3.6]],
    build(K) {
      const r = rng(5);
      K.box('concrete', 0, -1, 0, 30, 1, 30); K.floor('concrete', 0, 0.005, 0, 30, 30, { p: { tint: '#8c908a' } });
      for (const s of [-1, 1]) { K.box('concrete', 0, 0, s * 15, 30.4, 1.1, 0.4); K.box('concrete', s * 15, 0, 0, 0.4, 1.1, 30); }
      K.box('concrete_rough', -8, 0, 8, 5, 3.5, 4); K.box('metal_painted', -8, 0, 5.98, 1.1, 2.2, 0.06, { p: { tint: '#5a6a60' } });
      for (let i = 0; i < 4; i++) { K.box('metal_brushed', 6 + (i % 2) * 3, 0, 6 + Math.floor(i / 2) * 4, 2, 1.4, 2.5, { r: 0.04 }); K.cyl('metal_dark', 6 + (i % 2) * 3, 1.4, 6 + Math.floor(i / 2) * 4, 0.7, 0.1); }
      K.add(new K.THREE.CylinderGeometry(0.3, 0.3, 10, 16), 'corrugated', -9, 0.6, 2, { rz: Math.PI / 2 });
      K.cyl('wood_worn', -10, 4, -6, 2.2, 4); K.cyl('metal_rust', -10, 8, -6, 2.4, 1.2, { r2: 0.1 }); for (const a of [-1.4, 1.4]) for (const b of [-1.4, 1.4]) K.box('metal_rust', -10 + a, 0, -6 + b, 0.2, 4, 0.2);
      for (let i = 0; i < 70; i++) {
        const a = r() * 6.283, d = 60 + r() * 500, w = 20 + r() * 25, top = -40 + r() * 150;
        K.box(['facade_glass', 'facade_office', 'facade_old', 'facade_glass'][i % 4], Math.cos(a) * d, -200, Math.sin(a) * d, w, 200 + top, w, { ry: r() < 0.5 ? 0 : 0.3, cast: false, p: { seed: i } });
      }
      K.floor('asphalt', 0, -200, 0, 3000, 3000);
    },
  },
  waste: {
    look: 'wasteland', bounds: [-40, -5, -40, 40, 30, 40], cam: [0, 2, -10, 0, 6, 30, 60], cast: [['morpheus', -1.5, 0, -4, 0.3], ['neo', 0.5, 0, -4.5, -0.2]],
    build(K) {
      const r = rng(3), g = new K.THREE.PlaneGeometry(600, 600, 96, 96); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z); p.setY(i, Math.max(0, d - 15) * 0.08 * (Math.sin(x * 0.05) + Math.cos(z * 0.07) + 1.5) + (d > 12 ? Math.sin(x * 0.4 + z * 0.3) * 0.3 : 0)); }
      g.computeVertexNormals(); g.userData.mxKeepUv = true; K.add(g, K.m('scorched', { uv: 'world', scale: 2 }));
      for (let i = 0; i < 40; i++) { const a = r() * 6.283, d = 15 + r() * 200, h = 10 + r() * 80; K.box(i % 3 ? 'concrete_dark' : 'metal_rust', Math.cos(a) * d, -5, Math.sin(a) * d, 4 + r() * 10, h, 4 + r() * 10, { rz: (r() - 0.5) * 0.3, rx: (r() - 0.5) * 0.3 }); }
      for (let i = 0; i < 20; i++) K.add(new K.THREE.DodecahedronGeometry(1 + r() * 2, 1), 'rock', (r() - 0.5) * 40, 0.3, (r() - 0.3) * 40, { s: [1.4, 0.7, 1] });
    },
  },
  pod: {
    look: 'pod', bounds: [-30, -10, -30, 30, 40, 30], cam: [0, 3, -8, 0, 6, 20, 60], cast: [['neo', 0, 0, -3, 2.8]],
    build(K) {
      K.cyl('organic', 0, -2, 0, 6, 2);
      const pod = new K.THREE.SphereGeometry(1.3, 20, 12), im = new K.THREE.InstancedMesh(pod, K.m('flesh_pod', { glow: 0.5 }), 400), M = new K.THREE.Matrix4(); let n = 0;
      for (const [cx, cz] of [[-22, 30], [18, 40], [0, 75], [-50, 70], [50, 80]]) {
        K.cyl('organic', cx, -60, cz, 7, 200, { n: 20 });
        for (let y = -30; y < 60; y += 4.5) for (let a = 0; a < 12; a++) { if (n >= 400) break; const t = a / 12 * 6.283 + y; if ((a + Math.round(y)) % 3) continue; M.makeScale(1, 0.7, 1.3).setPosition(cx + Math.cos(t) * 8, y, cz + Math.sin(t) * 8); im.setMatrixAt(n++, M); }
      }
      im.count = n; K.root.add(im);
      for (let i = 0; i < 5; i++) { const a = i * 1.3; K.ball('flesh_pod', Math.cos(a) * 4, 0.4, Math.sin(a) * 4, 1.2, { s: [1, 0.6, 1.4], ry: a, p: { glow: 0.4 } }); }
      K.light({ pos: [0, 3, 0], color: '#ff4060', intensity: 15, range: 12 }); K.light({ pos: [-10, 10, 22], color: '#40a0ff', intensity: 300, range: 50, volumetric: 0.1 });
    },
  },
  construct: {
    look: 'construct', bounds: [-30, -1, -30, 30, 20, 30], env: { sky: 'white', infinite: true }, cam: [2.5, 1.5, -4.5, 0, 0.9, 0, 50], cast: [['morpheus', -1, 0, 0.6, 2.6], ['neo', 1.2, 0, 0.2, -2.2]],
    build(K) { K.floor('void_floor', 0, 0, 0, 400, 400); K.chair(-1.3, 1.6, 2.4); K.chair(1.5, 1.4, -2.4); K.box('wood_dark', 0, 0, 3, 1.1, 0.5, 0.5); K.box('wood_dark', 0, 0.5, 3, 0.9, 0.65, 0.6, { r: 0.04 }); K.plane('screen', 0, 0.83, 2.69, 0.65, 0.48, Math.PI, { p: { mode: 'noise', color: '#c8d0d0' } }); },
  },
  subway: {
    look: 'subway', bounds: [-8, -2, -30, 8, 6, 30], env: { interior: true }, cam: [1.5, 1.6, -14, -0.5, 1.6, 10, 55], cast: [['neo:coat', 0.5, 0, -8, 0.2], ['smith', -0.5, 0, -3, 3.1]],
    build(K) {
      K.floor('terrazzo', 1, 0, 0, 8, 60); K.box('concrete_dark', 1, -1.5, 0, 8, 1.49, 60);
      K.floor('concrete_dark', -5.5, -1.4, 0, 5, 60); for (const x of [-6.2, -4.8]) K.box('metal_brushed', x, -1.4, 0, 0.08, 0.15, 60);
      K.box('tile_dirty', 5.1, 0, 0, 0.2, 4.5, 60); K.box('tile_dirty', -8.1, -1.5, 0, 0.2, 6, 60); K.box('tile_green', 4.99, 2.6, 0, 0.02, 0.3, 60); K.box('concrete_dark', -1.5, 4.5, 0, 14, 0.3, 60);
      K.box('concrete_dark', -1.5, -1.5, 30, 14, 6, 0.3); K.box('concrete_dark', -1.5, -1.5, -30, 14, 6, 0.3);
      for (let z = -27; z <= 27; z += 4.5) { K.box(K.m('metal_painted', { tint: '#2e4a40' }), -2.2, 0, z, 0.3, 4.5, 0.3); K.box(K.m('metal_painted', { tint: '#2e4a40' }), 2.6, 0, z, 0.3, 4.5, 0.3); K.lamp(0.2, 4.3, z + 2, '#c8fff0', 16, 11, { w: 0.25, d: 1.6, l: z === 0 ? { flicker: 'fluorescent' } : {} }); }
      for (let z = -20; z <= 20; z += 10) K.box('wood_worn', 4.6, 0.4, z, 0.5, 0.08, 2.5);
    },
  },
  walls: {
    look: 'matrix-interior', bounds: [-3, -1, -8, 3, 4, 8], env: { interior: true, dim: 0.5 }, cam: [0.3, 1.5, -5, -0.4, 1.4, 3, 60], cast: [['neo', 0.1, 0, 0, 3.0]],
    build(K) {
      K.room(-0.8, -7, 0.8, 7, 3.2, 'concrete_rough', 'brick_dark', 'wood_worn');
      for (let z = -6; z <= 6; z += 0.6) K.box('wood_worn', -0.75, 0, z, 0.1, 3.2, 0.06);
      for (let i = 0; i < 3; i++) K.cyl(i ? 'copper' : 'metal_rust', 0.65, 0, -2 + i * 2.5, 0.05 + i * 0.02, 3.2);
      K.R.addVolume({ type: 'holes', pos: [-0.8, 1.6, 1], dir: [1, -0.35, 0.25], size: [5, 1.8], length: 2.2, grid: [22, 9], fill: 0.3, color: '#fff2d8', intensity: 1.5 });
      K.light({ pos: [0, 1.8, 1], color: '#ffe8c8', intensity: 1.5, range: 6 }); K.light({ pos: [0, 2.5, -5], color: '#c8d8ff', intensity: 1, range: 6 });
    },
  },
  club: {
    look: 'club', bounds: [-10, -1, -10, 10, 6, 10], env: { interior: true }, cam: [0, 1.7, -8, 0, 1.8, 5, 60], cast: [['trinity', 0.6, 0, -4, 2.9], ['neo', -0.8, 0, -3.5, 1.8]],
    build(K) {
      K.room(-9, -9, 9, 9, 5, 'concrete_dark', 'brick_dark', 'concrete_dark');
      const r = rng(9);
      for (let i = 0; i < 8; i++) { const x = -7 + i * 2; K.light({ type: 'spot', pos: [x, 4.8, 6], target: [x * 0.6 + (r() - 0.5) * 4, 0, -2 + r() * 4], color: i % 3 ? '#60ffa0' : '#ffb060', intensity: 80, range: 14, angle: 0.18, penumbra: 0.4, volumetric: 2 }); }
      for (let i = 0; i < 30; i++) K.cyl('fabric_dark', (r() - 0.5) * 14, 0, r() * 8, 0.22, 1.5 + r() * 0.3, { r2: 0.15, n: 10 });
      K.box('wood_dark', -7, 0, -2, 1, 1.1, 8); K.box(K.m('emissive', { color: '#ff8030', emit_k: 4 }), -8.9, 1.5, -2, 0.05, 1, 7); K.light({ pos: [-7.5, 2, -2], color: '#ff8030', intensity: 10, range: 8 });
    },
  },
  // A bare greybox-like room with no authored lights: exercises automatic lighting.
  bare: {
    look: 'interrogation', bounds: [-5, -1, -5, 5, 4, 5], env: { interior: true }, cam: [3, 1.7, -3.5, 0, 1, 1, 55], cast: [['smith', -0.8, 0, 1.2, 0.5], ['neo', 0.8, 0, -0.6, -2.4]],
    build(K) { K.room(-4, -4, 4, 4, 3.2, 'linoleum', K.m('paint', { tint: '#b8c0a8' }), 'ceiling_tile'); K.table(0, 0.3, 1.6, 0.9, 0.75, 'metal_brushed'); K.box('glass_dirty', 0, 1, 3.98, 3, 1.2, 0.02); },
  },
  // Open sky over a few test bodies: exercises photographed environments and contact shadows.
  sky: {
    look: 'matrix-day', bounds: [-10, -1, -10, 10, 10, 10], cam: [0, 1.6, -6, 0, 3.2, 10, 65], cast: [['neo', 1.6, 0, 0.5, 3.4]],
    build(K) {
      K.floor('concrete', 0, 0, 0, 400, 400);
      K.ball('chrome', -1.6, 0.7, 0, 0.7); K.ball(K.m('paint', { tint: '#b0b0b0', rough: 0.9 }), 0, 0.7, 1, 0.7);
      K.box('concrete_rough', -3.2, 0, 2, 1, 1, 1); K.box('wood_worn', 0.6, 0, -1.5, 0.4, 0.25, 0.4); K.cyl('metal_dark', 3, 0, 2, 0.05, 2);
    },
  },
  // Any glb: {glb:'assets/x/y.glb'}
  glb: {
    look: 'matrix-interior', bounds: [-6, -1, -7, 6, 5, 7], env: { interior: true }, cam: [3, 1.7, -4.3, -1.5, 1.2, 2, 50], cast: [['neo', 0.3, 0, 1.5, 2.6]],
    async build(K, o) { const m = await K.R.loadModel(o.glb, o.opts || {}); K.root.add(m); globalThis.__model = m; },
  },
  // Many lights stress test.
  bench: {
    look: 'matrix-night', bounds: [-40, -1, -40, 40, 20, 40], cam: [0, 12, -38, 0, 0, 0, 60], cast: [['neo', 0, 0, -20, 0]],
    build(K) {
      K.floor('asphalt_wet', 0, 0, 0, 100, 100); const r = rng(1), c = new K.THREE.Color();
      for (let i = 0; i < 100; i++) { const x = (i % 10) * 7 - 31, z = Math.floor(i / 10) * 7 - 31; c.setHSL(r(), 0.8, 0.6); K.light({ pos: [x, 2.5, z], color: c.clone(), intensity: 15, range: 9 }); K.box(i % 2 ? 'concrete' : 'metal_painted', x + 3, 0, z + 3, 1.5, 1 + r() * 4, 1.5); K.ball(K.m('emissive', { color: '#' + c.getHexString() }), x, 2.5, z, 0.15); }
    },
  },
};
export const SCENES = S;
export const LOOK_SCENE = { 'matrix-night': 'night', 'matrix-day': 'street', 'matrix-interior': 'hotel', 'matrix-noir': 'noir', 'matrix-rain': 'rain', club: 'club', office: 'office', interrogation: 'bare', 'real-world': 'ship', pod: 'pod', construct: 'construct', wasteland: 'waste', dojo: 'dojo', 'warm-interior': 'home', oracle: 'home', lobby: 'lobby', rooftop: 'roof', subway: 'subway', alarm: 'ship', code: 'noir', neutral: 'materials' };

export function makeDef(name, o = {}) {
  const s = S[name]; if (!s) throw new Error('unknown lookdev scene ' + name);
  return {
    id: 'lookdev-' + name, look: o.look || s.look, bounds: s.bounds, floor: 0, colliders: [], anchors: { start: [s.cam[0] * 0.5, 0, s.cam[2] * 0.5, 0] }, env: { ...(s.env || {}), ...(o.env || {}) },
    view: async () => ({ build: async ctx => { const K = kit(ctx); const r = await s.build(K, o); return { cache: true, noPlaceholders: true, ...(r || {}) }; } }),
  };
}
