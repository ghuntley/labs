// Test scenes for the renderer.
import { rng } from '/games/dark-city/js/core/util.js';
import { MATERIALS, DECALS } from '/games/dark-city/js/core/vocab.js';

// A stand-in figure in coat and hat, adopted like a character.
function figure(R, x, z, { coat = 0x2a2622, skin = 0xb08a70, hat = true, yaw = 0, y = 0 } = {}) {
  const T = R.THREE, g = new T.Group();
  const cm = new T.MeshStandardMaterial({ color: coat, roughness: 0.85 }); cm.userData.finish = { kind: 'cloth' };
  const sm = new T.MeshStandardMaterial({ color: skin, roughness: 0.5 }); sm.userData.finish = { kind: 'skin' };
  const hm = new T.MeshStandardMaterial({ color: 0x151515, roughness: 0.7 });
  const add = (geo, m, px, py, pz) => { const me = new T.Mesh(geo, m); me.position.set(px, py, pz); g.add(me); return me; };
  add(new T.CylinderGeometry(0.2, 0.27, 1.0, 16), cm, 0, 1.0, 0).scale.z = 0.7;
  add(new T.SphereGeometry(0.21, 16, 10), cm, 0, 1.45, 0).scale.set(1.1, 0.5, 0.7);
  for (const s of [-1, 1]) { add(new T.CapsuleGeometry(0.07, 0.5, 4, 8), cm, s * 0.1, 0.32, 0); add(new T.CapsuleGeometry(0.055, 0.5, 4, 8), cm, s * 0.26, 1.15, 0); }
  add(new T.SphereGeometry(0.105, 16, 12), sm, 0, 1.68, 0).scale.set(0.9, 1.15, 1);
  add(new T.CylinderGeometry(0.05, 0.05, 0.1, 8), sm, 0, 1.56, 0);
  if (hat) { add(new T.CylinderGeometry(0.19, 0.19, 0.015, 20), hm, 0, 1.76, 0); add(new T.CylinderGeometry(0.1, 0.115, 0.12, 16), hm, 0, 1.82, 0); }
  g.position.set(x, y, z); g.rotation.y = yaw; R.world.add(g);
  return R.adopt(g, { actor: true });
}

function sign(R, text, color, w, h) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.font = `bold ${Math.round(c.height * 0.7)}px Georgia, serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(text, c.width / 2, c.height / 2 + 4);
  const t = new R.THREE.CanvasTexture(c); t.colorSpace = R.THREE.SRGBColorSpace;
  return R.mesh(new R.THREE.PlaneGeometry(w, h), R.glow(0xffffff, 3, { map: t }));
}

// A painted card: what lies outside a window, or inside a shop.
function backdrop(R, shop) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = rng(shop ? 5 : 9);
  const g = x.createRadialGradient(110, 90, 5, 128, 128, 190);
  if (shop) { g.addColorStop(0, '#f4f0c8'); g.addColorStop(0.6, '#8c9468'); g.addColorStop(1, '#2a3020'); } else { g.addColorStop(0, '#d8ecf4'); g.addColorStop(0.25, '#5c7c8c'); g.addColorStop(1, '#10181c'); }
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  if (shop) {
    for (let s = 0; s < 4; s++) {
      const y = 90 + s * 45; x.fillStyle = 'rgba(30,28,18,.75)'; x.fillRect(0, y, 256, 5);
      for (let i = 4; i < 250;) { const w = 6 + r() * 14, h = 10 + r() * 26; x.fillStyle = `rgba(${40 + r() * 90 | 0},${30 + r() * 50 | 0},${20 + r() * 30 | 0},.8)`; x.fillRect(i, y - h, w, h); i += w + 2 + r() * 6; }
    }
    x.fillStyle = '#fffbe0'; x.fillRect(60, 18, 130, 6);
  } else {
    x.fillStyle = 'rgba(8,12,14,.8)'; x.fillRect(0, 150, 256, 110); x.fillRect(170, 40, 90, 220);
    for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(255,${190 + r() * 40 | 0},120,${0.3 + r() * 0.5})`; x.fillRect(r() * 250, 60 + r() * 180, 8, 12); }
  }
  const t = new R.THREE.CanvasTexture(c); t.colorSpace = R.THREE.SRGBColorSpace; return t;
}

// ------------------------------------------------------------------ street corner
export async function street(R, P) {
  const T = R.THREE, r = rng(7);
  R.beginSet({ id: 'street', look: 'night', interior: false, bounds: [-40, 0, -80, 40, 40, 30] });
  const B = R.geo.builder();
  const M = (id, o) => R.material(id, o);
  const road = M('asphalt'), walk = M('paving'), kerb = M('stone'), iron = M('iron');
  R.world.add(R.mesh(R.geo.plane(200, 240, { ground: true }).translate(0, 0, -60), road, { shadow: false }));
  // a band of cobbles across the junction
  B.box(M('cobble'), 12, 0.02, 10, 0, 0.0, -14, { bevel: 0 });

  const winLit = [R.glow(0xe8c880, 1.3), R.glow(0xe0d8a0, 0.9), R.glow(0xb8d0a0, 0.7), R.glow(0xd8a860, 0.5)];
  const winDark = M('window');
  const lit = winLit.map(() => []);
  const block = (x0, z0, x1, z1, h, wall, trim, faces) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    B.box(wall, w, h, d, cx, h / 2, cz);
    B.box(trim, w + 0.6, 0.5, d + 0.6, cx, h, cz); B.box(trim, w + 0.3, 0.3, d + 0.3, cx, h - 0.5, cz);
    B.box(trim, w + 0.25, 0.35, d + 0.25, cx, 4.2, cz);
    for (let y = 7.6; y < h - 1; y += 3.4) B.box(trim, w + 0.12, 0.14, d + 0.12, cx, y, cz);
    for (const f of faces) {
      // f: [nx, nz]
      const [nx, nz] = f, len = nx ? d : w, yaw = Math.atan2(nx, nz);
      const at = (u, y, o) => [cx + nx * (w / 2 + o) + (nz ? u * nz : 0), y, cz + nz * (d / 2 + o) + (nx ? -u * nx : 0)];
      const far = cz < -45;
      const put = (m, bw, bh, bd, u, y, o) => B.box(m, bw, bh, bd, ...at(u, y, o), far ? { yaw, bevel: 0 } : { yaw });
      const n = Math.floor(len / 2.6);
      for (let i = 0; i <= n; i++) put(trim, 0.4, 4.2, 0.3, -len / 2 + 0.2 + i * (len - 0.4) / n, 2.1, 0.1);
      for (let fl = 0; 5.9 + fl * 3.4 < h - 1; fl++) for (let i = 0; i < n; i++) {
        const u = -len / 2 + (i + 0.5) * len / n, y = 5.9 + fl * 3.4;
        put(trim, 1.5, 0.12, 0.3, u, y - 1.0, 0.12); put(trim, 1.5, 0.22, 0.2, u, y + 1.05, 0.08);
        if (r() < 0.14) lit[r.int(0, 3)].push([R.geo.box(1.1, 1.8, 0.04, { bevel: 0 }), { pos: at(u, y, 0.01), yaw }]);
        else B.box(winDark, 1.1, 1.8, 0.04, ...at(u, y, 0.01), { yaw, bevel: 0 });
        if (!far) { B.box(iron, 0.05, 1.8, 0.08, ...at(u, y, 0.03), { yaw, bevel: 0 }); B.box(iron, 1.1, 0.05, 0.08, ...at(u, y + 0.2, 0.03), { yaw, bevel: 0 }); }
      }
    }
  };
  // pavements
  const pave = (x0, z0, x1, z1) => { B.box(walk, x1 - x0, 0.15, z1 - z0, (x0 + x1) / 2, 0.075, (z0 + z1) / 2); };
  pave(-40, -9, -6, 30); pave(6, -9, 40, 30); pave(-40, -120, -6, -19); pave(6, -120, 40, -19);
  for (const s of [-1, 1]) { B.box(kerb, 0.25, 0.17, 39, s * 6.1, 0.085, 10.5); B.box(kerb, 0.25, 0.17, 100, s * 6.1, 0.085, -69); B.box(kerb, 34, 0.17, 0.25, s * 23, 0.085, -8.9); B.box(kerb, 34, 0.17, 0.25, s * 23, 0.085, -19.1); }

  const lime = M('limestone'), stone = M('stone');
  block(-24, -6, -9.5, 20, 18, M('brick'), stone, [[1, 0], [0, -1]]);
  block(9.5, -6, 26, 20, 22, M('brickDark'), lime, [[-1, 0], [0, -1]]);
  block(-26, -40, -9.5, -22.5, 26, M('brickPainted', { color: 0x6a6450 }), stone, [[1, 0], [0, 1]]);
  block(9.5, -44, 28, -22.5, 30, lime, stone, [[-1, 0], [0, 1]]);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const z = -44 - i * 16, wall = M(['brick', 'brickDark', 'concrete', 'stone', 'brick'][(i + (s > 0 ? 2 : 0)) % 5]);
    block(s > 0 ? 9.5 : -24, z - 15.5, s > 0 ? 24 : -9.5, z, 16 + r() * 30, wall, stone, [[-s, 0]]);
  }
  block(-30, -150, 30, -135, 60, M('brickDark'), stone, [[0, 1]]);

  // shopfront on the left corner
  const shopGlow = R.glow(0xd8e0b0, 0.9, { map: backdrop(R, true) }), frameM = M('woodPainted', { color: 0x24382c });
  for (let i = 0; i < 3; i++) {
    const z = -3.5 + i * 4.2;
    B.box(frameM, 0.3, 0.6, 3.6, -9.4, 0.45, z); B.box(frameM, 0.3, 0.5, 3.6, -9.4, 3.5, z);
    const pane = R.mesh(new T.PlaneGeometry(3.2, 2.4), shopGlow); pane.position.set(-9.47, 2, z); pane.rotation.y = Math.PI / 2; R.world.add(pane);
    for (let k = -1; k <= 1; k++) B.box(frameM, 0.1, 2.5, 0.06, -9.4, 2, z + k * 1.07);
    B.box(frameM, 0.1, 0.06, 3.3, -9.4, 2.6, z);
    R.light({ type: 'spot', pos: [-8.6, 2.6, z], target: [-5, 0, z], color: 0xd8e8b0, intensity: 14, range: 9, angle: 1.1, penumbra: 0.8, haze: 0.3 });
  }
  const s1 = sign(R, 'DRUGS', '#ff5030', 3.2, 0.8); s1.position.set(-9.2, 4.9, -2); s1.rotation.y = Math.PI / 2; R.world.add(s1);
  B.box(iron, 0.2, 1.0, 3.4, -9.35, 4.9, -2);
  R.light({ pos: [-8.2, 4.8, -2], color: 0xff4020, intensity: 10, range: 10, flicker: 'neon' });
  // vertical hotel sign across the junction
  B.box(iron, 1.3, 5, 0.4, 8.6, 9, -23);
  for (let i = 0; i < 5; i++) { const s = sign(R, 'HOTEL'[i], '#ffc060', 1.1, 0.95); s.position.set(8.6, 10.9 - i * 0.95, -22.78); R.world.add(s); }
  R.light({ pos: [8, 8, -21], color: 0xffa040, intensity: 40, range: 18 });
  const s2 = sign(R, 'BAR', '#60c0ff', 2, 0.8); s2.position.set(-14, 4.9, -22.3); R.world.add(s2);
  R.light({ pos: [-14, 4, -21], color: 0x5090ff, intensity: 16, range: 12, flicker: 0.7 });
  const door = R.mesh(new T.PlaneGeometry(2.4, 3), R.glow(0xffb060, 1.4)); door.position.set(14, 1.65, -22.47); R.world.add(door);
  B.box(M('painted', { color: 0x501818 }), 4, 0.3, 2.2, 14, 3.6, -21.4);
  R.light({ pos: [14, 3, -21], color: 0xffa050, intensity: 20, range: 12 });

  // columns at the hotel entrance, to show relief on curves
  for (const x of [11.6, 16.4]) B.add(stone, R.geo.cylinder(0.35, 0.4, 4.2, { bevel: 0 }), { pos: [x, 2.25, -21.6] });
  B.add(M('brick'), R.geo.cylinder(0.6, 0.6, 2.2, { bevel: 0 }), { pos: [7.6, 1.25, 4] });
  B.box(M('brick'), 1.2, 1.1, 3, 8.6, 0.7, 8);

  // street lamps
  const bulb = R.glow(0xffc880, 12), bulbs = [];
  const lamp = (x, z, s, shadow) => {
    B.add(iron, R.geo.lathe([[0.16, 0], [0.16, 0.3], [0.1, 0.5], [0.07, 1.2], [0.05, 4.6], [0.08, 4.7], [0, 4.75]]), { pos: [x, 0.15, z] });
    B.add(iron, R.geo.tube([[x, 4.6, z], [x - s * 0.3, 5.1, z], [x - s * 1.0, 5.1, z], [x - s * 1.2, 4.9, z]], 0.035));
    B.add(iron, R.geo.cylinder(0.08, 0.3, 0.18), { pos: [x - s * 1.2, 4.9, z] });
    bulbs.push([R.geo.sphere(0.13), { pos: [x - s * 1.2, 4.75, z] }]);
    R.light({ type: 'spot', pos: [x - s * 1.2, 4.7, z], target: [x - s * 1.4, 0, z], color: 0xffb468, intensity: 60, range: 16, angle: 1.0, penumbra: 0.7, shadow, near: 0.3 });
    R.light({ pos: [x - s * 1.2, 4.6, z], color: 0xffb468, intensity: 5, range: 9, haze: 1.5 });
  };
  lamp(-6.6, 6, -1, true); lamp(6.6, -6.5, 1, true); lamp(-6.6, -21, -1); lamp(6.6, -30, 1);
  for (let i = 0; i < 6; i++) { lamp(-6.6, -40 - i * 14, -1); lamp(6.6, -47 - i * 14, 1); }
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) lamp(s * (18 + i * 12), -19.6, s);

  // a parked car
  const car = (x, z, c, yaw) => {
    const g = R.geo.builder(), paint = M('carpaint', { color: c });
    g.box(paint, 1.8, 0.7, 4.4, 0, 0.75, 0, { bevel: 0.2, seg: 3 }); g.box(paint, 1.5, 0.6, 2.2, 0, 1.35, -0.3, { bevel: 0.22, seg: 3 });
    g.box(winDark, 1.52, 0.34, 1.7, 0, 1.36, -0.3, { bevel: 0.05 }); g.box(winDark, 1.2, 0.34, 2.22, 0, 1.36, -0.3, { bevel: 0.05 });
    g.box(M('chrome'), 1.9, 0.14, 0.15, 0, 0.5, 2.25); g.box(M('chrome'), 1.9, 0.14, 0.15, 0, 0.5, -2.25); g.box(M('chrome'), 0.7, 0.45, 0.05, 0, 0.85, 2.2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(M('rubber'), R.geo.cylinder(0.36, 0.24, { bevel: 0.06 }), { pos: [sx * 0.85, 0.36, sz * 1.4], rot: [0, 0, Math.PI / 2] });
    const grp = g.build(R.world); grp.position.set(x, 0, z); grp.rotation.y = yaw;
    for (const sx of [-1, 1]) { const l = R.mesh(new T.SphereGeometry(0.11, 12, 8), R.glow(0xfff0d0, 8)); l.position.set(sx * 0.6, 0.95, 2.2); grp.add(l); }
    R.contact(grp, { size: [2.6, 5.2], k: 0.7 });
    return grp;
  };
  const c1 = car(3.8, -2, 0x101418, 0.05); car(-4.2, -34, 0x8a6a18, 0.1); car(4.2, -52, 0x301010, 3.1);
  R.light({ type: 'spot', parent: c1, pos: [0, 0.95, 2.4], target: [0, 0, 12], color: 0xfff0d0, intensity: 40, range: 22, angle: 0.4, penumbra: 0.6, haze: 0.4 });

  // clutter
  B.add(M('painted', { color: 0x7a1c14 }), R.geo.lathe([[0.14, 0], [0.14, 0.08], [0.11, 0.1], [0.11, 0.55], [0.14, 0.58], [0.1, 0.7], [0.03, 0.78], [0, 0.8]]), { pos: [-6.7, 0.15, -7.5] });
  B.add(M('corrugated'), R.geo.cylinder(0.3, 0.26, 0.9), { pos: [8.9, 0.6, -3] });
  B.add(M('rust'), R.geo.cylinder(0.3, 0.3, 0.9), { pos: [9, 0.6, -2.2] });
  B.box(M('wood'), 0.8, 0.7, 0.6, 8.9, 0.5, 0.5, { yaw: 0.3 }); B.box(M('wood'), 0.6, 0.5, 0.5, 8.9, 1.1, 0.5, { yaw: -0.2 });
  B.box(M('painted', { color: 0x1e3050 }), 0.5, 1.2, 0.5, 6.8, 0.75, -8, { bevel: 0.08 });

  B.build(R.world);
  lit.forEach((l, i) => l.length && R.world.add(R.mesh(R.geo.merge(l), winLit[i])));
  R.world.add(R.mesh(R.geo.merge(bulbs), bulb));

  R.decals([
    { kind: 'manhole', pos: [-1.5, 0, 3], normal: [0, 1, 0] }, { kind: 'puddle', pos: [1, 0, 6], normal: [0, 1, 0], size: 3.5 }, { kind: 'puddle', pos: [-3, 0, -4], normal: [0, 1, 0], size: 4 },
    { kind: 'oil', pos: [2.5, 0, 2], normal: [0, 1, 0] }, { kind: 'crack', pos: [-2, 0, 8], normal: [0, 1, 0], size: 3 },
    { kind: 'newspaper', pos: [-7.5, 0.15, 2], normal: [0, 1, 0] }, { kind: 'leaves', pos: [-5.4, 0, 5], normal: [0, 1, 0], opacity: 0.7 }, { kind: 'papers', pos: [7.5, 0.15, 1], normal: [0, 1, 0] },
    { kind: 'poster', pos: [9.5, 1.9, 2.5], normal: [-1, 0, 0], variant: 0, size: 1.4 }, { kind: 'poster', pos: [9.5, 1.8, 6.5], normal: [-1, 0, 0], variant: 1, size: 1.4 },
    { kind: 'poster', pos: [9.5, 2.0, -0.8], normal: [-1, 0, 0], variant: 3, size: 1.3 }, { kind: 'leak', pos: [9.5, 2.8, 4.5], normal: [-1, 0, 0], size: 2.5 },
    { kind: 'spiral', pos: [9.5, 2.2, 11], normal: [-1, 0, 0], variant: 0, size: 1.5 }, { kind: 'grime', pos: [-12, 1.2, -6], normal: [0, 0, -1], size: 3 },
  ]);
  figure(R, -1.2, 1.5, { yaw: 2.6, coat: 0x3a3028 });
  figure(R, 7.6, -5, { y: 0.15, yaw: -1.2, coat: 0x0c0c0c, skin: 0xd8d8d0 });
  figure(R, -7.8, 0, { y: 0.15, yaw: 1.4, coat: 0x6a1418, hat: false });
  await R.endSet();
  return { focus: 11, cams: [[[1.5, 1.8, 12], [-0.5, 2.6, -10], 55, 11], [[5.2, 1.5, 7.5], [8.5, 1.2, 4], 55, 4], [[-3, 6, 14], [2, 2, -20], 60, 30], [[-6.5, 1.7, 9], [-9.5, 1.8, 2], 55, 6]] };
}

// ------------------------------------------------------------------ hotel room
export async function room(R, P) {
  const T = R.THREE, M = (id, o) => R.material(id, o);
  const W = 5, H = 3.1, D = 6;
  R.beginSet({ id: 'room', look: 'interior', interior: true, bounds: [-W / 2, 0, -D / 2, W / 2, H, D / 2] });
  const B = R.geo.builder();
  const paper = M('wallpaper'), ceil = M('plaster'), floor = M('floorboards'), wood = M('woodDark'), trim = M('woodPainted', { color: 0x5a5040 });
  const wall = (w, h, x, y, z, ry, m = paper) => B.add(m, R.geo.plane(w, h, { offset: [x + z, y - h / 2] }), { pos: [x, y, z], rot: [0, ry, 0] });
  B.add(floor, R.geo.plane(W, D, { ground: true }));
  B.add(ceil, R.geo.plane(W, D), { pos: [0, H, 0], rot: [Math.PI / 2, 0, 0] });
  wall(W, H, 0, H / 2, D / 2, Math.PI); wall(D, H, W / 2, H / 2, 0, -Math.PI / 2); wall(D, H, -W / 2, H / 2, 0, Math.PI / 2);
  // back wall with a window opening
  const wx = 0.6, ww = 1.4, wy0 = 0.9, wy1 = 2.5, zb = -D / 2;
  const l = wx - ww / 2 + W / 2, rr = W / 2 - (wx + ww / 2);
  wall(l, H, -W / 2 + l / 2, H / 2, zb, 0); wall(rr, H, W / 2 - rr / 2, H / 2, zb, 0);
  wall(ww, wy0, wx, wy0 / 2, zb, 0); wall(ww, H - wy1, wx, (H + wy1) / 2, zb, 0);
  // wainscot and mouldings
  const pan = M('paneling');
  B.box(pan, W, 0.85, 0.03, 0, 0.425, zb + 0.015); B.box(pan, W, 0.85, 0.03, 0, 0.425, D / 2 - 0.015);
  B.box(pan, 0.03, 0.85, D, -W / 2 + 0.015, 0.425, 0); B.box(pan, 0.03, 0.85, D, W / 2 - 0.015, 0.425, 0);
  for (const [w, d, x, z] of [[W, 0.06, 0, zb + 0.03], [W, 0.06, 0, D / 2 - 0.03], [0.06, D, -W / 2 + 0.03, 0], [0.06, D, W / 2 - 0.03, 0]]) { B.box(wood, w, 0.05, d, x, 0.87, z); B.box(trim, w + (w < 1 ? 0.06 : 0), 0.1, d + (d < 1 ? 0.06 : 0), x, H - 0.05, z); }
  // window frame and blinds
  B.box(trim, ww + 0.2, 0.06, 0.2, wx, wy0, zb + 0.05); B.box(trim, ww + 0.16, 0.1, 0.08, wx, wy1 + 0.05, zb + 0.03);
  for (const s of [-1, 1]) B.box(trim, 0.08, wy1 - wy0, 0.08, wx + s * (ww / 2 + 0.04), (wy0 + wy1) / 2, zb + 0.03);
  const slat = M('painted', { color: 0x8a8470, seam: false });
  for (let y = wy0 + 0.06; y < wy1; y += 0.07) B.box(slat, ww - 0.04, 0.004, 0.05, wx, y, zb - 0.02, { rot: [0.6, 0, 0], bevel: 0 });
  const out = R.mesh(new T.PlaneGeometry(6, 6), R.glow(0xffffff, 0.9, { map: backdrop(R) })); out.position.set(wx - 0.6, 2.2, zb - 1.5); R.world.add(out);
  for (const s of [-1, 1]) B.box(M('curtain', { color: 0x4a3a22 }), 0.45, 2.3, 0.08, wx + s * (ww / 2 + 0.3), 1.6, zb + 0.1);
  B.add(M('brass'), R.geo.cylinder(0.015, 2.6), { pos: [wx, 2.78, zb + 0.12], rot: [0, 0, Math.PI / 2] });

  // bed against the left wall
  const bx = -W / 2 + 1.1, bz = -0.6;
  B.box(wood, 2.1, 0.25, 1.5, bx, 0.35, bz); B.box(M('fabric', { color: 0xa8a090 }), 2.0, 0.22, 1.4, bx, 0.58, bz, { bevel: 0.07, seg: 3 });
  B.box(M('velvet', { color: 0x4a1a18 }), 1.4, 0.26, 1.46, bx + 0.33, 0.6, bz, { bevel: 0.08, seg: 3 });
  B.box(M('fabric', { color: 0xc0b8a8 }), 0.4, 0.14, 0.9, bx - 0.72, 0.75, bz, { bevel: 0.06, seg: 3 });
  B.box(wood, 0.06, 1.2, 1.56, -W / 2 + 0.06, 0.6, bz); B.box(wood, 0.06, 0.8, 1.56, bx + 1.06, 0.4, bz);
  B.box(wood, 0.45, 0.6, 0.45, -W / 2 + 0.3, 0.3, bz - 1.15); B.box(M('brass'), 0.02, 0.03, 0.1, -W / 2 + 0.53, 0.45, bz - 1.15);
  B.box(M('leather'), 0.65, 0.2, 0.45, bx + 0.4, 0.83, bz + 0.2, { yaw: 0.3, bevel: 0.03 });
  B.box(M('carpet'), 2.2, 0.015, 1.6, 0.7, 0.008, 0.6, { bevel: 0 });
  // dresser, mirror, wardrobe on the right
  B.box(wood, 0.5, 0.9, 1.2, W / 2 - 0.28, 0.45, -1.2);
  for (let i = 0; i < 3; i++) { B.box(M('wood'), 0.02, 0.22, 1.05, W / 2 - 0.535, 0.2 + i * 0.27, -1.2); B.box(M('brass'), 0.03, 0.025, 0.14, W / 2 - 0.555, 0.2 + i * 0.27, -1.2); }
  B.box(wood, 0.04, 0.9, 0.7, W / 2 - 0.03, 1.6, -1.2);
  const mir = R.mesh(R.geo.plane(0.6, 0.8), 'mirror'); mir.position.set(W / 2 - 0.055, 1.6, -1.2); mir.rotation.y = -Math.PI / 2; R.world.add(mir); R.reflector(mir);
  B.box(wood, 0.6, 2.1, 1.2, W / 2 - 0.33, 1.05, 1.4); B.box(wood, 0.66, 0.08, 1.28, W / 2 - 0.33, 2.14, 1.4);
  for (const s of [-1, 1]) { B.box(pan, 0.03, 1.8, 0.54, W / 2 - 0.64, 1.05, 1.4 + s * 0.29); B.box(M('brass'), 0.03, 0.1, 0.02, W / 2 - 0.67, 1.05, 1.4 + s * 0.05); }
  // table and chair by the window
  B.add(wood, R.geo.lathe([[0.25, 0], [0.25, 0.03], [0.05, 0.1], [0.04, 0.7], [0.4, 0.72], [0.4, 0.76], [0, 0.76]]), { pos: [wx, 0, -2.2] });
  B.add(M('porcelain'), R.geo.lathe([[0, 0], [0.03, 0], [0.045, 0.08], [0.04, 0.08], [0.028, 0.01], [0, 0.01]]), { pos: [wx + 0.1, 0.76, -2.15] });
  const ch = (x, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw), at = (u, y, v) => [x + u * c + v * s, y, z - u * s + v * c];
    B.box(wood, 0.44, 0.04, 0.44, ...at(0, 0.45, 0), { yaw }); B.box(wood, 0.44, 0.3, 0.03, ...at(0, 0.8, -0.21), { yaw });
    for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box(wood, 0.04, v < 0 ? 0.95 : 0.45, 0.04, ...at(u * 0.2, v < 0 ? 0.475 : 0.225, v * 0.2), { yaw }); };
  ch(wx - 0.5, -1.6, 2.4);
  // radiator
  for (let i = 0; i < 12; i++) B.box(M('painted', { color: 0x8a8678, seam: false }), 0.05, 0.6, 0.18, wx - 0.42 + i * 0.076, 0.42, zb + 0.16, { bevel: 0.02 });
  // door
  B.box(M('woodPainted', { color: 0x4a4034 }), 0.05, 2.1, 0.95, -W / 2 + 0.04, 1.05, 1.9); B.add(M('brass'), R.geo.sphere(0.035), { pos: [-W / 2 + 0.11, 1.0, 1.55] });
  B.box(wood, 0.04, 0.6, 0.8, -W / 2 + 0.03, 1.8, bz); B.box(M('paper', { color: 0x6a6450 }), 0.05, 0.48, 0.68, -W / 2 + 0.035, 1.8, bz);
  B.build(R.world);

  // the one bulb
  const bp = [0.2, 2.35, 0.2];
  const cord = R.mesh(R.geo.cylinder(0.006, H - bp[1]), 'rubber', { shadow: false }); cord.position.set(bp[0], (H + bp[1]) / 2, bp[2]); R.world.add(cord);
  const socket = R.mesh(R.geo.cylinder(0.02, 0.07), 'brass', { shadow: false }); socket.position.set(bp[0], bp[1] + 0.07, bp[2]); R.world.add(socket);
  const shade = R.mesh(R.geo.lathe([[0.24, -0.03], [0.2, 0.0], [0.1, 0.07], [0.04, 0.11], [0.03, 0.14]], { seg: 32 }), M('enamel', { color: 0x2c4034, side: 'double' })); shade.position.set(...bp); R.world.add(shade);
  const bulb = R.mesh(new T.SphereGeometry(0.04, 16, 12), R.glow(0xffd8a8, 14)); bulb.scale.y = 1.25; bulb.position.set(...bp); R.world.add(bulb);
  R.light({ pos: [bp[0], bp[1] - 0.05, bp[2]], color: 0xffc890, intensity: 9, range: 9, shadow: true, priority: 2 });
  // street light through the blinds
  R.light({ type: 'spot', pos: [wx - 2.4, 3.4, zb - 4.5], through: [wx, 1.7, zb], color: 0xa8c0d0, intensity: 320, range: 16, gobo: 'blinds', slats: 14, size: [1.35, 1.55], shadow: true, priority: 3, vol: 1.5 });

  R.decals([{ kind: 'stain', pos: [-1.2, 2.3, zb], normal: [0, 0, 1], size: 1.4 }, { kind: 'crack', pos: [W / 2, 2.4, 0.2], normal: [-1, 0, 0], size: 1.2 },
    { kind: 'leak', pos: [-W / 2, 2.3, 0.9], normal: [1, 0, 0], size: 1.5 }, { kind: 'newspaper', pos: [1.2, 0.016, 1.0], normal: [0, 1, 0] }, { kind: 'stain', pos: [1.6, H, -2.2], normal: [0, -1, 0], size: 1.4, opacity: 0.6 }]);
  if (!P.has('empty')) figure(R, 0.9, -0.4, { yaw: -0.5, coat: 0x4a4640, hat: false });
  await R.endSet();
  return { focus: 3.5, cams: [[[-1.6, 1.65, 2.7], [0.8, 1.1, -1.5], 60, 3.6], [[1.8, 1.6, 2.6], [-1.5, 1.0, -1.2], 60, 4], [[-0.5, 1.6, -0.6], [2.5, 1.4, -1.2], 55, 3]] };
}

// ------------------------------------------------------------------ every material
export async function gallery(R, P) {
  R.beginSet({ id: 'gallery', look: P.get('look') || 'day', interior: false, bounds: [-12, 0, -12, 12, 6, 12], env: { bake: false } });
  const from = +(P.get('from') || 0), list = MATERIALS.slice(from, from + +(P.get('n') || 60)), cols = Math.ceil(Math.sqrt(list.length * 1.8));
  R.world.add(R.mesh(R.geo.plane(60, 60, { ground: true }), 'concrete'));
  list.forEach((id, i) => {
    const x = (i % cols - (cols - 1) / 2) * 1.5, y = 0.7 + Math.floor(i / cols) * 1.5;
    const b = R.box(1.2, 1.2, 0.4, id); b.position.set(x, y, 0); b.rotation.y = 0.5; R.world.add(b);
    const s = R.mesh(R.geo.prepare(new R.THREE.SphereGeometry(0.3, 32, 20), { uv: 'keep' }), id); s.position.set(x + 0.3, y - 0.3, 0.6);
    const uv = s.geometry.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 1.9, uv.getY(k) * 0.95);
    R.world.add(s);
  });
  await R.endSet();
  const rows = Math.ceil(list.length / cols), dist = Math.max(cols * 1.5 / 1.6, rows * 1.5) * 1.05;
  return { cams: [[[0, rows * 0.75, dist], [0, rows * 0.75, 0], 55]] };
}

export async function decals(R) {
  R.beginSet({ id: 'decals', look: 'day', bounds: [-10, 0, -5, 10, 8, 5], env: { bake: false } });
  const w = R.mesh(R.geo.plane(14, 8), 'concrete'); w.position.y = 4; R.world.add(w);
  const { META } = await import('/games/dark-city/js/gfx/meta.js');
  let i = 0; const list = [];
  for (const k of DECALS) META.decals.cells[k].forEach((_, v) => { list.push({ kind: k, variant: v, pos: [(i % 9 - 4) * 1.4, 6.6 - Math.floor(i / 9) * 1.4, 0], normal: [0, 0, 1], size: 1.35, rot: 0, flip: false }); i++; });
  R.decals(list);
  await R.endSet();
  return { cams: [[[0, 4.5, 7.5], [0, 4.5, 0], 55]] };
}

// ------------------------------------------------------------------ extensions: twisting towers that keep light and shadow
export async function extend(R, P) {
  const T = R.THREE;
  R.beginSet({ id: 'extend', look: P.get('look') || 'dawn', bounds: [-30, 0, -30, 30, 30, 30] });
  if (!P.get('look')) await R.setLook('dawn', { sun: [30, 60] });
  R.world.add(R.mesh(R.geo.plane(100, 100, { ground: true }), 'paving'));
  const twist = { value: 1.2 };
  const fn = sh => {
    sh.uniforms.uTwist = twist;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTwist;\nmat2 tw(float y){ float a = y * 0.08 * uTwist; return mat2(cos(a), sin(a), -sin(a), cos(a)); }')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.xz = tw(position.y) * objectNormal.xz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz = tw(position.y) * transformed.xz;');
  };
  const g = R.geo.box(4, 14, 4, { base: true, cuts: 16 });
  const a = R.mesh(g, R.extend(R.material('brick'), 'twist', fn)); a.position.set(-5, 0, 0); R.world.add(a);
  const host = new T.MeshStandardMaterial({ color: 0x888888, roughness: 0.6 });
  const b = new T.Mesh(new T.BoxGeometry(4, 14, 4, 4, 24, 4).translate(0, 7, 0), R.extend(host, 'twist2', sh => {
    fn(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <project_vertex>', 'vO = position;\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec2 cellw = fract(vec2(vO.x + vO.z, vO.y) / vec2(1.5, 2.0)); float win = step(0.3, cellw.x) * step(0.3, cellw.y); diffuseColor.rgb = mix(vec3(0.3, 0.27, 0.22), vec3(0.02), win);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.8, 0.1, win);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += win * step(0.6, fract(sin(dot(floor(vec2(vO.x + vO.z, vO.y) / vec2(1.5, 2.0)), vec2(12.9, 78.2))) * 437.5)) * vec3(1.0, 0.6, 0.25);');
  }));
  b.castShadow = b.receiveShadow = true; b.position.set(4, 0, -2); R.world.add(b);
  const im = new T.InstancedMesh(R.geo.box(1, 8, 1, { base: true, cuts: 8 }), R.extend('limestone', 'twist', fn), 6);
  for (let i = 0; i < 6; i++) im.setMatrixAt(i, new T.Matrix4().makeTranslation(-10 + i * 4, 0, 8));
  im.castShadow = im.receiveShadow = true; R.world.add(im);
  // stock primitives with a library material
  const s = new T.Mesh(new T.BoxGeometry(3, 3, 3), R.material('stone')); s.position.set(0, 1.5, 3); s.castShadow = s.receiveShadow = true; R.world.add(s);
  R.light({ pos: [0, 4, 7], color: 0xff8040, intensity: 80, range: 20, shadow: true });
  R.shaft({ pos: [-8, 12, 6], dir: [0.3, -1, 0.1], length: 12, radius: 2, color: 0xffe0b0, intensity: 1 });
  await R.endSet();
  return { cams: [[[-14, 6, 24], [0, 5, 0], 55]], update: (dt, t) => { if (P.has('anim')) twist.value = Math.sin(t) * 1.5; } };
}

// ------------------------------------------------------------------ relief up close
export async function relief(R, P) {
  R.beginSet({ id: 'relief', look: P.get('look') || 'dim', interior: false, bounds: [-6, 0, -6, 6, 6, 6], env: { bake: false, autoFill: false } });
  await R.setLook(P.get('look') || 'night', { wet: 0, fog: 0.002, amb: [0.1, 0.1, 0.12] });
  R.world.add(R.mesh(R.geo.plane(20, 20, { ground: true }), 'cobble'));
  const ids = (P.get('m') || 'brick,stone,rock,cobble').split(',');
  ids.forEach((id, i) => {
    const x = (i - (ids.length - 1) / 2) * 1.6;
    const b = R.box(0.9, 1.2, 0.9, id, { pos: [x, 0.6, 0] }); b.rotation.y = 0.6; R.world.add(b);
    const c = R.mesh(R.geo.cylinder(0.3, 1.2, { bevel: 0, seg: 32 }), id); c.position.set(x, 1.8, 0); R.world.add(c);
  });
  R.light({ pos: [-4.2, 2.4, 2.4], color: 0xffd0a0, intensity: 70, range: 14, shadow: !P.has('noshadow') }); R.light({ pos: [4, 1.0, 2.6], color: 0xa0c0ff, intensity: 25, range: 10 });
  await R.endSet();
  return { cams: [[[0.5, 1.5, 4.2], [0, 1.2, 0], 55], [[-1.6, 1.1, 1.9], [-2.4, 0.8, 0], 50], [[1.5, 0.5, 3.5], [0, 0, 1.5], 55]] };
}

// Shadows: posts and a table under one shadowed spot, and two figures under lamps that ask for none.
export async function shadows(R, P) {
  R.beginSet({ id: 'shadows', look: 'interior', interior: true, bounds: [-5, 0, -4, 5, 4, 4], env: { adapt: false, autoFill: false, probe: false } });
  const B = R.geo.builder(), wall = R.material('plaster', { color: 0x9a9488 }), floor = R.material('floorboards'), wood = R.material('wood');
  B.box(floor, 10, 0.1, 8, 0, -0.05, 0); B.box(wall, 10, 4, 0.1, 0, 2, -4); B.box(wall, 0.1, 4, 8, -5, 2, 0);
  for (let i = 0; i < 4; i++) B.box(wood, 0.08, 0.6 + i * 0.5, 0.08, -3.6 + i * 0.7, 0.3 + i * 0.25, -1.5);
  B.box(wood, 1.2, 0.05, 0.7, -2.6, 0.8, 0.2); for (const [x, z] of [[-0.55, -0.3], [0.55, -0.3], [-0.55, 0.3], [0.55, 0.3]]) B.box(wood, 0.05, 0.8, 0.05, -2.6 + x, 0.4, 0.2 + z);
  B.box(wood, 0.5, 0.5, 0.5, -1.4, 0.25, 0.4);
  B.build(R.world);
  R.light({ type: 'spot', pos: [-0.8, 3.2, 1.6], target: [-2.6, 0, -1], angle: 0.8, intensity: 40, range: 12, shadow: true, haze: 0, vol: 0 });
  figure(R, 1.8, -1.8, { yaw: 0.4 }); figure(R, 3.0, -0.6, { yaw: -0.8, coat: 0x4a3a2a });
  R.light({ pos: [1.0, 2.8, 0.8], intensity: 22, range: 9, haze: 0 });
  R.light({ pos: [4.2, 2.4, 0.6], intensity: 14, range: 8, color: 0x90b0ff, haze: 0 });
  await R.endSet();
  return { cams: [[[0, 3.0, 3.9], [0, 0.4, -1.2], 70], [[-1.2, 2.2, 2.2], [-2.6, 0.2, -1.2], 55], [[2.2, 2.4, 2.6], [2.4, 0.6, -2], 60]], focus: 5 };
}
