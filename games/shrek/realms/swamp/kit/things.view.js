// Runtime models that show an activity happening in the world. Driven by prop.state and prop.data.
import * as THREE from '../../../vendor/three.module.min.js';
import { random, noise } from '../../../engine/math.js';

const mats = new Map();
function M(V, color, o = {}) {
  const key = color + JSON.stringify(o); if (mats.has(key)) return mats.get(key);
  const { kind = 'plain', sss = 0, ...rest } = o;
  let m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...rest });
  try { m = V.R.surface?.(m, { finish: { kind, wear: 0.1, weather: 0.1, imperfect: 0.4, sss } }) || m; } catch {}
  mats.set(key, m); return m;
}
const own = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });
const lib = (V, id, o) => { try { return V.R.material(id, o); } catch { return own(0x777777); } };
const mesh = (g, geo, m, x = 0, y = 0, z = 0, s) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); if (s) Array.isArray(s) ? k.scale.set(...s) : k.scale.setScalar(s); k.castShadow = true; k.receiveShadow = true; g.add(k); return k; };
const ball = (r = 1, n = 14) => new THREE.SphereGeometry(r, n, Math.max(6, n * 0.7 | 0));
const lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
const glow = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const G = () => new THREE.Group();
function lumpy(r, seed = 1, k = 0.25, n = 2) {
  const g = new THREE.IcosahedronGeometry(r, n), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const d = 1 + k * noise(v.x * 1.7 + v.y, v.z * 1.7 - v.y * 0.7, seed); p.setXYZ(i, v.x * r * d, v.y * r * d, v.z * r * d); }
  g.computeVertexNormals(); return g;
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return [c.getContext('2d'), t]; }
const mixc = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, k)));

export const things = {
  // A falling stream from data.from (world) down to the prop origin. state = flow 0..1.
  k_stream(V, p) {
    const g = G(), d = p.data, r = d.r || 0.08, m = own(d.color || '#4a3020', { roughness: 0.25, transparent: !!d.clear, opacity: d.clear ? 0.7 : 1 });
    const col = mesh(g, new THREE.CylinderGeometry(r, r * 0.7, 1, 10, 8).translate(0, 0.5, 0), m);
    const blobs = Array.from({ length: 8 }, () => mesh(g, ball(r * 1.1, 8), m));
    const pool = mesh(g, new THREE.CylinderGeometry(1, 1, 0.03, 20), m, 0, 0.015, 0);
    let t = 0; g.userData.noGi = true;
    g.userData.update = (dt, pr) => {
      t += dt; const f = pr.state || 0, H = pr.data.from ? pr.data.from[1] - pr.pos[1] : pr.size[1];
      col.visible = f > 0.05; col.scale.set(f, H, f);
      blobs.forEach((b, i) => { const u = (t * 2.2 + i / 8) % 1; b.visible = f > 0.05; b.position.set(Math.sin(i * 3) * r * 0.4, H * (1 - u), Math.cos(i * 5) * r * 0.4); b.scale.set(f * 0.9, f * 1.4, f * 0.9); });
      const fill = pr.data.fill ?? 0, R = (d.pool || 0) * fill; pool.visible = R > 0.01; pool.scale.set(R, 1, R);
    };
    return g;
  },
  // A vessel whose contents rise with state. data.goal marks the line.
  k_vessel(V, p) {
    const g = G(), [w, h] = p.size, r = w / 2, d = p.data;
    const shell = d.glass ? own('#cfe4ee', { transparent: true, opacity: 0.3, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide }) : lib(V, d.mat || 'wood_plank');
    mesh(g, lathe([[0, 0], [r * 0.85, 0], [r, h], [r * 0.93, h], [r * 0.8, h * 0.06], [0, h * 0.06]]), shell);
    const fill = mesh(g, new THREE.CylinderGeometry(r * 0.9, r * 0.8, 1, 18).translate(0, 0.5, 0), own(d.color || '#7a5230', { roughness: 0.2 }));
    const line = mesh(g, new THREE.TorusGeometry(r * 1.02, r * 0.04, 6, 28).rotateX(Math.PI / 2), own('#a8d04a', { emissive: '#507010' }));
    g.userData.update = (dt, pr) => { fill.scale.y = Math.max(0.001, pr.state * h); fill.visible = pr.state > 0.01; line.visible = pr.data.goal !== undefined; line.position.y = (pr.data.goal || 0) * h; };
    return g;
  },
  // Something cooking. data.kind: egg | fish | meat | cake. state = doneness 0..1.3; data.burnt.
  k_food(V, p) {
    const g = G(), k = p.data.kind || 'egg', s = p.size[0], body = G(); g.add(body);
    const C = { egg: ['#e8e4d8', '#fff6e0', '#4a3020'], fish: ['#8a9a88', '#c08040', '#2a1c14'], meat: ['#b05048', '#8a4a24', '#2a1c14'], cake: ['#e8d8b0', '#c88a40', '#2a1c14'] }[k] || ['#ddd', '#c80', '#321'];
    const m = own(C[0], { roughness: 0.45 }); let yolk;
    if (k === 'egg') { const w = mesh(body, lumpy(s * 0.5, 3, 0.18), m, 0, 0, 0, [1, 0.12, 1]); w.castShadow = false; yolk = own('#f8c020', { roughness: 0.2 }); mesh(body, ball(s * 0.2), yolk, s * 0.05, s * 0.04, 0, [1, 0.6, 1]); }
    else if (k === 'fish') { mesh(body, ball(s * 0.5), m, 0, s * 0.1, 0, [1, 0.25, 0.45]); const t = mesh(body, new THREE.ConeGeometry(s * 0.22, s * 0.3, 4), m, -s * 0.58, s * 0.1, 0, [0.3, 1, 1]); t.rotation.z = -Math.PI / 2; mesh(body, ball(s * 0.04, 6), M(V, '#111111'), s * 0.3, s * 0.2, s * 0.06); }
    else if (k === 'meat') { mesh(body, lumpy(s * 0.4, 5, 0.15), m, 0, s * 0.2, 0, [1.3, 0.6, 0.8]); mesh(body, new THREE.CylinderGeometry(s * 0.03, s * 0.03, s * 1.6, 6).rotateZ(Math.PI / 2), lib(V, 'wood_rough'), 0, s * 0.2, 0); }
    else mesh(body, new THREE.CylinderGeometry(s * 0.5, s * 0.5, s * 0.12, 18), m, 0, s * 0.06, 0);
    const halo = mesh(g, new THREE.RingGeometry(s * 0.55, s * 0.68, 28).rotateX(-Math.PI / 2), glow('#a8ff60', 0.8), 0, 0.01, 0); halo.castShadow = false;
    let t = 0;
    g.userData.update = (dt, pr) => {
      t += dt; const v = pr.state, D = pr.data, pop = D.pop || 0;
      m.color.copy(D.burnt ? new THREE.Color(C[2]) : v < 0.9 ? mixc(C[0], C[1], v / 0.75) : mixc(C[1], C[2], (v - 0.9) / 0.3));
      if (k === 'egg') { m.transparent = v < 0.5; m.opacity = 0.55 + v; }
      body.position.y = Math.sin(pop * Math.PI) * s * 1.6; body.rotation.x = pop * Math.PI * 2;
      halo.visible = !!D.ready; halo.material.opacity = 0.5 + Math.sin(t * 14) * 0.3;
    };
    return g;
  },
  k_pan(V, p) {
    const g = G(), r = p.size[0] / 2, m = lib(V, 'iron');
    mesh(g, lathe([[0, 0], [r * 0.85, 0], [r, r * 0.22], [r * 0.95, r * 0.22], [r * 0.82, r * 0.05], [0, r * 0.05]], 28), m);
    mesh(g, new THREE.BoxGeometry(r * 0.16, r * 0.08, r * 1.1), m, 0, r * 0.18, r * 1.5);
    const L = p.data.legs; if (L) { const t = G(); g.add(t); for (let i = 0; i < 3; i++) { const a = i * 2.09; mesh(t, new THREE.CylinderGeometry(0.025, 0.03, L, 6), m, Math.sin(a) * r * 0.6, -L / 2, Math.cos(a) * r * 0.6); } mesh(t, lumpy(r * 0.5, 2), own('#401008', { emissive: '#ff5010', emissiveIntensity: 1.5 }), 0, -L * 0.55, 0, [1, 0.4, 1]); mesh(t, new THREE.CylinderGeometry(r * 0.6, r * 0.3, L * 0.2, 12), m, 0, -L * 0.65, 0); }
    return g;
  },
  // A board that gets painted stroke by stroke. data.pts [[u,v]] in 0..1, data.color. state = points reached.
  k_paint(V, p) {
    const g = G(), [w, h] = p.size, d = p.data, [c, t] = canvas(512, Math.round(512 * h / w)), W = 512, H = t.image.height;
    const m = mesh(g, new THREE.PlaneGeometry(w, h), own('#ffffff', { map: t, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4 }), 0, h / 2, 0); m.castShadow = false;
    if (d.board) mesh(g, new THREE.BoxGeometry(w * 1.06, h * 1.06, 0.05), lib(V, 'wood_rough'), 0, h / 2, -0.03);
    let cur = -1; const P = d.pts.map(([u, v]) => [u * W, (1 - v) * H]);
    g.userData.set = st => {
      const n = Math.round(st); if (n === cur) return; cur = n; const r = random(7);
      c.clearRect(0, 0, W, H); c.lineCap = c.lineJoin = 'round';
      if (d.bg) { c.fillStyle = d.bg; c.fillRect(0, 0, W, H); }
      c.setLineDash([10, 16]); c.strokeStyle = 'rgba(255,245,220,0.35)'; c.lineWidth = 5; c.beginPath(); P.forEach(([x, y]) => c.lineTo(x, y)); c.stroke(); c.setLineDash([]);
      if (n >= P.length && d.fill) { c.fillStyle = d.fill; c.beginPath(); P.forEach(([x, y]) => c.lineTo(x, y)); c.fill(); }
      for (let pass = 0; pass < 3; pass++) { c.strokeStyle = d.color || '#7aa83a'; c.globalAlpha = 0.85; c.lineWidth = (d.width || 26) * (1 - pass * 0.25); c.beginPath(); for (let i = 0; i < Math.min(n, P.length); i++) c.lineTo(P[i][0] + (r() - 0.5) * 8, P[i][1] + (r() - 0.5) * 8); c.stroke(); }
      c.globalAlpha = 1; c.fillStyle = d.color || '#7aa83a';
      for (let i = 0; i < Math.min(n, P.length); i++) { c.beginPath(); c.arc(P[i][0], P[i][1], (d.width || 26) * 0.6, 0, 7); c.fill(); if (i % 2) c.fillRect(P[i][0] - 4, P[i][1], 8, 30 + r() * 40); }
      if (n >= P.length && d.face) { c.fillStyle = '#2a1a10'; for (const e of [-1, 1]) { c.beginPath(); c.arc(W / 2 + e * W * 0.11, H * 0.45, 16, 0, 7); c.fill(); } c.lineWidth = 14; c.strokeStyle = '#2a1a10'; c.beginPath(); c.moveTo(W * 0.3, H * 0.33); c.lineTo(W * 0.46, H * 0.4); c.moveTo(W * 0.7, H * 0.33); c.lineTo(W * 0.54, H * 0.4); c.stroke(); c.beginPath(); c.arc(W / 2, H * 0.75, W * 0.14, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke(); }
      t.needsUpdate = true;
    };
    g.userData.set(p.state || 0); return g;
  },
  // An onion in layers. data.n layers; state = layers peeled. Centred on its origin when data.held.
  k_onion(V, p) {
    const g = G(), r = p.size[0] / 2, n = p.data.n || 6, prof = [[0, -1], [0.5, -0.92], [0.9, -0.55], [1, -0.1], [0.85, 0.35], [0.45, 0.75], [0.12, 1.1], [0.05, 1.4], [0, 1.4]];
    const body = G(); body.position.y = p.data.held ? 0 : r; g.add(body);
    const layers = Array.from({ length: n }, (_, i) => { const k = 1 - i / (n + 2), m = M(V, i === 0 ? '#b87a38' : ['#e8d8a8', '#d8c088', '#f0e6c0'][i % 3], { kind: 'skin', sss: 0.4, roughness: 0.4, side: THREE.DoubleSide }); return mesh(body, lathe(prof.map(([x, y]) => [x * r * k, y * r * k]), 20), m); });
    mesh(body, lathe(prof.map(([x, y]) => [x * r * 0.25, y * r * 0.25]), 12), M(V, '#f4f0d0', { kind: 'skin', sss: 0.5 }));
    const peel = mesh(g, new THREE.SphereGeometry(r, 10, 8, 0, 1.6, 0.4, 2.2), M(V, '#d8b880', { kind: 'skin', side: THREE.DoubleSide, sss: 0.4 })); peel.visible = false;
    let last = 0, t = 9;
    g.userData.update = (dt, pr) => {
      const k = Math.round(pr.state); if (k !== last) { last = k; t = 0; }
      layers.forEach((l, i) => { l.visible = i >= k; });
      t += dt; peel.visible = t < 1.2 && k > 0; const s = 1 - k / (n + 2); peel.scale.setScalar(s); peel.position.set(t * r * 3, body.position.y + t * r * 3 - t * t * 4, 0); peel.rotation.set(t * 5, t * 3, 0);
    };
    return g;
  },
  // A flower head facing +Z whose petals come off. data: { n, gone: [k...], color, center, stem }.
  k_flower(V, p) {
    const g = G(), d = p.data, R = p.size[0] / 2, n = d.n || 9, head = G(); g.add(head);
    if (d.stem) { head.position.y = d.stem; mesh(g, new THREE.CylinderGeometry(R * 0.08, R * 0.1, d.stem, 6), M(V, '#4a7a2a', { kind: 'leaf' }), 0, d.stem / 2, -R * 0.05); }
    mesh(head, new THREE.CylinderGeometry(R * 0.38, R * 0.38, R * 0.14, 20).rotateX(Math.PI / 2), M(V, d.center || '#5a3410', { kind: 'leaf', roughness: 0.9 }));
    const pm = M(V, d.color || '#f4b820', { kind: 'leaf', sss: 0.6, side: THREE.DoubleSide });
    const petals = Array.from({ length: n }, (_, k) => { const a = -k / n * Math.PI * 2, q = G(); q.rotation.z = a; head.add(q); const m = mesh(q, ball(1, 10), pm, R * 0.68, 0, 0, [R * 0.38, R * Math.min(0.2, 1.6 / n), R * 0.03]); return { q, m, t: -1, a }; });
    g.userData.update = (dt, pr) => {
      const gone = pr.data.gone || [];
      petals.forEach((P, k) => { if (P.t < 0 && gone.includes(k)) { P.t = 0; g.attach(P.m); } if (P.t >= 0) { P.t += dt; P.m.position.y -= dt * R * 2.2; P.m.position.x += Math.sin(P.t * 6 + k) * dt * R; P.m.rotation.x += dt * 5; P.m.rotation.z += dt * 3; P.m.visible = P.t < 2; } });
    };
    return g;
  },
  // A column of fire. state = strength 0..1.
  k_flame(V, p) {
    const g = G(), [w, h] = p.size, c = p.data.color || '#ff7a20', parts = [];
    for (let i = 0; i < 7; i++) { const k = 1 - i / 9, m = mesh(g, new THREE.ConeGeometry(w / 2 * k, h * (0.5 + 0.5 * ((i * 0.37) % 1)), 10, 1, true).translate(0, h * 0.3, 0), glow(i % 2 ? '#ffc040' : c, 0.45), Math.sin(i * 2.4) * w * 0.25, 0, Math.cos(i * 2.4) * w * 0.25); m.castShadow = false; parts.push(m); }
    let t = Math.random() * 9; g.userData.noGi = true;
    g.userData.update = (dt, pr) => { t += dt; const s = pr.state; parts.forEach((m, i) => { m.visible = s > 0.02; m.scale.set(0.6 + s * 0.5, s * (0.8 + Math.sin(t * 13 + i * 2) * 0.2), 0.6 + s * 0.5); }); };
    return g;
  },
  // Flat warning disc on the ground. state fills it.
  k_warn(V, p) {
    const g = G(), r = p.size[0] / 2, c = p.data.color || '#ff5a28';
    const a = mesh(g, new THREE.RingGeometry(r * 0.88, r, 40).rotateX(-Math.PI / 2), glow(c, 0.9), 0, 0.06, 0), b = mesh(g, new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), glow(c, 0.4), 0, 0.05, 0);
    a.castShadow = b.castShadow = false; g.userData.noGi = true; g.userData.update = (dt, pr) => b.scale.setScalar(Math.max(0.01, Math.min(1, pr.state))); return g;
  },
  // A musical note that drifts up and fades. data.life.
  k_note(V, p) {
    const g = G(), s = p.size[0], m = new THREE.MeshBasicMaterial({ color: p.data.color || '#ffe080', transparent: true, toneMapped: false, side: THREE.DoubleSide });
    mesh(g, ball(s * 0.3, 10), m, 0, 0, 0, [1.2, 0.9, 0.6]); mesh(g, new THREE.BoxGeometry(s * 0.1, s, s * 0.1), m, s * 0.3, s * 0.5, 0); const f = mesh(g, new THREE.BoxGeometry(s * 0.45, s * 0.14, s * 0.1), m, s * 0.5, s * 0.95, 0); f.rotation.z = -0.4;
    let t = 0; g.userData.noGi = true;
    g.userData.update = (dt, pr) => { t += dt; const L = pr.data.life || 1.4; m.opacity = Math.max(0, 1 - t / L); g.quaternion.copy(V.camera.quaternion); };
    return g;
  },
  k_heart(V, p) {
    const g = G(), s = p.size[0] / 2, sh = new THREE.Shape();
    sh.moveTo(0, -1); sh.bezierCurveTo(-1.6, 0.1, -0.7, 1.3, 0, 0.5); sh.bezierCurveTo(0.7, 1.3, 1.6, 0.1, 0, -1);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 3 }).translate(0, 0, -0.15);
    mesh(g, geo, M(V, p.data.color || '#ff6a90', { emissive: '#801030', roughness: 0.3 }), 0, 0, 0, s); return g;
  },
  // Something that inflates with state. data.kind: ball | toad | snake.
  k_balloon(V, p) {
    const g = G(), s = p.size[0] / 2, k = p.data.kind || 'ball', m = M(V, p.data.color || (k === 'toad' ? '#7a8a3a' : k === 'snake' ? '#c86a30' : '#e04050'), { kind: 'skin', sss: 0.5, roughness: 0.3 });
    const body = G(); g.add(body); const eye = M(V, '#f8f4e0'), pup = M(V, '#111111');
    const eyes = (x, y, z, r) => { for (const e of [-1, 1]) { mesh(body, ball(r, 10), eye, x + e * r * 1.3, y, z); mesh(body, ball(r * 0.5, 8), pup, x + e * r * 1.3, y, z + r * 0.8); } };
    let segs = [];
    if (k === 'toad') { mesh(body, ball(1, 18), m, 0, 0, 0, [1, 0.85, 1.05]); eyes(0, 0.7, 0.55, 0.22); for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) mesh(body, ball(0.25, 8), m, x * 0.75, -0.6, z * 0.5, [1, 0.6, 1.4]); }
    else if (k === 'snake') { segs = Array.from({ length: 9 }, (_, i) => mesh(body, ball(1, 12), m, 0, 0, 0, i ? [0.28, 0.28, 0.5] : 0.36)); eyes(0, 0.25, 0.25, 0.12); }
    else { mesh(body, ball(1, 18), m, 0, 0, 0, [1, 1.15, 1]); mesh(g, new THREE.CylinderGeometry(0.005, 0.005, s * 3, 4), M(V, '#eeeeee'), 0, -s * 2.4, 0); }
    g.userData.update = (dt, pr) => {
      const v = Math.max(0.15, pr.state || 0), tw = pr.data.twist || 0;
      if (k === 'snake') { body.scale.setScalar(s); segs.forEach((q, i) => { if (!i) { q.scale.setScalar(0.2 + v * 0.2); return; } const a = i * 0.9 * tw; q.position.set(Math.sin(a) * 0.5 * tw, -Math.abs(Math.cos(a * 0.5)) * 0.5 * tw + (i % 2) * 0.3 * tw, -i * 0.75 * (1 - tw * 0.4)); q.scale.set(0.1 + v * 0.2, 0.1 + v * 0.2, 0.45); q.rotation.y = a; }); }
      else body.scale.setScalar(s * v);
    };
    return g;
  },
  k_rock(V, p) { const g = G(), [w, h, d] = p.size; mesh(g, lumpy(0.5, (p.id || '').length + 3, 0.3), p.data.color ? M(V, p.data.color, { kind: 'stone', roughness: 0.9, flatShading: true }) : lib(V, 'rock'), 0, h * 0.4, 0, [w, h, d]); return g; },
  k_mushrooms(V, p) {
    const g = G(), r = random(4);
    for (let i = 0; i < 5; i++) { const x = r.range(-0.3, 0.3), z = r.range(-0.3, 0.3), h = r.range(0.15, 0.4); mesh(g, new THREE.CylinderGeometry(0.03, 0.045, h, 8), M(V, '#e8dcc0', { kind: 'skin', sss: 0.4 }), x, h / 2, z); mesh(g, new THREE.SphereGeometry(h * 0.5, 12, 6, 0, 7, 0, 1.7), M(V, p.data.color || '#b83a28', { kind: 'skin', sss: 0.4 }), x, h, z, [1, 0.7, 1]); }
    return g;
  },
  k_flowers(V, p) {
    const g = G(), r = random(9), stem = M(V, '#4a7a2a', { kind: 'leaf' }), cols = p.data.color ? [p.data.color] : ['#e85a70', '#f0c040', '#a070e0', '#f4f0f0'];
    for (let i = 0; i < 9; i++) { const x = r.range(-0.35, 0.35), z = r.range(-0.35, 0.35), h = r.range(0.25, 0.5); mesh(g, new THREE.CylinderGeometry(0.01, 0.012, h, 4), stem, x, h / 2, z); mesh(g, new THREE.CylinderGeometry(0.08, 0.03, 0.04, 6), M(V, cols[i % cols.length], { kind: 'leaf', sss: 0.6 }), x, h, z); }
    mesh(g, lumpy(0.3, 2, 0.3, 1), stem, 0, 0.05, 0, [1.2, 0.5, 1.2]); return g;
  },
  k_berries(V, p) { const g = G(), r = random(5); mesh(g, lumpy(0.4, 6, 0.25), M(V, '#3a6a2a', { kind: 'leaf', sss: 0.4 }), 0, 0.3, 0, [1.1, 0.8, 1.1]); for (let i = 0; i < 14; i++) { const a = r() * 6.3, e = r.range(0, 1.2); mesh(g, ball(0.05, 6), M(V, '#c02040', { roughness: 0.25 }), Math.cos(a) * Math.cos(e) * 0.45, 0.3 + Math.sin(e) * 0.33, Math.sin(a) * Math.cos(e) * 0.45); } return g; },
  k_grub(V, p) { const g = G(), m = M(V, '#d8c890', { kind: 'skin', sss: 0.6, roughness: 0.35 }); const s = Array.from({ length: 6 }, (_, i) => mesh(g, ball(0.07 - Math.abs(i - 2.5) * 0.008, 8), m, 0, 0.06, i * 0.07 - 0.17)); let t = 0; g.userData.update = dt => { t += dt; s.forEach((q, i) => { q.position.x = Math.sin(t * 8 + i) * 0.03; }); }; return g; },
  k_bugs(V, p) {
    const g = G(), fly = p.data.kind === 'butterfly', n = p.data.n || 7, R = p.data.r || 0.5;
    const L = Array.from({ length: n }, (_, i) => { const b = G(); g.add(b); if (fly) { const m = M(V, ['#f0a030', '#60a0f0', '#f0f0e0'][i % 3], { kind: 'leaf', side: THREE.DoubleSide, sss: 0.6 }); for (const e of [-1, 1]) mesh(b, new THREE.CircleGeometry(0.07, 8).rotateX(-Math.PI / 2).translate(e * 0.06, 0, 0), m); } else mesh(b, ball(0.035, 6), own(p.data.color || '#302820', { emissive: p.data.glow || '#000000' })); return b; });
    let t = Math.random() * 5; g.userData.update = dt => { t += dt; L.forEach((b, i) => { const a = t * (fly ? 1.2 : 3) + i * 1.7; b.position.set(Math.sin(a) * R, Math.sin(a * 1.7 + i) * R * 0.5, Math.cos(a * 1.3) * R); b.rotation.y = a; if (fly) b.children.forEach((w, k) => { w.rotation.z = (k ? 1 : -1) * Math.sin(t * 18 + i) * 0.9; }); }); };
    return g;
  },
  k_dust(V, p) { const g = G(); const m = mesh(g, lumpy(0.4, 8, 0.35), M(V, p.data.color || '#6a5a48', { kind: 'ground', roughness: 1 }), 0, 0.02, 0, [1.2, 0.25, 1]); m.castShadow = false; g.userData.set = st => m.scale.set(1.2 * (1 - st * 0.9), 0.25 * (1 - st * 0.9), 1 - st * 0.9); return g; },
  // A plain shaped piece for one-off needs: data { shape: box|ball|cyl|cone|torus, color, mat, rough, metal, glow, opacity }.
  k_shape(V, p) {
    const g = G(), [w, h, d] = p.size, D = p.data, s = D.shape || 'box';
    const geo = s === 'ball' ? ball(0.5, 18) : s === 'cyl' ? new THREE.CylinderGeometry(0.5, 0.5, 1, 18) : s === 'cone' ? new THREE.ConeGeometry(0.5, 1, 16) : s === 'torus' ? new THREE.TorusGeometry(0.4, 0.1, 8, 24) : s === 'lump' ? lumpy(0.5, 3) : new THREE.BoxGeometry(1, 1, 1);
    const m = D.mat ? lib(V, D.mat, D.color ? { tint: D.color } : undefined) : M(V, D.color || '#888888', { roughness: D.rough ?? 0.6, metalness: D.metal || 0, ...(D.glow ? { emissive: D.color || '#ffffff', emissiveIntensity: D.glow } : {}), ...(D.opacity ? { transparent: true, opacity: D.opacity, depthWrite: false } : {}) });
    mesh(g, geo, m, 0, D.mid ? 0 : h / 2, 0, [w, h, d]); return g;
  },
  // Any nature plant as a movable prop: data { kind, scale, variant }.
  k_plant(V, p) { const g = G(); try { const o = V.nature.plant(p.data.kind || 'bush', { scale: p.data.scale || 1, variant: p.data.variant || 0, ...p.data }); if (o) g.add(o); } catch {} return g; },
  // A crank wheel or lever that turns with state (radians).
  k_wheel(V, p) {
    const g = G(), r = p.size[0] / 2, w = G(), m = lib(V, p.data.mat || 'wood_dark'); g.add(w);
    mesh(w, new THREE.TorusGeometry(r, r * 0.1, 8, 24), m); for (let i = 0; i < 3; i++) mesh(w, new THREE.BoxGeometry(r * 2, r * 0.12, r * 0.1), m).rotation.z = i * Math.PI / 3;
    mesh(w, new THREE.CylinderGeometry(r * 0.1, r * 0.1, r * 0.6, 8).rotateX(Math.PI / 2), lib(V, 'iron'), r * 0.8, 0, r * 0.3);
    g.userData.update = (dt, pr) => { w.rotation.z = -pr.state; }; return g;
  },
};
