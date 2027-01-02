// Hero pieces drawn in code: the great clock, the maze, fish, the machine.
import { pictureCanvas } from '../view/art.js';
import { rng } from '../core/util.js';

const mesh = (c, g, m, x = 0, y = 0, z = 0, p = c.root) => { const o = new c.THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = c.R.q.shadows > 0; o.userData.own = true; p.add(o); return o; };
const tex = (c, cv) => { const t = new c.THREE.CanvasTexture(cv); t.colorSpace = c.THREE.SRGBColorSpace; return t; };

// The iron face that splits to show the clock. thing.v: 0 closed .. 1 open. Hands stop when game.frozen.
export const greatClock = (R = 6) => c => {
  const { THREE } = c, iron = c.R.material('alienMetal', { color: 0x6a6458, rough: 0.5 }), dark = c.R.material('iron', { color: 0x2a2826 });
  const face = new THREE.MeshStandardMaterial({ map: tex(c, pictureCanvas('clock', 1, 1, 1024)), roughness: 0.5, emissive: 0xffe8c0, emissiveIntensity: 0.35 });
  face.emissiveMap = face.map;
  const dial = mesh(c, new THREE.CircleGeometry(R, 64), face, 0, 0, 0); dial.userData.ownMat = true;
  mesh(c, new THREE.TorusGeometry(R * 1.03, R * 0.07, 12, 64), iron);
  mesh(c, new THREE.TorusGeometry(R * 1.25, R * 0.12, 12, 64), dark, 0, 0, -0.4);
  for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, s = mesh(c, new THREE.BoxGeometry(R * 0.08, R * 0.5, 0.5), iron, Math.cos(a) * R * 1.45, Math.sin(a) * R * 1.45, -0.5); s.rotation.z = a - Math.PI / 2; }
  const hand = (len, w, z) => { const g = new THREE.Group(); g.position.z = z; c.root.add(g); mesh(c, new THREE.BoxGeometry(w, len, 0.08).translate(0, len * 0.4, 0), dark, 0, 0, 0, g); return g; };
  const hh = hand(R * 0.55, R * 0.07, 0.15), mh = hand(R * 0.85, R * 0.045, 0.25), sh = hand(R * 0.9, R * 0.015, 0.35);
  hh.rotation.z = 0.02; mh.rotation.z = 0.12;
  // two halves of a mask
  const halves = [-1, 1].map(s => {
    const g = new THREE.Group(); c.root.add(g);
    const geo = new THREE.SphereGeometry(R * 1.08, 32, 24, s > 0 ? Math.PI / 2 : 0, Math.PI / 2);
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) { // brow, nose, cheek
      let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); const u = Math.abs(x) / R, v = y / R;
      z *= 0.45;
      z += R * 0.22 * Math.exp(-(u * u) / 0.012 - ((v + 0.05) ** 2) / 0.08);
      z -= R * 0.1 * Math.exp(-((u - 0.33) ** 2) / 0.015 - ((v - 0.18) ** 2) / 0.008);
      z += R * 0.06 * Math.exp(-((u - 0.33) ** 2) / 0.04 - ((v - 0.33) ** 2) / 0.006);
      z -= R * 0.05 * Math.exp(-(u * u) / 0.06 - ((v + 0.48) ** 2) / 0.002);
      pa.setXYZ(i, x * 0.85, y * 1.1, z);
    }
    geo.computeVertexNormals();
    mesh(c, geo, iron, 0, 0, 0.6, g);
    const eye = mesh(c, new THREE.SphereGeometry(R * 0.07, 12, 8), c.R.glow(0x9fc8ff, 1.5), s * R * 0.28, R * 0.2, 0.6 + R * 0.4, g);
    return { g, s, eye };
  });
  let t = 0;
  return {
    set: v => { for (const h of halves) { h.g.position.x = h.s * v * R * 1.15; h.g.rotation.y = h.s * v * 0.5; } },
    update: dt => { if (!c.game.frozen) t += dt; sh.rotation.z = -Math.floor(t) / 60 * 6.283 + 0.6; },
  };
};

// Schreber's spiral maze on a table.
export const spiralMaze = (R = 0.7, rings = 5) => c => {
  const { THREE } = c, wood = c.R.material('wood'), brass = c.R.material('brass');
  mesh(c, new THREE.CylinderGeometry(R * 1.08, R * 1.1, 0.05, 48), wood);
  const step = R / (rings + 1), walls = [];
  for (let i = 0; i <= rings; i++) {
    const r = R - i * step, gap = i === 0 ? 0 : 0.42;
    const g = new THREE.Group(); c.root.add(g);
    const geo = new THREE.CylinderGeometry(r, r, 0.07, 48, 1, true, gap / 2, Math.PI * 2 - gap);
    const m = mesh(c, geo, new THREE.MeshStandardMaterial({ color: 0x8a6a40, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), 0, 0.06, 0, g); m.userData.ownMat = true;
    walls.push(g);
  }
  mesh(c, new THREE.CylinderGeometry(step * 0.5, step * 0.5, 0.1, 16), brass, 0, 0.07, 0);
  const rat = mesh(c, new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.8 }), 0, 0.05, 0); rat.scale.set(1, 0.8, 1.8); rat.userData.ownMat = true;
  return { update: (dt, t) => {
    const m = c.thing?.maze, a = m ? m.a : t * 0.7, ring = m ? m.rad : 1.5 + Math.sin(t * 0.2) * 1.5;
    if (m) m.gaps.forEach((g, i) => { if (walls[i + 1]) walls[i + 1].rotation.y = g.a; });
    const r = Math.max(0.02, R - (ring + 0.5) * step);
    rat.position.set(Math.sin(a) * r, 0.05, Math.cos(a) * r); rat.rotation.y = a + Math.PI / 2;
  } };
};

// Fish circling inside a box.
export const fish = (w, h, d, n = 12, seed = 1, size = 0.12) => c => {
  const { THREE } = c, r = rng(seed), g = new THREE.SphereGeometry(1, 8, 6); g.scale(0.35, 0.6, 1.4);
  const count = Math.max(2, Math.round(n * Math.max(0.4, c.R.q.particles)));
  const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3, emissive: 0x221100 }), count); im.userData.own = im.userData.ownMat = true;
  const F = Array.from({ length: count }, (_, i) => { im.setColorAt(i, new THREE.Color().setHSL(r.pick([0.08, 0.12, 0.55, 0.0]), 0.8, 0.55)); return { a: r() * 6.28, s: r.range(0.2, 0.6) * (r() < 0.5 ? 1 : -1), y: r.range(-0.4, 0.4), k: r.range(0.4, 1), z: r.range(0.6, 1.4) * size }; });
  const o = new THREE.Object3D(); c.root.add(im); im.frustumCulled = false;
  const up = dt => { F.forEach((f, i) => { f.a += f.s * dt; o.position.set(Math.cos(f.a) * w * 0.45 * f.k, f.y * h + Math.sin(f.a * 2) * h * 0.05, Math.sin(f.a) * d * 0.45 * f.k); o.rotation.y = -f.a + (f.s > 0 ? Math.PI : 0); o.scale.setScalar(f.z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.instanceMatrix.needsUpdate = true; };
  up(0); return { update: up };
};
export const goldfish = (flop = false) => c => {
  const { THREE } = c, m = new THREE.MeshStandardMaterial({ color: 0xff7a10, roughness: 0.3, emissive: 0x441800 });
  const g = new THREE.Group(); c.root.add(g);
  const b = mesh(c, new THREE.SphereGeometry(0.03, 12, 8), m, 0, 0, 0, g); b.scale.set(0.6, 0.9, 1.5); b.userData.ownMat = true;
  const t = mesh(c, new THREE.ConeGeometry(0.025, 0.05, 4), m, 0, 0, -0.06, g); t.rotation.x = Math.PI / 2; t.scale.x = 0.2;
  return { update: (dt, s) => { if (flop) { g.rotation.z = 1.4 + Math.sin(s * 14) * 0.4; g.position.y = 0.02 + Math.abs(Math.sin(s * 7)) * 0.04; } else { g.position.set(Math.cos(s * 0.8) * 0.15, 0, Math.sin(s * 0.8) * 0.3); g.rotation.y = -s * 0.8 + Math.PI; } t.rotation.z = Math.sin(s * 10) * 0.4; } };
};

// The engine under the city: a braided column of turning rings.
export const engine = (R = 8, H = 60) => c => {
  const { THREE } = c, metal = c.R.material('alienMetal', { color: 0x5a5048 }), brass = c.R.material('brass', { color: 0x8a7040 }), glow = c.R.glow(0x7fb0ff, 2.2);
  const rings = [], n = c.R.q.level < 2 ? 10 : 18;
  mesh(c, new THREE.CylinderGeometry(R * 0.25, R * 0.4, H, 20), metal, 0, H / 2 - 10, 0);
  mesh(c, new THREE.CylinderGeometry(R * 0.42, R * 0.42, H, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x335588, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 0, H / 2 - 10, 0).userData.ownMat = true;
  for (let i = 0; i < n; i++) {
    const u = i / n, g = new THREE.Group(); g.position.y = u * H - 8; c.root.add(g);
    const r = R * (1 - u * 0.55) * (0.8 + 0.2 * Math.sin(i * 1.7));
    mesh(c, new THREE.TorusGeometry(r, 0.25 + (i % 3) * 0.12, 8, 48).rotateX(Math.PI / 2), i % 2 ? metal : brass, 0, 0, 0, g);
    for (let j = 0; j < 6; j++) { const a = j / 6 * 6.283; const s = mesh(c, new THREE.BoxGeometry(r, 0.18, 0.3), metal, Math.cos(a) * r / 2, 0, Math.sin(a) * r / 2, g); s.rotation.y = -a; mesh(c, new THREE.BoxGeometry(0.5, 0.9, 0.5), j % 2 ? glow : metal, Math.cos(a) * r, 0, Math.sin(a) * r, g); }
    rings.push({ g, s: (i % 2 ? 1 : -1) * (0.2 + (i % 5) * 0.07) });
  }
  for (let k = 0; k < 3; k++) { // helix
    const pts = []; for (let i = 0; i <= 120; i++) { const u = i / 120, a = u * 18 + k * 2.09, r = R * (1.15 - u * 0.6); pts.push(new THREE.Vector3(Math.cos(a) * r, u * H - 8, Math.sin(a) * r)); }
    const h = mesh(c, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.3, 6), metal); rings.push({ g: h, s: 0.08 });
  }
  let sp = 1;
  return { update: dt => { const want = c.thing ? c.thing.v : 1; sp += (want - sp) * Math.min(1, dt * 2); for (const r of rings) r.g.rotation.y += r.s * sp * dt; } };
};

// A swinging bulb.
export const swingBulb = (len = 1) => c => {
  const { THREE } = c, g = new THREE.Group(); c.root.add(g);
  mesh(c, new THREE.CylinderGeometry(0.006, 0.006, len, 4), c.R.material('rubber'), 0, -len / 2, 0, g);
  mesh(c, new THREE.ConeGeometry(0.16, 0.12, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x2c3a30, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5 }), 0, -len, 0, g).userData.ownMat = true;
  mesh(c, new THREE.SphereGeometry(0.04, 10, 8), c.R.glow(0xffd9a0, 6), 0, -len - 0.06, 0, g);
  const l = c.R.light({ type: 'point', pos: [0, -len - 0.15, 0], color: 0xffc890, intensity: 14, range: 9, shadow: true, parent: g, priority: 2 });
  return { update: (dt, t) => { g.rotation.z = Math.sin(t * 1.9) * 0.22; g.rotation.x = Math.cos(t * 1.3) * 0.08; }, dispose: () => l?.remove() };
};

// Rows of glowing vials.
export const vials = (w, h, n = 200, seed = 2) => c => {
  const { THREE } = c, r = rng(seed), count = Math.round(n * (c.R.q.level < 2 ? 0.5 : 1));
  const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), count); im.userData.own = im.userData.ownMat = true;
  const rows = Math.max(1, Math.round(h / 0.4)), per = Math.ceil(count / rows), o = new THREE.Object3D();
  for (let i = 0; i < count; i++) { o.position.set(((i % per) / per - 0.5) * w, Math.floor(i / per) * 0.4 + 0.1, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, new THREE.Color().setHSL(r.pick([0.1, 0.12, 0.45, 0.55, 0.08]), 0.7, r.range(0.3, 0.6))); }
  c.root.add(im);
  for (let j = 0; j < rows; j++) { const s = c.R.box(w + 0.2, 0.04, 0.3, 'iron'); s.position.y = j * 0.4; c.root.add(s); }
};
export const at = (x, y, z, fn, yaw = 0, s = 1) => async c => { c.root.position.set(x, y, z); c.root.rotation.y = yaw; c.root.scale.setScalar(s); return fn(c); };

// A conveyor carrying small mementos.
export const conveyor = (len, n = 16) => c => {
  const { THREE } = c, r = rng(4), items = [];
  for (let i = 0; i < n; i++) { const m = c.R.box(r.range(0.15, 0.35), r.range(0.04, 0.12), r.range(0.15, 0.3), r.pick(['leather', 'paper', 'wood'])); c.root.add(m); items.push({ m, u: i / n }); }
  return { update: dt => { for (const it of items) { it.u = (it.u + dt * 0.4 / len) % 1; it.m.position.set(0, 0.05, (it.u - 0.5) * len); } } };
};

// Turning gear.
export const gear = (R = 2, speed = 0.3, teeth = 16) => c => {
  const { THREE } = c, sh = new THREE.Shape();
  for (let i = 0; i < teeth * 4; i++) { const a = i / (teeth * 4) * 6.283, r = R * (i % 4 < 2 ? 1 : 0.88); sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const hole = new THREE.Path(); hole.absarc(0, 0, R * 0.6, 0, 6.283, true); sh.holes.push(hole);
  const g = new THREE.Group(); c.root.add(g); const m = c.R.material('iron', { color: 0x4a4038 });
  mesh(c, new THREE.ExtrudeGeometry(sh, { depth: R * 0.15, bevelEnabled: false }), m, 0, 0, 0, g);
  for (let i = 0; i < 3; i++) mesh(c, new THREE.BoxGeometry(R * 1.3, R * 0.1, R * 0.1), m, 0, 0, R * 0.07, g).rotation.z = i * 1.047;
  return { update: dt => { g.rotation.z += speed * dt * (c.thing ? 0.3 + c.thing.v * 4 : 1); } };
};

// Gulls.
export const gulls = (n = 8, R = 30) => c => {
  const { THREE } = c, r = rng(8), m = new THREE.MeshBasicMaterial({ color: 0xf4f4f0, side: THREE.DoubleSide }), B = [];
  for (let i = 0; i < n; i++) { const g = new THREE.Group(), w = [-1, 1].map(s => { const p = mesh(c, new THREE.PlaneGeometry(0.7, 0.25).translate(s * 0.35, 0, 0).rotateX(-Math.PI / 2), m, 0, 0, 0, g); return p; }); c.root.add(g); B.push({ g, w, a: r() * 6, R: R * r.range(0.5, 1.2), y: r.range(8, 20), s: r.range(0.1, 0.2) }); }
  return { update: (dt, t) => { for (const b of B) { b.a += b.s * dt; b.g.position.set(Math.cos(b.a) * b.R, b.y + Math.sin(t + b.R) , Math.sin(b.a) * b.R); b.g.rotation.y = -b.a; b.w[0].rotation.z = Math.sin(t * 6 + b.R) * 0.5; b.w[1].rotation.z = -b.w[0].rotation.z; } } };
};

// A field of stars.
export const stars = (R = 900, n = 2500) => c => {
  const { THREE } = c, r = rng(3), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u); p.set([Math.cos(a) * s * R, u * R, Math.sin(a) * s * R], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9, depthWrite: false })); pts.userData.own = pts.userData.ownMat = true; c.root.add(pts);
};

// Palm tree or simple broadleaf.
export const tree = (h = 6, palm = false, seed = 1) => c => {
  const { THREE } = c, r = rng(seed), bark = c.R.material('bark'), leaf = c.R.material('foliage', { color: palm ? 0x5a8a3a : 0x4a6a30 });
  mesh(c, new THREE.CylinderGeometry(h * 0.025, h * 0.045, h, 8), bark, 0, h / 2, 0);
  if (palm) for (let i = 0; i < 9; i++) { const g = new THREE.PlaneGeometry(0.7, h * 0.45, 1, 4).translate(0, h * 0.22, 0); const p = g.attributes.position; for (let j = 0; j < p.count; j++) { const u = p.getY(j) / (h * 0.45); p.setX(j, p.getX(j) * Math.sin(u * 3.1 + 0.2)); p.setZ(j, u * u * h * 0.25); } g.computeVertexNormals(); const m = mesh(c, g, new THREE.MeshStandardMaterial({ color: 0x4f7a34, side: THREE.DoubleSide, roughness: 0.7 }), 0, h, 0); m.userData.ownMat = true; m.rotation.set(0.9, i * 0.7, 0, 'YXZ'); }
  else for (let i = 0; i < 6; i++) mesh(c, new THREE.IcosahedronGeometry(h * r.range(0.18, 0.28), 1), leaf, r.range(-1, 1) * h * 0.18, h * r.range(0.75, 1.05), r.range(-1, 1) * h * 0.18);
};

// A faint cloud of colour among the stars.
export const nebula = (R = 150) => c => {
  const { THREE } = c, cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), r = rng(21);
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 60; i++) { const a = r() * 6.28, d = r() * 60, px = 128 + Math.cos(a) * d * 1.3, py = 128 + Math.sin(a) * d * 0.7, s = 20 + r() * 45, g = x.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, `rgba(${40 + r() * 40},${110 + r() * 80},255,.12)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(c, cv), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  m.scale.set(R * 2, R * 2, 1); m.userData.ownMat = true; c.root.add(m);
};
