// Runtime pieces for the swamp chapters, driven by prop.state and prop.data.
import * as THREE from '../../vendor/three.module.min.js';
import { random, noise } from '../../engine/math.js';

const V3 = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const a1 = V3(), a2 = V3(), a3 = V3(), a4 = V3(), m4 = new THREE.Matrix4();
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return [c.getContext('2d'), t]; };

// A point given as [x, y, z], or { on: actorId, at: socket | bone, off: [right, up, fwd] }.
function anchor(V, A, out) {
  if (!A) return null;
  if (Array.isArray(A)) return out.fromArray(A);
  const a = V.g.actor(A.on), f = a && V.figure(a); if (!f) return null;
  const n = f.bones?.[A.at] || f.socket(A.at); if (!n) return null;
  n.getWorldPosition(out);
  if (A.off) { const [r, u, w] = A.off, c = Math.cos(a.yaw), s = Math.sin(a.yaw); out.x += -c * r + s * w; out.y += u; out.z += s * r + c * w; }
  return out;
}

export const make = {
  // A modelled tool held in a hand and aimed at what it works on.
  // data: { model, hand: anchor, tip: anchor, len, face: [x,y,z] | anchor, pin: 'tip' | 'hand', stretch }
  async sv_tool(V, p) {
    const g = new THREE.Group(), m = await V.model(p.data.model, { size: p.size, data: {} }); g.add(m);
    g.userData.fixed = true;
    g.userData.update = (dt, pr) => {
      const d = pr.data, H = anchor(V, d.hand, a1), T = anchor(V, d.tip, a2);
      m.visible = !!(H && T); if (!m.visible) return;
      const y = a3.subVectors(T, H), L = y.length() || 1e-3; y.divideScalar(L);
      const len = d.len || 0.4;
      let z = Array.isArray(d.face) ? a4.fromArray(d.face) : d.face ? anchor(V, d.face, a4)?.sub(H) : null;
      if (!z) z = a4.copy(UP);
      z.addScaledVector(y, -z.dot(y)); if (z.lengthSq() < 1e-5) z.set(1, 0, 0).addScaledVector(y, -y.x); z.normalize();
      const x = V3().crossVectors(y, z);
      g.quaternion.setFromRotationMatrix(m4.makeBasis(x, y, z));
      if (d.pin === 'tip') g.position.copy(T).addScaledVector(y, -len); else g.position.copy(H);
      if (d.stretch) m.scale.set(1, THREE.MathUtils.clamp(L / len, 0.7, 1.4), 1);
    };
    return g;
  },

  // A painted picture revealed dab by dab. data: { tex, pts: [[u, v]], r }. state = dabs done.
  async sv_painted(V, p) {
    const g = new THREE.Group(), [w, h] = p.size, d = p.data, N = 512;
    const src = (await V.R.assets.texture(`assets/swamp/tex/${d.tex}.webp`, { srgb: true })).image;
    const [c, t] = canvas(N, N);
    const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.y = h / 2; m.receiveShadow = true; g.add(m);
    let cur = -1;
    g.userData.set = st => {
      const n = Math.round(st); if (n === cur) return; cur = n; const r = random(5), R = (d.r || 0.17) * N;
      c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, N, N); c.globalAlpha = 1;
      if (n >= d.pts.length) c.drawImage(src, 0, 0, N, N);
      else {
        c.fillStyle = c.strokeStyle = '#fff'; c.lineCap = 'round'; c.lineWidth = R * 1.3;
        for (let i = 0; i < n; i++) {
          const [u, v] = d.pts[i], x = u * N, y = (1 - v) * N;
          if (i) { const [pu, pv] = d.pts[i - 1]; if (Math.hypot(pu - u, pv - v) < 0.4) { c.beginPath(); c.moveTo(pu * N, (1 - pv) * N); c.lineTo(x, y); c.stroke(); } }
          for (let k = 0; k < 9; k++) { c.beginPath(); c.ellipse(x + (r() - 0.5) * R, y + (r() - 0.5) * R, R * (0.5 + r() * 0.4), R * (0.3 + r() * 0.3), (r() - 0.5) * 0.8, 0, 7); c.fill(); }
        }
        c.globalCompositeOperation = 'source-in'; c.drawImage(src, 0, 0, N, N);
        c.globalCompositeOperation = 'destination-over'; c.globalAlpha = 0.16; c.drawImage(src, 0, 0, N, N); c.globalAlpha = 1;
      }
      t.needsUpdate = true;
    };
    g.userData.set(p.state || 0); return g;
  },

  // A thick, lumpy pour from data.from down to the prop. state = flow.
  sv_gush(V, p) {
    const g = new THREE.Group(), d = p.data, r = d.r || 0.15, SEG = 14, RING = 12;
    const geo = new THREE.CylinderGeometry(1, 1, 1, RING, SEG, true), P = geo.attributes.position, base = Float32Array.from(P.array);
    const mat = new THREE.MeshStandardMaterial({ color: d.color || '#5a3c22', roughness: 0.22, metalness: 0 });
    const col = new THREE.Mesh(geo, mat); col.frustumCulled = false; col.castShadow = true; g.add(col);
    const blob = new THREE.IcosahedronGeometry(1, 2), drops = Array.from({ length: 10 }, () => { const b = new THREE.Mesh(blob, mat); g.add(b); return b; });
    let t = 0; g.userData.noGi = true;
    g.userData.update = (dt, pr) => {
      t += dt; const f = pr.state || 0, F = pr.data.from, H = F[1] - pr.pos[1], dx = F[0] - pr.pos[0], dz = F[2] - pr.pos[2];
      col.visible = f > 0.04;
      if (col.visible) {
        for (let i = 0; i < P.count; i++) {
          const bx = base[i * 3], u = 0.5 - base[i * 3 + 1], bz = base[i * 3 + 2];
          const k = r * f * (1.15 - 0.4 * u) * (1 + 0.45 * noise(bx * 1.3 + u * 5 - t * 6, bz * 1.3 + 3, 2));
          const e = (1 - u) * (1 - u);
          P.setXYZ(i, bx * k + dx * e, H * (1 - u), bz * k + dz * e);
        }
        P.needsUpdate = true; geo.computeVertexNormals();
      }
      drops.forEach((b, i) => { const u = (t * 1.8 + i * 0.137) % 1, a = i * 2.4; b.visible = f > 0.1; b.position.set(Math.cos(a) * u * r * 3.5, r * 2.5 * u * (1 - u) * 3 - u * u * 0.5, Math.sin(a) * u * r * 3.5); b.scale.setScalar(r * 0.28 * f * (1 - u * 0.6)); });
    };
    return g;
  },

  // Bubbles swelling and bursting on water around the prop. state = strength.
  sv_bubbles(V, p) {
    const g = new THREE.Group(), d = p.data, R = d.r || 1.5, n = d.n || 18, r = random(3);
    const mat = new THREE.MeshStandardMaterial({ color: d.color || '#8a9a50', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.85 });
    const geo = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const B = Array.from({ length: n }, () => { const m = new THREE.Mesh(geo, mat); g.add(m); return { m, t: r(), a: r() * 6.3, d: 0.4 + r() * 0.6, s: 0.06 + r() * 0.14, v: 1 + r() * 1.5 }; });
    g.userData.noGi = true;
    g.userData.update = (dt, pr) => {
      const f = pr.state || 0;
      B.forEach((b, i) => { b.t += dt * b.v * (0.6 + f); if (b.t > 1) { b.t = 0; b.a = Math.random() * 6.3; b.d = 0.45 + Math.random() * 0.55; }
        b.m.visible = i / n < f; const s = b.s * (0.3 + b.t) * (0.6 + f * 0.6); b.m.scale.set(s, s * 0.85, s); b.m.position.set(Math.cos(b.a) * b.d * R, -0.02, Math.sin(b.a) * b.d * R); });
    };
    return g;
  },

  // A rope strung between two anchors. data: { a, b, sag, r, color }.
  sv_rope(V, p) {
    const g = new THREE.Group(), d = p.data, N = 12, K = 5, r = d.r || 0.02;
    const geo = new THREE.CylinderGeometry(1, 1, 1, K, N, true), P = geo.attributes.position, base = Float32Array.from(P.array);
    let mat; try { mat = d.color ? null : V.R.material('rope'); } catch {}
    mat ||= new THREE.MeshStandardMaterial({ color: d.color || '#8a7050', roughness: 0.9 });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = true; g.add(m); g.userData.fixed = true; g.userData.noGi = true;
    const A = V3(), B = V3(), T = V3(), S = V3(), W = V3();
    g.userData.update = (dt, pr) => {
      m.visible = !!(anchor(V, pr.data.a, A) && anchor(V, pr.data.b, B)); if (!m.visible) return;
      T.subVectors(B, A).normalize(); S.crossVectors(T, Math.abs(T.y) > 0.95 ? a1.set(1, 0, 0) : UP).normalize(); W.crossVectors(S, T);
      const sag = pr.data.sag ?? 0.1;
      for (let i = 0; i < P.count; i++) { const u = base[i * 3 + 1] + 0.5, x = base[i * 3] * r, z = base[i * 3 + 2] * r;
        P.setXYZ(i, A.x + (B.x - A.x) * u + S.x * x + W.x * z, A.y + (B.y - A.y) * u - sag * 4 * u * (1 - u) + S.y * x + W.y * z, A.z + (B.z - A.z) * u + S.z * x + W.z * z); }
      P.needsUpdate = true; geo.computeVertexNormals();
    };
    return g;
  },
};
