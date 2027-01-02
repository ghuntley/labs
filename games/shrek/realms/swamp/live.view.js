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
  // data: { model, hand: anchor, tip: anchor, dir, len, face: [x,y,z] | anchor, pin: 'tip' | 'hand', stretch, flame }
  // With `flame` (a scale) fire burns at the tip while state > 0.
  async sv_tool(V, p) {
    const g = new THREE.Group(), m = await V.model(p.data.model, { size: p.size, data: {} }); g.add(m);
    g.userData.fixed = true; let fire = null;
    const out = () => { fire?.stop(); fire = null; };
    g.addEventListener('removed', out);
    g.userData.update = (dt, pr) => {
      const d = pr.data, H = anchor(V, d.hand, a1), T = anchor(V, d.tip, a2);
      m.visible = !!(H && T); if (!m.visible) { out(); return; }
      const y = d.dir ? a3.fromArray(d.dir) : a3.subVectors(T, H), L = y.length() || 1e-3; y.divideScalar(L);
      const len = d.len || 0.4;
      let z = Array.isArray(d.face) ? a4.fromArray(d.face) : d.face ? anchor(V, d.face, a4)?.sub(H) : null;
      if (!z) z = a4.copy(UP);
      z.addScaledVector(y, -z.dot(y)); if (z.lengthSq() < 1e-5) z.set(1, 0, 0).addScaledVector(y, -y.x); z.normalize();
      const x = V3().crossVectors(y, z);
      g.quaternion.setFromRotationMatrix(m4.makeBasis(x, y, z));
      if (d.pin === 'tip') g.position.copy(T).addScaledVector(y, -len); else g.position.copy(H);
      if (d.stretch) m.scale.set(1, THREE.MathUtils.clamp(L / len, 0.7, 1.4), 1);
      if (d.flame) {
        if (pr.state > 0 && !pr.gone) { const pos = a1.copy(g.position).addScaledVector(y, len).toArray(); if (fire) fire.set({ pos }); else fire = V.fx.emit('torch', { pos, scale: d.flame, light: false }); }
        else out();
      }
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

  // A thick, ragged pour from data.from down to the prop, breaking into strands and spattering where it lands. state = flow.
  sv_gush(V, p) {
    const g = new THREE.Group(), d = p.data, r = d.r || 0.15, SEG = 18, RING = 10;
    const mat = new THREE.MeshStandardMaterial({ color: d.color || '#4a3220', roughness: 0.3, metalness: 0 });
    const strands = [[0, 0, 1, 0], [0.9, 0.3, 0.45, 3], [-0.8, -0.4, 0.4, 7], [0.2, 0.9, 0.35, 11]].map(([ox, oz, k, ph]) => {
      const geo = new THREE.CylinderGeometry(1, 1, 1, RING, SEG, true), m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = k === 1; g.add(m);
      return { m, geo, P: geo.attributes.position, base: Float32Array.from(geo.attributes.position.array), ox, oz, k, ph };
    });
    const blob = new THREE.IcosahedronGeometry(1, 1), N = 18, drops = new THREE.InstancedMesh(blob, mat, N); drops.frustumCulled = false; g.add(drops);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat); g.add(cap);
    const q = new THREE.Quaternion(), sc = V3(), e3 = new THREE.Euler();
    let t = 0; g.userData.noGi = true;
    g.userData.update = (dt, pr) => {
      t += dt; const f = pr.state || 0, F = pr.data.from, H = F[1] - pr.pos[1], dx = F[0] - pr.pos[0], dz = F[2] - pr.pos[2];
      for (const S of strands) {
        S.m.visible = f > (S.k === 1 ? 0.04 : 0.25); if (!S.m.visible) continue;
        for (let i = 0; i < S.P.count; i++) {
          const bx = S.base[i * 3], u = 0.5 - S.base[i * 3 + 1], bz = S.base[i * 3 + 2], w = u * 4 - t * 7 + S.ph;
          const lump = 1 + 0.5 * noise(w, S.ph + 1, 2) + 0.25 * noise(bx * 1.5 + w * 2, bz * 1.5, 5);
          const k = r * S.k * f * (1.1 - 0.45 * u) * Math.max(0.25, lump) * (u > 0.85 ? 1 + (u - 0.85) * 6 : 1);
          const e = (1 - u) * (1 - u), sp = r * (0.5 + u * 0.9);
          S.P.setXYZ(i, bx * k * 1.25 + dx * e + S.ox * sp + 0.03 * noise(w * 0.5, 9, 1), H * (1 - u), bz * k * 0.85 + dz * e + S.oz * sp);
        }
        S.P.needsUpdate = true; S.geo.computeVertexNormals();
      }
      cap.visible = drops.visible = f > 0.1;
      cap.scale.set(r * 1.9 * f + 0.02, r * 0.8 * f, r * 1.7 * f + 0.02); cap.position.y = -r * 0.5;
      for (let i = 0; i < N; i++) {
        const u = (t * (1.3 + (i % 5) * 0.17) + i * 0.137) % 1, a = i * 2.4, out = r * (1.2 + u * (1.6 + (i % 4) * 0.6)), y = r * 1.6 * u * (1 - u) - u * u * 0.9, s = r * (0.08 + (i % 3) * 0.04) * f;
        a1.set(Math.cos(a) * out, y, Math.sin(a) * out); sc.set(s, s * (1 + u * 2.5), s); q.setFromEuler(e3.set(Math.sin(a) * (1 - u), 0, -Math.cos(a) * (1 - u)));
        drops.setMatrixAt(i, m4.compose(a1, q, sc));
      }
      drops.instanceMatrix.needsUpdate = true;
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

  // A creased sheet of paper centred on the prop, facing +Z. data: { tex, tint }.
  // data.held: { on: actorId, at: [right, up, fwd], tilt } holds it up in front of a reader, face toward them.
  async sv_sheet(V, p) {
    const g = new THREE.Group(), [w, h] = p.size, d = p.data;
    const map = await V.R.assets.texture(`assets/swamp/tex/${d.tex}.webp`, { srgb: true });
    const bump = await V.R.assets.texture(`assets/swamp/tex/${d.tex}_n.webp`, {}).catch(() => null);
    const geo = new THREE.PlaneGeometry(w, h, 16, 20), P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) / w, v = P.getY(i) / h;
      P.setZ(i, (Math.abs(u) * 0.06 + Math.abs(v - 0.14) * 0.025 + Math.abs(v + 0.2) * 0.025 + noise(u * 5, v * 5, 3) * 0.012 + (u > 0.25 && v > 0.25 ? (u - 0.25) * (v - 0.25) * 1.4 : 0)) * w * 1.6);
    }
    geo.computeVertexNormals();
    const fin = m => V.R.surface?.(m, { finish: { kind: 'paper', wear: 0.1, weather: 0.2, imperfect: 0.4 } }) || m;
    const front = new THREE.Mesh(geo, fin(new THREE.MeshStandardMaterial({ map, normalMap: bump, roughness: 0.82, color: d.tint || '#d8d0c0' })));
    const back = new THREE.Mesh(geo, fin(new THREE.MeshStandardMaterial({ color: '#a89878', normalMap: bump, roughness: 0.9, side: THREE.BackSide })));
    front.receiveShadow = back.receiveShadow = true; front.castShadow = true; g.add(front, back);
    const X = V3(), Y = V3(), Z = V3(); let t = 0;
    g.userData.update = (dt, pr) => {
      const H = pr.data.held, a = H && V.g.actor(H.on);
      g.userData.fixed = !!a; if (!a) return;
      t += dt; const c = Math.cos(a.yaw), s = Math.sin(a.yaw), k = (H.tilt ?? 0.7) + Math.sin(t * 1.7) * 0.015;
      X.set(-c, 0, s); Z.set(-s, k, -c).normalize(); Y.crossVectors(Z, X);
      g.quaternion.setFromRotationMatrix(m4.makeBasis(X, Y, Z)); g.position.fromArray(a.at(...H.at));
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
