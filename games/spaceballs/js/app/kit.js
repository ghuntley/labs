// Small helpers for building props and dressing in view code.
import * as THREE from '../gfx/three.js';
import { material } from '../gfx/materials.js';
import { model, instance } from '../gfx/kit.js';
import { fbm, noise } from '../core/util.js';
import { boxGeometry, cylGeometry, ballGeometry, dress, toColor } from '../gfx/build.js';

export { THREE };
// A kit collects meshes that share surfaces and frees them together.
export function kit() {
  const geos = [], mats = [], root = new THREE.Group(), jobs = [];
  const add = (m, geo, x, y, z, o = {}, parent = root) => {
    geos.push(geo); const me = new THREE.Mesh(geo); me.position.set(x, y, z); me.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); me.visible = false;
    me.castShadow = m !== 'glow' && o.shadow !== false; me.receiveShadow = true; parent.add(me);
    jobs.push(material(m).then(mt => { me.material = mt; me.visible = true; }));
    return me;
  };
  const K = {
    root,
    // centred boxes, cylinders and balls
    box: (m, c, w, h, d, x = 0, y = 0, z = 0, o) => add(m, boxGeometry(m, w, h, d, c, o), x, y, z, o, o?.in),
    cyl: (m, c, r, h, x = 0, y = 0, z = 0, o) => add(m, cylGeometry(m, r, h, c, o), x, y, z, o, o?.in),
    ball: (m, c, r, x = 0, y = 0, z = 0, o) => add(m, ballGeometry(m, r, c, { n: 20, ...o }), x, y, z, o, o?.in),
    geo: (m, c, geo, x = 0, y = 0, z = 0, o) => add(m, dress(geo, m, c, { box: true }), x, y, z, o, o?.in),
    torus: (m, c, r, t, x = 0, y = 0, z = 0, o) => add(m, dress(new THREE.TorusGeometry(r, t, 10, 32, o?.arc || Math.PI * 2), m, c, { box: true }), x, y, z, o, o?.in),
    lathe: (m, c, pts, x = 0, y = 0, z = 0, o) => add(m, dress(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), o?.n || 24), m, c, { box: true }), x, y, z, o, o?.in),
    tube: (m, c, pts, r, o) => add(m, dress(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), pts.length * 8, r, 8), m, c, { box: true }), 0, 0, 0, o, o?.in),
    // unlit glow
    glow(c, geo, x = 0, y = 0, z = 0, k = 3, o = {}) { geos.push(geo); const mt = new THREE.MeshBasicMaterial({ color: toColor(c).multiplyScalar(k), transparent: o.alpha !== undefined, opacity: o.alpha ?? 1, depthWrite: o.alpha === undefined, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, side: o.side || THREE.FrontSide }); mats.push(mt); const me = new THREE.Mesh(geo, mt); me.position.set(x, y, z); (o.in || root).add(me); return me; },
    group(x = 0, y = 0, z = 0, parent = root) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; },
    canvas(w, h, draw, x = 0, y = 0, z = 0, o = {}) {
      const cv = document.createElement('canvas'); cv.width = o.px || 512; cv.height = Math.round(cv.width * h / w); const ctx = cv.getContext('2d'); draw(ctx, cv.width, cv.height);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const k = o.glow || 1, mt = o.lit ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, transparent: !!o.alpha }) : new THREE.MeshBasicMaterial({ map: t, transparent: !!o.alpha, color: new THREE.Color(k, k, k), side: THREE.DoubleSide, depthWrite: !o.alpha });
      const geo = new THREE.PlaneGeometry(w, h); geos.push(geo); mats.push(mt, t);
      const me = new THREE.Mesh(geo, mt); me.position.set(x, y, z); me.rotation.y = o.ry || 0; (o.in || root).add(me);
      me.redraw = fn => { ctx.clearRect(0, 0, cv.width, cv.height); fn(ctx, cv.width, cv.height); t.needsUpdate = true; };
      return me;
    },
    async done(update) { await Promise.all(jobs); return { root, update, dispose() { geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); } }; },
  };
  return K;
}
// Wrap a builder into a model factory.
export const prop = fn => async (V, p) => { const K = kit(); const up = await fn(K, p, V); return K.done(up || undefined); };

export function text(c, lines, x, y, w, s, col = '#fff', font = '"Arial Black", Impact, sans-serif') {
  lines = [].concat(lines); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col;
  lines.forEach((l, i) => { let z = s; c.font = `700 ${z}px ${font}`; const m = c.measureText(l).width; if (m > w) { z *= w / m; c.font = `700 ${z}px ${font}`; } c.fillText(l, x, y + (i - (lines.length - 1) / 2) * s * 1.2); });
}
export function wrapText(c, str, w) { const out = []; let cur = ''; for (const word of str.split(' ')) { const t = cur ? cur + ' ' + word : word; if (c.measureText(t).width > w && cur) { out.push(cur); cur = word; } else cur = t; } if (cur) out.push(cur); return out; }

// A model built in Blender, as a factory.
export const baked = name => async () => ({ root: instance(await model(name)) });

// A grid surface for the builder. f(u, v) -> [x, y, z]; faces point along du x dv unless flip.
export function surface(B, m, tint, nu, nv, f, o = {}) {
  const P = [], UV = [], I = [], C = [], tile = o.tile || 4;
  let prev = null, acc = 0; const rowLen = new Array(nu + 1).fill(0); let last = null;
  for (let j = 0; j <= nv; j++) {
    const row = []; acc = 0;
    for (let i = 0; i <= nu; i++) {
      const p = f(i / nu, j / nv); row.push(p); P.push(p[0], p[1], p[2]);
      if (i) acc += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
      if (last) rowLen[i] += Math.hypot(p[0] - last[i][0], p[1] - last[i][1], p[2] - last[i][2]);
      UV.push(acc / tile, rowLen[i] / tile); prev = p; if (o.shade) C.push(o.shade(p, i / nu, j / nv));
    }
    last = row;
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (o.skip?.(f((i + 0.5) / nu, (j + 0.5) / nv))) continue;
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (o.flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  dress(g, m, tint);
  if (C.length) { const c = g.attributes.color; C.forEach((k, i) => c.setXYZW(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k, Math.min(1, 0.4 + k * 0.6))); }
  return B.put(m, g, new THREE.Matrix4(), { shell: o.shell ?? true, shadow: o.shadow });
}

// Rough cave vault running along z. o: { w (half width), h (wall height), top, z0, z1, rough, x, ends: [south, north], skip }
export function cave(B, m, tint, o) {
  const { w, h, top, z0, z1, rough = 0.8, x: cx = 0, seed = 1, ends = [true, true] } = o, q = B.q.detail ? 1 : 0.5;
  const len = z1 - z0, per = h * 2 + Math.PI * (w + top - h) / 2, nu = Math.max(12, Math.round(per / 0.7 * q)), nv = Math.max(6, Math.round(len / 0.7 * q));
  const bump = (a, b, c) => (fbm(a * 0.35 + c * 0.21, b * 0.35 - c * 0.17, seed, 3) - 0.5) * 2 + (noise(a * 1.3 + c, b * 1.3 - c * 0.7, seed + 9) - 0.5) * 0.5;
  const sec = u => {
    const s = u * per;
    if (s < h) return [-w, s, 1, 0];
    if (s > per - h) return [w, per - s, -1, 0];
    const a = (s - h) / (per - 2 * h) * Math.PI; return [-Math.cos(a) * w, h + Math.sin(a) * (top - h), Math.cos(a), -Math.sin(a)];
  };
  const shade = p => 0.75 + bump(p[0] * 1.7, p[1] * 1.7, p[2] * 1.7) * 0.4;
  surface(B, m, tint, nu, nv, (u, v) => { const [x, y, nx, ny] = sec(u), z = z0 + v * len, k = (bump(x, y, z) + 0.3) * rough; return [cx + x + nx * k, y - 0.2 + ny * k, z]; }, { tile: o.tile || 5, shade, skip: o.skip });
  ends.forEach((on, e) => {
    if (!on) return;
    const z = e ? z1 : z0, dir = e ? -1 : 1, W = w + rough, H = top + rough;
    surface(B, m, tint, Math.round(W * 3 * q), Math.round(H * 1.4 * q), (u, v) => { const x = (u * 2 - 1) * W, y = v * H - 0.2; return [cx + x, y, z + dir * (bump(x, y, z) + 0.3) * rough * 0.7]; }, { tile: o.tile || 5, flip: !!e, shade, skip: o.skip });
  });
}

// A pair of sliding leaves, or one leaf that lifts. leaf: model name; w: width of one leaf; lw, lh: the model's own size.
export const slider = (leaf, w, h, lw = 0.8, lh = 2.6) => async () => {
  const md = await model(leaf), root = new THREE.Group(), L = [-1, 1].map(s => { const o = instance(md); o.scale.set(w / lw, h / lh, 1); root.add(o); return [o, s]; });
  const update = (dt, p) => { for (const [o, s] of L) o.position.x = s * (w / 2 + (p.st.open || 0) * w * 0.95); };
  return { root, update };
};
export const lifter = (leaf, rise, o = {}) => async () => {
  const root = new THREE.Group(), m = instance(await model(leaf)); root.add(m);
  return { root, update: (dt, p) => { const k = p.st[o.k || 'open'] || 0; if (o.side) m.position.x = k * rise; else m.position.y = k * rise; } };
};
