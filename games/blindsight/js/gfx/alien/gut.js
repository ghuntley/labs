// Inside Rorschach.
import * as THREE from '../three.js';
import { pack, release } from '../assets.js';
import { U, noiseTexture } from '../materials.js';
import { bind } from '../core/lighting.js';
import { hub } from '../core/hub.js';
import { rng, hashStr, clamp, smooth } from '../../util.js';
import { get, normals } from './codec.js';
import { rockTextures, rockMaterial, setFrame, GU } from './rock.js';
import { Soup, probe } from './grow.js';
import { GUT } from './tuning.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const SITE = {
  a: { tint: [0.95, 0.97, 1.05], gain: 2.0, ember: 0.5, look: { fog: 0x07080a, dens: 0.05, fogStart: 4, torch: 26, torchC: 0xfff0e0, exp: 1.8, vol: 1.2, haze: 1.5, vein: [1, 0.3, 0.16] }, mist: [0.5, 0.55, 0.65] },
  b: { tint: [1.08, 0.98, 0.88], gain: 2.0, ember: 0.6, look: { fog: 0x0b0806, dens: 0.05, fogStart: 4, torch: 26, torchC: 0xfff0e0, exp: 1.8, vol: 1.2, haze: 1.5 }, mist: [0.7, 0.55, 0.4] },
  c: { tint: [1.05, 0.95, 0.95], gain: 1.8, ember: 0.5, look: { fog: 0x1a0c0d, dens: 0.06, fogStart: 2, torch: 16, torchC: 0xe8eeff, exp: 1.6, vol: 1.5, haze: 2 }, mist: [1, 0.6, 0.58] },
  d: { tint: [1.05, 0.95, 0.9], gain: 1.8, ember: 0.7, look: { fog: 0x160807, dens: 0.055, fogStart: 3, torch: 18, exp: 1.6, vol: 1.4, haze: 1.8 }, mist: [1, 0.5, 0.4] },
};

function shell(pk, mat) {
  const P = get(pk, 'pos'), I0 = get(pk, 'i0'), I1 = get(pk, 'i1'), M = get(pk, 'm'), E = get(pk, 'e'), D = get(pk, 'd'), G = get(pk, 'g');
  const n = P.length / 3, N = normals(P, I0), deep = new Uint8Array(n);
  for (let i = 0; i < n; i++) { deep[i] = E[i * 4 + 3]; E[i * 4 + 3] = 255; }
  const A = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), aM: new THREE.BufferAttribute(M, 4, true), aTan: new THREE.BufferAttribute(deep, 1, true),
    bakeE: new THREE.BufferAttribute(E, 4, true), bakeD: new THREE.BufferAttribute(D, 3, true), bakeG: new THREE.BufferAttribute(G, 3, true) };
  const split = I => {
    const out = new Map();
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, k = Math.floor(P[a] / GUT.chunkM) + ',' + Math.floor(P[a + 2] / GUT.chunkM);
      let l = out.get(k); if (!l) out.set(k, l = []); l.push(I[t], I[t + 1], I[t + 2]);
    }
    return out;
  };
  const c0 = split(I0), c1 = split(I1), root = new THREE.Group(), chunks = [];
  const geo = (list, box) => {
    const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]);
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(list) : Uint16Array.from(list), 1));
    g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return g;
  };
  const v = V3();
  for (const [k, list] of c0) {
    const box = new THREE.Box3(); for (const i of list) box.expandByPoint(v.fromArray(P, i * 3)); box.expandByScalar(0.5);
    const hi = geo(list, box), lo = c1.has(k) ? geo(c1.get(k), box) : hi;
    const m = new THREE.Mesh(hub.level >= 2 ? hi : lo, mat); m.receiveShadow = true; m.castShadow = true; m.matrixAutoUpdate = false; m.name = 'gut';
    root.add(m); chunks.push({ m, hi, lo, box });
  }
  return { root, chunks, P, N, M, E, deep };
}

// Leaves peeling off the strata, ribs across the passage, strands slung under the vaults.
function growths(S, L, pk, r) {
  const soups = new Map(), G = L.net, hit = probe(S.P, S.N), dens = [0, 0.3, 0.6, 1, 1.3][hub.level];
  const at = p => { const k = Math.floor(p.x / GUT.chunkM) + ',' + Math.floor(p.z / GUT.chunkM); let s = soups.get(k); if (!s) soups.set(k, s = new Soup()); return s; };
  const tilt = V3(...pk.tilt).normalize(), nv = S.P.length / 3, Y = V3(0, 1, 0);
  const clear = p => G.sdf(p.x, p.y, p.z, false) > -0.4;
  const hi = hub.level >= 3;
  // clusters of shingled leaves, each rooted in the wall and lifting along one edge
  const want = Math.round(260 * dens);
  for (let k = 0, made = 0; k < want * 8 && made < want; k++) {
    const i = Math.floor(r() * nv); if (S.M[i * 4] > 90 || S.M[i * 4 + 1] > 110 || S.deep[i] > 80) continue;
    const n = V3().fromArray(S.N, i * 3), p = V3().fromArray(S.P, i * 3);
    if (Math.abs(n.dot(tilt)) > 0.7) continue;
    const A = V3().crossVectors(tilt, n).normalize(), B = V3().crossVectors(n, A).multiplyScalar(r() < 0.5 ? 1 : -1);
    const soup = at(p), cnt = 3 + Math.floor(r() * 5), big = r.range(0.7, 1.6);
    for (let s = 0; s < cnt; s++) {
      const len = big * r.range(0.6, 1.2), wid = len * r.range(0.22, 0.4), lift = r.range(0.05, 0.16) * big, ph = r() * 9;
      const o = p.clone().addScaledVector(B, (s - cnt / 2) * wid * 0.55).addScaledVector(A, r.range(-0.5, 0.5) * big);
      // follow the wall under each leaf
      const h = hit(o.clone().addScaledVector(n, 0.8), n.clone().negate(), 2); if (!h) continue;
      const q0 = h.p, nn = h.n.clone().lerp(n, 0.5).normalize();
      if (!clear(q0.clone().addScaledVector(nn, lift))) continue;
      const jag = Array.from({ length: 9 }, () => r.range(0.7, 1.1));
      soup.grid(8, 3, (u, v, q) => {
        const x = (u - 0.5) * 2, edge = Math.pow(Math.max(0, 1 - x * x), 0.6) * jag[Math.round(u * 8)];
        const w = v * wid * edge, hh = -0.12 + (lift + 0.12) * Math.pow(v, 1.6) * (0.3 + 0.7 * edge) + Math.sin(u * 7 + ph) * 0.02 * v;
        const ax = x * len * 0.5;
        q[0] = q0.x + A.x * ax + B.x * w + nn.x * hh; q[1] = q0.y + A.y * ax + B.y * w + nn.y * hh; q[2] = q0.z + A.z * ax + B.z * w + nn.z * hh;
        q[3] = 0; q[4] = 0; q[5] = 0.25 + 0.75 * v; q[6] = 0.8;
      }, false, true);
    }
    made++;
  }
  // ribs: bundles of sinew half sunk in the wall
  for (const l of G.links) {
    if (l.b.k === 'beyond') continue;
    for (let d = l.a.r + 1.5; d < l.len - l.b.r - 1; d += r.range(3, 7)) {
      const c = G.along(l.a.k, l.b.k, d / l.len), o = V3(c.x, c.y, c.z), f = V3(Math.sin(c.yaw), 0, Math.cos(c.yaw)), sx = V3(f.z, 0, -f.x);
      const a0 = r() * 6.28, span = r.range(1.8, 4.2), skew = r.range(-1, 1), th = r.range(0.1, 0.22), bundle = hi ? 1 + Math.floor(r() * 3) : 1;
      for (let b = 0; b < bundle; b++) {
        const pts = [], tb = th * (1 - b * 0.3);
        for (let j = 0; j <= 12; j++) {
          const u = j / 12, a = a0 + span * u, dir = sx.clone().multiplyScalar(Math.cos(a)).addScaledVector(Y, Math.sin(a));
          const h = hit(o.clone().addScaledVector(f, skew * (u - 0.5) * 2 + b * th * 2.2 + Math.sin(u * 5 + b) * 0.1), dir, 6); if (!h) break;
          const q = h.p.addScaledVector(dir, tb * (0.1 + 1.5 * Math.pow(Math.abs(u - 0.5) * 2, 3)));
          for (let z = 0; z < 4 && !clear(q); z++) q.addScaledVector(dir, 0.15);
          pts.push(q);
        }
        if (pts.length < 8) continue;
        const cur = new THREE.CatmullRomCurve3(pts).getPoints(hi ? 28 : 14), ph = r() * 9;
        at(o).tube(cur, hi ? 8 : 5, (u, a) => tb * (0.55 + 0.6 * Math.sin(u * Math.PI)) * (1 + 0.18 * Math.sin(u * 50 + ph) + 0.2 * Math.sin(u * 13 + ph)) * (1 + 0.15 * Math.cos(a * 3 + u * 8)),
          u => [0, 0.6, 0.5 + 0.5 * Math.sin(u * Math.PI), 0.8]);
      }
    }
  }
  // strands slung under the vaults of chambers
  for (const nd of G.list) {
    if (nd.k === 'entry') continue;
    const cnt = Math.round(nd.r * 2.5 * dens), o = V3(nd.x, nd.y, nd.z);
    for (let k = 0; k < cnt; k++) {
      const a = r() * 6.28, e = r.range(0.6, 1.3), dir = V3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      const h = hit(o, dir, nd.r * 2); if (!h) continue;
      const a2 = a + r.range(-0.9, 0.9), e2 = e - r.range(0.4, 0.9), d2 = V3(Math.cos(a2) * Math.cos(e2), Math.sin(e2), Math.sin(a2) * Math.cos(e2)), h2 = hit(o, d2, nd.r * 2); if (!h2) continue;
      const mid = h.p.clone().lerp(h2.p, 0.5); mid.y -= r.range(0.2, 0.8); if (mid.y < nd.y + 1.6 || (nd.k === 'bell' && mid.distanceTo(o) < 3.6)) continue;
      const th = r.range(0.03, 0.1) * (nd.r > 6 ? 1.8 : 1), pts = new THREE.QuadraticBezierCurve3(h.p.clone().addScaledVector(dir, 0.4), mid, h2.p.clone().addScaledVector(d2, 0.4)).getPoints(14);
      at(o).tube(pts, 6, (u, an) => th * (0.6 + 2.5 * Math.pow(Math.abs(u - 0.5) * 2, 3)) * (1 + 0.2 * Math.sin(an * 2 + u * 20)), u => [0, 1, 0.4 + 0.6 * Math.sin(u * Math.PI), 0.8]);
    }
  }
  return [...soups.values()].filter(s => s.n).map(s => s.geometry());
}

function dashes(pk) {
  const P = get(pk, 'dp'); if (!P) return null;
  const N = get(pk, 'dn'), D = get(pk, 'du'), step = hub.level >= 3 ? 1 : hub.level === 2 ? 2 : 3, n = Math.floor(P.length / 3 / step);
  const g = new THREE.SphereGeometry(1, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2); g.rotateX(Math.PI / 2); g.scale(GUT.dashLenM * 0.7, GUT.dashRadM * 1.3, GUT.dashRadM * 1.2);
  const ph = new Float32Array(n);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTime: U.uTime, uGut: U.uGut, uGlowC: GU.uGlowC, uRockK: GU.uRockK });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPh; varying float vPh; varying float vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPh = aPh; vFace = abs(normal.z);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec4 uGut, uRockK; uniform vec3 uGlowC; varying float vPh; varying float vFace;')
      .replace('#include <color_fragment>', `{ float w = .5 + .5*sin(vPh*.5 - uTime*(.9 + uGut.x*3.)); float fl = fract(sin(floor(vPh*7.)*91.7)*437.5);
        vec3 milk = mix(uGlowC, vec3(1., .82, .78), .35*vFace);
        diffuseColor.rgb = milk*${GUT.dashGain.toFixed(2)}*(.25 + .75*vFace*vFace)*(.45 + .55*w)*(.6 + .6*fl)*(1. + uGut.x*1.5*uRockK.w); }`);
  };
  mat.customProgramCacheKey = () => 'alien-dash';
  const im = new THREE.InstancedMesh(g, mat, n), M = new THREE.Matrix4(), x = V3(), y = V3(), z = V3(), p = V3();
  for (let i = 0; i < n; i++) {
    const k = i * step; p.fromArray(P, k * 3); z.set(N[k * 6], N[k * 6 + 1], N[k * 6 + 2]).normalize(); x.set(N[k * 6 + 3], N[k * 6 + 4], N[k * 6 + 5]);
    y.crossVectors(z, x); if (y.lengthSq() < 1e-6) y.set(0, 1, 0).cross(z); y.normalize(); x.crossVectors(y, z);
    // dashes lie across the row
    M.makeBasis(y, x.clone().negate(), z).setPosition(p.addScaledVector(z, 0.01)); im.setMatrixAt(i, M); ph[i] = D[k];
  }
  g.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1));
  im.computeBoundingSphere(); im.frustumCulled = false;
  return im;
}

// Drifting banks of mist, lit by the baked light where they hang.
function mist(L, S, site, r) {
  const G = L.net, n = [0, 30, 70, 140, 180][hub.level], pos = [], col = [];
  const nv = S.P.length / 3;
  for (let i = 0; i < n; i++) {
    const l = G.links[Math.floor(r() * G.links.length)], c = G.along(l.a.k, l.b.k, r());
    const p = V3(c.x + r.range(-1, 1) * c.r * 0.6, c.y + r.range(-0.8, 0.5) * c.r * 0.6, c.z + r.range(-1, 1) * c.r * 0.6);
    pos.push(p.x, p.y, p.z, r.range(2, 4.5)); col.push(r(), r(), 0, 0);
  }
  const g = new THREE.InstancedBufferGeometry(); g.copy(new THREE.PlaneGeometry(2, 2)); g.instanceCount = n;
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(pos), 4));
  const C = new THREE.InstancedBufferAttribute(new Float32Array(col), 4); g.setAttribute('iC', C);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, tN: { value: noiseTexture() }, uC: { value: new THREE.Color(...site.mist) }, uA: { value: GUT.mistAlpha }, uTorch: GU.uTorch, uGut: U.uGut },
    vertexShader: `attribute vec4 iP, iC; uniform float uTime; uniform vec4 uTorch; varying vec2 vUv; varying vec4 vC; varying float vK;
      void main(){ vUv = uv; vC = iC; vec3 p = iP.xyz + vec3(sin(uTime*.07 + iC.x*40.), sin(uTime*.05 + iC.y*30.)*.4, cos(uTime*.06 + iC.y*50.))*${(GUT.mistDriftMps * 6).toFixed(2)};
        vec4 mv = viewMatrix*vec4(p, 1.); float d = -mv.z; vK = smoothstep(1., 4., d)*(1. - smoothstep(18., 30., d));
        float a = iC.x*6.28 + uTime*.03; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a))*position.xy; mv.xy += q*iP.w; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D tN; uniform vec3 uC; uniform float uA, uTime; uniform vec4 uGut; varying vec2 vUv; varying vec4 vC; varying float vK;
      void main(){ vec2 q = vUv*2. - 1.; float f = max(1. - dot(q, q), 0.);
        float n = texture2D(tN, vUv*.6 + vC.xy + uTime*.01).r*texture2D(tN, vUv*1.3 - vC.yx - uTime*.013).g*2.2;
        gl_FragColor = vec4((uC*(.25 + vC.z*3.) + vec3(1.,.2,.1)*uGut.x*.5)*f*f*n*uA*vK, 1.); }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 6;
  return { m, C, pos, n };
}

export async function loadGut(L, ctx) {
  const id = SITE[L.lookName] ? L.lookName : 'a', site = SITE[id], file = `alien/gut_${id}.bin`;
  const [pk, tx] = await Promise.all([pack(file), rockTextures()]);
  const r = rng(hashStr('alien' + id));
  const root = new THREE.Group(); root.name = 'rorschach';
  const own = [];
  const wall = rockMaterial(tx); own.push(wall);
  const h = { id: `rorschach.${id}`, pk: { baked: { default: pk.lit }, v: {} }, variant: { name: 'default' }, root, tagged: {}, pieces: [], lights: [], hooks: {}, data: {}, replace: 'all',
    keep: { items: it => !!it.tag || it.m === 'hatch' || it.m === 'beacon' }, look: { ...site.look }, fx: [] };
  const Lt = hub.services.light;
  if (Lt?.apply) h.bake = await Lt.apply(h, {});
  if (h.bake) bind(wall, { mode: 'vertex', scale: pk.top, groups: pk.groups.length > 0, lean: hub.level < 2 });
  const S = shell(pk, wall); root.add(S.root); h.hooks.gut = S.root;

  const gm = rockMaterial(tx, { growth: true, layer: 0, tile: 1.8, relief: 0.5 }); own.push(gm);
  if (h.bake) bind(gm, { mode: 'volume', lean: hub.level < 2 });
  const grown = growths(S, L, pk, r).map(g => { const m = new THREE.Mesh(g, gm); m.receiveShadow = true; m.castShadow = true; m.matrixAutoUpdate = false; root.add(m); return m; });
  const dm = dashes(pk); if (dm) { root.add(dm); own.push(dm.material); }
  const mi = mist(L, S, site, r); root.add(mi.m); own.push(mi.m.material);
  if (h.bake?.provider) {
    const { makeSample } = await import('../core/lighting.js'), s = makeSample(), p = V3();
    for (let i = 0; i < mi.n; i++) { h.bake.provider.sample(p.fromArray(mi.pos, i * 4), s); mi.C.setZ(i, Math.min(1.5, (s.sh[0] + s.sh[1] + s.sh[2]) / 3 + s.keys.reduce((a, k) => a + k.col[0] * 0.1, 0))); }
  }

  const activate = () => {
    setFrame(pk.tilt); GU.uGlowC.value.setRGB(...pk.glow); GU.uRockTint.value.setRGB(...site.tint);
    GU.uRockK.value.set(site.gain, site.ember, pk.helix, 0.35 + 0.65 * (hub.comfort.flash ?? 1));
  };
  activate();
  h.built = () => activate();
  const R = ctx.R;
  h.update = (dt, t) => {
    const c = R.cam.position;
    for (const k of S.chunks) {
      const d = k.box.distanceToPoint(c); k.m.visible = d < GUT.farM;
      k.m.geometry = hub.level >= 3 ? (d < GUT.lodM ? k.hi : k.lo) : hub.level === 2 && d < 8 ? k.hi : k.lo;
    }
    for (const m of grown) m.visible = m.geometry.boundingBox.distanceToPoint(c) < GUT.growFarM;
    const on = R.torch.visible ? R.torchI * R.torchK : 0;
    GU.uTorch.value.set(c.x, c.y, c.z, on > 0 ? 1 : 0); GU.uTorchC.value.copy(R.torch.color).multiplyScalar(on * GUT.torchBounce);
  };
  h.dispose = () => {
    for (const k of S.chunks) { k.hi.dispose(); k.lo.dispose(); }
    root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    own.forEach(m => m.dispose()); h.bake?.dispose?.(); release(file);
  };
  return h;
}
