// Lighting, floor and simple props for the animation harness.
import * as THREE from '../runtime/three.js';

function canvasTex(n, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function rnd(s) { return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export function stage(engine, { size = 60, tone = 'studio' } = {}) {
  const sc = engine.scene;
  sc.environment = envTexture();
  sc.environmentIntensity = 0.8;
  sc.background = new THREE.Color(0.2, 0.21, 0.23);
  sc.fog = new THREE.Fog(new THREE.Color(0.2, 0.21, 0.23), 14, 40);

  const r = rnd(7);
  const tex = canvasTex(512, (g, n) => {
    g.fillStyle = '#6d6a66'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 9000; i++) { const v = r(); g.fillStyle = v > 0.5 ? `rgba(255,255,255,${r() * 0.05})` : `rgba(0,0,0,${r() * 0.07})`; g.fillRect(r() * n, r() * n, 2 + r() * 5, 2 + r() * 5); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.03)'; g.fillRect(i * n / 4, j * n / 4, n / 4, n / 4); }
    g.strokeStyle = 'rgba(20,20,20,0.35)'; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * n / 4, 0); g.lineTo(i * n / 4, n); g.moveTo(0, i * n / 4); g.lineTo(n, i * n / 4); g.stroke(); }
  });
  tex.repeat.set(size / 2, size / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);

  // take over the placeholder lights
  sc.traverse(o => { if (o.isLight) o.visible = false; });
  const key = new THREE.DirectionalLight(0xfff1e0, 2.6); key.castShadow = engine.q.shadow > 0;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 30 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 3;
  const rim = new THREE.DirectionalLight(0xcfe0ff, 1.4);
  sc.add(key, key.target, rim, rim.target);
  const follow = p => { key.target.position.copy(p); key.position.set(p.x + 4, p.y + 7, p.z + 5); rim.target.position.copy(p); rim.position.set(p.x - 4, p.y + 4, p.z - 6); };
  follow(new THREE.Vector3());
  return { floor, key, rim, follow };
}

function envTexture() {
  // equirect canvas so no backend-specific generator is needed
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#7f93b3'); gr.addColorStop(0.45, '#b9bcc0'); gr.addColorStop(0.52, '#6a645c'); gr.addColorStop(1, '#2c2824');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
  const blob = (x, y, r, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,250,240,${a})`); q.addColorStop(1, 'rgba(255,250,240,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  blob(300, 60, 70, 1); blob(120, 80, 60, 0.7); blob(430, 90, 50, 0.8);
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

const std = (color, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
function part(g, geo, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; }

// Stand-in props in the grip convention: origin at the grip, +y to the tip, +z the edge.
export function prop(kind) {
  const g = new THREE.Group(); g.userData.hold = kind;
  if (kind === 'sword' || kind === 'greatsword') {
    const L = kind === 'sword' ? 0.85 : 1.15, steel = std(0xd4d8de, 0.35, 0.75), dark = std(0x3a2a20, 0.7), brass = std(0x8a7448, 0.35, 1);
    const s = new THREE.Shape(); s.moveTo(-0.024, 0); s.lineTo(0.024, 0); s.lineTo(0.017, L * 0.85); s.lineTo(0, L); s.lineTo(-0.017, L * 0.85); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.003, bevelSegments: 1 });
    geo.translate(0, 0, -0.0015); geo.rotateY(Math.PI / 2);
    part(g, geo, steel, 0, 0.1, 0);
    part(g, new THREE.BoxGeometry(0.025, 0.022, 0.2), brass, 0, 0.095, 0);
    const hl = kind === 'sword' ? 0.18 : 0.28;
    part(g, new THREE.CylinderGeometry(0.015, 0.016, hl, 10), dark, 0, 0.09 - hl / 2, 0);
    part(g, new THREE.SphereGeometry(0.024, 12, 8), brass, 0, 0.08 - hl, 0);
    g.userData.sockets = { grip: [0, 0, 0], tip: [0, 0.1 + L, 0], support: [0, -0.11, 0] };
  } else if (kind === 'cup') {
    part(g, new THREE.CylinderGeometry(0.038, 0.032, 0.11, 20), std(0xb8b0a0, 0.3), 0, 0, 0);
    part(g, new THREE.CircleGeometry(0.034, 20).rotateX(-Math.PI / 2), std(0x2a160c, 0.2), 0, 0.056, 0);
    g.userData.sockets = { grip: [0, 0, 0], tip: [0, 0.055, 0] };
  } else if (kind === 'shield') {
    part(g, new THREE.CylinderGeometry(0.3, 0.3, 0.03, 28).rotateX(Math.PI / 2), std(0x6b4a30, 0.7), 0, 0, 0.06);
    part(g, new THREE.SphereGeometry(0.07, 16, 8), std(0x999999, 0.4, 1), 0, 0, 0.08).scale.z = 0.5;
  } else if (kind === 'paper' || kind === 'book') {
    if (kind === 'book') for (const s of [-1, 1]) {
      const leaf = new THREE.Group(); leaf.rotation.y = -s * 0.3; g.add(leaf);
      part(leaf, new THREE.BoxGeometry(0.15, 0.22, 0.006), std(0x5a2a22, 0.7), s * 0.075, 0, -0.012);
      part(leaf, new THREE.BoxGeometry(0.14, 0.21, 0.016), std(0xd8d0bc, 0.9), s * 0.072, 0, 0);
    } else part(g, new THREE.BoxGeometry(0.21, 0.29, 0.003), std(0xd8d2c4, 0.8));
  } else if (kind === 'rifle' || kind === 'pistol') {
    const m = std(0x2b2d30, 0.45, 0.6);
    part(g, new THREE.BoxGeometry(0.03, 0.11, 0.045), m, 0, 0, 0).rotation.x = -0.25;
    if (kind === 'rifle') { part(g, new THREE.BoxGeometry(0.05, 0.08, 0.55), m, 0, 0.08, 0.15); part(g, new THREE.BoxGeometry(0.04, 0.1, 0.25), m, 0, 0.05, -0.22); part(g, new THREE.CylinderGeometry(0.012, 0.012, 0.25, 8).rotateX(Math.PI / 2), m, 0, 0.09, 0.55); g.userData.sockets = { support: [0, 0.05, 0.3], muzzle: [0, 0.09, 0.68] }; }
    else { part(g, new THREE.BoxGeometry(0.03, 0.04, 0.19), m, 0, 0.07, 0.06); g.userData.sockets = { muzzle: [0, 0.07, 0.16] }; }
  } else part(g, new THREE.BoxGeometry(0.3, 0.25, 0.3), std(0x8a6a48, 0.8));
  return g;
}

export function chair(h = 0.45) {
  const g = new THREE.Group(), m = std(0x6e4f36, 0.6);
  part(g, new THREE.BoxGeometry(0.44, 0.04, 0.42), m, 0, h - 0.02, 0);
  for (const x of [-0.19, 0.19]) for (const z of [-0.18, 0.18]) part(g, new THREE.BoxGeometry(0.035, h, 0.035), m, x, h / 2, z);
  part(g, new THREE.BoxGeometry(0.44, 0.4, 0.03), m, 0, h + 0.25, -0.2);
  return g;
}
export function table(h = 0.75, w = 1.2, d = 0.7) {
  const g = new THREE.Group(), m = std(0x5e4532, 0.6);
  part(g, new THREE.BoxGeometry(w, 0.04, d), m, 0, h - 0.02, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) part(g, new THREE.BoxGeometry(0.05, h, 0.05), m, x * (w / 2 - 0.06), h / 2, z * (d / 2 - 0.06));
  return g;
}
