// The modest base layer for figures under 18 that do not come from cast (cast supplies its own).
// It is generated from the figure itself, so it exists whether or not any asset is installed.
import * as THREE from '../three.js';
import { BONES, BONE } from '../core/rig.js';
import { PART_OF } from './fit.js';

/** Geometry in bind space covering trunk, upper arms and legs to below the knee.
 *  Palette slot 1 is the trouser half. */
export function coverGeometry(fig, body) {
  const J = n => new THREE.Vector3().fromArray(fig.joints, BONE[n] * 3), k = (fig.height || 1.7) / 1.8;
  const hip = J('thL'), knee = J('shL'), sh = J('uaL'), el = J('faL'), neck = J('neck');
  const hemY = knee.y - 0.04 * k, sleeveX = Math.abs(sh.x) + Math.abs(el.x - sh.x) * 0.6, topY = neck.y + 0.005 * k, splitY = hip.y + 0.06 * k;
  if (body?.pos && body.index?.length) return fromSurface(body, { hemY, sleeveX, topY, splitY, k });
  return fromJoints(fig, J, k);
}

function fromSurface(body, { hemY, sleeveX, topY, splitY, k }) {
  const P = body.pos, I = body.index, n = P.length / 3;
  const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3)); g0.setIndex(new THREE.BufferAttribute(Uint32Array.from(I), 1)); g0.computeVertexNormals();
  const N = g0.attributes.normal.array;
  const inside = i => {
    const x = P[i * 3], y = P[i * 3 + 1], part = PART_OF[Math.min(body.skinIndex[i * 4], BONES.length - 1)];
    if (part === 2 || part === 5 || part === 6 || part >= 9) return false;
    return y > hemY && Math.abs(x) < sleeveX && (y < topY || Math.abs(x) > 0.09 * k);
  };
  const map = new Int32Array(n).fill(-1), pos = [], nrm = [], ji = [], wt = [], idx = [], low = [], uv = [];
  const wk = body.skinWeight instanceof Uint8Array ? 1 / 255 : 1;
  const use = i => {
    if (map[i] >= 0) return map[i];
    const o = map[i] = pos.length / 3, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], e = 0.006 * k;
    pos.push(x + N[i * 3] * e, y + N[i * 3 + 1] * e, z + N[i * 3 + 2] * e); nrm.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
    for (let m = 0; m < 4; m++) { ji.push(body.skinIndex[i * 4 + m]); wt.push(body.skinWeight[i * 4 + m] * wk); }
    low.push(y < splitY && Math.abs(x) < 0.3 * k ? 1 : 0); uv.push(x + z, y);
    return o;
  };
  for (let f = 0; f < I.length; f += 3) if (inside(I[f]) && inside(I[f + 1]) && inside(I[f + 2])) idx.push(use(I[f]), use(I[f + 1]), use(I[f + 2]));
  return finish(pos, nrm, uv, ji, wt, idx, low);
}

function fromJoints(fig, J, k) {
  const pos = [], nrm = [], uv = [], ji = [], wt = [], idx = [], low = [];
  // a tube through stations [{ c, rx, rz, bone }]
  const tube = (st, axis, lower) => {
    const seg = 16, base = pos.length / 3;
    const A = axis.clone().normalize(), U = new THREE.Vector3(0, 0, 1), V = new THREE.Vector3().crossVectors(A, U).normalize();
    st.forEach((s, r) => {
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2, d = V.clone().multiplyScalar(Math.cos(a) * s.rx).addScaledVector(U, Math.sin(a) * s.rz);
        pos.push(s.c.x + d.x, s.c.y + d.y, s.c.z + d.z); d.normalize(); nrm.push(d.x, d.y, d.z); uv.push(i / seg, r * 0.1);
        ji.push(BONE[s.bone], 0, 0, 0); wt.push(1, 0, 0, 0); low.push(lower);
        if (r && i) { const q = base + r * (seg + 1) + i, p = q - seg - 1; idx.push(p - 1, p, q, p - 1, q, q - 1); }
      }
    });
  };
  const at = (n, rx, rz, dy = 0) => ({ c: J(n).add(new THREE.Vector3(0, dy * k, 0)).setX(0), rx: rx * k, rz: rz * k, bone: n });
  const w = Math.abs(J('uaL').x) / k;
  tube([at('hips', w * 0.95, 0.13, -0.16), at('hips', w, 0.135), at('spine', w * 0.95, 0.13), at('chest', w, 0.14), at('chest2', w * 1.05, 0.14), at('chest2', w * 1.05, 0.12, 0.1), at('neck', 0.07, 0.07, 0.01)], new THREE.Vector3(0, 1, 0), 0);
  for (const s of 'LR') {
    const a = J('ua' + s), b = J('fa' + s), t = J('th' + s), kn = J('sh' + s);
    tube([{ c: a.clone().lerp(b, -0.15), rx: 0.075 * k, rz: 0.075 * k, bone: 'ua' + s }, { c: a.clone().lerp(b, 0.6), rx: 0.07 * k, rz: 0.07 * k, bone: 'ua' + s }], b.clone().sub(a), 0);
    tube([{ c: t.clone().lerp(kn, -0.1), rx: 0.1 * k, rz: 0.11 * k, bone: 'th' + s }, { c: t.clone().lerp(kn, 1.05), rx: 0.085 * k, rz: 0.085 * k, bone: 'th' + s }], kn.clone().sub(t), 1);
  }
  return finish(pos, nrm, uv, ji, wt, idx, low);
}

function finish(pos, nrm, uv, ji, wt, idx, low) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ji, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
  const aux = new Uint8Array(low.length * 4); low.forEach((l, i) => { aux[i * 4] = l; });
  g.setAttribute('aAux', new THREE.BufferAttribute(aux, 4, true));
  g.setIndex(idx); g.userData.lower = Uint8Array.from(low);
  return g;
}

/** The test cast applies to colours of a minor's fixed clothing (runtime/cast/figure.js safeCover). */
export function safeCover(c) {
  if (!c) return false;
  const [r, g, b] = c, f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  const L = 116 * y - 16, A = 500 * (x - y), B = 200 * (y - z), C = Math.hypot(A, B), h = Math.atan2(B, A) * 180 / Math.PI;
  return !(L > 20 && L < 93 && h > 22 && h < 88 && C > 7 && C < 55 && !(C > 30 && h < 48));
}

/** The nearest colour to `c` that a fixed cover accepts: less chroma first, then darker. */
export function coverSafe(c) {
  if (!c || safeCover(c)) return c;
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  for (const k of [0.7, 0.5, 0.35, 0.2, 0]) { const q = c.map(v => l + (v - l) * k); if (safeCover(q)) return q; }
  return c.map(v => v * 0.2);
}

/** Colours for a base layer from the garments over it: the innermost top and bottom. */
export function coverColors(parts, slotOf) {
  const out = {}; let topRank = 9, botRank = 9;
  for (const p of parts) {
    if (p.kind !== 'wear' || !p.asset) continue;
    const entries = p.mat.userData.kit?.entries || p.entries || [];
    for (const id of p.items) {
      if (p.hidden.has(id)) continue;
      const e = entries.find(q => q.item === id && q.name === 'main') || entries.find(q => q.item === id); if (!e) continue;
      const s = slotOf(id), tr = { top: 0, full: 1, outer: 2, armour: 3 }[s], br = { bottom: 0, full: 1 }[s];
      if (tr != null && tr < topRank) { topRank = tr; out.top = e.color; out.fabric = e.fabric; }
      if (br != null && br < botRank) { botRank = br; out.bottom = e.color; out.fabric ||= e.fabric; }
    }
  }
  return out.top || out.bottom ? out : null;
}
