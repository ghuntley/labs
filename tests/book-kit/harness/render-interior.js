// Interior test scene: a panelled hall lit by sun through tall windows by day and by many lamps at night.
import { sceneKit } from './render-kit.js';

export default async (engine, P, { THREE }) => {
  const K = await sceneKit(engine), { box, span, cyl, lathe, wall, surround, within, M, prop, rand } = K;
  const W = 9, L = 16, H = 5.2, x0 = -W / 2, x1 = W / 2, z0 = -L / 2, z1 = L / 2, T = 0.5;
  const night = P.has('night');

  const [floorM, plaster, stone, wood, wood2, ceil, marble, velvet, runner, leather] = await Promise.all([
    K.surf('herringbone_parquet', { alb: [0.17, 0.11, 0.07], sat: 0.7, gloss: 0.32, bump: 0.5, scale: 0.8, vary: 0.2 }),
    K.surf('painted_plaster_wall', { alb: [0.33, 0.35, 0.32], sat: 0.4, gloss: 0.85, contrast: 0.6, vary: 0.1, scale: 1.5 }),
    K.surf('white_sandstone_blocks_02', { alb: [0.38, 0.36, 0.32], sat: 0.5, gloss: 0.7, contrast: 0.5, scale: 1.6 }),
    K.surf('walnut_veneer', { alb: [0.075, 0.045, 0.03], sat: 0.8, gloss: 0.45, scale: 0.7 }),
    K.surf('walnut_veneer', { alb: [0.12, 0.075, 0.048], sat: 0.7, gloss: 0.36, scale: 0.5 }),
    K.surf('white_stucco', { alb: [0.48, 0.46, 0.42], sat: 0.4, gloss: 0.9 }),
    K.surf('marble_01', { alb: [0.5, 0.48, 0.45], sat: 0.4, gloss: 0.22 }),
    K.surf('velour_velvet', { alb: [0.16, 0.035, 0.035], sat: 0.7, gloss: 0.9, scale: 1.5, extra: { side: THREE.DoubleSide, sheen: 0.6, sheenColor: [0.4, 0.16, 0.14], sheenRoughness: 0.5 } }),
    K.surf('quatrefoil_jacquard_fabric', { alb: [0.06, 0.07, 0.09], sat: 0.2, gloss: 0.95, contrast: 0.7 }),
    K.surf('brown_leather', { alb: [0.12, 0.06, 0.035], gloss: 0.5 }),
  ]);
  const brass = K.flat([0.8, 0.6, 0.32], 0.32, 1), iron = K.flat([0.06, 0.06, 0.06], 0.5, 0.8), wax = K.flat([0.75, 0.7, 0.58], 0.5, 0, { translucency: 0.4 });
  const flame = engine.material('emissive', { color: [1, 0.6, 0.25], intensity: 10 });
  flame.userData.noGI = true;

  // shell
  span(floorM, x0 - T, -0.3, z0 - T, x1 + T, 0, z1 + T, 0);
  span(ceil, x0 - T, H, z0 - T, x1 + T, H + 0.3, z1 + T, 0);
  const bays = [-6, -2, 2, 6];
  const win = bays.map(z => ({ x: z1 - z, y: 0.9, w: 1.8, h: 3.5, arch: true }));
  const bars = [];
  // left wall, facing +x. local x runs from z1 toward z0
  within(M(x0, 0, z1, Math.PI / 2), () => {
    wall(plaster, L, H, T, win);
    for (const o of win) {
      surround(stone, o, 0.16, 0.06);
      box(stone, o.w + 0.5, 0.1, 0.75, o.x, o.y - 0.05, -0.15);
      const top = o.y + o.h - o.w / 2;
      for (const dx of [-0.3, 0.3]) bars.push([[0.05, o.h - 0.12, 0.07], [o.x + dx, o.y + (o.h - 0.12) / 2, -0.3], 0]);
      for (let y = o.y + 0.65; y <= top + 0.01; y += 0.65) bars.push([[o.w, 0.05, 0.07], [o.x, y, -0.3], 0]);
      for (const a of [-0.8, 0, 0.8]) bars.push([[0.045, o.w / 2, 0.06], [o.x - Math.sin(a) * o.w / 4, top + Math.cos(a) * o.w / 4, -0.3], a]);
      for (const s of [-1, 1]) {
        const g = new THREE.PlaneGeometry(0.6, 4.5, 36, 12), p = g.attributes.position, uv = g.attributes.uv;
        for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), pinch = 1 - 0.4 * Math.exp(-((v + 1.0) ** 2) * 2.5); p.setXYZ(i, u * pinch + s * (1 - pinch) * 0.3, v, Math.sin(u * 42 + Math.sin(v * 1.3)) * 0.05 * (1.4 - pinch * 0.5)); uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * 4.5); }
        g.computeVertexNormals(); g.userData.keepUv = true; K.add(g, velvet, o.x + s * (o.w / 2 + 0.3), 2.3, 0.2);
      }
      K.add(new THREE.CylinderGeometry(0.02, 0.02, o.w + 1.4, 8), brass, o.x, 4.58, 0.2, 0, 0, Math.PI / 2);
    }
  });
  const barGroup = new THREE.Group(); barGroup.userData.kit = { noGI: true }; K.root.add(barGroup);
  K.flush();
  within(M(x0, 0, z1, Math.PI / 2), () => { for (const [d, p, a] of bars) K.add(K.bevelBox(...d, 0.006), wood, ...p, 0, 0, a); });
  K.flush(barGroup);

  const door = { x: W / 2, y: 0.001, w: 2.0, h: 3.0, arch: false };
  within(M(x0, 0, z0, 0), () => wall(plaster, W, H, T, []));
  within(M(x1, 0, z1, Math.PI), () => wall(plaster, W, H, T, []));
  within(M(x1, 0, z0, -Math.PI / 2), () => wall(plaster, L, H, T, []));

  // wainscot, cornice, pilasters on every wall
  const walls = [[M(x0, 0, z1, Math.PI / 2), L, win], [M(x1, 0, z0, -Math.PI / 2), L, []], [M(x0, 0, z0, 0), W, [door]], [M(x1, 0, z1, Math.PI), W, []]];
  for (const [m, len, holes] of walls) within(m, () => {
    const cuts = holes.filter(h => h.y < 0.5).map(h => [h.x - h.w / 2, h.x + h.w / 2]);
    const free = x => !cuts.some(c => x > c[0] - 0.1 && x < c[1] + 0.1);
    const hh = holes.length && holes[0].y > 0.5 ? 0.78 : 1.1;
    const n = Math.round(len / 0.9), pw = len / n;
    for (let i = 0; i < n; i++) {
      const cx = (i + 0.5) * pw; if (!free(cx)) continue;
      box(wood, pw, hh, 0.04, cx, hh / 2, 0.02, 0, 0);
      box(wood2, pw - 0.2, hh - 0.36, 0.03, cx, hh / 2 + 0.04, 0.05, 0, 0.012);
      box(wood, pw, 0.16, 0.07, cx, 0.08, 0.035); box(wood, pw, 0.06, 0.1, cx, hh, 0.05);
    }
    box(ceil, len, 0.12, 0.12, len / 2, H - 0.3, 0.06); box(ceil, len, 0.1, 0.22, len / 2, H - 0.19, 0.11); box(ceil, len, 0.14, 0.32, len / 2, H - 0.07, 0.16);
    if (len === L) for (let i = 0; i <= 4; i++) {
      const px = Math.min(len - 0.25, Math.max(0.25, i * 4)); if (i === 2 && m === walls[1][0]) continue;
      box(stone, 0.5, H - 0.36, 0.16, px, (H - 0.36) / 2, 0.08); box(stone, 0.62, 0.3, 0.22, px, 0.15, 0.11); box(stone, 0.64, 0.14, 0.24, px, H - 0.45, 0.12); box(stone, 0.56, 0.1, 0.2, px, H - 0.57, 0.1);
    }
  });
  for (let z = z0 + 2; z < z1; z += 2) box(wood, W, 0.28, 0.26, 0, H - 0.14, z);
  for (const x of [-1.5, 1.5]) box(wood, 0.22, 0.22, L, x, H - 0.11, 0);

  // `day` scales a practical while the sun is up.
  const lights = [];
  const light = (d, day = 0.25) => { lights.push({ ...d, day }); return d; };
  const flames = [];
  const candle = (x, y, z, h = 0.16, k = 1.2) => { cyl(wax, 0.018, 0.018, h, x, y + h / 2, z, 10); flames.push([x, y + h + 0.025, z]); if (k) light({ pos: [x, y + h + 0.08, z], temp: 1900, intensity: k, range: 4, radius: 0.03, flicker: 'candle', volumetric: 0.3 }, 0.5); };
  const holder = (part, x, y, z, ry = 0, s = 1) => prop('brass_candleholders', x, y, z, ry, { part, s, shadow: false, each: m => { if (/flame/.test(m.material.name)) m.material = flame; } });

  // fireplace on the right wall
  const soot = K.flat([0.02, 0.018, 0.016], 1, 0, { specularIntensity: 0.2 });
  within(M(x1, 0, 0, -Math.PI / 2), () => {
    box(stone, 2.8, H - 1.6, 0.45, 0, 1.6 + (H - 1.6) / 2, 0.225);
    for (const s of [-1, 1]) { box(marble, 0.4, 1.25, 0.6, s * 0.95, 0.625, 0.3); box(marble, 0.5, 0.15, 0.66, s * 0.95, 0.075, 0.33); box(soot, 0.04, 1.2, 0.5, s * 0.74, 0.6, 0.35, 0, 0); }
    box(marble, 2.3, 0.3, 0.6, 0, 1.35, 0.3); box(marble, 2.7, 0.1, 0.78, 0, 1.55, 0.39);
    box(soot, 1.5, 1.2, 0.1, 0, 0.6, 0.12); box(soot, 1.5, 0.04, 0.5, 0, 1.19, 0.35, 0, 0); box(stone, 2.8, 0.06, 1.1, 0, 0.03, 0.55);
    for (let i = 0; i < 4; i++) K.add(new THREE.CylinderGeometry(0.055, 0.065, 0.8, 8), soot, (i - 1.5) * 0.05, 0.16 + (i % 2) * 0.1, 0.32 + (i - 1.5) * 0.08, 0.25 * (i - 1.5), 0, Math.PI / 2);
    for (let i = 0; i < 7; i++) box(iron, 0.02, 0.22, 0.02, -0.45 + i * 0.15, 0.17, 0.52, 0, 0);
    box(iron, 1.0, 0.025, 0.025, 0, 0.26, 0.52, 0, 0);
    prop('ornate_mirror_01', 0, 2.75, 0.46, 0, { s: 2.2 });
    prop('horse_statue_01', 0, 1.6, 0.6, 0.3, { s: 1.8, shadow: false });
  });
  const fireM = K.fire(2.2);
  for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.5 + (i % 3) * 0.1), fireM); f.position.set(x1 - 0.3 - (i % 2) * 0.1, 0.45, (i - 2) * 0.16); f.rotation.y = -Math.PI / 2 + ((i % 3) - 1) * 0.6; f.userData.kit = { noGI: true, noShadow: true }; K.root.add(f); }
  const ember = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12).rotateX(-Math.PI / 2).scale(0.4, 1, 1), engine.material('emissive', { color: [1, 0.25, 0.04], intensity: 2.5 })); ember.position.set(x1 - 0.33, 0.08, 0); ember.userData.kit = { noGI: true }; K.root.add(ember);
  light({ pos: [x1 - 0.85, 0.6, 0], temp: 1800, intensity: 8, range: 9, radius: 0.25, shadow: 'static', flicker: 'fire', priority: 2, volumetric: 0.4 }, 0.3);
  for (const s of [-1, 1]) { holder('brass_candleholder_01', x1 - 0.6, 1.6, s * 0.9); light({ pos: [x1 - 0.7, 2.1, s * 0.9], temp: 1900, intensity: 1.5, range: 4, flicker: 'candle', volumetric: 0.3 }, 0.5); }

  // long table
  const tz = -3.2;
  box(wood2, 1.3, 0.07, 4.2, 0, 0.76, tz, 0, 0.02); box(wood, 1.1, 0.1, 4.0, 0, 0.68, tz);
  for (const sx of [-0.5, 0.5]) for (const sz of [-1.9, 0, 1.9]) lathe(wood, [[0.001, 0], [0.07, 0], [0.07, 0.08], [0.04, 0.14], [0.065, 0.3], [0.035, 0.5], [0.05, 0.56], [0.05, 0.66], [0.001, 0.66]], sx, 0, tz + sz, 14);
  box(wood, 0.06, 0.06, 3.8, 0, 0.15, tz);
  box(runner, 0.42, 0.006, 4.0, 0, 0.798, tz, 0, 0);
  const china = K.flat([0.7, 0.69, 0.65], 0.18);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const z = tz - 1.5 + i;
    prop('gallinera_chair', s * 0.95, 0, z + (rand() - 0.5) * 0.1, -s * Math.PI / 2 + (rand() - 0.5) * 0.3);
    prop('brass_goblets', s * 0.36, 0.795, z + 0.16, rand() * 6, { part: 'brass_goblet_0' + (1 + (i % 3)), s: 0.7, shadow: false });
    lathe(china, [[0.001, 0], [0.08, 0], [0.13, 0.02], [0.125, 0.022], [0.08, 0.008], [0.001, 0.008]], s * 0.42, 0.795, z - 0.08);
  }
  for (const dz of [-1.2, 1.2]) { holder('brass_candleholder_03', 0, 0.8, tz + dz, Math.PI / 2, 0.8); light({ pos: [0, 1.6, tz + dz], temp: 2000, intensity: 4, range: 6, radius: 0.1, flicker: 'candle', shadow: dz > 0 ? 'static' : false, volumetric: 0.4 }, 0.25); }
  prop('antique_ceramic_vase_01', 0, 0.8, tz, 0); prop('wine_bottles_01', 0.1, 0.8, tz - 0.6, 0, { part: 'bordeaux', shadow: false });
  prop('WoodenChair_01', 0, 0, tz - 2.6, 0, { s: 0.85 });

  // rug
  const rugT = K.canvasTex(512, 768, (g, w, h) => {
    g.fillStyle = '#4a1c18'; g.fillRect(0, 0, w, h);
    const band = (i, lw, c) => { g.strokeStyle = c; g.lineWidth = lw; g.strokeRect(i, i, w - 2 * i, h - 2 * i); };
    band(10, 8, '#1a1e2c'); band(30, 28, '#20283c'); band(48, 4, '#9a7c50'); band(58, 8, '#1a1e2c');
    const dia = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.fill(); };
    for (let i = 30; i < w - 20; i += 24) { dia(i, 30, 8, '#9a7c50'); dia(i, h - 30, 8, '#9a7c50'); }
    for (let i = 54; i < h - 40; i += 24) { dia(30, i, 8, '#9a7c50'); dia(w - 30, i, 8, '#9a7c50'); }
    for (let y = 80; y < h - 70; y += 22) for (let x = 80 + ((y / 22) % 2) * 11; x < w - 70; x += 22) { dia(x, y, 8, '#5e2620'); dia(x, y, 3.5, (x + y) % 3 < 1 ? '#8a7048' : '#252c40'); }
    for (const [r, c] of [[150, '#1c2234'], [138, '#9a7c50'], [130, '#5a201a'], [96, '#222a40'], [60, '#8a6c44'], [50, '#4a1c18'], [20, '#222a40']]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI * 2, q = r * (i % 2 ? 0.86 : 1); g.lineTo(w / 2 + Math.cos(a) * q * 0.8, h / 2 + Math.sin(a) * q * 1.25); } g.fill(); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,240,220,0.06)'; g.fillRect(rand() * w, rand() * h, 3, 1.5); }
  });
  const rugM = engine.material('standard', { map: rugT, roughness: 1, color: [0.75, 0.75, 0.75] });
  const rug = (w, l, x, z, ry = 0) => { const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, l), rugM); r.position.set(x, 0.006, z); r.rotation.y = ry; r.receiveShadow = true; K.root.add(r); };
  rug(3.6, 5.6, 0, tz); rug(2.4, 3.6, 2.2, 0.1);

  // bookcases, filled with instanced books
  const books = [];
  const bookcase = (x, z, ry, w = 2.6, h = 3.3) => within(M(x, 0, z, ry), () => {
    const d = 0.4, F = M(x, 0, z, ry); box(wood, w, h, 0.03, 0, h / 2, 0.1, 0, 0);
    for (const s of [-1, 0, 1]) box(wood, 0.06, h, d, s * (w / 2), h / 2, 0.1 + d / 2);
    box(wood, w + 0.16, 0.12, d + 0.1, 0, h + 0.06, 0.1 + d / 2 + 0.03); box(wood, w, 0.7, d, 0, 0.35, 0.1 + d / 2);
    for (const s of [-1, 1]) box(wood2, w / 2 - 0.2, 0.46, 0.03, s * w / 4, 0.36, 0.1 + d + 0.01);
    const put = (bx, by, bz, t, bh, bd, rz, c) => books.push([F.clone().multiply(M(bx, by, bz, 0, 0, rz)).multiply(new THREE.Matrix4().makeScale(t, bh, bd)), c]);
    for (let r = 0; r < 6; r++) {
      const y = 0.7 + r * 0.43; box(wood, w, 0.035, d, 0, y, 0.1 + d / 2, 0, 0.005);
      for (const s of [-1, 1]) {
        let bx = s < 0 ? -w / 2 + 0.04 : 0.04; const end = bx + w / 2 - 0.08, front = 0.1 + d - 0.05;
        while (bx < end - 0.05) {
          // runs of matching volumes, loose books, flat stacks and gaps
          const kind = rand(), c = Math.floor(rand() * 8), run = kind < 0.45 ? 4 + Math.floor(rand() * 8) : 1;
          const t0 = 0.028 + rand() * 0.035, h0 = 0.2 + rand() * 0.14, d0 = 0.15 + rand() * 0.08, inset = rand() * 0.03;
          if (kind > 0.95 && bx + 0.3 < end) { let yy = y + 0.018; for (let i = 0; i < 3 + Math.floor(rand() * 3); i++) { const t = 0.03 + rand() * 0.03; put(bx + 0.14 + (rand() - 0.5) * 0.02, yy + t / 2, front - 0.1, t, 0.24, 0.17, Math.PI / 2, Math.floor(rand() * 8)); yy += t; } bx += 0.3; continue; }
          if (kind > 0.92) { bx += 0.06 + rand() * 0.1; if (bx + 0.15 < end) { put(bx + 0.02, y + 0.018 + h0 / 2 - 0.01, front - d0 / 2, t0, h0, d0, 0.28, c); bx += 0.08; } continue; }
          for (let i = 0; i < run && bx + t0 < end; i++) { put(bx + t0 / 2, y + 0.018 + h0 / 2, front - d0 / 2 - inset, t0 * 0.97, h0, d0, 0, c); bx += t0; }
        }
      }
    }
  });
  for (const z of [-6, -2.9, 2.9, 6]) bookcase(x1, z, -Math.PI / 2, Math.abs(z) < 3 ? 1.9 : 2.8);
  bookcase(-2.85, z0, 0, 2.4); bookcase(2.85, z0, 0, 2.4);
  const spine = K.canvasTex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#555'); gr.addColorStop(0.3, '#ddd'); gr.addColorStop(0.6, '#eee'); gr.addColorStop(1, '#555'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.45)'; for (const y of [30, 70, 150, 190, 225]) g.fillRect(0, y, w, 5);
    g.fillStyle = '#fff'; for (const y of [20, 40, 215, 235]) g.fillRect(8, y, w - 16, 3);
    g.fillStyle = 'rgba(20,10,5,0.6)'; g.fillRect(10, 82, w - 20, 56); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(16 + (i % 2) * 4, 92 + i * 11, w - 32 - (i % 2) * 8, 4);
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 8, w, 8);
  });
  const bm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), engine.material('standard', { map: spine, roughness: 0.65, avg: [0.1, 0.07, 0.05] }), books.length), col = new THREE.Color();
  const pal = [[0.2, 0.05, 0.04], [0.06, 0.1, 0.07], [0.16, 0.1, 0.06], [0.06, 0.07, 0.12], [0.3, 0.25, 0.17], [0.1, 0.065, 0.05], [0.22, 0.13, 0.06], [0.05, 0.05, 0.05]];
  books.forEach(([m, c], i) => { bm.setMatrixAt(i, m); const k = 0.7 + rand() * 0.5, q = pal[c]; bm.setColorAt(i, col.setRGB(q[0] * k, q[1] * k, q[2] * k)); });
  bm.receiveShadow = true; K.root.add(bm);

  // end wall
  prop('large_castle_door', 0, 0, z0 + 0.12, 0, { s: 1.05 });
  for (const s of [-1, 1]) {
    lathe(marble, [[0.001, 0], [0.24, 0], [0.24, 0.1], [0.19, 0.16], [0.16, 1.0], [0.22, 1.08], [0.22, 1.15], [0.001, 1.15]], s * 1.6, 0, z0 + 1.2, 24);
    prop('marble_bust_01', s * 1.6, 1.15, z0 + 1.2, -s * 0.5, { s: 1.15 });
    light({ type: 'spot', pos: [s * 0.6, 4.4, z0 + 3.2], target: [s * 1.6, 1.4, z0 + 1.2], temp: 3200, intensity: 22, angle: 0.3, penumbra: 0.7, range: 8, shadow: s > 0 ? 'static' : false, volumetric: 0.3 }, 0.4);
  }
  prop('fancy_picture_frame_01', 0, 3.95, z0 + 0.02, 0, { s: 2.2 });

  // seating by the fire
  prop('gothic_coffee_table', 2.3, 0, 0.1, 0.3, { s: 0.75 });
  prop('brass_goblets', 2.15, 0.42, 0.25, 0, { part: 'brass_goblet_02', s: 0.8, shadow: false });
  prop('ArmChair_01', 2.5, 0, -1.15, 0.25); prop('ArmChair_01', 2.5, 0, 1.35, 2.9);
  prop('vintage_oil_lamp', 2.5, 0.42, -0.1, 0, { s: 0.7, shadow: false, each: m => { if (/flame/.test(m.material.name)) m.material = flame; } }); light({ pos: [2.5, 0.82, -0.1], temp: 2100, intensity: 2.5, range: 5, radius: 0.05, volumetric: 0.3 }, 0.4);

  // reading corner
  prop('round_wooden_table_01', -2.6, 0, 4.4, 0, { s: 0.78 });
  prop('GreenChair_01', -2.0, 0, 5.3, -2.4); prop('GreenChair_01', -3.3, 0, 3.6, 0.8);
  for (let i = 0; i < 3; i++) box(leather, 0.24, 0.045, 0.17, -2.7, 0.805 + i * 0.046, 4.3, i * 0.3, 0.004);
  candle(-2.45, 0.78, 4.55, 0.2, 0.8); prop('brass_pot_01', -2.8, 0.78, 4.6, 0, { s: 0.6, shadow: false });
  prop('vintage_grandfather_clock_01', -2.6, 0, z1 - 0.3, Math.PI);
  prop('GothicCabinet_01', 1.2, 0, z1 - 0.55, Math.PI);
  prop('ClassicConsole_01', x0 + 0.45, 0, 0, Math.PI / 2);
  prop('brass_vase_01', x0 + 0.45, 0.95, -0.4, 0, { shadow: false }); candle(x0 + 0.45, 0.95, 0.3, 0.22, 1.2); candle(x0 + 0.5, 0.95, 0.45, 0.14, 0);
  prop('GothicCommode_01', x0 + 0.45, 0, -4, Math.PI / 2);
  for (let i = 0; i < 5; i++) candle(x0 + 0.4 + (i % 2) * 0.12, 1.21, -4.4 + i * 0.2, 0.1 + rand() * 0.15, i % 2 ? 0 : 1.0);

  // chandeliers and sconces
  const glowGlass = engine.material('standard', { color: [0.6, 0.55, 0.5], roughness: 0.15, emissive: [1, 0.62, 0.32], emissiveIntensity: 2, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }); glowGlass.userData.noGI = true;
  for (const z of [-3.6, 1.2, 5.4]) {
    cyl(iron, 0.012, 0.012, 0.9, 0, H - 0.45, z, 6);
    prop('Chandelier_03', 0, H - 0.85, z, 0, { s: 1.35, shadow: false, each: m => { if (/glass/.test(m.material.name)) m.material = glowGlass; } });
    light({ pos: [0, H - 2.0, z], temp: 2600, intensity: z > 5 ? 5 : 9, range: 8, radius: 0.3, shadow: z < 2 ? 'static' : false, volumetric: 0.35 }, 0.1);
  }
  const shade = engine.material('standard', { color: [0.7, 0.6, 0.45], roughness: 0.9, emissive: [1, 0.6, 0.3], emissiveIntensity: 1.2, side: THREE.DoubleSide }); shade.userData.noGI = true;
  const shades = [];
  for (const [side, zz] of [[1, -4.2], [1, -1.75], [1, 1.75], [1, 4.2], [-1, 4], [-1, -4]]) {
    const x = side * x1, y = side < 0 ? 2.5 : 2.3;
    within(M(x - side * 0.16, y, zz, -side * Math.PI / 2), () => {
      lathe(brass, [[0.001, -0.14], [0.03, -0.1], [0.045, 0], [0.03, 0.1], [0.001, 0.14]], 0, 0, 0.02, 10);
      K.add(new THREE.TorusGeometry(0.12, 0.012, 6, 12, Math.PI), brass, 0, -0.02, 0.14, Math.PI / 2, 0, Math.PI);
      lathe(brass, [[0.001, -0.04], [0.02, -0.03], [0.05, 0.01], [0.05, 0.02], [0.001, 0.02]], 0, -0.02, 0.26, 12);
      cyl(wax, 0.016, 0.016, 0.1, 0, 0.05, 0.26, 8);
    });
    shades.push(M(x - side * 0.42, y + 0.14, zz));
    light({ pos: [x - side * 0.5, y + 0.12, zz], temp: 2400, intensity: 2.2, range: 5, radius: 0.1, volumetric: 0.3 }, 0.4);
  }
  const shm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.075, 0.13, 0.17, 20, 1, true), shade, shades.length); shades.forEach((m, i) => shm.setMatrixAt(i, m)); K.root.add(shm);
  // picture lights over the bookcases
  const pic = (x, z, ry) => within(M(x, 0, z, ry), () => {
    K.add(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 10, 1, false, 0, Math.PI), brass, 0, 3.62, 0.78, 0, 0, Math.PI / 2); box(brass, 0.02, 0.02, 0.3, 0, 3.6, 0.64, 0, 0);
    const a = new THREE.Vector3(0, 3.56, 0.85).applyMatrix4(M(x, 0, z, ry)).toArray(), b = new THREE.Vector3(0, 1.6, 0.4).applyMatrix4(M(x, 0, z, ry)).toArray();
    light({ type: 'spot', pos: a, target: b, temp: 2800, intensity: 5, angle: 0.7, penumbra: 0.8, range: 5, volumetric: 0.2 }, 0.2);
  });
  for (const z of [-6.7, -5.3, -2.9, 2.9, 5.3, 6.7]) pic(x1, z, -Math.PI / 2);
  for (const x of [-3.45, -2.25, 2.25, 3.45]) pic(x, z0, 0);
  for (let i = 0; i < 6; i++) candle(-0.14 + (i % 2) * 0.28, 0.8, tz - 1.8 + i * 0.72 + 0.1, 0.08 + (i % 3) * 0.05, 0.6);
  const fm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 8, 6).scale(1, 2.2, 1), flame, flames.length);
  flames.forEach((f, i) => fm.setMatrixAt(i, M(...f))); K.root.add(fm);

  // a garden and a far wing outside the windows
  const outside = new THREE.Group(); outside.userData.kit = { noGI: true }; K.root.add(outside);
  const [lawn, far, roofM] = await Promise.all([K.surf('leafy_grass', { alb: [0.08, 0.11, 0.04], sat: 0.5, scale: 2 }), K.surf('white_stucco', { alb: [0.45, 0.4, 0.33] }), K.surf('roof_tiles_14', { alb: [0.2, 0.1, 0.07] })]);
  K.flush();
  span(lawn, -80, -2, -60, x0 - T, -1.2, 60, 0);
  within(M(-34, -1.2, 30, Math.PI / 2), () => {
    const holes = []; for (let f = 0; f < 3; f++) for (let i = 0; i < 16; i++) holes.push({ x: 2 + i * 3.7, y: 1.2 + f * 3.6, w: 1.5, h: 2.3, arch: f === 0 });
    wall(far, 60, 11.5, 0.5, holes); box(K.flat([0.03, 0.03, 0.035], 0.3), 60, 11.5, 1, 30, 5.75, -1, 0, 0); box(stone, 60.5, 0.5, 1.2, 30, 11.6, -0.2, 0, 0);
    K.add(new THREE.BoxGeometry(61, 0.3, 7), roofM, 30, 13.6, -3, 0, 0.6, 0);
  });
  for (let i = 0; i < 9; i++) { const tx = -14 - rand() * 12, tz2 = -24 + i * 6 + rand() * 3; cyl(wood, 0.25, 0.18, 5, tx, 1.3, tz2, 8); }
  K.flush(outside).forEach(m => { m.castShadow = false; });
  const leaf = K.canvasTex(256, 256, (g, w, h) => { for (let i = 0; i < 900; i++) { const a = rand() * 6.3, r = Math.sqrt(rand()) * 118, v = 60 + rand() * 70; g.fillStyle = `rgb(${v * 0.7},${v},${v * 0.4})`; g.beginPath(); g.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 7, 4, rand() * 3, 0, 7); g.fill(); } });
  const crown = new THREE.InstancedMesh(new THREE.PlaneGeometry(5, 5), engine.material('standard', { map: leaf, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9, color: [0.8, 0.9, 0.7] }), 54);
  for (let i = 0; i < 54; i++) crown.setMatrixAt(i, M(-14 - rand() * 12, 4 + rand() * 4, -26 + rand() * 52, rand() * 3, rand() - 0.5, 0, 0.8 + rand() * 0.6));
  outside.add(crown);

  await K.ready(); K.mergeProps();

  const bounds = [x0, 0, z0, x1, H, z1];
  const envs = {
    day: { indoor: true, bounds, sun: { dir: [-0.78, 0.5, 0.36], temp: 4600, intensity: 10 }, hdri: { src: K.LIB + 'hdri/kloofendal_38d_partly_cloudy_puresky.hdr', background: true, intensity: 1.6 },
      volumetric: { density: 0.025, anisotropy: 0.5, sun: 1, lights: 0.3, ambient: 0.1, noise: 0.5, distance: 22 }, gi: { intensity: 1.4 }, look: { preset: 'filmic' } },
    night: { indoor: true, bounds, sun: { dir: [-0.7, 0.6, 0.3], color: [0.5, 0.65, 1], intensity: 0.8 }, sky: { type: 'moonlit', intensity: 2 },
      volumetric: { density: 0.02, lights: 0.6, sun: 1.5, ambient: 0.2, distance: 22 }, gi: { intensity: 1 }, look: { preset: 'warm', exposure: { bias: -0.5 } } },
  };
  let cur = null;
  const mode = async m => {
    if (cur === m) return; cur = m; engine.clearScene();
    const on = m === 'night';
    glowGlass.emissiveIntensity = on ? 3 : 0.6; shade.emissiveIntensity = on ? 1.6 : 0.25;
    engine.setEnvironment(envs[m]);
    for (const { day, ...l } of lights) engine.addLight(on ? l : { ...l, intensity: l.intensity * day * 0.8 });
    engine.addProbe({ pos: [0, 1.8, -3.5], box: [x0, 0, z0, x1, H, 0.5], blend: 1.5 });
    engine.addProbe({ pos: [0, 1.8, 4], box: [x0, 0, -0.5, x1, H, z1], blend: 1.5 });
    if (!P.has('norefl')) engine.addReflector({ y: 0, strength: 1 });
    await engine.prepare();
  };
  const base = night ? 'night' : 'day';
  const go = K.shots({
    wide: { pos: [2.6, 1.75, 7.0], at: [-1.2, 1.7, -4], fov: 58, before: () => mode(base) },
    table: { pos: [1.5, 1.6, 0.3], at: [-0.6, 1.0, -3.6], fov: 45, before: () => mode(base), focus: { distance: 3.6, aperture: 2.8 } },
    fire: { pos: [-2.2, 1.5, 3.0], at: [3.5, 1.3, -0.3], fov: 52, before: () => mode(base) },
    bust: { pos: [0.5, 1.6, -5.0], at: [1.6, 1.45, -6.8], fov: 35, before: () => mode(base), focus: { distance: 2.1, aperture: 2 }, subject: [1.6, 1.5, -6.8] },
    night: { pos: [-2.4, 1.8, 6.8], at: [1.2, 1.5, -3], fov: 58, before: () => mode('night') },
    ...K.portraits({
      face: { at: [-2.3, 1.6], yaw: -0.5, cam: [0.5, 1.5, -0.05], before: () => mode(base) },
      figure: { at: [-0.6, 1.8], yaw: 0.3, cam: [0.2, 4.2, 0], fov: 45, drop: 0.6, aperture: 4, before: () => mode(base) },
      back: { at: [-2.8, 2.2], yaw: 1.4, cam: [0.35, 1.6, 0], before: () => mode(base) },
      facenight: { at: [1.2, 0.9], yaw: -0.6, cam: [-0.6, 1.6, -0.05], before: () => mode('night') },
    }),
  });
  await go(P.get('shot') || 'wide');
  return { shot: go, envs, lights, reload: () => { const m = cur; cur = null; return mode(m); } };
};
