// The Oracle's apartment. See ../set.js for the hooks an area module may export.
import { THREE, proto, sprite, std, mesh, canvasTex, once, own } from '../core.js';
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

function beads(K, p) {
  const [w, h] = p.size, cols = 26, rows = 34, g = new THREE.Group();
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 6, 4), std(0xffffff, 0.5), cols * rows); const m4 = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < cols * rows; i++) im.setColorAt(i, c.setHSL(0.07 + ((i * 7) % 5) * 0.01, 0.5, 0.18 + ((i / rows | 0) % 3) * 0.06));
  im.frustumCulled = false; g.add(im); g.userData.dispose = () => { im.dispose(); im.geometry.dispose(); }; let t = 0, e = 0, last = -1;
  g.userData.update = (dt, d, p) => {
    t += dt; e = Math.max(p.state, e - dt * 0.4); if (e <= 0 && last === 0) return; last = e;
    for (let i = 0; i < cols; i++) { const x0 = (i / (cols - 1) - 0.5) * (w - 0.05), mid = Math.max(0, 1 - Math.abs(x0) / (w * 0.45));
      for (let j = 0; j < rows; j++) { const v = (j + 1) / rows, push = e * mid * v; m4.makeScale(1, 1.9, 1).setPosition(x0 + Math.sign(x0 || 1) * push * 0.35, h - 0.04 - v * (h - 0.25) * (1 - push * 0.1), -push * 0.5 + Math.sin(t * 5 + i) * 0.05 * e * v); im.setMatrixAt(i * rows + j, m4); } }
    im.instanceMatrix.needsUpdate = true;
  };
  return g;
}

function tvTex() {
  return once('tvnight', () => canvasTex(256, 192, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a2a5a'); g.addColorStop(1, '#3a8ac8'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#cfe8ff'; c.beginPath(); c.arc(190, 40, 16, 0, 7); c.fill(); c.fillStyle = '#06142a'; c.fillRect(0, 150, w, 50);
    for (const [x, s] of [[70, 1], [130, 1.3], [190, 0.9]]) { c.beginPath(); c.ellipse(x, 140, 22 * s, 16 * s, 0, 0, 7); c.arc(x + 16 * s, 124 * 1 - (s - 1) * 20, 11 * s, 0, 7); c.fill(); c.fillRect(x + 10 * s, 80 - (s - 1) * 50, 5 * s, 40 * s); c.fillRect(x + 19 * s, 82 - (s - 1) * 50, 5 * s, 40 * s); }
    c.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);
  }, { flip: true }));
}

/** Builders by prop kind: (K, prop, V, S) -> Object3D */
export const kinds = {
  blocks, beads,
  vase: K => proto(K, 'k_vase'), shards: K => proto(K, 'k_shards'), cookies: K => proto(K, 'k_cookies'),
  tvscreen: (K, p, V) => { const m = new THREE.MeshBasicMaterial({ map: tvTex() }), g = grp(own(mesh(new THREE.PlaneGeometry(p.size[0], p.size[1]), m, 0, p.size[1] / 2, 0.005), true)); let t = 0; g.userData.update = (dt, d, p) => { t += dt; m.color.setScalar((p.state > 1 ? 1.6 : 1.1) * (1 - 0.07 * (V?.settings?.flash ?? 1) * (1 + Math.sin(t * 23) * Math.sin(t * 7)))); }; return g; },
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
    const dimK = S.dim < 1 ? 0.8 : 1, kitchen = { from: [7, 2, -7.6], k: 1.8 * dimK, ang: 60, el: 22 }, hall = { from: [-2, 2, -3], k: 1.2, key: '#f4e4cc' };
    shotRig(S, { key: '#ffe0b8', rim: '#ffe8cc', k: 1.5 * dimK, r: 0.9, ang: 68, el: 26, rang: 22, from: [5, 2, 0], play: 0.3,
      zone: p => (p[2] < -4.7 && p[0] > 0.5 ? kitchen : p[2] < -3.1 && p[0] < -1.8 ? hall : null) });
    // Warm daylight through the window panes. These rooms are bright, so the beams need weight to read.
    const pane = { type: 'blinds', slats: 2, open: 0.85, panes: 3, soft: 0.25, falloff: 0.9, aniso: 0.2, noise: 0.6, card: 0.5 };
    if (S.q.detail > 0) for (const z of [-1.3, 1.3]) shaft(S, [4, 1.75, z], [0.2, 0.05, z + 0.95], 1.3, 1.4, 0xffdcb0, 2.6, pane);
    if (S.q.detail > 0) shaft(S, [6.2, 1.85, -7.7], [2.8, 0.4, -8.0], 1.1, 1.0, 0xffd8a8, 3.4, pane);
    if (S.fb) sprite(S.root, [1.4, 0.7, 2.2], 0x4a90ff, 1.6, 0.25);
  },
};
