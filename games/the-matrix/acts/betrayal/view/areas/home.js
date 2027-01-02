// The Oracle's apartment. See ../set.js for the hooks an area module may export.
import { THREE, proto, sprite, std, mesh, canvasTex, once, own, rich } from '../core.js';
import { grp, shaft } from '../kit.js';
import { shotRig } from '../rig.js';
import { rng } from '../../../../core/util.js';
import { spoon } from '../spoon.js';

function blocks(K) {
  const g = new THREE.Group(), r = rng(5), list = [];
  for (let i = 0; i < 9; i++) { const b = proto(K, 'k_block' + (i % 5)); g.add(b); b.scale.setScalar(0.8); list.push({ b, a: i * 2.4, ph: r() * 6, sp: 0.5 + r() * 0.5 }); }
  let t = 0;
  g.userData.update = (dt, d, p) => {
    t += dt; const s = p.state, up = Math.min(1, s), wide = Math.max(0, Math.min(1, s - 1)), ring = Math.max(0, Math.min(1, s - 2));
    list.forEach((o, i) => {
      // A loose column hovering just over a seated child's hands.
      const a = o.a + t * 0.35 * o.sp, rad = 0.08 + (i % 3) * 0.06 + wide * 0.08;
      let x = Math.cos(a) * rad, y = 0.04 + up * (0.4 + i * 0.05 + Math.sin(t * 1.3 + o.ph) * 0.03) + wide * 0.06, z = Math.sin(a) * rad * 0.7;
      const ra = i / 9 * 6.283 + t, rx = -0.12 + Math.cos(ra) * 0.22, ry = 0.64 + Math.sin(ra) * 0.22;
      o.b.position.set(x + (rx - x) * ring, y + (ry - y) * ring, z * (1 - ring)); o.b.rotation.set(t * 0.5 * o.sp + o.ph, t * 0.7 + o.ph, 0);
    });
  };
  return g;
}

function beads(K, p, V) {
  const [w, h] = p.size, fine = rich(V?.q), cols = fine ? 40 : 26, rows = fine ? 40 : 34, g = new THREE.Group(), r = rng(3), len = (h - 0.25) / rows;
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, fine ? 6 : 6, 4), std(0xffffff, 0.4), cols * rows); const m4 = new THREE.Matrix4(), c = new THREE.Color();
  const rad = fine ? 0.62 : 0.9, tall = len / 0.028 * 0.52, off = Array.from({ length: cols }, () => r());
  for (let i = 0; i < cols * rows; i++) { const col = i / rows | 0, row = i % rows; im.setColorAt(i, c.setHSL(0.06 + r() * 0.03, 0.45, (row + col) % 7 === 0 ? 0.3 : 0.1 + r() * 0.1)); }
  im.frustumCulled = false; g.add(im); g.userData.dispose = () => { im.dispose(); im.geometry.dispose(); }; let t = 0, e = 0, last = -1;
  g.userData.update = (dt, d, p) => {
    t += dt; e = Math.max(p.state, e - dt * 0.4); if (e <= 0 && last === 0) return; last = e;
    for (let i = 0; i < cols; i++) { const x0 = (i / (cols - 1) - 0.5) * (w - 0.05), mid = Math.max(0, 1 - Math.abs(x0) / (w * 0.45));
      for (let j = 0; j < rows; j++) { const v = (j + 1) / rows, push = e * mid * v; m4.makeScale(rad, tall, rad).setPosition(x0 + Math.sign(x0 || 1) * push * 0.35, h - 0.04 - (v - off[i] / rows) * (h - 0.25) * (1 - push * 0.1), -push * 0.5 + Math.sin(t * 5 + i) * 0.05 * e * v); im.setMatrixAt(i * rows + j, m4); } }
    im.instanceMatrix.needsUpdate = true;
  };
  return g;
}

function tvTex() {
  return once('tvnight', () => canvasTex(256, 192, (c, w, h) => {
    const r = rng(9), g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#06263a'); g.addColorStop(0.6, '#2c8ca4'); g.addColorStop(1, '#0c3448'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const m = c.createRadialGradient(186, 44, 4, 186, 44, 70); m.addColorStop(0, 'rgba(200,240,255,.9)'); m.addColorStop(0.2, 'rgba(140,220,240,.4)'); m.addColorStop(1, 'rgba(100,200,230,0)'); c.fillStyle = m; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d8f4ff'; c.beginPath(); c.arc(186, 44, 13, 0, 7); c.fill();
    // Far hills, a hedge and near grass, each a little darker.
    [['#1a6a84', 108, 14], ['#0e445c', 128, 10], ['#061c2c', 150, 6]].forEach(([col, y, a], k) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, y + Math.sin(x * 0.03 + k * 2) * a + (r() - 0.5) * (k ? 7 : 2)); c.lineTo(w, h); c.fill();
    });
    c.fillStyle = '#04121e';
    for (const [x, y, s] of [[64, 150, 1], [128, 156, 1.35], [196, 148, 0.85]]) {
      c.beginPath(); c.ellipse(x, y - 12 * s, 20 * s, 15 * s, -0.2, 0, 7); c.fill(); c.beginPath(); c.arc(x + 15 * s, y - 30 * s, 10 * s, 0, 7); c.fill();
      for (const [dx, t] of [[11, -0.15], [18, 0.2]]) { c.beginPath(); c.ellipse(x + dx * s, y - 50 * s, 3.2 * s, 14 * s, t, 0, 7); c.fill(); }
      c.beginPath(); c.arc(x - 20 * s, y - 12 * s, 5 * s, 0, 7); c.fill();
    }
    c.strokeStyle = '#04121e'; c.lineWidth = 2; for (let i = 0; i < 70; i++) { const x = r() * w; c.beginPath(); c.moveTo(x, h); c.lineTo(x + (r() - 0.5) * 14, 140 + r() * 30); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
    const v = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.75)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
  }, { flip: true }));
}

function bulge(w, h) {
  const g = new THREE.PlaneGeometry(w, h, 12, 10), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) { const x = a.getX(i) / w * 2, y = a.getY(i) / h * 2; a.setZ(i, 0.03 * (1 - x * x * 0.8) * (1 - y * y * 0.8)); }
  g.computeVertexNormals(); return g;
}

/** Builders by prop kind: (K, prop, V, S) -> Object3D */
export const kinds = {
  blocks, beads,
  vase: K => proto(K, 'k_vase'), shards: K => proto(K, 'k_shards'), cookies: K => proto(K, 'k_cookies'),
  tvscreen: (K, p, V) => { const m = new THREE.MeshBasicMaterial({ map: tvTex() }), g = grp(own(mesh(bulge(p.size[0], p.size[1]), m, 0, p.size[1] / 2, 0.005), true)); let t = 0; g.userData.update = (dt, d, p) => { t += dt; m.color.setScalar((p.state > 1 ? 1.4 : 0.9) * (1 - 0.07 * (V?.settings?.flash ?? 1) * (1 + Math.sin(t * 23) * Math.sin(t * 7)))); }; return g; },
  spoon: (K, p, V) => spoon(V),
};

/** Per-set staging, run once the model, lamps and props are in place. May be async. */
export const sets = {
  oracle(S) {
    // Only the rooms in view burn their lamps; together they would overfill the renderer's light grid.
    const roomAt = (x, z) => (z > -3.1 ? 'wait' : x > 0.5 ? (z < -4.7 ? 'kitchen' : 'pass') : 'hall');
    S.cull((o, c, g) => {
      const a = roomAt(c.x, c.z), b = roomAt(g.cam.look[0], g.cam.look[2]);
      if (o.zone === a || o.zone === b || a === 'pass' || b === 'pass') return o.zone !== 'hall' || a === 'hall' || b === 'hall';
      // The window light of the next room shows through its doorway.
      return !!o.target && (o.zone === 'wait' || (a === 'wait' && c.x > 0.5 && c.z < -0.5));
    });
    const dimK = S.dim < 1 ? 0.8 : 1, kitchen = { from: [7, 2, -7.6], k: 1.35 * dimK, r: 0.7, ang: 62, el: 20, key: '#f8ecd8', fill: 0.12 }, hall = { from: [-2, 2, -3], k: 1.0, key: '#eee8d8' };
    shotRig(S, { key: '#f4ecdc', rim: '#f0ece0', k: 1.25 * dimK, r: 0.7, ang: 70, el: 24, rang: 22, from: [5, 2, 0], play: 0.3, fill: 0.1,
      zone: p => (p[2] < -4.7 && p[0] > 0.5 ? kitchen : p[2] < -3.1 && p[0] < -1.8 ? hall : null) });
    // Soft daylight through the windows, broad and faint.
    const pane = { type: 'blinds', slats: 2, open: 0.9, panes: 2, soft: 0.6, falloff: 1.1, aniso: 0.2, noise: 0.5, card: 0.3 };
    if (S.q.detail > 0) for (const z of [-1.3, 1.3]) shaft(S, [4, 1.75, z], [0.2, 0.05, z + 0.95], 1.3, 1.4, 0xfff0dc, 1.3, pane);
    if (S.q.detail > 0) shaft(S, [6.2, 1.8, -7.6], [2.8, 0.4, -8.0], 1.4, 1.0, 0xfff0dc, 1.5, { ...pane, panes: 3 });
    if (S.fb) sprite(S.root, [1.4, 0.7, 2.2], 0x4a90ff, 1.6, 0.25);
  },
};
