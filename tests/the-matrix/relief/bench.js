// Test bench for surface relief. `node tests/the-matrix/relief/shoot.mjs --serve`, then open
// /tests/the-matrix/relief/bench.html?scene=wall&q=high
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { createRenderer } from '../../../games/the-matrix/gfx/index.js';
import { assets } from '../../../games/the-matrix/app/assets.js';
import { RoundedBoxGeometry } from '../../../games/the-matrix/vendor/addons/geometries/RoundedBoxGeometry.js';

const Q = new URLSearchParams(location.search);
const R = await createRenderer(document.getElementById('scene'), { tier: Q.get('q') || 'high', capture: !Q.has('live'), assets });
R.resize(innerWidth, innerHeight);

// A generated cobble-and-block surface in the layout custom materials use.
let cobble = null;
export function cobbleMaps(N = 512) {
  if (cobble) return cobble;
  const h = new Float32Array(N * N), c = new Uint8Array(N * N * 4), n = new Uint8Array(N * N * 4), o = new Uint8Array(N * N * 4);
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y, p) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, w = v => ((v % p) + p) % p, s = t => t * t * (3 - 2 * t);
    const a = hash(w(xi), w(yi)), b = hash(w(xi + 1), w(yi)), d = hash(w(xi), w(yi + 1)), e = hash(w(xi + 1), w(yi + 1)); return a + (b - a) * s(fx) + (d - a) * s(fy) + (a - b - d + e) * s(fx) * s(fy); };
  const rows = 8, cols = 4;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = (y / N) * rows, row = Math.floor(v), u = (x / N) * cols + (row % 2) * 0.5, col = Math.floor(u) % cols;
    const fx = u - Math.floor(u), fy = v - row;
    const nz = noise(x / N * 32, y / N * 32, 32) * 0.6 + noise(x / N * 96, y / N * 96, 96) * 0.4;
    const e = Math.min(Math.min(fx, 1 - fx) * 2, Math.min(fy, 1 - fy)) + (nz - 0.5) * 0.05;
    const k = Math.min(1, Math.max(0, (e - 0.04) / 0.12)), r = hash(col, row);
    const hh = k * k * (3 - 2 * k) * (0.75 + 0.2 * r) + (nz - 0.5) * 0.08 + 0.04;
    const i = y * N + x; h[i] = Math.min(1, Math.max(0, hh));
    const base = 120 + r * 50 + (nz - 0.5) * 50, m = 0.55 + 0.45 * k;
    c.set([base * m * 1.08, base * m, base * m * 0.9, 255], i * 4);
    o.set([90 + 165 * k, 200 + 40 * (1 - k), 0, 255], i * 4);
  }
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 6, dy = (at(x, y + 1) - at(x, y - 1)) * 6, l = Math.hypot(dx, dy, 1);
    n.set([(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, at(x, y) * 255, 255], (y * N + x) * 4);
  }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return (cobble = { c: tex(c, true), n: tex(n), o: tex(o) });
}
export function custom(o = {}) {
  const M = cobbleMaps(), rep = o.repeat || 1;
  const t = s => { const k = s.clone(); k.repeat.set(rep, rep); if (o.rot) k.rotation = o.rot; k.needsUpdate = true; return k; };
  const orm = t(M.o);
  const C = o.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new C({ map: t(M.c), normalMap: t(M.n), roughnessMap: orm, aoMap: o.ao === false ? null : orm, roughness: 1, metalness: 0, ...(o.mat || {}) });
  if (o.flip) m.normalScale.set(1, -1);
  m.name = o.name || 'cobble';
  if (o.pom !== null) m.userData.pom = o.pom || { depth: 0.04 };
  if (o.finish !== undefined) m.userData.finish = o.finish;
  return m;
}

function kit(root) {
  const K = {
    R, THREE, root,
    m: (id, p) => (id?.isMaterial ? id : R.material(id, p || {})),
    add(geo, mat, x = 0, y = 0, z = 0, o = {}) {
      const m = new THREE.Mesh(geo, K.m(mat, o.p)); m.position.set(x, y, z); m.castShadow = o.cast ?? true; m.receiveShadow = true;
      if (o.ry) m.rotation.y = o.ry; if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz; if (o.s) m.scale.set(...o.s);
      (o.parent || root).add(m); return m;
    },
    box: (mat, x, y, z, sx, sy, sz, o) => K.add(o?.r ? new RoundedBoxGeometry(sx, sy, sz, 3, o.r) : new THREE.BoxGeometry(sx, sy, sz), mat, x, y + sy / 2, z, o),
    cyl: (mat, x, y, z, r, h, o) => K.add(new THREE.CylinderGeometry(r, r, h, o?.n || 32), mat, x, y + h / 2, z, o),
    ball: (mat, x, y, z, r, o) => K.add(new THREE.SphereGeometry(r, 48, 32), mat, x, y, z, o),
    floor: (mat, x, y, z, sx, sz, o) => K.add(new THREE.PlaneGeometry(sx, sz), mat, x, y, z, { rx: -Math.PI / 2, cast: false, ...o }),
  };
  return K;
}
// Metre-scaled UVs on a box, as authored geometry has them.
function metreBox(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = n.getX(i), b = n.getY(i), c = n.getZ(i); if (Math.abs(b) > 0.5) uv.setXY(i, x, -z * Math.sign(b)); else if (Math.abs(a) > 0.5) uv.setXY(i, -z * Math.sign(a), y); else uv.setXY(i, x * Math.sign(c), y); }
  return g;
}

// A box with 45 degree chamfers along its vertical edges, as hard-surface models often have.
function chamferBox(w, h, d, c = 0.012) {
  const s = new THREE.Shape(), x = w / 2, y = d / 2;
  [[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]].forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, -h / 2, 0);
  return g;
}
const plain = (name, color, rough, metal = 0, finish, o = {}) => { const m = new THREE.MeshStandardMaterial({ name, color, roughness: rough, metalness: metal, ...o }); if (finish !== undefined) m.userData.finish = finish; return m; };

const SUN = { sun: { dir: [0.7, 0.45, 0.55], intensity: 3, soft: 0.6 }, grain: 0, vignette: 0, autoLight: { intensity: 0 } };
const SCENES = {
  wall: { cam: [0.45, 1.3, 1.6, -0.1, 1.2, -1.5, 55], build(K, o) {
    K.floor(o.floor || 'pavement', 0, 0, 0, 20, 20);
    K.box(o.mat || 'brick', -0.3, 0, 0, 0.4, 3, 12, { p: o.p });
  } },
  ground: { cam: [0, 0.5, 1.5, 0, 0, -0.5, 55], build(K, o) { K.floor(o.mat || 'roof_gravel', 0, 0, 0, 20, 20, { p: o.p }); } },
  shapes: { cam: [1.6, 1.3, 2.4, 0, 0.7, 0, 45], build(K, o) {
    K.floor('concrete', 0, 0, 0, 20, 20);
    const m = o.custom ? custom({ repeat: 2 }) : o.mat || 'brick_dark';
    K.box(m, -0.8, 0, 0, 0.8, 1.2, 0.8); K.cyl(m, 0.4, 0, -0.2, 0.35, 1.5); K.ball(m, 1.2, 0.4, 0.6, 0.4);
  } },
  custom: { cam: [1.5, 1.2, 2.2, 0, 0.6, 0, 50], build(K) {
    K.floor('concrete', 0, 0, 0, 20, 20);
    K.add(metreBox(1, 1, 1), custom(), -0.7, 0.5, 0);
    K.add(metreBox(1, 1, 1), custom({ rot: 0.6, repeat: 1.5, flip: true, physical: true }), 0.7, 0.5, 0);
    const g = metreBox(1, 0.3, 1), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, -uv.getX(i));
    const im = new THREE.InstancedMesh(g, custom({ ao: false }), 2); im.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-0.7, 1.15, 0)); im.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0.7, 1.15, 0));
    im.castShadow = im.receiveShadow = true; K.root.add(im);
  } },
  lamp: { look: 'matrix-interior', env: { interior: true, autoLight: { intensity: 0 }, grain: 0 }, cam: [0.6, 1.3, 1.4, -0.1, 1.2, -0.5, 55], build(K, o) {
    K.floor('wood_worn', 0, 0, 0, 10, 10); K.box(o.mat || 'brick', -0.3, 0, 0, 0.4, 3, 10);
    R.addLight({ pos: [0.25, 2.2, 0.2], color: '#ffd8a8', intensity: 6, range: 8 });
  } },
  edge: { cam: [0.9, 1.25, 1.1, 0.25, 0.85, 0.3, 40], build(K, o) {
    K.floor('concrete', 0, 0, 0, 20, 20);
    const m = o.mat || custom({ pom: { depth: o.depth || 0.04 } });
    const g = o.shape === 'round' ? new RoundedBoxGeometry(1, 1, 1, 3, 0.015) : o.shape === 'chamfer' ? chamferBox(1, 1, 1) : o.mat ? new THREE.BoxGeometry(1, 1, 1) : metreBox(1, 1, 1);
    K.add(g, m, 0, 0.5, 0);
  } },
  round: { cam: [0.6, 1.1, 1.5, 0, 0.8, 0, 40], build(K, o) {
    K.floor('concrete', 0, 0, 0, 20, 20);
    const m = o.mat || custom({ repeat: 2, pom: { depth: o.depth || 0.04 } });
    K.cyl(m, -0.35, 0, 0, 0.3, 1.6); K.ball(m, 0.4, 0.75, 0.1, 0.3);
  } },
  // Contacts that must stay closed: an inner corner, a slab on a block, a decal over an edge.
  joints: { cam: [1.8, 1.6, 2.2, 0, 0.6, 0, 50], build(K, o) {
    K.floor('concrete', 0, 0, 0, 20, 20);
    const m = o.mat || custom({ pom: { depth: 0.04 } });
    K.add(metreBox(2.4, 1.6, 0.3), m, 0, 0.8, -0.6);
    K.add(metreBox(0.3, 1.6, 1.6), m, -1.05, 0.8, 0.35);
    K.add(metreBox(0.7, 0.7, 0.7), m, 0.5, 0.35, 0.2);
    K.add(new THREE.BoxGeometry(0.7, 0.1, 0.7), plain('steel', '#777', 0.4, 1), 0.5, 0.75, 0.2);
    K.add(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshStandardMaterial({ color: '#a33', transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }), 0.9, 1.4, -0.448, { cast: false });
  } },
  finish: { cam: [1.3, 1.2, 2.3, 0, 0.55, 0, 50], env: { ...SUN, finish: { imperfect: 1, weather: 1, wear: 1 } }, build(K, o) {
    K.floor(o.custom ? plain('concrete_floor', '#6a6864', 0.85) : 'concrete', 0, 0, 0, 20, 20);
    K.box(o.custom ? plain('plaster_wall', '#a8a294', 0.9) : 'plaster', 0, 0, -1, 6, 3, 0.2);
    const L = o.custom ? [plain('painted_locker', '#3d5a4a', 0.45), plain('steel', '#8a8c90', 0.35, 1), plain('wood_crate', '#6a4a30', 0.6), plain('black_plastic', '#202224', 0.25), plain('leather', '#4a2416', 0.45)]
      : ['metal_painted', 'metal_dark', 'wood_dark', 'plastic', 'leather_red'];
    L.forEach((m, i) => K.box(m, -1.4 + i * 0.7, 0, 0, 0.5, 0.5 + (i % 2) * 0.4, 0.5, { r: i === 1 ? 0.012 : 0, ry: 0.3 }));
    K.box(o.custom ? plain('chrome_panel', '#bbb', 0.12, 1) : 'marble_dark', 0, 0, 0.8, 2.4, 0.08, 0.6);
  } },
  sss: { cam: [0, 1.0, 2.4, 0, 0.9, 0, 45], env: { ...SUN, sun: { dir: [0.3, 0.35, -1], intensity: 3, soft: 0.6 } }, build(K, o) {
    K.floor('concrete', 0, 0, 0, 20, 20);
    const g = new THREE.PlaneGeometry(0.8, 1.2, 32, 4), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 20) * 0.04); g.computeVertexNormals();
    K.add(g, o.lib ? 'curtain' : plain('curtain', '#b08a60', 0.9, 0, { kind: 'fabric', sss: 0.8 }, { side: THREE.DoubleSide }), -0.6, 1.0, 0, { cast: false });
    K.ball(o.lib ? 'foliage' : plain('leaves', '#4a7a2a', 0.6, 0, { kind: 'organic', sss: 0.8 }), 0.4, 1.1, 0, 0.3, { cast: false });
    K.cyl(o.lib ? 'flesh_pod' : plain('wax', '#d8b890', 0.4, 0, { kind: 'organic', sss: 1 }), 1.0, 0.4, 0.2, 0.15, 0.6, { cast: false });
  } },
  ssslamp: { look: 'matrix-interior', env: { interior: true, autoLight: { intensity: 0 }, grain: 0 }, cam: [0, 1.0, 2.4, 0, 0.9, 0, 45], build(K, o) {
    SCENES.sss.build(K, o);
    R.addLight({ pos: [0.2, 1.2, -0.8], color: '#ffd8a8', intensity: 8, range: 8 });
  } },
  // Close views used for review pictures.
  corner: { cam: [0.75, 1.22, 0.95, 0.3, 0.95, -0.35, 40], build(K, o) {
    K.floor('pavement', 0, 0, 0, 20, 20);
    K.box(o.mat || 'brick', 0, 0, 0, 1, 1, 1, { p: o.p });
    K.cyl(o.mat || 'brick_dark', -0.2, 0, -1.3, 0.3, 1.8, { p: o.p });
  } },
  worn: { cam: [0.55, 0.95, 1.05, 0, 0.55, 0, 45], env: { ...SUN, finish: { imperfect: 1.2, weather: 1.3, wear: 1.3, damp: 0.5, dust: 0.8 } }, build(K) {
    K.floor('concrete', 0, 0, 0, 20, 20);
    K.box('plaster', 0, 0, -0.8, 6, 3, 0.2);
    K.box(plain('painted_locker', '#3d5a4a', 0.45), -0.35, 0, 0, 0.5, 0.9, 0.45, { ry: 0.25 });
    K.box('wood_dark', 0.3, 0, 0.1, 0.5, 0.5, 0.5, { ry: -0.2 });
    K.box('metal_dark', 0.3, 0.5, 0.1, 0.3, 0.25, 0.3, { r: 0.01, ry: 0.3 });
  } },
  wet: { cam: [0, 0.7, 1.5, 0, 0, -1, 55], build(K, o) { K.floor(o.mat || 'pavement', 0, 0, 0, 30, 30, { p: { wet: 1, ...(o.p || {}) } }); } },
};

const B = window.B = {
  R, THREE, SCENES, custom, kit, metreBox, chamferBox, plain,
  async load(name, o = {}) {
    const s = SCENES[name]; R.clearSet(); B.root?.removeFromParent();
    const def = { id: 'bench-' + name, look: o.look || s.look || 'neutral', floor: 0, bounds: [-10, -1, -10, 10, 6, 10], anchors: { start: [0, 0, 1, 0] }, env: { ...(s.env || SUN), ...(o.env || {}) } };
    R.beginSet(def, ''); R.setLook(def.look, {}, 0);
    const root = B.root = new THREE.Group(); root.name = 'set:' + def.id; R.scene.add(root);
    await s.build(kit(root), o);
    await R.endSet(def, root);
    await R.ext.settle?.(); B.cam(o.cam || s.cam); B.step(3);
    return R.stats();
  },
  cam(c) { R.camera.position.set(c[0], c[1], c[2]); R.camera.fov = c[6] || 50; R.camera.updateProjectionMatrix(); R.camera.lookAt(c[3], c[4], c[5]); R.camera.updateMatrixWorld(); B.cut = true; },
  step(n = 1) { for (let i = 0; i < n; i++) { R.render({ dt: 1 / 30, rdt: 1 / 30, post: {}, cut: !!B.cut }); B.cut = false; } },
  shot(type = 'image/jpeg') { B.step(1); return R.canvas.toDataURL(type, 0.92); },
  pixels(w = 160, h = 90) { B.step(1); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(R.canvas, 0, 0, w, h); return Array.from(x.getImageData(0, 0, w, h).data); },
  set(o) { Object.assign(R.ext.live, o); },
  ready: true,
};
if (Q.get('scene')) await B.load(Q.get('scene'), { mat: Q.get('mat') || undefined });
