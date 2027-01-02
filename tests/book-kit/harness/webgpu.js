// webgpu test scene: a reading hall with 60+ practical lights, sun through arched windows and a polished floor.
// Shots: hall, windows, table, floor, reverse, night.   ?night  ?debug=ao  ?look=filmic
import { Batch, archWall, archRing, spandrel, archBand, vaultGeo, halfPipe } from './webgpu-geo.js';
import { rng } from '../runtime/core/util.js';

export default async (engine, P, { THREE }) => {
  const I = engine.impl, A = engine.assets, R = rng(11), lvl = engine.q.level;
  const call = (n, ...a) => I[n]?.(...a);
  const man = (await A.pack('webgpu/manifest.bin')).meta.items, noise = await A.texture('webgpu/noise.webp', { srgb: false });
  const tex = {};
  await Promise.all(Object.keys(man).map(async k => { const [a, n, h] = await Promise.all(['a', 'n', 'h'].map(c => A.texture(`webgpu/${k}_${c}.webp`, { srgb: c === 'a' }))); tex[k] = { a, n, h }; }));
  const gpu = engine.backend === 'gpu';
  const S = (k, o = {}) => {
    const info = man[k];
    if (gpu) { const m = engine.material('surface', { maps: tex[k], info, noise, weather: 0, ...o }); m.name = k; return m; }
    const t = tex[k].a.clone(); t.repeat.set(1 / (o.sizeM || info.sizeM), 1 / (o.sizeM || info.sizeM)); t.needsUpdate = true;
    return engine.material('standard', { map: t, color: o.tint || [1, 1, 1], roughness: o.rough ?? info.rough, vertexColors: !!o.vertexColors });
  };
  const std = (name, o) => { const m = engine.material('standard', o); m.name = name; return m; };
  const glow = (name, c, k) => { const m = engine.material('emissive', { color: c, emissive: c, intensity: k, emissiveIntensity: k, emit: false }); m.name = name; return m; };

  const W = 14, L = 30, H = 8.5, X = W / 2, Z = L / 2, bays = 6, bay = L / bays;
  const night = P.has('night');
  const envDay = { preset: 'interior', bounds: [-X, 0, -Z, X, H + 2.5, Z], sun: { dir: [0.8, 0.5, -0.33], temp: 5200, intensity: 12, softness: 1 }, sky: { type: 'clear', intensity: 1.5, glow: 0.4 }, fog: { density: 0.004 },
    volumetric: { density: 0.01, anisotropy: 0.5, distance: 40, ambient: 0.2, lights: 0.2, noise: 0.4, sun: 1.8 }, gi: { bounce: 1 } };
  const envNight = { ...envDay, sun: { dir: [0.78, 0.52, -0.34], color: [0.55, 0.7, 1], intensity: 0.5 }, sky: { type: 'night', intensity: 2 }, volumetric: { density: 0.01, distance: 40, ambient: 0.3, lights: 0.8 } };
  call('setEnvironment', night ? envNight : envDay);
  const lookDay = P.get('look') || { preset: 'filmic', exposure: { key: 0.1, bias: -0.2, max: 4 }, grade: { contrast: 1.12, saturation: 0.92, temperature: -0.1 }, vignette: 0.25, bloom: { strength: 0.06 } };
  const lookNight = P.get('look') || { preset: 'filmic', exposure: { key: 0.05, max: 4 }, grade: { contrast: 1.12, saturation: 0.9, shadows: [0.92, 0.98, 1.12] }, vignette: 0.3, bloom: { strength: 0.08 } };
  call('setLook', night ? lookNight : lookDay);

  const floor = S('floor', { rough: 0.14, sizeM: 3.2, normal: 0.5, imperfect: 0.6, macro: 0.25, relief: 0 });
  const stone = S('stone', { rough: 0.8, sizeM: 3.2, dirt: 0.3, tint: [0.8, 0.84, 0.92] });
  const plaster = S('plaster', { tint: [0.85, 0.85, 0.85] });
  const marble = S('marble', { rough: 0.22, sizeM: 2.2, tint: [0.85, 0.88, 0.95] });
  const darkMarble = S('marble', { rough: 0.18, tint: [0.12, 0.13, 0.13], sizeM: 2 });
  const wood = S('wood', { rough: 0.38, recolor: [0.11, 0.06, 0.035] });
  const leather = S('leather', { rough: 0.45, recolor: [0.05, 0.09, 0.06] });
  const velvet = S('velvet', { sheen: 0.8 }), drape = S('velvet', { sheen: 0.8, side: 'double', sizeM: 0.3 });
  const books = S('leather', { recolor: [0.5, 0.5, 0.5], vertexColors: true, rough: 0.5, sizeM: 0.6 });
  const brass = std('brass', { color: [0.91, 0.72, 0.42], metalness: 1, roughness: 0.28 });
  const iron = std('iron', { color: [0.08, 0.08, 0.085], metalness: 1, roughness: 0.45 });
  const paper = std('paper', { color: [0.7, 0.64, 0.52], roughness: 0.8 });
  const green = std('shade', { color: [0.02, 0.16, 0.07], roughness: 0.15, emissive: [0.03, 0.4, 0.12], emissiveIntensity: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
  const bulb = glow('bulb', [1, 0.62, 0.3], 30), warm = glow('warm', [1, 0.7, 0.42], 8), opal = glow('opal', [1, 0.72, 0.45], 5);
  const wax = std('wax', { color: [0.8, 0.74, 0.6], roughness: 0.5, emissive: [1, 0.5, 0.2], emissiveIntensity: 0.15 });

  const root = new THREE.Group(); engine.scene.add(root);
  const B = new Batch(), lights = [];
  const light = d => { const h = call('addLight', d); if (h) lights.push(h); else { const l = new THREE.PointLight(0xffb070, d.intensity, d.range); l.position.fromArray(d.pos); if (lights.length < 6) { root.add(l); lights.push(l); } } return h; };
  const NC = { cast: false };

  // ---- shell
  B.span(floor, -X - 1, -0.3, -Z - 1, X + 1, 0, Z + 1, 0);

  // ---- courtyard seen through the windows, kept low enough on the sun side to leave the light clear
  const O = new Batch(), lawn = std('lawn', { color: [0.07, 0.1, 0.04], roughness: 0.95 }), leaf = std('leaf', { color: [0.05, 0.09, 0.03], roughness: 0.8 }), facade = std('facade', { color: [0.42, 0.38, 0.32], roughness: 0.85 }), pane = std('pane', { color: [0.03, 0.035, 0.04], roughness: 0.2 });
  O.span(lawn, -90, -0.6, -90, 90, -0.3, 90, 0, NC);
  const wing = (len, hgt) => {
    O.box(facade, len, hgt, 6, 0, hgt / 2 - 0.3, -3, 0, NC); O.box(facade, len + 0.6, 0.5, 6.8, 0, hgt - 0.3, -3, 0, NC); O.box(facade, len + 0.2, 0.3, 6.4, 0, 4.2, -3, 0, NC);
    for (let x = -len / 2 + 2; x < len / 2 - 1; x += 3.6) for (let y = 1.2; y + 2.4 < hgt; y += 4.2) { O.box(pane, 1.5, 2.4, 0.1, x, y + 1.2, 0.02, 0, NC); O.box(facade, 1.9, 0.15, 0.3, x, y - 0.05, 0.1, 0, NC); }
  };
  O.at(0, 0, -48, 0, () => wing(70, 13)); O.at(52, 0, 0, -Math.PI / 2, () => wing(90, 9));
  const tree = (x, z, h) => { O.cyl(wood, 0.25, 0.15, h * 0.5, x, -0.3, z, 6, NC); for (let i = 0; i < 7; i++) O.ball(leaf, h * (0.13 + R() * 0.08), x + (R() - 0.5) * h * 0.35, h * (0.5 + R() * 0.35), z + (R() - 0.5) * h * 0.35, { ...NC, seg: 10 }, 0.85); };
  for (let i = 0; i < 9; i++) tree(-24 + i * 6 + R() * 3, -30 - R() * 10, 7 + R() * 5);
  for (let i = 0; i < 12; i++) tree(30 + R() * 12, -40 + i * 7 + R() * 3, 6 + R() * 4);
  for (let i = 0; i < 14; i++) O.ball(leaf, 1 + R() * 0.5, 16 + R() * 2, 0.3, -28 + i * 4, { ...NC, seg: 10 }, 0.8);
  for (const m of O.build(root)) m.userData.kit = { noGI: true };
  const win = { w: 2.6, y0: 1.6, y1: 6.2 }, holes = Array.from({ length: bays }, (_, i) => ({ x: bay * (i + 0.5), ...win }));
  const T = 0.7;
  // right wall with windows: local x runs along -z... place so local +z faces outward (+x)
  B.at(X, 0, Z, Math.PI / 2, () => {
    B.add(stone, archWall(L, H, T, holes));
    for (const o of holes) {
      B.add(marble, archRing(o.w, o.y0, o.y1, 0.22, 0.08), { m: new THREE.Matrix4().makeTranslation(o.x, 0, -0.08) });
      B.box(marble, o.w + 0.7, 0.14, T + 0.3, o.x, o.y0 - 0.07, T / 2 - 0.1, 0.02);
      B.box(marble, 0.34, 0.5, 0.2, o.x, o.y1 + o.w / 2 + 0.12, -0.08, 0.03);
      // glazing bars
      const z = T * 0.55;
      for (const f of [-1 / 6, 1 / 6]) B.box(iron, 0.05, o.y1 - o.y0 + 1.2, 0.07, o.x + f * o.w, (o.y0 + o.y1 + 1.2) / 2, z, 0.005);
      for (let y = o.y0 + 0.92; y <= o.y1 + 0.01; y += 0.92) B.box(iron, o.w, 0.05, 0.07, o.x, y, z, 0.005);
      for (let i = 1; i < 6; i++) { const a = i / 6 * Math.PI; B.rod(iron, [o.x, o.y1, z], [o.x + Math.cos(a) * o.w / 2, o.y1 + Math.sin(a) * o.w / 2, z], 0.02, 6); }
      B.add(iron, new THREE.TorusGeometry(o.w * 0.25, 0.025, 6, 24, Math.PI), { m: new THREE.Matrix4().makeTranslation(o.x, o.y1, z) });
    }
  });
  B.span(stone, -X - T, 0, -Z - T, -X, H, Z + T, 0);
  // end walls, the far one with a great window
  B.at(-X - T, 0, -Z - T, 0, () => {
    B.add(stone, archWall(W + 2 * T, H + 3, T, [{ x: X + T, w: 4, y0: 2.4, y1: 5.5 }]));
    B.add(marble, archRing(4, 2.4, 5.5, 0.3, 0.1), { m: new THREE.Matrix4().makeTranslation(X + T, 0, T) });
    const cx = X + T, z = T / 2;
    for (let i = -2; i <= 2; i++) B.box(iron, 0.06, 3.1 + Math.sqrt(4 - (i * 0.66) ** 2), 0.08, cx + i * 0.66, 2.4 + (3.1 + Math.sqrt(4 - (i * 0.66) ** 2)) / 2, z, 0.005);
    for (let y = 3.18; y < 5.6; y += 0.775) B.box(iron, 4, 0.06, 0.08, cx, y, z, 0.005);
    B.add(iron, new THREE.TorusGeometry(1.1, 0.03, 6, 32, Math.PI), { m: new THREE.Matrix4().makeTranslation(cx, 5.5, z) });
    B.box(marble, 4.9, 0.16, 0.4, cx, 2.32, T + 0.1, 0.02);
  });
  B.span(stone, -X - T, 0, Z, X + T, H + 3, Z + T, 0);
  B.span(stone, -X - T, H, -Z, -X, H + 3, Z, 0); B.span(stone, X, H, -Z, X + T, H + 3, Z, 0);

  // barrel vault
  B.add(plaster, vaultGeo(X, 2.8, L), { uv: 'keep', m: new THREE.Matrix4().makeTranslation(0, H, 0) });
  // cornice and skirting
  for (const s of [-1, 1]) {
    B.box(marble, 0.5, 0.25, L, s * (X - 0.2), H - 0.1, 0, 0.03); B.box(marble, 0.3, 0.2, L, s * (X - 0.12), H - 0.32, 0, 0.03); B.box(marble, 0.16, 0.3, L, s * (X - 0.06), H - 0.57, 0, 0.02);
    B.box(darkMarble, 0.08, 0.35, L, s * (X - 0.04), 0.175, 0, 0.015);
  }
  for (const s of [-1, 1]) { B.box(marble, W, 0.25, 0.5, 0, H - 0.1, s * (Z - 0.2), 0.03); B.box(darkMarble, W, 0.35, 0.08, 0, 0.175, s * (Z - 0.04), 0.015); }
  // carpet runner down the nave
  const rug = S('velvet', { recolor: [0.07, 0.018, 0.016], sizeM: 0.5, rough: 0.9 }), trim = S('velvet', { recolor: [0.2, 0.14, 0.06], sizeM: 0.5, rough: 0.9 });
  for (const [z0, z1] of [[-Z + 2, -2.2], [2.2, Z - 2]]) {
    B.span(rug, -0.55, 0, z0, 0.55, 0.012, z1, 0, NC);
    for (const s of [-1, 1]) B.span(trim, s * 0.44 - 0.025, 0, z0 + 0.1, s * 0.44 + 0.025, 0.014, z1 - 0.1, 0, NC);
    for (const z of [z0 + 0.12, z1 - 0.12]) B.span(trim, -0.465, 0, z - 0.025, 0.465, 0.014, z + 0.025, 0, NC);
  }
  // inlaid border on the floor
  for (const s of [-1, 1]) { B.box(darkMarble, 0.25, 0.004, L - 3, s * 2.95, 0.002, 0, 0, NC); B.box(darkMarble, 6.15, 0.004, 0.25, 0, 0.002, s * (Z - 1.5), 0, NC); }

  // ---- columns, pilasters and ribs
  const colX = 3.6, colH = 5.6, spring = 0.5 + colH - 0.06;
  const column = [[0, 0], [0.42, 0], [0.42, 0], [0.42, 0.08], [0.38, 0.14], [0.36, 0.16], [0.39, 0.2], [0.39, 0.24], [0.33, 0.3], [0.31, 0.32], [0.31, 0.32], [0.315, 1.6], [0.3, 3.2], [0.265, colH - 0.75], [0.265, colH - 0.75], [0.3, colH - 0.72], [0.3, colH - 0.68], [0.27, colH - 0.65], [0.27, colH - 0.65], [0.28, colH - 0.5], [0.36, colH - 0.32], [0.44, colH - 0.22], [0.44, colH - 0.22], [0, colH - 0.22]];
  for (let i = 1; i < bays; i++) {
    const z = -Z + i * bay;
    for (const s of [-1, 1]) {
      const x = s * colX;
      B.box(darkMarble, 1.0, 0.5, 1.0, x, 0.25, z, 0.02); B.box(darkMarble, 1.08, 0.08, 1.08, x, 0.04, z, 0.015);
      B.lathe(marble, column, x, 0.5, z, lvl > 1 ? 40 : 16);
      B.box(marble, 1.0, 0.16, 1.0, x, 0.5 + colH - 0.14, z, 0.02);
      // sconce pair on the column
      for (const f of [-1, 1]) {
        const lz = z + f * 0.62, ly = 2.9;
        B.rod(brass, [x, ly - 0.25, z + f * 0.28], [x, ly - 0.12, lz], 0.015); B.cyl(brass, 0.03, 0.06, 0.05, x, ly - 0.14, lz, 12);
        B.ball(opal, 0.1, x, ly, lz, { ...NC, seg: 16 });
        light({ pos: [x, ly, lz + f * 0.2], temp: 3200, intensity: 2, range: 5, radius: 0.25 });
      }
      // transverse arch to the wall
      const tm = new THREE.Matrix4().makeTranslation(s * (colX + X) / 2 + s * 0.05, spring, z);
      B.add(plaster, spandrel(X - colX - 0.9, 1.3, H + 2.6 - spring, 0.5, 0.45), { m: tm }); B.add(marble, archBand(X - colX - 0.9, 1.3, 0.16, 0.6), { m: tm });
      B.box(stone, 0.4, spring, 0.8, s * (X - 0.2), spring / 2, z, 0.02); B.box(marble, 0.55, 0.2, 1.0, s * (X - 0.27), spring - 0.1, z, 0.02);
    }
    const cm = new THREE.Matrix4().makeTranslation(0, spring, z);
    B.add(plaster, spandrel(colX * 2 - 0.8, 2.3, H + 3 - spring, 0.6, 0.4), { m: cm }); B.add(marble, archBand(colX * 2 - 0.8, 2.3, 0.22, 0.72), { m: cm });
  }
  // longitudinal arcade
  for (const s of [-1, 1]) for (let i = 0; i < bays; i++) {
    const z = -Z + (i + 0.5) * bay, m = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * colX, spring, z);
    B.add(plaster, spandrel(bay - 0.8, 1.7, H + 2.6 - spring, 0.6, 0.4), { m }); B.add(marble, archBand(bay - 0.8, 1.7, 0.2, 0.72), { m });
  }

  // ---- bookcases on the left wall
  const palette = [[0.35, 0.08, 0.06], [0.08, 0.16, 0.12], [0.1, 0.12, 0.25], [0.4, 0.26, 0.12], [0.22, 0.14, 0.08], [0.5, 0.42, 0.3], [0.12, 0.1, 0.09]];
  const bookRow = (x0, x1, y, z, depth = 0.24, hmax = 0.36) => {
    let x = x0;
    while (x < x1 - 0.05) {
      if (R() < 0.06) { x += 0.1 + R() * 0.2; continue; }
      const c = palette[Math.floor(R() * palette.length)], run = 1 + Math.floor(R() * 7), hh = hmax * (0.7 + R() * 0.3);
      for (let i = 0; i < run && x < x1 - 0.05; i++) {
        const t = 0.03 + R() * 0.045, h = hh * (0.92 + R() * 0.08), k = 0.7 + R() * 0.6;
        B.color = c.map(v => v * k * 2); B.box(books, t - 0.003, h, depth * (0.8 + R() * 0.2), x + t / 2, y + h / 2, z, lvl > 2 ? 0.004 : 0, NC); x += t;
      }
    }
    B.color = [1, 1, 1];
  };
  const bookcase = (w, h) => {
    B.box(wood, w, h, 0.04, 0, h / 2, 0.02, 0); B.box(wood, 0.08, h, 0.42, -w / 2, h / 2, 0.21); B.box(wood, 0.08, h, 0.42, w / 2, h / 2, 0.21); B.box(wood, 0.06, h, 0.4, 0, h / 2, 0.2);
    B.box(wood, w + 0.2, 0.16, 0.52, 0, h + 0.08, 0.26, 0.02); B.box(wood, w + 0.3, 0.06, 0.58, 0, h + 0.19, 0.29, 0.015); B.box(wood, w + 0.1, 0.9, 0.5, 0, 0.45, 0.25, 0.015); B.box(wood, w + 0.2, 0.05, 0.58, 0, 0.925, 0.29, 0.015);
    for (let i = 0; i < 4; i++) { const px = -w / 2 + (i + 0.5) * w / 4; B.box(wood, w / 4 - 0.16, 0.6, 0.03, px, 0.47, 0.51, 0.012); B.ball(brass, 0.018, px + (i % 2 ? -1 : 1) * (w / 8 - 0.14), 0.6, 0.54, { ...NC, seg: 8 }); }
    const rows = Math.floor((h - 0.95) / 0.46);
    for (let r = 0; r < rows; r++) {
      const y = 0.95 + r * 0.46; if (r) B.box(wood, w, 0.035, 0.38, 0, y - 0.0175, 0.2, 0.005);
      if (lvl > 0) { bookRow(-w / 2 + 0.05, -0.04, y, 0.2); bookRow(0.04, w / 2 - 0.05, y, 0.2); }
      else { B.color = [0.5, 0.3, 0.2]; B.box(books, w - 0.1, 0.32, 0.2, 0, y + 0.16, 0.2, 0, NC); B.color = [1, 1, 1]; }
    }
  };
  for (let i = 0; i < bays; i++) {
    const z = -Z + (i + 0.5) * bay;
    B.at(-X, 0, z, Math.PI / 2, () => {
      bookcase(3.8, 4.2);
      // framed roundel above
      B.add(brass, new THREE.TorusGeometry(0.85, 0.07, 10, 48), { m: new THREE.Matrix4().makeTranslation(0, 6.3, 0.08) });
      B.add(darkMarble, new THREE.CircleGeometry(0.85, 48), { ...NC, m: new THREE.Matrix4().makeTranslation(0, 6.3, 0.04) });
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; B.rod(brass, [0, 6.3, 0.08], [Math.cos(a) * (k % 2 ? 0.45 : 0.7), 6.3 + Math.sin(a) * (k % 2 ? 0.45 : 0.7), 0.08], 0.025, 6, NC); }
      B.ball(brass, 0.12, 0, 6.3, 0.08, { ...NC, seg: 16 });
      for (const f of [-1, 1]) { B.rod(brass, [f, 4.5, 0.1], [f, 4.75, 0.75], 0.015); B.add(brass, halfPipe(0.07, 0.7), { m: new THREE.Matrix4().makeTranslation(f, 4.73, 0.78) }); B.box(warm, 0.6, 0.02, 0.08, f, 4.71, 0.78, 0, NC); }
    });
    for (const f of [-1, 1]) light({ type: 'spot', pos: [-X + 0.85, 4.65, z + f], target: [-X, 2.2, z + f], angle: 0.75, penumbra: 0.8, temp: 3400, intensity: 9, range: 6 });
  }

  // ---- reading tables with lamps
  const chair = () => {
    B.box(wood, 0.46, 0.05, 0.46, 0, 0.44, 0, 0.01); B.box(leather, 0.42, 0.06, 0.42, 0, 0.49, 0, 0.025);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl(wood, 0.018, 0.026, 0.44, a * 0.19, 0, b * 0.19, 8);
    for (const a of [-1, 1]) B.box(wood, 0.04, 0.55, 0.04, a * 0.2, 0.72, -0.21, 0.008);
    B.box(wood, 0.48, 0.08, 0.05, 0, 1.0, -0.21, 0.015); B.box(leather, 0.34, 0.3, 0.05, 0, 0.78, -0.21, 0.02);
  };
  const lamp = (x, y, z, ry) => B.at(x, y, z, ry, () => {
    B.lathe(brass, [[0, 0], [0.09, 0], [0.09, 0], [0.085, 0.015], [0.04, 0.03], [0.015, 0.05], [0.012, 0.36], [0, 0.37]], 0, 0, 0, 16, NC);
    B.rod(brass, [0, 0.33, 0], [0, 0.38, 0.08], 0.01, 6, NC);
    B.add(green, halfPipe(0.075, 0.3), { ...NC, m: new THREE.Matrix4().makeTranslation(0, 0.36, 0.1) });
    B.box(warm, 0.26, 0.01, 0.11, 0, 0.355, 0.1, 0, NC);
  });
  const stack = (x, y, z) => { let h = y; for (let i = 0, n = 1 + Math.floor(R() * 4); i < n; i++) { const t = 0.03 + R() * 0.04; B.color = palette[Math.floor(R() * 7)].map(v => v * 2); B.at(x, h, z, R() * 0.8, () => { B.box(books, 0.24, t, 0.17, 0, t / 2, 0, 0.004); B.box(paper, 0.225, t * 0.8, 0.172, 0.01, t / 2, 0, 0, NC); }); h += t; } B.color = [1, 1, 1]; };
  const openBook = (x, y, z, ry) => B.at(x, y, z, ry, () => {
    B.box(leather, 0.37, 0.008, 0.27, 0, 0.01, 0, 0, NC);
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(0.17, 0.25, 10, 1); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const u = (p.getX(k) * s + 0.085) / 0.17; p.setY(k, 0.016 + 0.022 * Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.75)); }
      g.computeVertexNormals(); B.add(paper, g, { ...NC, m: new THREE.Matrix4().makeTranslation(s * 0.085, 0, 0) });
      B.box(paper, 0.16, 0.012, 0.25, s * 0.088, 0.02, 0, 0, NC);
    }
  });
  const table = (x, z, shadowed) => {
    const len = 3.2, wid = 1.2, top = 0.78;
    B.box(wood, wid, 0.06, len, x, top - 0.03, z, 0.015); B.box(leather, wid - 0.3, 0.006, len - 0.3, x, top + 0.003, z, 0.002, NC);
    B.box(wood, wid - 0.16, 0.12, len - 0.16, x, top - 0.12, z, 0.01);
    for (const a of [-1, 1]) for (const b of [-1, 0, 1]) B.lathe(wood, [[0, 0], [0.035, 0], [0.035, 0], [0.03, 0.1], [0.05, 0.4], [0.035, 0.48], [0.055, 0.52], [0.04, 0.6], [0, 0.6]], x + a * (wid / 2 - 0.12), 0, z + b * (len / 2 - 0.12), 12);
    B.box(wood, 0.05, 0.05, len - 0.3, x, 0.15, z, 0.01);
    for (const b of [-0.8, 0.8]) for (const a of [-1, 1]) {
      lamp(x + a * 0.06, top, z + b + a * 0.2, a * Math.PI / 2);
      light({ type: 'spot', pos: [x + a * 0.16, top + 0.33, z + b + a * 0.2], dir: [a * 0.25, -1, 0], angle: 1.15, penumbra: 0.6, temp: 3100, intensity: 1.3, range: 3, radius: 0.06, shadow: shadowed && a > 0 && b > 0 ? 'static' : false });
      if (R() < 0.85) B.at(x + a * (wid / 2 + 0.25 + R() * 0.15), 0, z + b + (R() - 0.5) * 0.2, -a * Math.PI / 2 + (R() - 0.5) * 0.4, chair);
      if (R() < 0.7) openBook(x + a * 0.38, top, z + b - a * 0.05, Math.PI / 2 + (R() - 0.5) * 0.5);
      if (R() < 0.6) stack(x + a * 0.3, top, z + b - a * 0.5);
    }
  };
  for (let i = 0; i < bays; i++) { const z = -Z + (i + 0.5) * bay; if (i !== 2 && i !== 3) table(i % 2 ? 1.75 : -1.75, z, i === 4); }

  // ---- chandeliers
  const chandelier = (x, y, z, shadow) => {
    B.rod(iron, [x, y + 1.2, z], [x, H + 2.8, z], 0.015, 6, NC);
    B.lathe(brass, [[0, -0.5], [0.05, -0.42], [0.03, -0.3], [0.12, -0.1], [0.14, 0], [0.08, 0.15], [0.04, 0.4], [0.07, 0.6], [0.03, 0.8], [0.02, 1.2], [0, 1.25]], x, y, z, 16, NC);
    for (const [r, dy, n] of [[0.95, 0, 10], [0.55, 0.55, 6]]) {
      B.add(brass, new THREE.TorusGeometry(r, 0.025, 8, 48), { ...NC, m: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y + dy, z) });
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
        if (i % 2 === 0) B.rod(brass, [x, y + dy - 0.05, z], [cx, y + dy, cz], 0.012, 6, NC);
        B.cyl(brass, 0.02, 0.05, 0.04, cx, y + dy, cz, 10, NC); B.cyl(wax, 0.018, 0.018, 0.16, cx, y + dy + 0.04, cz, 8, NC);
        B.ball(bulb, 0.025, cx, y + dy + 0.24, cz, { ...NC, seg: 8 }, 1.6);
      }
    }
    light({ pos: [x, y + 0.3, z], temp: 3300, intensity: 14, range: 12, radius: 0.5, shadow: shadow ? 'static' : false, near: 0.6, priority: 2 });
  };
  [-10, 0, 10].forEach((z, i) => chandelier(0, 5.0, z, i === 1));
  // aisle pendants
  for (let i = 0; i < bays; i++) for (const s of [-1, 1]) {
    const x = s * 5.3, z = -Z + (i + 0.5) * bay, y = 4.6;
    B.rod(iron, [x, y, z], [x, H + 1.6, z], 0.01, 6, NC); B.cyl(brass, 0.08, 0.03, 0.1, x, y + 0.17, z, 12, NC); B.ball(opal, 0.2, x, y, z, { ...NC, seg: 20 });
    light({ pos: [x, y - 0.05, z], temp: 3400, intensity: 5, range: 8, radius: 0.2 });
  }

  // ---- centrepiece: armillary sphere on a plinth
  B.lathe(darkMarble, [[0, 0], [1.5, 0], [1.5, 0], [1.5, 0.15], [1.5, 0.15], [1.25, 0.15], [1.25, 0.15], [1.25, 0.3], [1.25, 0.3], [0, 0.3]], 0, 0, 0, 48);
  B.lathe(marble, [[0, 0.3], [0.6, 0.3], [0.6, 0.3], [0.6, 0.45], [0.45, 0.55], [0.36, 0.9], [0.4, 1.2], [0.55, 1.3], [0.55, 1.3], [0.55, 1.4], [0.55, 1.4], [0, 1.4]], 0, 0, 0, 40);
  B.cyl(brass, 0.12, 0.04, 0.5, 0, 1.4, 0, 16);
  const cy = 2.75;
  [[1.0, 0, 0, 0], [0.97, Math.PI / 2, 0, 0], [0.94, 0.4, 0.6, 0], [0.9, 1.2, -0.5, 0.3], [0.7, 0.3, 1.4, 0.8], [0.55, 1.9, 0.2, 0]].forEach(([r, a, b, c], i) => B.add(brass, new THREE.TorusGeometry(r, i < 2 ? 0.035 : 0.022, 10, 72), { m: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a, b, c)).setPosition(0, cy, 0) }));
  B.ball(brass, 0.24, 0, cy, 0, { seg: 40 }); B.rod(brass, [-0.3, cy - 1.1, 0], [0.3, cy + 1.1, 0], 0.015);
  B.ball(std('chrome', { color: [0.95, 0.95, 0.95], metalness: 1, roughness: 0.05 }), 0.09, 0.62, cy + 0.3, 0.3);
  light({ type: 'spot', pos: [-2.5, 7.5, 2.5], target: [0, 2.2, 0], angle: 0.32, penumbra: 0.5, temp: 3600, intensity: 120, range: 13, shadow: 'static', priority: 3 });

  // ---- benches, urns and curtains along the windows
  for (let i = 0; i < bays; i++) {
    const z = -Z + (i + 0.5) * bay;
    B.at(X - 0.75, 0, z, -Math.PI / 2, () => {
      B.box(wood, 2.2, 0.08, 0.55, 0, 0.38, 0, 0.015); B.box(velvet, 2.1, 0.12, 0.5, 0, 0.48, 0, 0.05);
      for (const a of [-1, 1]) for (const b of [-1, 1]) B.lathe(wood, [[0, 0], [0.025, 0], [0.025, 0], [0.04, 0.2], [0.03, 0.28], [0.045, 0.34], [0, 0.34]], a * 1.0, 0, b * 0.2, 10);
    });
    for (const f of [-1, 1]) {
      // folded drape
      const g = new THREE.PlaneGeometry(0.7, 6.9, 28, 8), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const u = p.getX(k), v = p.getY(k), pinch = 1 - 0.45 * Math.exp(-(((v + 1.2) / 1.2) ** 2)); p.setXYZ(k, u * pinch + f * (1 - pinch) * 0.3, v, Math.sin(u * 40) * 0.05 * (1.3 - pinch * 0.5)); }
      g.computeVertexNormals(); const t = g.attributes.uv; for (let k = 0; k < t.count; k++) t.setXY(k, t.getX(k) * 0.7, t.getY(k) * 6.9);
      B.at(X - 0.28, 4.25, z + f * 1.72, -Math.PI / 2, () => B.add(drape, g, { uv: 'keep' }));
    }
    B.rod(brass, [X - 0.28, 7.75, z - 2.2], [X - 0.28, 7.75, z + 2.2], 0.025);
  }
  for (const s of [-1, 1]) {
    B.box(darkMarble, 0.8, 1.1, 0.8, s * 3.2, 0.55, -Z + 1.2, 0.02);
    B.lathe(brass, [[0, 0], [0.2, 0], [0.2, 0], [0.2, 0.05], [0.08, 0.15], [0.1, 0.25], [0.32, 0.5], [0.36, 0.7], [0.25, 0.95], [0.14, 1.05], [0.2, 1.18], [0.2, 1.18], [0.17, 1.18], [0.1, 1.0], [0, 0.95]], s * 3.2, 1.1, -Z + 1.2, 40);
    light({ type: 'spot', pos: [s * 3.2, 0.2, -Z + 2.4], target: [s * 3.2, 2, -Z + 1.2], angle: 0.4, penumbra: 0.6, temp: 3000, intensity: 14, range: 6 });
  }
  B.build(root);

  call('addProbe', { pos: [0, 2.2, 6], box: [-X, 0, -Z, X, H + 2, Z], blend: 0.5 });
  if (P.has('planar')) call('addReflector', { y: 0 });
  if (P.get('debug')) call('debug', P.get('debug'));
  await call('prepare');

  const cam = engine.camera; cam.near = 0.1; cam.far = 300;
  const shots = {
    hall: [[-0.4, 1.75, 14.3], [0.6, 3.1, -6], 60],
    windows: [[-2.6, 1.9, 4.2], [6, 3.4, -4.5], 62],
    table: [[-0.1, 1.6, 9.9], [-1.8, 0.95, 7.6], 45],
    floor: [[1.8, 0.55, 5.5], [-0.5, 1.6, -4], 55],
    reverse: [[2.4, 3.6, -13], [-1.5, 1.8, 4], 58],
  };
  const go = n => {
    if (n === 'night' || n === 'day') { call('setEnvironment', n === 'night' ? envNight : envDay); call('setLook', n === 'night' ? lookNight : lookDay); n = 'hall'; }
    const s = shots[n]; if (!s) { call('debug', n === 'none' ? null : n); return; }
    cam.position.fromArray(s[0]); cam.fov = s[2]; cam.lookAt(...s[1]); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); call('cut');
  };
  go(P.get('shot') || 'hall');
  return { shot: go, lights: lights.length };
};
