// Inside Rorschach.
import * as THREE from '../three.js';
import { pack, release } from '../assets.js';
import { U, noiseTexture } from '../materials.js';
import { bind } from '../core/lighting.js';
import { hub } from '../core/hub.js';
import { rng, hashStr, clamp, smooth } from '../../util.js';
import { get, normals } from './codec.js';
import { rockTextures, rockMaterial, setFrame, GU } from './rock.js';
import { Soup, probe, gradient } from './grow.js';
import { GUT } from './tuning.js';
import { kitTextures, kitMaterial } from './kit.js';
import { bell, hardware, septumTextures, septumMaterial, septumGeometry, halfSeptum, webs, stacks } from './props.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const BASE = { fogStart: 6, fogMax: 0.85, torchC: 0xfff0e0, exp: 2.1, vol: 0.8, haze: 0.5, bloom: 0.08 };
export const SITE = {
  a: { tint: [0.95, 0.98, 1.05], gain: 2.0, ember: 0.5, look: { ...BASE, fog: 0x030304, dens: 0.045, torch: 26, vein: [1, 0.3, 0.16] }, mist: [0.5, 0.55, 0.65] },
  b: { tint: [1.06, 0.99, 0.92], gain: 2.0, ember: 0.6, look: { ...BASE, fog: 0x040303, dens: 0.045, torch: 26 }, mist: [0.7, 0.55, 0.4] },
  c: { tint: [1.03, 0.96, 0.96], gain: 1.8, ember: 0.5, look: { ...BASE, fog: 0x0a0505, dens: 0.05, fogStart: 4, torch: 16, torchC: 0xe8eeff, exp: 1.9, vol: 1, haze: 0.8 }, mist: [1, 0.6, 0.58] },
  d: { tint: [1.04, 0.96, 0.92], gain: 1.8, ember: 0.7, look: { ...BASE, fog: 0x080403, dens: 0.05, fogStart: 4, torch: 18, exp: 1.9, vol: 1, haze: 0.7 }, mist: [1, 0.5, 0.4] },
};

function shell(pk, mat) {
  const P = get(pk, 'pos'), I0 = get(pk, 'i0'), I1 = get(pk, 'i1'), M = get(pk, 'm'), E = get(pk, 'e'), D = get(pk, 'd'), G = get(pk, 'g');
  const LAM = get(pk, 'lam'), n = P.length / 3, N = normals(P, I0), deep = new Uint8Array(n);
  for (let i = 0; i < n; i++) { deep[i] = E[i * 4 + 3]; E[i * 4 + 3] = 255; }
  const A = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), aM: new THREE.BufferAttribute(M, 4, true), aTan: new THREE.BufferAttribute(deep, 1, true), aLam: new THREE.BufferAttribute(LAM, 1), aGrad: new THREE.BufferAttribute(gradient(P, I0, LAM), 3),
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

// Structure grown over the shell: packets of free-standing leaves, sphincters and cords.
function growths(S, L, pk, r, hit) {
  const soups = { leaf: new Map(), gut: new Map() }, G = L.net, hi = hub.level >= 3, dens = [0, 0.4, 0.7, 1, 1.2][hub.level];
  const at = (kind, p) => { const M = soups[kind], k = Math.floor(p.x / GUT.chunkM) + ',' + Math.floor(p.z / GUT.chunkM); let s = M.get(k); if (!s) M.set(k, s = new Soup()); return s; };
  const Y = V3(0, 1, 0);
  const frame = (l, d) => { const c = G.along(l.a.k, l.b.k, d / l.len), c2 = G.along(l.a.k, l.b.k, Math.min(1, (d + 0.5) / l.len)), c1 = G.along(l.a.k, l.b.k, Math.max(0, (d - 0.5) / l.len));
    const o = V3(c.x, c.y, c.z), f = V3(c2.x - c1.x, c2.y - c1.y, c2.z - c1.z).normalize(), x = V3().crossVectors(f, Y).normalize(), y = V3().crossVectors(x, f); return { o, f, x, y, r: c.r }; };
  // distance to the wall around a ring, smoothed; null where the ring opens out
  const ring = (F, n, a0 = 0, span = Math.PI * 2) => {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + span * i / n, d = F.x.clone().multiplyScalar(Math.cos(a)).addScaledVector(F.y, Math.sin(a)), h = hit(F.o, d, F.r + 2.2);
      out.push(h ? { d, t: h.t, i: h.i } : { d, t: -1 });
    }
    const t = out.map(q => q.t);
    out.forEach((q, i) => { if (q.t < 0) return; let s = 0, w = 0; for (let k = -1; k <= 1; k++) { const v = t[i + k]; if (v > 0) { s += v; w++; } } q.s = s / w; });
    return out;
  };
  const kindAt = i => (S.M[i * 4] > 110 ? 'comb' : S.M[i * 4 + 1] > 110 ? 'gut' : 'leaf');

  for (const l of G.links) {
    if (l.b.k === 'beyond') continue;
    let d = l.a.r + 0.8;
    while (d < l.len - l.b.r - 0.8) {
      const F = frame(l, d), probeHit = hit(F.o, F.x, 6) || hit(F.o, F.y, 6), kind = probeHit ? kindAt(probeHit.i) : 'leaf';
      if (kind === 'leaf') {
        // a packet of leaves: the same cut repeated, each a little turned and a little deeper
        const count = Math.round((hi ? 5 : 3) * r.range(0.8, 1.3)), gap = r.range(0.16, 0.26), a0 = r() * 6.28, span = r.range(2.5, 5.5), lobes = 2 + Math.floor(r() * 3), reach = r.range(0.2, 0.4), turn = r.range(0.04, 0.1), lean = r.range(0.25, 0.45);
        const n = hi ? 40 : 22, R0 = ring(F, n, a0, span), soup = at('leaf', F.o);
        for (let c = 0; c < count; c++) {
          const z = c * gap, env = Math.sin((c + 0.5) / count * Math.PI) * 0.6 + 0.4;
          // split the arc where the wall is missing
          let i0 = 0;
          while (i0 < n) {
            while (i0 < n && R0[i0].t < 0) i0++;
            let i1 = i0; while (i1 < n && R0[i1 + 1].t > 0) i1++;
            if (i1 - i0 >= 4) {
              const m = i1 - i0;
              soup.grid(m, 4, (u, vv, q) => {
                const v = 1 - Math.abs(vv * 2 - 1), side = vv < 0.5 ? -1 : 1;
                const R = R0[i0 + Math.round(u * m)], a = a0 + span * (i0 + u * m) / n;
                const ends = Math.sin(Math.min(1, Math.min(u, 1 - u) * 4) * Math.PI / 2);
                const wave = 0.65 + 0.35 * Math.sin(a * lobes + c * turn * 3);
                const lim = Math.max(0, R.s - (F.r - 0.4));
                const inn = Math.min(reach * env * wave, lim + 0.1) * ends;
                const rad = R.s + 0.3 - (inn + 0.3) * v, off = z + lean * v * v * env + Math.sin(a * 2 + a0) * 0.2 + side * (1 - v) * gap * 0.45 + side * 0.006;
                q[0] = F.o.x + R.d.x * rad + F.f.x * off; q[1] = F.o.y + R.d.y * rad + F.f.y * off; q[2] = F.o.z + R.d.z * rad + F.f.z * off;
                q[3] = 0; q[4] = 0; q[5] = 0.2 + 0.8 * v; q[6] = 0.5 + 0.5 * v; q[7] = d + z + v * 0.3;
              }, false, false, F.o);
            }
            i0 = i1 + 1;
          }
        }
        d += count * gap + r.range(1.2, 3.5) / dens;
      } else if (kind === 'gut') {
        // a run of soft collars, like the folds of an intestine
        const count = 2 + Math.floor(r() * 3), soup = at('gut', F.o), th = r.range(0.14, 0.24), ph = r() * 6;
        for (let c = 0; c < count; c++) {
          const G2 = frame(l, Math.min(l.len - 0.5, d + c * 0.7)), a0 = ph + c * 0.5, R0 = ring(G2, 20, a0, 4.6);
          const pts = R0.filter(q => q.t > 0).map((q, i, A) => { const u = i / Math.max(1, A.length - 1); return G2.o.clone().addScaledVector(q.d, Math.max(q.s, G2.r - 0.3) + th * (0.3 + 1.6 * Math.pow(Math.abs(u - 0.5) * 2, 4))); });
          if (pts.length < 10) continue;
          const cur = new THREE.CatmullRomCurve3(pts).getPoints(hi ? 36 : 18);
          soup.tube(cur, hi ? 8 : 5, (u, a) => th * (0.8 + 0.3 * Math.sin(u * 18 + ph)) * (1 + 0.08 * Math.sin(a * 4)), u => [0, 1, 0.5 + 0.5 * Math.sin(u * Math.PI), 0.8], d + c);
        }
        // cords binding them lengthwise
        for (let k = 0; k < 3; k++) {
          const a = ph + k * 2.09, pts = [];
          for (let j = 0; j <= 8; j++) { const G3 = frame(l, Math.min(l.len - 0.3, Math.max(0.3, d - 1.5 + j * 0.6))), dir = G3.x.clone().multiplyScalar(Math.cos(a + j * 0.05)).addScaledVector(G3.y, Math.sin(a + j * 0.05)), h = hit(G3.o, dir, 5); if (h) pts.push(G3.o.clone().addScaledVector(dir, h.t + (j === 0 || j === 8 ? 0.3 : -0.02))); }
          if (pts.length > 5) soup.tube(new THREE.CatmullRomCurve3(pts).getPoints(16), 5, u => 0.07 * (0.6 + 0.6 * Math.sin(u * Math.PI)), () => [0, 1, 0.8, 0.8], d);
        }
        d += count * 0.7 + r.range(1.5, 3.5) / dens;
      } else d += 2;
    }
  }
  // in chambers: tiers of leaves around the walls, and cords under the vault
  for (const nd of G.list) {
    const o = V3(nd.x, nd.y, nd.z), tiers = nd.k === 'entry' ? 1 : Math.round(2 + nd.r * 0.6);
    for (let k = 0; k < tiers; k++) {
      const e0 = r.range(-0.5, 0.9), a0 = r() * 6.28, span = r.range(1, 2.6), n = hi ? 28 : 16, count = hi ? 5 : 3;
      const R0 = [];
      for (let i = 0; i <= n; i++) { const a = a0 + span * i / n, dir = V3(Math.cos(a) * Math.cos(e0), Math.sin(e0), Math.sin(a) * Math.cos(e0)), h = hit(o, dir, nd.r * 1.6 + 1); R0.push({ a, t: h ? h.t : -1, i: h?.i }); }
      if (R0.some(q => q.t < 0) || kindAt(R0[n >> 1].i) !== 'leaf') continue;
      const ts = R0.map(q => q.t); if (Math.max(...ts) - Math.min(...ts) > 1.2 || Math.max(...ts) > nd.r * 1.35) continue;
      const sm = R0.map((q, i) => (R0[Math.max(0, i - 1)].t + q.t * 2 + R0[Math.min(n, i + 1)].t) / 4), soup = at('leaf', o), reach = 0.12 * nd.r + 0.15;
      for (let c = 0; c < count; c++) soup.grid(n, 2, (u, v, q) => {
        const i = Math.round(u * n), a = R0[i].a, ends = Math.sin(u * Math.PI), e = e0 + c * 0.16 / nd.r + v * 0.05;
        const rad = sm[i] + 0.3 - (0.3 + reach * Math.sqrt(ends) * (0.7 + 0.3 * Math.sin(u * 9 + c * 0.4))) * v;
        q[0] = o.x + Math.cos(a) * Math.cos(e) * rad; q[1] = o.y + Math.sin(e) * rad; q[2] = o.z + Math.sin(a) * Math.cos(e) * rad;
        q[3] = 0; q[4] = 0; q[5] = 0.15 + 0.85 * v; q[6] = 0.5 + 0.5 * v; q[7] = c * 0.2 + v * 0.3 + k;
      }, false, true);
    }
    if (nd.k === 'entry') continue;
    const cnt = Math.round(nd.r * 1.5 * dens);
    for (let k = 0; k < cnt; k++) {
      const a = r() * 6.28, e = r.range(0.6, 1.3), dir = V3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      const h = hit(o, dir, nd.r * 2); if (!h) continue;
      const a2 = a + r.range(-0.9, 0.9), e2 = e - r.range(0.4, 0.9), d2 = V3(Math.cos(a2) * Math.cos(e2), Math.sin(e2), Math.sin(a2) * Math.cos(e2)), h2 = hit(o, d2, nd.r * 2); if (!h2) continue;
      const mid = h.p.clone().lerp(h2.p, 0.5); mid.y -= r.range(0.2, 0.8); if (mid.y < nd.y + 1.6 || (nd.k === 'bell' && mid.distanceTo(o) < 3.6)) continue;
      const th = r.range(0.03, 0.1) * (nd.r > 6 ? 1.8 : 1), pts = new THREE.QuadraticBezierCurve3(h.p.clone().addScaledVector(dir, 0.4), mid, h2.p.clone().addScaledVector(d2, 0.4)).getPoints(14);
      at('gut', o).tube(pts, 6, (u, an) => th * (0.6 + 2.5 * Math.pow(Math.abs(u - 0.5) * 2, 3)) * (1 + 0.2 * Math.sin(an * 2 + u * 20)), u => [0, 1, 0.4 + 0.6 * Math.sin(u * Math.PI), 0.8], k);
    }
  }
  const out = k => [...soups[k].values()].filter(s => s.n).map(s => s.geometry());
  return { leaf: out('leaf'), gut: out('gut') };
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
    const p = V3(c.x + r.range(-1, 1) * c.r * 0.7, c.y - r.range(0.3, 0.7) * c.r, c.z + r.range(-1, 1) * c.r * 0.7);
    pos.push(p.x, p.y, p.z, r.range(1.2, 2.6)); col.push(r(), r(), 0, 0);
  }
  const g = new THREE.InstancedBufferGeometry(); g.copy(new THREE.PlaneGeometry(2, 2)); g.instanceCount = n;
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(pos), 4));
  const C = new THREE.InstancedBufferAttribute(new Float32Array(col), 4); g.setAttribute('iC', C);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, tN: { value: noiseTexture() }, uC: { value: new THREE.Color(...site.mist) }, uA: { value: GUT.mistAlpha }, uTorch: GU.uTorch, uGut: U.uGut },
    vertexShader: `attribute vec4 iP, iC; uniform float uTime; uniform vec4 uTorch; varying vec2 vUv; varying vec4 vC; varying float vK;
      void main(){ vUv = uv; vC = iC; vec3 p = iP.xyz + vec3(sin(uTime*.07 + iC.x*40.), sin(uTime*.05 + iC.y*30.)*.4, cos(uTime*.06 + iC.y*50.))*${(GUT.mistDriftMps * 6).toFixed(2)};
        vec4 mv = viewMatrix*vec4(p, 1.); float d = -mv.z; vK = smoothstep(1.5, 5., d)*(1. - smoothstep(10., 20., d));
        float a = iC.x*6.28 + uTime*.03; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a))*position.xy; mv.xy += position.xy*vec2(1.6, .6)*iP.w + q*.2; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D tN; uniform vec3 uC; uniform float uA, uTime; uniform vec4 uGut; varying vec2 vUv; varying vec4 vC; varying float vK;
      void main(){ vec2 q = vUv*2. - 1.; float f = max(1. - dot(q, q), 0.);
        float n = smoothstep(.3, .8, texture2D(tN, vUv*vec2(.8,.4) + vC.xy + uTime*.01).r)*(.4 + texture2D(tN, vUv*1.3 - vC.yx - uTime*.013).g);
        gl_FragColor = vec4((uC*(.1 + vC.z*2.) + vec3(1.,.2,.1)*uGut.x*.5)*f*f*n*uA*vK, 1.); }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 6;
  return { m, C, pos, n };
}

export async function loadGut(L, ctx) {
  const id = SITE[L.lookName] ? L.lookName : 'a', site = SITE[id], file = `alien/gut_${id}.bin`;
  const hasSep = L.items.some(i => i.m === 'septum');
  const [pk, tx, ktx, stx] = await Promise.all([pack(file), rockTextures(), kitTextures(), hasSep ? septumTextures() : null]);
  const r = rng(hashStr('alien' + id));
  const root = new THREE.Group(); root.name = 'rorschach';
  const own = [];
  const wall = rockMaterial(tx); own.push(wall);
  const h = { id: `rorschach.${id}`, pk: { baked: { default: pk.lit }, v: {} }, variant: { name: 'default' }, root, tagged: {}, pieces: [], lights: [], hooks: {}, data: {}, replace: 'all',
    keep: { items: false }, look: { ...site.look }, fx: [] };
  const Lt = hub.services.light;
  if (Lt?.apply) h.bake = await Lt.apply(h, {});
  if (h.bake) bind(wall, { mode: 'vertex', scale: pk.top, groups: pk.groups.length > 0, lean: hub.level < 2 });
  const S = shell(pk, wall); root.add(S.root); h.hooks.gut = S.root;

  const hit = probe(S.P, S.N), vol = m => { own.push(m); if (h.bake) bind(m, { mode: 'volume', lean: hub.level < 2 }); return m; };
  const solid = (g, m, parent = root) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.castShadow = true; parent.add(o); return o; };
  const km = vol(kitMaterial(ktx));
  solid(hardware(pk, L, pk.helix ? 0x90c8ff : 0xffb070), km);
  const wg = webs(L, hit); if (wg) solid(wg, km);
  if (pk.helix) { const sp = stacks(L, hit, new Soup()); if (sp.n) solid(sp.geometry(), vol(rockMaterial(tx, { growth: true, layer: 2, tile: 1.2, relief: 0.4 }))); }
  let sep = null;
  for (const it of L.items) {
    if (it.m === 'bell') {
      const c = V3(it.x, it.y, it.z), inv = new THREE.Matrix4().makeRotationY(-(it.ry || 0)), anchors = [];
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.5, d = V3(Math.cos(a), i % 2 ? 0.6 : -0.6, Math.sin(a)).normalize(), w = hit(c, d, 10); if (w) anchors.push(w.p.sub(c).applyMatrix4(inv)); }
      const g = new THREE.Group(), o = new THREE.Group(); o.position.copy(c); o.rotation.y = it.ry || 0; g.add(o); solid(bell(anchors), km, o); g.visible = false; root.add(g); h.tagged.bell = g;
    }
    if (it.m === 'septum') {
      const { m, u } = septumMaterial(stx); vol(m);
      if (it.tag) {
        const g = new THREE.Group(), o = solid(septumGeometry(4.2), m, g); o.position.set(it.x, it.y, it.z); o.rotation.y = it.ry || 0; o.scale.z = 1;
        g.visible = false; root.add(g); h.tagged.septum = g; sep = { g, u: u.uClose.value, t: 1 };
      } else {
        u.uClose.value.x = 1; const o = solid(halfSeptum(3.2), m); o.position.set(it.x, it.y, it.z); o.rotation.y = it.ry || 0;
      }
    }
  }
  h.show = (tag, on) => { if (tag === 'septum' && sep && on && !sep.g.visible) sep.t = hub.view?.g && hub.view.time > 0 ? 0 : 1; };
  const GR = growths(S, L, pk, r, hit), grown = [];
  for (const [k, layer] of [['leaf', 3], ['gut', 2]]) {
    const gm = vol(rockMaterial(tx, { growth: true, layer, tile: k === 'leaf' ? 2 : 1.6, relief: 0.4 }));
    for (const g of GR[k]) { const m = solid(g, gm); m.matrixAutoUpdate = false; grown.push(m); }
  }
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
    if (sep) {
      sep.t = Math.min(1, sep.t + dt / GUT.septumCloseS); sep.u.x = smooth(sep.t);
      const G = hub.view?.g?.game, burn = G?.kind === 'hold' && G.look === 'laser' ? 0.4 + 0.6 * (G.progress || 0) : 0;
      sep.u.y += (burn - sep.u.y) * (1 - Math.exp(-4 * dt));
    }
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
