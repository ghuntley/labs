// Mega Maid: transformation out of Spaceball One, the vacuum cleaner, and her demise.
import * as THREE from '../gfx/three.js';
import { rig } from './rig.js';
import { DECALS } from './marks.js';
import { F, ON, bank, seg, lin } from './feel.js';
import { SU } from './surf.js';
import { glows } from './glow.js';
import { shade } from './craft.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const back = t => { const c = 1.4, q = t - 1; return t <= 0 ? 0 : t >= 1 ? 1 : 1 + (c + 1) * q * q * q + c * q * q; };

// Cut Spaceball One's spine into sections that can telescope.
const CUTS = [-610, -400, -200, 15, 245, 480];
const sliced = new Map();
function slice(geo) {
  if (sliced.has(geo)) return sliced.get(geo);
  const I = geo.index.array, P = geo.attributes.position.array, n = CUTS.length - 1, bins = Array.from({ length: n }, () => []);
  for (let i = 0; i < I.length; i += 3) {
    const a = P[I[i] * 3 + 2], b = P[I[i + 1] * 3 + 2], c = P[I[i + 2] * 3 + 2];
    if (Math.max(a, b, c) - Math.min(a, b, c) > 300) continue;   // the long inner keel
    const z = (a + b + c) / 3; let k = 0; while (k < n - 1 && z > CUTS[k + 1]) k++;
    bins[k].push(I[i], I[i + 1], I[i + 2]);
  }
  const out = bins.map(b => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(b); g.computeBoundingSphere(); return g; });
  sliced.set(geo, out); return out;
}

async function hull() {
  const R = await rig('fleet/spaceball1', { decals: DECALS.spaceball1, own: true, surf: { unit: 25, grime: 1, dao: 0.6, dust: 0, amb: 0.75 } });
  const P = R.parts, body = P.body, secs = [];
  P.jam.visible = false;
  const mesh = body.userData.mesh, geos = slice(mesh.geometry); mesh.visible = false;
  geos.forEach((g, i) => {
    const z = (CUTS[i] + CUTS[i + 1]) / 2, o = new THREE.Group(), inner = new THREE.Group(); o.position.z = z; inner.position.z = -z; o.add(inner); body.add(o);
    const m = new THREE.Mesh(g, R.mat); m.castShadow = m.receiveShadow = true; inner.add(m); secs.push({ o, inner, z, i });
  });
  const M = new THREE.Matrix4(), c = new THREE.Color();
  for (const ch of [...body.children]) {
    if (ch.isInstancedMesh && ch.visible) {
      const bins = secs.map(() => []);
      for (let i = 0; i < ch.count; i++) { ch.getMatrixAt(i, M); let k = 0; while (k < secs.length - 1 && M.elements[14] > CUTS[k + 1]) k++; bins[k].push(i); }
      bins.forEach((b, k) => {
        if (!b.length) return; const im = new THREE.InstancedMesh(ch.geometry, R.mat, b.length);
        b.forEach((i, j) => { ch.getMatrixAt(i, M); im.setMatrixAt(j, M); ch.getColorAt(i, c); im.setColorAt(j, c); });
        im.computeBoundingSphere(); secs[k].inner.add(im); R.trash.push(im);
      });
      ch.visible = false;
    } else if (ch.isMesh && ch !== mesh) ch.visible = false;
  }
  secs[secs.length - 1].inner.add(P.radar);
  return { R, secs };
}

// A twisting column of air under the nozzle.
function vortex(r0, r1, len) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 40, 24, true); g.translate(0, -len / 2, 0);
  const u = { sTime: SU.sTime, uA: { value: new THREE.Vector4(0, 1, 0, 0) } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float sTime; uniform vec4 uA; varying vec2 vUv; varying float vF;
      void main(){ vUv = uv; vec3 p = position; float t = 1. - uv.y; p.x += sin(t * 5. - sTime * 2.) * ${r0.toFixed(1)} * .5 * t; p.z += cos(t * 4. - sTime * 1.7) * ${r0.toFixed(1)} * .5 * t;
        vec4 mv = modelViewMatrix * vec4(p, 1.); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float sTime; uniform vec4 uA; varying vec2 vUv; varying float vF;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float n(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = mod(i.x, w), b = mod(i.x + 1., w); return mix(mix(h(vec2(a, i.y)), h(vec2(b, i.y)), f.x), mix(h(vec2(a, i.y + 1.)), h(vec2(b, i.y + 1.)), f.x), f.y); }
      void main(){ float t = uA.z; vec2 q = vec2(vUv.x * 12. + vUv.y * 6. + sTime * .8, vUv.y * 5. - t);
        float v = n(q, 12.) * .6 + n(q * vec2(2., 2.3) + 7., 24.) * .4;
        float a = smoothstep(.25, .85, v) * smoothstep(0., .5, vF) * smoothstep(0., .35, vUv.y) * smoothstep(1., .93, vUv.y) * uA.x;
        vec3 c = mix(vec3(.75, .85, 1.), vec3(1.), v) * 1.3;
        gl_FragColor = vec4(c, a * .55); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 9; mesh.frustumCulled = false; mesh.userData.u = u; return mesh;
}

function fireball() {
  const u = { sTime: SU.sTime, uA: { value: new THREE.Vector4() } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP; varying float vF; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vF = max(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)), 0.); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float sTime; uniform vec4 uA; varying vec3 vP; varying float vF;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5); }
      float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){ float v = n(vP * 3. + sTime) * .6 + n(vP * 7. - sTime * 1.5) * .4; float k = clamp(vF * 1.3 + (v - .5) * 1.2 - uA.y * .8, 0., 1.);
        vec3 c = mix(vec3(.6, .08, .02), vec3(1., .5, .12), smoothstep(.1, .5, k)); c = mix(c, vec3(1., .95, .8), smoothstep(.55, 1., k));
        gl_FragColor = vec4(c * k * uA.x * 4., 1.); }`,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), m); mesh.renderOrder = 12; mesh.userData.u = u; return mesh;
}

export async function megamaid(V, p) {
  const R = await rig('fleet/megamaid', { decals: DECALS.megamaid, own: true, lod: p?.o?.lod, lodK: 6, surf: { unit: 20, grime: 0.8, dao: 0.6, dust: 0, amb: 1.1, relief: 0.6 } });
  const P = R.parts, root = new THREE.Group(), fig = new THREE.Group(); root.add(fig); fig.add(R.root);
  const S = bank({ morph: F.morphS, vacuum: 0.8, bag: 1.5, sw: [0.5, 0.12], damage: 1, explode: F.explodeS, glow: 0.4, lights: 0.4, look: 1, nod: 1 });
  let H = null, loading = null, dead = false;
  const needHull = () => (loading ||= hull().then(h => { if (dead) { h.R.dispose(); return; } H = h; fig.add(h.R.root); }));
  if ((p?.st?.morph ?? 1) < 1) await needHull();

  const mk = R.md.meta.marks, noz = V3(...mk.nozzle).sub(R.md.origin('vac'));
  const vx = [vortex(55, 260, 900), vortex(35, 150, 800)]; vx.forEach(v => { v.position.copy(noz); v.visible = false; P.vac.add(v); });
  const fbs = [[0, 0, 0, 1, 0], [40, 220, 30, 0.6, 0.06], [-50, -240, 40, 0.7, 0.1]].map(([x, y, z, k, d]) => { const f = fireball(); f.position.set(x, y, z); f.visible = false; f.userData.k = k; f.userData.d = d; root.add(f); return f; });
  // the bag swells across the handle, not along it
  const bagQ = new THREE.Quaternion().setFromUnitVectors(V3(0, -1, 0), V3(...R.md.meta.axis));
  const bagMesh = P.bag.userData.mesh; bagMesh.quaternion.copy(bagQ).invert(); P.bag.quaternion.copy(bagQ);

  // pieces that fly apart
  const r = rnd(77), bits = [];
  for (const n of ['torso', 'hips', 'head', 'shL', 'shR', 'armL', 'armR', 'foreL', 'foreR', 'pepF', 'pepL', 'pepB', 'pepR', 'sk0', 'sk1', 'sk2', 'sk3', 'apron', 'legL', 'legR', 'vac', 'chunk0', 'chunk1', 'chunk2', 'chunk3', 'chunk4', 'chunk5']) {
    const o = R.md.origin(n), d = V3(o.x + (r() - 0.5) * 120, o.y * 0.8 + (r() - 0.5) * 120, o.z + (r() - 0.5) * 200).normalize();
    if (n === 'head') d.set(0.3, 1, 0.2).normalize();
    bits.push({ n, d: d.multiplyScalar(n.startsWith('chunk') ? 900 + r() * 600 : n === 'head' ? 900 : 350 + r() * 450), w: V3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(n === 'head' ? 1.5 : 5) });
  }
  const embers = glows(Array.from({ length: 14 }, (_, i) => ({ p: [(r() - 0.5) * 160, -300 + r() * 520, 70 + r() * 30], c: [1, 0.5, 0.15], s: 30 + r() * 40, ch: 0, blink: 0.7 + r(), k: 1.5 })));
  embers.visible = false; fig.add(embers);

  const at = (n, x = 0, y = 0, z = 0) => { const o = P[n], b = o.userData.rest; o.position.set(b.x + x, b.y + y, b.z + z); return o; };
  const rot = (n, x = 0, y = 0, z = 0) => { P[n].rotation.set(x, y, z); return P[n]; };
  const sc = (n, k) => { P[n].visible = k > 0.01; P[n].scale.setScalar(Math.max(k, 0.01)); };
  let flow = 0;

  return {
    root, rig: R,
    update(dt, p, V) {
      S.step({ morph: 1, lights: 1, ...p.st }, dt);
      const t = V.time, u = S.morph, e = S.explode;
      for (const b of bits) { at(b.n); rot(b.n); P[b.n].scale.setScalar(1); P[b.n].visible = true; }
      rot('spikes'); P.spikes.scale.setScalar(1); P.spikes.visible = true;

      // ---- transformation
      const stand = seg(u, 0.5, 0.74);
      fig.rotation.x = -Math.PI / 2 * (1 - stand);
      if (u < 0.7 && !H) needHull();
      if (H) {
        H.R.root.visible = u < 0.66;
        if (H.R.root.visible) {
          H.R.root.rotation.x = Math.PI / 2;
          const tel = seg(u, 0.02, 0.22), open = seg(u, 0.12, 0.3), peel = seg(u, 0.3, 0.5);
          H.R.chan[1] = 1 - seg(u, 0, 0.1);
          // sections draw together, swing out like opening petals, then fold down into the body
          H.secs.forEach((s, i) => {
            const k = seg(u, 0.34 + i * 0.04, 0.48 + i * 0.04), side = i % 2 ? 1 : -1, mid = i - 2;
            const out = open * (1 - k);
            s.o.position.set(side * out * (70 + 30 * Math.abs(mid)), -out * 50 - k * 20, s.z * (1 - tel * 0.45) * (1 - k * 0.5));
            s.o.rotation.set(0, side * out * 0.5 * Math.sign(mid || 1), side * (tel * 0.2 + out * 0.9));
            s.o.scale.setScalar(Math.max(0.01, 1 - k * k)); s.o.visible = k < 0.99;
          });
          const f = H.R.parts.fore, a = H.R.parts.aft;
          f.position.set(0, -peel * 60, 540 - tel * 230 - peel * 200); f.rotation.x = open * 0.25 + peel * 1.3; f.scale.setScalar(Math.max(0.01, 1 - peel * peel)); f.visible = peel < 0.99;
          a.position.set(0, -peel * 60, -700 + tel * 300 + peel * 200); a.rotation.x = -open * 0.25 - peel * 1.3; a.scale.setScalar(Math.max(0.01, 1 - peel * peel)); a.visible = peel < 0.99;
        }
      }
      R.root.visible = u > 0.1;
      if (u < 1) {
        const core = seg(u, 0.12, 0.28);
        sc('torso', core); sc('hips', core);
        P.torso.scale.set(0.6 + 0.4 * core, Math.max(0.01, core), 0.6 + 0.4 * core);
        for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
          const sh = back(lin(u, 0.14, 0.3)), ar = seg(u, 0.26, 0.46), fo = seg(u, 0.34, 0.5);
          at('sh' + n, -s * (1 - sh) * 70, -(1 - sh) * 40); rot('sh' + n, 0, 0, -s * (1 - sh) * 1.3);
          sc('arm' + n, seg(u, 0.24, 0.36)); at('arm' + n, -s * (1 - ar) * 60, -(1 - ar) * 60);
          rot('arm' + n, (1 - ar) * 0.3, 0, s * Math.sin(ar * Math.PI) * 0.9 - s * (1 - ar) * 0.2);
          rot('fore' + n, -(1 - fo) * 2.4);
          const lg = seg(u, 0.36, 0.52); at('leg' + n, 0, (1 - lg) * 170); sc('leg' + n, seg(u, 0.34, 0.42));
        }
        for (let i = 0; i < 4; i++) {
          const k = seg(u, 0.3 + i * 0.03, 0.48 + i * 0.03), o = P['sk' + i].userData.rest, a = (1 - k) * 0.9;
          rot('sk' + i, -Math.sign(o.z) * a * Math.abs(o.z) / 90, 0, Math.sign(o.x) * a * Math.abs(o.x) / 110); sc('sk' + i, seg(u, 0.26, 0.34));
        }
        const hd = 0.45 * seg(u, 0.4, 0.52) + 0.55 * back(lin(u, 0.56, 0.74)); at('head', 0, -(1 - hd) * 150); sc('head', seg(u, 0.38, 0.46)); rot('head', (1 - seg(u, 0.6, 0.76)) * 0.5);
        sc('spikes', back(lin(u, 0.74, 0.86))); rot('spikes', 0, (1 - seg(u, 0.74, 0.88)) * 3);
        [['pepF', -1, 0], ['pepB', 1, 0], ['pepL', 0, 1], ['pepR', 0, -1]].forEach(([n, x, z], i) => { const k = back(lin(u, 0.7 + i * 0.02, 0.84 + i * 0.02)); rot(n, x * (1 - k) * 1.6, 0, z * (1 - k) * 1.6); sc(n, seg(u, 0.68, 0.74)); });
        const ap = seg(u, 0.78, 0.9); P.apron.visible = ap > 0.01; P.apron.scale.set(1, Math.max(0.01, ap), 1);
        const vc = seg(u, 0.82, 1); sc('vac', seg(u, 0.82, 0.9)); at('vac', (1 - vc) * 120, (1 - vc) * 60, -(1 - vc) * 140); rot('vac', (1 - vc) * 1.5, (1 - vc) * 3, 0);
      }

      // ---- vacuum
      const on_ = S.vacuum * (u > 0.95 ? 1 : 0) * (e > 0.05 ? 0 : 1), rev = seg(S.sw, 0.4, 0.6);
      flow += dt * (1.6 - 3.4 * rev) * (0.3 + on_);
      vx.forEach((v, i) => { v.visible = on_ > 0.01 && !p.st.noAir; v.material.uniforms.uA.value.set(on_ * (i ? 0.8 : 1), 0, flow * (i ? 1.4 : 1), 0); });
      const shakeK = ON.idle ? on_ * (V.opts?.shake ?? 1) : 0, w = t * F.vacShakeHz * 6.28;
      if (u >= 1) {
        const stroke = ON.idle ? Math.sin(t * 1.3) * on_ : 0;
        P.vac.position.x += Math.sin(w) * F.vacShakeM * shakeK; P.vac.position.y += Math.sin(w * 1.3) * F.vacShakeM * shakeK;
        P.vac.rotation.x = stroke * 0.05; P.foreR.rotation.x = stroke * 0.05;
        P.head.rotation.set(S.nod * 0.4 + on_ * 0.12 + (ON.idle ? Math.sin(t * 0.4) * 0.015 : 0), S.look * 0.8, rev * on_ * Math.sin(t * 6) * 0.05);
        P.armL.rotation.z = (ON.idle ? Math.sin(t * 0.5) * 0.02 : 0) + rev * on_ * 0.5; P.foreL.rotation.x = -rev * on_ * 0.8;
      }
      P.lever.rotation.z = -0.6 + S.sw * 1.2;
      const swell = 0.55 + S.bag * F.bagSwellK * 1.5 + (ON.idle ? Math.sin(t * 5) * 0.03 * on_ : 0);
      P.bag.scale.set(swell, 0.95 + S.bag * 0.12, swell);
      R.chan[3] = S.lights * (S.damage > 0.2 && ON.flicker ? 0.6 + 0.4 * Math.sin(t * 23) * Math.sin(t * 7) : 1) * (1 - seg(e, 0, 0.2));
      R.chan[5] = Math.max(S.glow, Math.sin(Math.min(1, S.sw) * Math.PI) * 1.5, S.sw > 0.95 ? 0.4 : 0);
      R.chan[6] = on_;

      // ---- damage and breakup
      const dmg = Math.max(S.damage, seg(e, 0, 0.3));
      R.u.uK2.value.x = dmg * 0.7; R.u.uHeat.value.setRGB(3, 0.9, 0.2).multiplyScalar(dmg * (1 - seg(e, 0.5, 1)));
      embers.visible = S.damage > 0.15 && e < 0.1; embers.userData.u.uG.value.x = S.damage;
      if (S.damage > 0 && e <= 0 && ON.idle) fig.rotation.z = Math.sin(t * 31) * 0.004 * S.damage; else fig.rotation.z = 0;
      for (let i = 0; i < 6; i++) P['chunk' + i].visible = e > 0.05;
      for (const fb of fbs) { const f = lin(e, fb.userData.d, 0.6 + fb.userData.d); fb.visible = f > 0.001 && f < 1; if (fb.visible) { fb.scale.setScalar((80 + 520 * (1 - (1 - f) ** 3)) * fb.userData.k); fb.material.uniforms.uA.value.set((1 - f * f) * (0.2 + 0.8 * (V.opts?.flash ?? 1)), f, 0, 0); } }
      if (e > 0) {
        const k = lin(e, 0.05, 1), go = 1 - (1 - k) ** 2.2;
        for (const b of bits) {
          const o = P[b.n], child = b.n.startsWith('fore') || b.n.startsWith('sh') || b.n.startsWith('arm') || b.n === 'head';
          o.position.addScaledVector(b.d, go * (child ? 0.8 : 1)); o.rotation.x += b.w.x * go; o.rotation.y += b.w.y * go; o.rotation.z += b.w.z * go;
        }
      }
      R.lod(V, p); shade(R, p, V);
    },
    dispose() { dead = true; R.dispose(); H?.R.dispose(); for (const m of [...vx, ...fbs, embers]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

export async function maidHead(V, p) {
  const R = await rig('fleet/maidHead', { own: true, lod: p?.o?.lod, surf: { unit: 8, grime: 1.2, dust: 0.5, dustC: 0xc8b088, low: 0.5, ground: p?.y || 0, relief: 0.5 } });
  R.u.uK2.value.x = 0.12;
  return { root: R.root, rig: R, dispose: R.dispose, update(dt, p, V) { R.parts.rope.visible = (p.st.rope || 0) > 0.5; R.parts.arm.visible = !p.st.noArm; R.lod(V, p); } };
}
