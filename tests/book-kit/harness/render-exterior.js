// Exterior test scene: an old town square at golden hour, and again at dusk with its lamps lit.
import { sceneKit } from './render-kit.js';

export default async (engine, P, { THREE }) => {
  const K = await sceneKit(engine), { box, span, cyl, lathe, wall, surround, pane, within, M, prop, rand } = K;
  const S = (id, o) => K.surf(id, o);
  const G = { vary: 0.22, grime: 0.7 };
  const [cobble, stone, stone2, trim, brick, roof, slate, planks, beam, grass, ...plasters] = await Promise.all([
    S('cobblestone_05', { scale: 1.0, alb: [0.25, 0.215, 0.175], sat: 0.6, gloss: 0.72, vary: 0.35, contrast: 0.85 }), S('medieval_blocks_03', { alb: [0.24, 0.21, 0.17], sat: 0.8, ...G }), S('white_sandstone_blocks_02', { alb: [0.4, 0.35, 0.28], sat: 0.8, gloss: 0.75, ...G }), S('sandstone_blocks_08', { alb: [0.33, 0.29, 0.24], sat: 0.7, gloss: 0.75, vary: 0.25, grime: 0.4 }),
    S('red_brick_03', { alb: [0.2, 0.11, 0.08], gloss: 0.85, ...G }), S('clay_roof_tiles_02', { alb: [0.24, 0.11, 0.07], sat: 0.7, vary: 0.3 }), S('roof_slates_02', { alb: [0.13, 0.13, 0.14], sat: 0.3, vary: 0.25 }), S('wood_planks', { alb: [0.14, 0.09, 0.06], sat: 0.7 }),
    S('walnut_veneer', { alb: [0.07, 0.05, 0.04], sat: 0.6 }), S('leafy_grass', { alb: [0.09, 0.11, 0.05], sat: 0.5, scale: 2, vary: 0.5 }),
    S('beige_wall_001', { alb: [0.46, 0.34, 0.21], gloss: 0.85, contrast: 1.4, vary: 0.3, grime: 0.8 }), S('plastered_wall_02', { alb: [0.5, 0.36, 0.25], ...G }), S('yellow_plaster', { alb: [0.46, 0.32, 0.15], ...G }), S('white_stucco', { alb: [0.3, 0.33, 0.33], sat: 0.3, contrast: 2, ...G }), S('worn_mossy_plasterwall', { alb: [0.32, 0.3, 0.25], ...G }),
    S('red_plaster_weathered', { alb: [0.32, 0.17, 0.12], ...G }),
  ]);
  const iron = K.flat([0.05, 0.05, 0.05], 0.45, 0.8), dark = K.flat([0.02, 0.02, 0.02], 0.9); iron.userData.noGI = true;
  const glass = K.flat([0.03, 0.035, 0.04], 0.08);
  // A lit room seen through glass: warm falloff from a lamp, curtains at the sides.
  const room = K.canvasTex(256, 256, (g, w, h) => {
    for (let i = 0; i < 4; i++) {
      const ox = (i % 2) * 128, oy = (i >> 1) * 128; g.save(); g.beginPath(); g.rect(ox, oy, 128, 128); g.clip();
      g.fillStyle = '#1c1008'; g.fillRect(ox, oy, 128, 128);
      const cx = ox + 40 + rand() * 48, cy = oy + 30 + rand() * 40, gr = g.createRadialGradient(cx, cy, 2, cx, cy, 90); gr.addColorStop(0, '#ffe8c0'); gr.addColorStop(0.2, '#c08048'); gr.addColorStop(0.7, '#3a2010'); gr.addColorStop(1, '#140a06'); g.fillStyle = gr; g.fillRect(ox, oy, 128, 128);
      g.fillStyle = 'rgba(20,10,5,0.7)'; g.fillRect(ox + rand() * 90, oy + 80 + rand() * 20, 30 + rand() * 40, 60); g.fillRect(ox + rand() * 100, oy + 40, 18, 24);
      const cw = 14 + rand() * 26; g.fillStyle = 'rgba(120,60,30,0.75)'; g.fillRect(ox, oy, cw, 128); g.fillRect(ox + 128 - cw, oy, cw, 128); g.fillStyle = 'rgba(40,20,10,0.5)'; for (let x = 0; x < cw; x += 6) { g.fillRect(ox + x, oy, 2, 128); g.fillRect(ox + 122 - x, oy, 2, 128); }
      if (i === 3) { g.fillStyle = 'rgba(200,130,80,0.3)'; g.fillRect(ox, oy, 128, 128); }
      g.restore();
    }
  });
  const lit = [0, 1, 2].map(i => engine.material('standard', { color: [0.04, 0.035, 0.03], roughness: 0.12, emissive: [1, 0.75 + i * 0.08, 0.55 + i * 0.12], emissiveMap: room, emissiveIntensity: 0 }));
  lit.forEach(m => { m.userData.noGI = true; });
  const litPane = (o, z) => {
    const g = new THREE.ShapeGeometry(K.outline(new THREE.Shape(), o), 12), p = g.attributes.position, uv = g.attributes.uv, q = Math.floor(rand() * 4);
    for (let i = 0; i < p.count; i++) uv.setXY(i, ((q % 2) + 0.02 + 0.96 * ((p.getX(i) - o.x) / o.w + 0.5)) / 2, ((q >> 1) + 0.02 + 0.96 * ((p.getY(i) - o.y) / o.h)) / 2);
    K.add(g, lit[Math.floor(rand() * 3)], 0, 0, z, 0, 0, 0, { cast: false });
  };
  const shutters = await Promise.all([[0.08, 0.13, 0.1], [0.18, 0.08, 0.06], [0.09, 0.12, 0.16], [0.2, 0.17, 0.13]].map(alb => S('wood_shutter', { alb, sat: 0.3, gloss: 0.7 })));
  const cloth = [[0.36, 0.08, 0.06], [0.1, 0.18, 0.24], [0.5, 0.43, 0.32], [0.13, 0.22, 0.13]].map(c => K.flat(c, 0.9, 0, { side: THREE.DoubleSide, translucency: 0.5 }));
  const drape = (w, h, sag = 0.08, wave = 0.03) => { const g = new THREE.PlaneGeometry(w, h, 12, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w, v = p.getY(i) / h; p.setZ(i, -Math.cos(u * Math.PI) * Math.cos(v * Math.PI) * sag + Math.sin(u * 25) * wave); } g.computeVertexNormals(); return g; };
  const lamps = [];
  const glow = engine.material('emissive', { color: [1, 0.65, 0.3], intensity: 0.5 }); glow.userData.noGI = true;
  const bulbOn = m => { if (/bulb/.test(m.material.name)) m.material = glow; };

  // A house front in local space: x along the front, +z outward.
  function house(x, z, ry, w, d, floors, o = {}) {
    const fh = 3.3, h = floors * fh + 0.6, wallM = o.wall || plasters[Math.floor(rand() * plasters.length)], base = o.base || stone, roofM = o.roof || (rand() < 0.6 ? roof : slate);
    const sh = shutters[Math.floor(rand() * 4)], nb = Math.max(2, Math.round(w / 2.6)), bw = w / nb, doorAt = Math.floor(rand() * nb);
    const m = M(x, 0, z, ry), wp = (a, b, c) => new THREE.Vector3(a, b, c).applyMatrix4(m).toArray();
    within(m, () => {
      const holes = [];
      for (let f = 0; f < floors; f++) for (let i = 0; i < nb; i++) {
        const cx = (i + 0.5) * bw;
        if (f === 0 && i === doorAt) holes.push({ x: cx, y: 0.001, w: 1.3, h: 2.6, arch: true, door: true });
        else if (f === 0) holes.push({ x: cx, y: 0.8, w: 1.4, h: 2.0, arch: rand() < 0.5 || o.arcade, shop: true });
        else holes.push({ x: cx, y: f * fh + 1.0, w: 1.05, h: 1.65, arch: !!o.arch });
      }
      const low = holes.filter(q => q.y < 3), high = holes.filter(q => q.y >= 3).map(q => ({ ...q, y: q.y - 3.6 }));
      wall(base, w, 3.6, 0.35, low);
      within(M(0, 3.6, 0), () => wall(wallM, w, h - 3.6, 0.3, high));
      box(dark, w - 0.2, h - 0.2, d - 1.2, w / 2, h / 2, -0.6 - (d - 1.2) / 2 - 0.3, 0, 0);
      box(wallM, 0.3, h, d, 0.15, h / 2, -d / 2 - 0.01, 0, 0); box(wallM, 0.3, h, d, w - 0.15, h / 2, -d / 2 - 0.01, 0, 0); box(wallM, w, h, 0.3, w / 2, h / 2, -d, 0, 0);
      box(trim, w + 0.1, 0.22, 0.5, w / 2, 3.6, -0.12); box(trim, w + 0.3, 0.25, 0.7, w / 2, h - 0.1, -0.05); box(trim, w + 0.15, 0.15, 0.5, w / 2, h - 0.3, -0.1);
      box(stone, w + 0.06, 0.5, 0.1, w / 2, 0.25, 0.03);
      for (const q of holes) {
        surround(trim, q, 0.13, 0.05);
        if (q.door) { pane(planks, q, -0.25); box(beam, 0.06, q.h, 0.06, q.x, q.h / 2, -0.22); box(stone, 1.8, 0.14, 0.6, q.x, 0.07, 0.25);
          if (rand() < 0.5) { prop('street_lamp_02', q.x + 1.05, 2.5, 0.02, 0, { s: 0.8, shadow: false, each: bulbOn }); lamps.push({ pos: wp(q.x + 1.05, 3.0, 0.7), intensity: 8, range: 9 }); }
          continue; }
        const on = rand() < (q.shop ? 0.6 : 0.35); on ? litPane(q, -0.2) : pane(glass, q, -0.2);
        box(beam, 0.05, q.h - 0.05, 0.05, q.x, q.y + q.h / 2, -0.17); box(beam, q.w, 0.05, 0.05, q.x, q.y + q.h * 0.62, -0.17);
        box(trim, q.w + 0.4, 0.1, 0.3, q.x, q.y - 0.05, 0.02);
        if (q.shop) {
          if (on) lamps.push({ type: 'spot', pos: wp(q.x, 1.9, 0.1), target: wp(q.x, 0, 3), angle: 1.1, penumbra: 0.9, intensity: 6, range: 7 });
          if (rand() < 0.45) { const c = cloth[Math.floor(rand() * 4)]; K.add(drape(q.w + 0.7, 1.5, 0.06, 0.012), c, q.x, 3.05, 0.65, 0, -Math.PI / 2 + 0.4); K.add(drape(q.w + 0.7, 0.25, 0, 0.015), c, q.x, 2.64, 1.34); }
        } else {
          const r = rand();
          if (r < 0.6) for (const s of [-1, 1]) box(sh, 0.5, q.h, 0.04, q.x + s * (q.w / 2 + 0.4), q.y + q.h / 2, 0.04);
          if (r > 0.45 && r < 0.7) { // balcony
            box(trim, q.w + 0.9, 0.14, 0.8, q.x, q.y - 0.1, 0.4); box(iron, q.w + 0.9, 0.04, 0.04, q.x, q.y + 0.9, 0.78);
            for (let i = 0; i <= 10; i++) box(iron, 0.025, 0.95, 0.025, q.x - (q.w + 0.9) / 2 + (i * (q.w + 0.9)) / 10, q.y + 0.43, 0.78, 0, 0);
            for (const s of [-1, 1]) box(iron, 0.04, 0.04, 0.8, q.x + s * (q.w + 0.9) / 2, q.y + 0.9, 0.4);
          } else if (r > 0.85) prop('planter_box_01', q.x, q.y, 0.12, 0, { s: 1.1, shadow: false });
        }
      }
      // pitched roof with gables
      const rh = d * 0.32, sl = Math.hypot(d / 2 + 0.5, rh), ang = Math.atan2(rh, d / 2 + 0.5);
      for (const s of [1, -1]) {
        const g = K.keep(new THREE.BoxGeometry(w + 0.6, 0.16, sl + 0.1), w, sl);
        // BoxGeometry top uv differs per face; acceptable at this distance
        K.add(g, roofM, w / 2, h + rh / 2 + 0.05, -d / 2 + s * (d / 4 + 0.25), 0, s * ang, 0);
      }
      const tri = new THREE.Shape(); tri.moveTo(0, 0); tri.lineTo(d, 0); tri.lineTo(d / 2, rh); tri.closePath();
      const gg = new THREE.ExtrudeGeometry(tri, { depth: w - 0.02, bevelEnabled: false }); K.add(gg, wallM, 0.01, h, 0, Math.PI / 2);
      if (rand() < 0.7) { const cx = w * (0.2 + rand() * 0.6); box(brick, 0.8, rh + 1.6, 0.8, cx, h + rh / 2 + 0.4, -d * 0.6); box(trim, 1.0, 0.15, 1.0, cx, h + rh + 1.25, -d * 0.6); }
    });
  }
  // The gable extrusion runs along +x after rotation; its shape x maps to -z.

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 110, 1, 1).rotateX(-Math.PI / 2), cobble);
  { const u = ground.geometry.attributes.uv, s = cobble.userData.size; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * 90) / s, (u.getY(i) * 110) / s); }
  ground.position.z = -15; ground.receiveShadow = true; K.root.add(ground);

  // street along z, opening into a square between z=-6 and z=-26
  // left side: local +x runs toward -z, so start at the near end
  const rowL = (zA, zB, xoff) => { let zz = zA; while (zz > zB + 4) { const w = Math.min(zz - zB, 6.5 + rand() * 4); house(-xoff + (rand() - 0.5) * 0.8, zz, Math.PI / 2, w, 9, 2 + Math.floor(rand() * 2.4), { wall: rand() < 0.25 ? brick : undefined }); zz -= w; } };
  const rowR = (zA, zB, xoff) => { let zz = zA; while (zz > zB + 4) { const w = Math.min(zz - zB, 6.5 + rand() * 4); house(xoff + (rand() - 0.5) * 0.8, zz - w, -Math.PI / 2, w, 9, 2 + Math.floor(rand() * 2.4), { arch: rand() < 0.3 }); zz -= w; } };
  rowL(24, -4, 5.5); rowR(24, -4, 5.5);
  rowL(-4, -30, 15); rowR(-4, -30, 15);
  house(-5.5, -4.3, Math.PI, 9.5, 8, 3); house(15, -4.3, Math.PI, 9.5, 8, 2, { wall: stone2 });

  // pavements
  for (const s of [-1, 1]) { span(trim, s * 3.9, 0, -4, s * 6.2, 0.12, 24, 0.03); span(trim, s * 13, 0, -30, s * 16, 0.12, -4, 0.03); }

  // town hall closing the square, with an open arcade
  within(M(-15, 0, -30), () => {
    const n = 7, bw = 30 / n, holes = Array.from({ length: n }, (_, i) => ({ x: (i + 0.5) * bw, y: 0.001, w: 3.0, h: 4.4, arch: true }));
    wall(stone2, 30, 5.4, 0.7, holes); for (const q of holes) surround(trim, q, 0.25, 0.08);
    for (let i = 0; i <= n; i++) { box(trim, 1.0, 0.5, 1.0, i * bw, 0.25, -0.35); box(trim, 1.5, 0.2, 0.95, i * bw, 2.85, -0.35); }
    box(stone2, 30, 0.4, 5, 15, 5.2, -2.5, 0, 0); box(trim, 30.4, 0.4, 1.2, 15, 5.5, -0.3);
    box(stone, 30, 5.4, 0.5, 15, 2.7, -5, 0, 0); box(stone2, 0.6, 5.4, 5, 0.3, 2.7, -2.5, 0, 0); box(stone2, 0.6, 5.4, 5, 29.7, 2.7, -2.5, 0, 0);
    const up = []; for (let f = 0; f < 2; f++) for (let i = 0; i < n; i++) up.push({ x: (i + 0.5) * bw, y: 1.0 + f * 3.8, w: 1.5, h: 2.5, arch: true });
    within(M(0, 5.6, -0.2), () => { wall(plasters[0], 30, 8.4, 0.4, up); for (const q of up) { surround(trim, q, 0.18, 0.07); rand() < 0.5 ? litPane(q, -0.25) : pane(glass, q, -0.25); box(beam, 0.06, q.h, 0.06, q.x, q.y + q.h / 2, -0.22); box(beam, q.w, 0.06, 0.06, q.x, q.y + 1.5, -0.22); box(trim, q.w + 0.6, 0.14, 0.4, q.x, q.y - 0.07, 0.05); } });
    box(dark, 29.6, 8, 8, 15, 9.7, -5, 0, 0); box(plasters[0], 30, 8.4, 0.3, 15, 9.8, -9.2, 0, 0);
    for (const s of [0.15, 29.85]) box(plasters[0], 0.3, 8.4, 9, s, 9.8, -4.7, 0, 0);
    box(trim, 30.8, 0.5, 10, 15, 14.2, -4.6); box(trim, 30.4, 0.25, 0.6, 15, 13.8, -0.1); box(trim, 30.2, 0.2, 0.4, 15, 9.9, -0.15);
    for (let i = 0; i <= n; i++) { box(trim, 0.5, 8.2, 0.2, Math.min(29.75, Math.max(0.25, i * bw)), 9.8, -0.15); box(trim, 0.7, 0.3, 0.3, Math.min(29.65, Math.max(0.35, i * bw)), 13.5, -0.1); }
    for (let i = 0; i < 60; i++) box(trim, 0.22, 0.22, 0.3, 0.25 + i * 0.5, 13.6, 0.05, 0, 0);
    for (let i = 0; i < 60; i++) box(trim, 0.12, 0.8, 0.12, 0.25 + i * 0.5, 14.85, -0.1, 0, 0); box(trim, 30.4, 0.15, 0.3, 15, 15.3, -0.1);
    // clock tower
    box(stone2, 5, 12, 5, 15, 20, -4); box(trim, 5.6, 0.5, 5.6, 15, 26, -4); box(trim, 5.4, 0.4, 5.4, 15, 19, -4);
    K.add(new THREE.CylinderGeometry(1.5, 1.5, 0.2, 32), K.flat([0.8, 0.76, 0.66], 0.5), 15, 22.5, -1.45, 0, Math.PI / 2); K.add(new THREE.TorusGeometry(1.55, 0.12, 8, 32), K.flat([0.8, 0.6, 0.3], 0.3, 1), 15, 22.5, -1.35);
    K.add(K.bevelBox(0.1, 1.2, 0.05), iron, 15.3, 22.9, -1.3, 0, 0, -0.6); K.add(K.bevelBox(0.12, 0.9, 0.05), iron, 14.7, 22.4, -1.3, 0, 0, 1.9);
    K.add(K.keep(new THREE.ConeGeometry(3.9, 7, 4, 1).rotateY(Math.PI / 4), 16, 8), slate, 15, 29.7, -4);
    for (let i = 0; i < n; i++) { if (i % 2 === 0) lamps.push({ pos: [-15 + (i + 0.5) * bw, 3.6, -32.5], intensity: 14, range: 10 }); if (i === 1 || i === 5) prop('large_castle_door', (i + 0.5) * bw, 0, -4.7, 0, { s: 1.2 }); }
    for (const i of [2, 4]) { const g = new THREE.PlaneGeometry(1.3, 4.5, 8, 12), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 7 + p.getY(k)) * 0.05); g.computeVertexNormals(); K.add(g, cloth[i === 2 ? 0 : 1], (i + 1) * bw - (i === 4 ? bw : 0), 10.5, 0.3); box(iron, 1.7, 0.06, 0.06, (i + 1) * bw - (i === 4 ? bw : 0), 12.8, 0.3, 0, 0); }
  });

  // fountain
  const fz = -16;
  lathe(trim, [[3.6, 0], [3.6, 0.18], [3.2, 0.18], [3.2, 0.36], [0.01, 0.36]], 0, 0, fz, 8);
  lathe(stone2, [[2.7, 0.36], [2.8, 0.9], [2.95, 0.95], [2.95, 1.08], [2.55, 1.08], [2.5, 0.6], [0.01, 0.6]], 0, 0, fz, 32);
  lathe(trim, [[0.6, 0.6], [0.45, 1.2], [0.3, 1.8], [0.5, 2.1], [1.4, 2.4], [1.5, 2.6], [1.3, 2.6], [0.3, 2.5], [0.25, 3.2], [0.7, 3.4], [0.75, 3.55], [0.2, 3.5], [0.15, 4.1], [0.25, 4.3], [0.01, 4.6]], 0, 0, fz, 32);
  const water = engine.material('standard', { color: [0.02, 0.05, 0.05], roughness: 0.04 });
  const wm = new THREE.Mesh(new THREE.CircleGeometry(2.55, 32).rotateX(-Math.PI / 2), water); wm.position.set(0, 0.95, fz); wm.receiveShadow = true; K.root.add(wm);

  // statue on a plinth
  box(stone, 1.8, 1.2, 1.8, -8, 0.6, -10); box(trim, 2.1, 0.2, 2.1, -8, 1.3, -10); prop('gothic_statue', -8, 1.4, -10, 0.8, { s: 1.5, ground: true });

  // street lamps
  for (const [x, zz] of [[-4.2, 14], [4.2, 8], [-4.2, 2], [4.2, -3], [-7, -22], [7, -22], [9.5, -11], [-11, -16], [11, -16]]) {
    prop('street_lamp_01', x, 0.1, zz, 0, { each: bulbOn });
    lamps.push({ pos: [x, 3.45, zz], intensity: 22, range: 14, street: true });
  }
  // festoon lights across the street
  const bulbs = [];
  for (const zz of [18, 11, 4, -12, -20]) { const half = zz > -4 ? 5.5 : 14, n = Math.round(half * 2.2);
    for (let i = 1; i < n; i++) { const t = i / n, x = -half + 2 * half * t, y = 6.2 - Math.sin(t * Math.PI) * (half * 0.14); bulbs.push([x, y, zz + t * 2]); if (i % Math.ceil(n / 4) === 1) lamps.push({ pos: [x, y - 0.2, zz + t * 2], intensity: 6, range: 9, festoon: true }); } }
  const bmat = engine.material('emissive', { color: [1, 0.6, 0.28], intensity: 0.3 }); bmat.userData.noGI = true;
  const bmesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), bmat, bulbs.length); bmesh.userData.kit = { noGI: true }; bulbs.forEach((b, i) => bmesh.setMatrixAt(i, M(...b))); K.root.add(bmesh);

  // dressing
  const barrel = (x, y, zz) => prop('wooden_barrels_01', x, y, zz, rand() * 6, { part: rand() < 0.5 ? 'barrel01' : 'barrel02' });
  barrel(-4.7, 0.12, 9); barrel(-4.8, 0.12, 9.9); barrel(-4.75, 1.04, 9.45); barrel(4.7, 0.12, 15); prop('wine_barrel_01', 4.6, 0.12, 16);
  prop('wooden_crate_02', 4.6, 0.12, 12.5, 0.2); prop('wooden_crate_01', 4.6, 0.57, 12.5, 1.3); prop('wooden_crate_01', -4.6, 0.12, 17, 1.57); prop('wooden_bucket_01', -4.4, 0.12, 10.8);
  barrel(7.5, 0, -14); barrel(8.3, 0, -14.6); prop('wooden_crate_02', 8.2, 0, -13.3, 0.6);
  for (const [x, zz, r] of [[10.5, -8, 0.3], [11, -19.5, 1.2], [9.5, -25, 0.5], [-11.5, -24, 2]]) prop('outdoor_table_chair_set_01', x, 0, zz, r);
  for (const [x, zz, r] of [[-5, -16, Math.PI / 2], [5, -17.5, -Math.PI / 2], [0, -21.5, 0]]) prop('painted_wooden_bench', x, 0, zz, r, { s: 1.4 });
  for (const [x, zz] of [[-13.8, -8], [-13.8, -20], [13.8, -26], [-3, -28.8], [3.5, -28.8]]) { prop('planter_box_02', x, zz < -27 ? 0 : 0.12, zz, zz < -27 ? 0 : Math.PI / 2, { s: 1.5 }); prop('shrub_02', x, 0.5, zz, rand() * 6, { part: 'shrub_02_d', s: 0.6 }); }
  for (const [x, zz, s] of [[-11, -27, 1.8], [12, -27.5, 1.6], [-12.5, -6, 1.5], [12.5, -5.8, 1.4]]) prop('shrub_02', x, 0, zz, rand() * 6, { part: 'shrub_02_' + 'abc'[Math.floor(rand() * 3)], s });
  for (let i = 0; i < 10; i++) prop('fern_02', (i % 2 ? 1 : -1) * (5.2 + rand() * 0.2), 0.1, 20 - i * 2.3, rand() * 6, { part: 'fern_02_' + 'abcd'[i % 4], s: 1.2, shadow: false });
  prop('ceramic_pot', 4.8, 0.12, 5); prop('wooden_ladder', -5.2, 0.12, 6, Math.PI / 2, { s: 1.6 });
  // market stalls
  for (const [x, zz, r, c] of [[-9.5, -20, 1.3, 0], [-4.5, -25.5, 0.2, 2], [4.5, -26, -0.3, 3]]) within(M(x, 0, zz, r), () => {
    box(planks, 2.6, 0.08, 1.1, 0, 0.9, 0); box(planks, 2.5, 0.8, 0.05, 0, 0.48, 0.5);
    for (const a of [-1.25, 1.25]) for (const b of [-0.55, 0.55]) box(beam, 0.08, b > 0 ? 2.2 : 2.6, 0.08, a, b > 0 ? 1.1 : 1.3, b);
    K.add(drape(3, 1.8, 0.1, 0.02), cloth[c], 0, 2.42, 0.1, 0, -Math.PI / 2 + 0.33); K.add(drape(3, 0.3, 0, 0.02), cloth[c], 0, 1.98, 0.95);
    for (let i = 0; i < 3; i++) prop('wooden_crate_01', -0.85 + i * 0.85, 0.94, 0, 0, { s: 0.9 });
    prop('wooden_bucket_01', 0.3, 0, 0.9, 0);
  });

  // backdrop: fort on a rise and far hills
  const back = new THREE.Group(); engine.scene.add(back);
  prop('modular_fort_01', -60, 6, -95, 0.3, { parent: back, s: 1.6, shadow: false });
  prop('modular_fort_01', 55, 4, -120, 0, { parent: back, part: 'tower_round', s: 2.4, shadow: false });
  prop('modular_fort_01', 85, 4, -110, 1.2, { parent: back, part: 'wall_thick_straight_01', s: 2.4, shadow: false });
  const hill = new THREE.PlaneGeometry(1600, 1600, 96, 96).rotateX(-Math.PI / 2), hp = hill.attributes.position;
  const nz = (x, y) => Math.sin(x * 0.011 + Math.sin(y * 0.007) * 2) * 0.5 + Math.sin(y * 0.017 + x * 0.013) * 0.3 + Math.sin(x * 0.041 - y * 0.037) * 0.15 + Math.sin(x * 0.09 + y * 0.11) * 0.05;
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), zz = hp.getZ(i), r = Math.hypot(x, zz + 20), k = THREE.MathUtils.smoothstep(r, 70, 160), f = THREE.MathUtils.smoothstep(r, 250, 700); hp.setY(i, -0.3 + k * (10 + nz(x, zz) * 10) + f * (60 + nz(x * 0.6, zz * 0.6) * 90)); }
  hill.computeVertexNormals(); K.keep(hill, 1600 / 6, 1600 / 6); { const u = hill.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / grass.userData.size, u.getY(i) / grass.userData.size); }
  const hm = new THREE.Mesh(hill, grass); hm.receiveShadow = true; back.add(hm);
  back.userData.kit = { noGI: true };

  K.flush(); await K.ready(); K.mergeProps(16);

  const bounds = [-16, 0, -36, 16, 14, 24];
  const envs = {
    day: { bounds, hdri: { src: K.LIB + 'hdri/kloofendal_38d_partly_cloudy_puresky.hdr' }, sun: { dir: [-0.6, 0.5, 0.6], temp: 4200, intensity: 6.5, range: 90 }, fog: { density: 0.0012, falloff: 0.012, start: 20 }, volumetric: { density: 0.002, distance: 70, anisotropy: 0.6 }, gi: { probes: 2500, bounce: 1.3 }, look: { preset: 'filmic', exposure: { key: 0.135 } } },
    noon: { bounds, hdri: { src: K.LIB + 'hdri/kloofendal_38d_partly_cloudy_puresky.hdr' }, sun: { dir: [-0.5, 0.75, 0.4], temp: 5000, intensity: 6, range: 90 }, fog: { density: 0.0008, falloff: 0.01 }, gi: { probes: 2500, bounce: 1.2 }, look: 'neutral' },
    dusk: { bounds, hdri: { src: K.LIB + 'hdri/qwantani_dusk_2_puresky.hdr', intensity: 0.15 }, sun: false, fog: { density: 0.003, falloff: 0.02 }, volumetric: { density: 0.012, distance: 50, lights: 1.0 }, gi: { probes: 2500 }, look: { preset: 'night', exposure: { bias: -0.3 } } },
  };
  let cur;
  const mode = async m => {
    if (cur === m) return; cur = m; engine.clearScene();
    const on = m === 'dusk';
    lit.forEach((l, i) => { l.emissiveIntensity = on ? 0.7 + i * 0.25 : 0; }); bmesh.visible = on; glow.userData.kit.set('intensity', on ? 14 : 0.4); bmat.userData.kit.set('intensity', on ? 10 : 0.3);
    engine.setEnvironment(envs[m]);
    if (on) { let sh = 0; for (const { street, festoon, ...l } of lamps) engine.addLight({ ...l, intensity: l.intensity * (street ? 0.8 : 0.5), range: l.range * 0.8, temp: festoon ? 2300 : 2500, radius: 0.12, shadow: !!street && sh++ < 6 && l.pos[2] < 10 ? 'static' : false }); }
    engine.addProbe({ pos: [0, 2.5, -12], box: [-15, 0, -30, 15, 16, -4], blend: 3 });
    engine.addProbe({ pos: [0, 2.5, 10], box: [-5.5, 0, -4, 5.5, 14, 26], blend: 2 });
    await engine.prepare();
  };
  const base = P.get('time') || 'day';
  const go = K.shots({
    street: { pos: [2.2, 1.7, 21], at: [-0.5, 4.5, -20], fov: 55, before: () => mode(base) },
    square: { pos: [6.5, 2.0, -6.2], at: [-4, 4.2, -24], fov: 58, before: () => mode(base) },
    high: { pos: [-11, 9, -6], at: [4, 3, -24], fov: 60, before: () => mode(base) },
    noon: { pos: [-5, 1.8, -7], at: [6, 4, -22], fov: 58, before: () => mode('noon') },
    dusk: { pos: [-1.8, 1.7, 17], at: [0.5, 3.5, -20], fov: 55, before: () => mode('dusk') },
    ...K.portraits({
      face: { at: [6.5, -19.5], yaw: -1.2, cam: [0.4, 1.5, -0.05], before: () => mode(base) },
      shade: { at: [-2.5, 12], yaw: 0.2, cam: [0.4, 1.6, -0.05], before: () => mode(base) },
      figure: { at: [3.2, -11.5], yaw: -0.3, cam: [0.4, 3.6, 0], fov: 45, drop: 0.6, aperture: 4, before: () => mode(base) },
      facedusk: { at: [-2.6, 3.2], yaw: 0.2, cam: [0.5, 1.6, -0.05], before: () => mode('dusk') },
    }),
  });
  engine.camera.far = 3000;
  await go(P.get('shot') || 'street');
  return { shot: go, envs, reload: () => { const m = cur; cur = null; return mode(m); } };
};
