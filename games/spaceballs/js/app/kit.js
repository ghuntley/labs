// Small helpers for building props and dressing in view code.
import * as THREE from '../gfx/three.js';
import { material } from '../gfx/materials.js';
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
