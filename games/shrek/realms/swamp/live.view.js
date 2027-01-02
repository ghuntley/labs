// Runtime pieces for the swamp chapters, driven by prop.state and prop.data.
import * as THREE from '../../vendor/three.module.min.js';
import { random, noise } from '../../engine/math.js';

const V3 = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const a1 = V3(), a2 = V3(), a3 = V3(), a4 = V3(), m4 = new THREE.Matrix4();
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return [c.getContext('2d'), t]; };

// A point given as [x, y, z], or { on: actorId, at: socket | bone, off: [right, up, fwd], palm }.
// With `palm` a hand's grip socket wins over its wrist bone.
function anchor(V, A, out) {
  if (!A) return null;
  if (Array.isArray(A)) return out.fromArray(A);
  const a = V.g.actor(A.on), f = a && V.figure(a); if (!f) return null;
  const n = (A.palm ? f.socket(A.at) : f.bones?.[A.at]) || f.socket(A.at); if (!n) return null;
  n.getWorldPosition(out);
  if (A.off) { const [r, u, w] = A.off, c = Math.cos(a.yaw), s = Math.sin(a.yaw); out.x += -c * r + s * w; out.y += u; out.z += s * r + c * w; }
  return out;
}

// A small pool of additive, camera-facing motes or soft wisps.
function motes(n, color, size, o = {}) {
  const geo = new THREE.BufferGeometry(), P = new Float32Array(n * 3), A = new Float32Array(n * 2), S = Array.from({ length: n }, () => ({ t: 1, life: 1, v: [0, 0, 0], s: 1 }));
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aA', new THREE.BufferAttribute(A, 2));
  const mat = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(o.gain ?? 3) }, uS: { value: 400 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec2 aA; uniform float uS; varying float vA; void main(){ vA = aA.x; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = min(400., aA.y * uS / max(.1, -mv.z)); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; float f = ${o.soft ? 'smoothstep(1., 0., d); f *= f;' : 'max(0., 1. - d); f = f * f * f + .15 * f;'} gl_FragColor = vec4(uC * f * vA, 1.); }` });
  const obj = new THREE.Points(geo, mat); obj.frustumCulled = false; obj.userData.noGi = true;
  const sz = new THREE.Vector2();
  obj.onBeforeRender = (rr, sc, cam) => { rr.getDrawingBufferSize(sz); mat.uniforms.uS.value = sz.y * cam.projectionMatrix.elements[5] * 0.5; };
  let i = 0;
  return { obj,
    add(x, y, z, vx, vy, vz, life) { const s = S[i]; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; s.v[0] = vx; s.v[1] = vy; s.v[2] = vz; s.t = 0; s.life = life; s.s = 0.6 + ((i * 0.618) % 1) * 0.8; i = (i + 1) % n; },
    step(dt, t = 0) {
      for (let k = 0; k < n; k++) {
        const s = S[k]; if (s.t >= s.life) { A[k * 2] = 0; A[k * 2 + 1] = 0; continue; }
        s.t += dt; const u = Math.min(1, s.t / s.life);
        P[k * 3] += (s.v[0] + (o.soft ? Math.sin(t * 1.3 + k) * 0.25 : 0)) * dt; P[k * 3 + 1] += s.v[1] * dt; P[k * 3 + 2] += (s.v[2] + (o.soft ? Math.cos(t * 1.1 + k * 2) * 0.25 : 0)) * dt;
        A[k * 2] = o.soft ? Math.sin(u * Math.PI) : (1 - u) * (0.6 + 0.4 * Math.sin(s.t * 20 + k));
        A[k * 2 + 1] = size * s.s * (o.soft ? 0.5 + u * 1.3 : 1 - u * 0.6);
      }
      geo.attributes.position.needsUpdate = geo.attributes.aA.needsUpdate = true;
    } };
}

// A flame that travels with whatever carries it: a camera-facing tongue of fire with a soft glow and a few sparks.
function carriedFlame(k) {
  const g = new THREE.Group(), U = { uT: { value: 0 }, uLean: { value: 0 }, uS: { value: new THREE.Vector2(0.5 * k, 0.75 * k) } };
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const flame = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform vec2 uS; varying vec2 vU; void main(){ vU = uv; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
      vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); vec3 rt = normalize(cross(up, vec3(0., 0., 1.)));
      c.xyz += rt * position.x * uS.x * 2. + up * (position.y - .2) * uS.y * 1.4; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform float uT, uLean; varying vec2 vU;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float y = (vU.y - .2) / .72, x = (vU.x - .5) * 4. - uLean * max(y, 0.) * 1.2;
        float w = n(vec2(x * 2.2, y * 3. - uT * 4.5)) * .65 + n(vec2(x * 5., y * 7. - uT * 7.)) * .35;
        x += (w - .5) * 1.3 * (.3 + y);
        float body = (1. - abs(x) / (.62 * sin(clamp(y * 1.25 + .18, 0., 1.) * 3.1416) + .02)) - y * .9 + (w - .5) * 1.1 * y;
        body *= smoothstep(-.12, .08, y);
        float f = clamp(body, 0., 1.);
        vec3 c = mix(vec3(1., .22, .03), vec3(1., .62, .18), smoothstep(.1, .6, f)); c = mix(c, vec3(1., .85, .5), smoothstep(.7, 1., f));
        vec2 q = (vU - vec2(.5, .38)) * vec2(1., 1.05); float halo = max(0., 1. - length(q) * 2.6);
        gl_FragColor = vec4(c * smoothstep(0., .5, f) * (1.1 + f * 1.5) + vec3(1., .45, .12) * halo * halo * .35, 1.); }` }));
  flame.frustumCulled = false; flame.userData.noGi = true; g.add(flame);
  const sparks = motes(14, '#ff9a40', 0.035, { gain: 3 }); g.add(sparks.obj);
  const r = random(5), last = V3(), vel = V3(), rt = V3(); let acc = 0, init = false;
  flame.onBeforeRender = (rr, sc, cam) => { rt.setFromMatrixColumn(cam.matrixWorld, 0); U.uLean.value = THREE.MathUtils.clamp(-vel.dot(rt) * 0.35, -0.8, 0.8); };
  return { obj: g, step(dt, p) {
    if (init && dt > 0) { a4.subVectors(p, last).divideScalar(dt); if (a4.length() < 12) vel.lerp(a4, Math.min(1, dt * 6)); }
    last.copy(p); init = true; flame.position.copy(p); U.uT.value += dt;
    for (acc += dt * 9; acc >= 1; acc--) sparks.add(p.x + (r() - 0.5) * 0.1, p.y + 0.2 * k, p.z + (r() - 0.5) * 0.1, (r() - 0.5) * 0.6, 0.8 + r() * 0.8, (r() - 0.5) * 0.6, 0.5 + r() * 0.6);
    sparks.step(dt);
  } };
}

export const make = {
  // A modelled tool held in a hand and aimed at what it works on.
  // data: { model, hand: anchor, tip: anchor, dir, len, face: [x,y,z] | anchor, pin: 'tip' | 'hand', stretch, flame }
  // With `flame` (a scale) fire burns at the tip while state > 0. `carried` keeps that flame on a moving tip. `k` scales the model.
  async sv_tool(V, p) {
    const g = new THREE.Group(), m = await V.model(p.data.model, { size: p.size, data: {} }); g.add(m);
    if (p.data.k) m.scale.multiplyScalar(p.data.k);
    const own = p.data.carried && p.data.flame ? carriedFlame(p.data.flame) : null, root = own ? new THREE.Group() : g;
    if (own) { root.add(g, own.obj); root.userData.fixed = true; root.userData.noGi = true; }
    g.userData.fixed = true; let fire = null;
    const out = () => { fire?.stop(); fire = null; if (own) own.obj.visible = false; };
    g.addEventListener('removed', out);
    root.userData.update = (dt, pr) => {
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
      if (own) { own.obj.visible = pr.state > 0; if (own.obj.visible) own.step(dt, a1.copy(g.position).addScaledVector(y, len)); }
      else if (d.flame) {
        if (pr.state > 0 && !pr.gone) { const pos = a1.copy(g.position).addScaledVector(y, len).toArray(); if (fire) fire.set({ pos }); else fire = V.fx.emit('torch', { pos, scale: d.flame, light: false }); }
        else out();
      }
    };
    return root;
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
  // data.held: { on: actorId, at: [right, up, fwd], tilt, out, hand } holds it up in front of a reader, face toward them.
  // `out` turns its face outward and `turn` swings it aside. With `hand` it hangs from that hand, shifted by `at` in sheet widths and heights.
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
      g.scale.setScalar(pr.scale || 1);
      t += dt; const yw = a.yaw + (H.turn || 0), c = Math.cos(yw), s = Math.sin(yw), k = (H.tilt ?? 0.7) + Math.sin(t * 1.7) * 0.015, o = H.out ? -1 : 1;
      X.set(-c * o, 0, s * o); Z.set(-s * o, k, -c * o).normalize(); Y.crossVectors(Z, X);
      g.quaternion.setFromRotationMatrix(m4.makeBasis(X, Y, Z));
      if (H.hand && anchor(V, { on: H.on, at: H.hand }, g.position)) { const [r, u, f] = H.at || [0, 0.4, 0]; g.position.addScaledVector(X, r * w).addScaledVector(Y, u * h).addScaledVector(Z, f); }
      else g.position.fromArray(a.at(...H.at));
    };
    return g;
  },

  // A model carried on an actor's body, such as a broom under a witch. data: { model, on, at: [right, up, fwd], pitch, trail: { at, color, n } }
  // The trail sheds motes of light while state > 0.
  async sv_mount(V, p) {
    const g = new THREE.Group(), d = p.data, m = await V.model(d.model, { size: p.size, data: {} }); g.add(m);
    g.userData.fixed = true; g.userData.noGi = true;
    let trail = null;
    if (d.trail) { trail = motes(d.trail.n || 60, d.trail.color || '#80ff90', d.trail.size || 0.16); }
    const holder = new THREE.Group(); holder.add(g); if (trail) holder.add(trail.obj); holder.userData.fixed = true; holder.userData.noGi = true;
    const r = random(9); let acc = 0;
    holder.userData.update = (dt, pr) => {
      const D = pr.data, a = V.g.actor(D.on); g.visible = !!a && a.visible;
      if (g.visible) {
        g.position.fromArray(a.at(...(D.at || [0, 0, 0]))); g.rotation.set((D.pitch || 0) + a.pitch, a.yaw, a.roll, 'YXZ');
        if (trail && pr.state > 0) {
          acc += dt * (D.trail.rate || 50);
          const q = a.at(...(D.trail.at || [0, 0, -1]));
          for (; acc >= 1; acc--) trail.add(q[0] + (r() - 0.5) * 0.3, q[1] + (r() - 0.5) * 0.3, q[2] + (r() - 0.5) * 0.3, (r() - 0.5) * 0.5, -0.2 - r() * 0.5, (r() - 0.5) * 0.5, 0.7 + r() * 0.8);
        }
      }
      trail?.step(dt);
    };
    return holder;
  },

  // A glowing brew: a churning surface, bursting bubbles and vapour curling up. data: { r, color }. state = strength.
  sv_brew(V, p) {
    const g = new THREE.Group(), d = p.data, R = d.r || 0.48, col = new THREE.Color(d.color || '#60ff50'), r = random(4);
    g.userData.noGi = true;
    const U = { uT: { value: 0 }, uK: { value: 1 }, uC: { value: col } };
    const surf = new THREE.Mesh(new THREE.CircleGeometry(R, 32).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: U,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uT, uK; uniform vec3 uC; varying vec2 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
        void main(){ float r = length(vP) / ${R.toFixed(3)}, a = atan(vP.y, vP.x) + uT * .8 + r * 4.;
          vec2 q = vec2(cos(a), sin(a)) * r * 3.; float v = n(q * 1.5 + uT * .4) * .6 + n(q * 4. - uT * .7) * .4;
          float glow = (.25 + 1.6 * smoothstep(.35, .8, v)) * (1. - .6 * smoothstep(.6, 1., r));
          gl_FragColor = vec4(uC * glow * uK * .55 + uC * .02, 1.); }` }));
    g.add(surf);
    const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(0.9), transparent: true, opacity: 0.55 }), 12);
    bub.frustumCulled = false; g.add(bub);
    const B = Array.from({ length: 12 }, () => ({ t: r(), a: r() * 6.3, d: r() * 0.8, s: 0.03 + r() * 0.05, v: 1 + r() * 1.5 }));
    // vapour: soft camera-facing wisps
    const N = (V.R.q?.level ?? 2) < 2 ? 8 : 18, wisps = motes(N, d.color || '#60ff50', 0.6, { soft: true, gain: 0.07 });
    const sparks = motes(24, d.color || '#60ff50', 0.05, { gain: 2 });
    g.add(wisps.obj, sparks.obj);
    const sc = V3(), q = new THREE.Quaternion(); let t = 0, acc = 0, acc2 = 0;
    g.userData.update = (dt, pr) => {
      const k = Math.max(0, pr.state || 0); t += dt; U.uT.value = t; U.uK.value = k;
      B.forEach((b, i) => { b.t += dt * b.v * (0.5 + k * 0.6); if (b.t > 1) { b.t = 0; b.a = r() * 6.3; b.d = r() * 0.8; }
        const s = i / 12 < k ? b.s * (0.3 + b.t) * (0.7 + k * 0.4) : 0; sc.set(s, s, s); bub.setMatrixAt(i, m4.compose(a1.set(Math.cos(b.a) * b.d * R, -0.005, Math.sin(b.a) * b.d * R), q, sc)); });
      bub.instanceMatrix.needsUpdate = true;
      if (k > 0.02) {
        acc += dt * N * 0.45 * Math.min(1.5, k); acc2 += dt * 14 * k;
        for (; acc >= 1; acc--) { const a = r() * 6.3, o = r() * R * 0.6; wisps.add(Math.cos(a) * o, 0.1, Math.sin(a) * o, (r() - 0.5) * 0.2, 0.5 + r() * 0.4, (r() - 0.5) * 0.2, 1.6 + r() * 0.8); }
        for (; acc2 >= 1; acc2--) { const a = r() * 6.3, o = r() * R * 0.8; sparks.add(Math.cos(a) * o, 0.05, Math.sin(a) * o, (r() - 0.5) * 0.4, 0.6 + r() * 0.9, (r() - 0.5) * 0.4, 0.8 + r()); }
      }
      wisps.step(dt, t); sparks.step(dt, t);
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

  // Loose straw thrown into the air. Each rise of `state` throws a handful along data.dir; the stalks tumble down and settle.
  // data: { n, dir, spread: [r, h], floor }
  sv_chaff(V, p) {
    const d = p.data, lvl = V.R.q?.level ?? 2, N = Math.round((d.n || 260) * (lvl < 1 ? 0.25 : lvl < 3 ? 0.6 : 1)), r = random(17);
    const geo = new THREE.BoxGeometry(0.018, 0.008, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const m = new THREE.InstancedMesh(geo, mat, N); m.frustumCulled = false; m.userData.noGi = true; m.castShadow = false; m.receiveShadow = true;
    const cols = ['#b89a58', '#a08448', '#c4a868', '#8a7038'].map(c => new THREE.Color(c));
    const S = Array.from({ length: N }, (_, i) => { m.setColorAt(i, cols[i % 4]); return { on: false, rest: false, p: V3(), v: V3(), e: new THREE.Euler(), w: V3(), L: 0.12 + r() * 0.28, ph: r() * 6 }; });
    const q = new THREE.Quaternion(), sc = V3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) m.setMatrixAt(i, zero);
    const [R, H] = d.spread || [0.9, 1.8]; let next = 0, seen = 0, live = false;
    m.userData.update = (dt, pr) => {
      if (pr.state > seen) {
        const k = pr.state - seen, n = Math.round(N * Math.min(1, k)), dir = pr.data.dir || [0, 0, -1], pw = pr.data.power || 5; seen = pr.state; live = true;
        for (let j = 0; j < n; j++) {
          const s = S[next]; next = (next + 1) % N; const a = r() * 6.283, o = Math.sqrt(r()) * R, f = pw * (0.4 + r() * 0.9);
          s.on = true; s.rest = false; s.p.set(Math.cos(a) * o, 0.1 + r() * H, Math.sin(a) * o);
          s.v.set(dir[0] * f + (r() - 0.5) * 3, dir[1] * f + r() * 3, dir[2] * f + (r() - 0.5) * 3);
          s.e.set(r() * 6, r() * 6, r() * 6); s.w.set((r() - 0.5) * 18, (r() - 0.5) * 18, (r() - 0.5) * 10);
        }
      }
      if (!live) return; live = false;
      const drag = Math.exp(-2.6 * dt);
      for (let i = 0; i < N; i++) {
        const s = S[i]; if (!s.on || s.rest) continue; live = true;
        s.v.multiplyScalar(drag); s.v.y -= 3.2 * dt; s.v.x += Math.sin(s.ph += dt * 5) * 1.5 * dt;
        s.p.addScaledVector(s.v, dt); s.e.x += s.w.x * dt; s.e.y += s.w.y * dt; s.e.z += s.w.z * dt;
        if (s.p.y < 0.02) { s.p.y = 0.02; s.e.x = 0; s.e.z = 0; s.rest = true; }
        m.setMatrixAt(i, m4.compose(s.p, q.setFromEuler(s.e), sc.set(1, 1, s.L)));
      }
      m.instanceMatrix.needsUpdate = true;
    };
    return m;
  },
};
