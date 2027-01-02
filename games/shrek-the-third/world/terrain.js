// Layered terrain: a heightfield mesh shaded with up to eight library surfaces blended by height.
import * as THREE from '../vendor/three.module.min.js';
import { patch, Q } from '../gfx/shade.js';
import { POM, glf } from '../gfx/glsl.js';
import { TEX } from '../gfx/materials.js';
import { LIB, resolveId } from '../gfx/library.js';
import { image, pixels, track } from '../gfx/tex.js';
import { rgb } from '../gfx/looks.js';
import { TERRAIN as T } from './tuning.js';
import { Field, rectOf, heightFn, bakeSplat, isGreen, isNatural } from './layout.js';

const U = v => ({ value: v });
const pixCache = new Map();
function layerPixels(id, n, size) {
  const key = `${id}${n ? '_n' : ''}@${size}`;
  if (!pixCache.has(key)) {
    const p = image(`assets/gfx/tex/${id}${n ? '_n' : ''}.webp`, size).then(img => { const d = new Uint8Array(pixels(img, size)); img.close?.(); return d; });
    p.catch(() => pixCache.delete(key)); pixCache.set(key, p);
  }
  return pixCache.get(key);
}
export function trimTerrain() { pixCache.clear(); }

const arrays = new Map();
// One texture array pair per distinct set of surfaces.
function layerArray(ids, size, lite) {
  const key = ids.join() + size + lite;
  let A = arrays.get(key);
  if (A) { A.refs++; return A; }
  const n = ids.length, px = size * size * 4;
  const mk = srgb => { const t = new THREE.DataArrayTexture(new Uint8Array(px * n), size, size, n); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = [1, 2, 4, 8, 8][Q.level] || 4; t.needsUpdate = true; return t; };
  A = { key, refs: 1, a: mk(true), n: mk(false) };
  const enc = v => Math.round(255 * Math.min(1, v) ** (1 / 2.2));
  ids.forEach((id, i) => { const t = TEX[id]; new Uint32Array(A.a.image.data.buffer, i * px, px / 4).fill((255 << 24) | (enc(t[3]) << 16) | (enc(t[2]) << 8) | enc(t[1])); });
  new Uint32Array(A.n.image.data.buffer).fill((255 << 24) | (160 << 16) | (128 << 8) | 128);
  A.ready = track(Promise.all(ids.map(async (id, i) => {
    const [a, nm] = await Promise.all([layerPixels(id, 0, size), lite ? null : layerPixels(id, 1, size)]);
    A.a.image.data.set(a, i * px); if (nm) A.n.image.data.set(nm, i * px);
  })).finally(() => { A.a.needsUpdate = true; A.n.needsUpdate = true; }));
  arrays.set(key, A); return A;
}
function release(A) { if (--A.refs <= 0) { A.a.dispose(); A.n.dispose(); arrays.delete(A.key); } }

function splatTex(S, off) {
  const d = new Uint8Array(S.n * S.n * 4);
  for (let p = 0; p < S.n * S.n; p++) for (let k = 0; k < 4; k++) if (off + k < S.M) d[p * 4 + k] = Math.round(S.w[p * S.M + off + k] * 255);
  const t = new THREE.DataTexture(d, S.n, S.n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

function terrainMaterial(S, A, o) {
  const M = S.M, v4 = () => Array.from({ length: M }, () => new THREE.Vector4());
  const uM = v4(), uR = v4(), uP = v4(), uT = v4(), uX = v4();
  S.layers.forEach((l, i) => {
    const t = TEX[l.id], L = LIB[l.id], sc = l.scale || l.tile || 1, tint = l.tint ?? l.color;
    const depth = l.pom === false ? 0 : typeof l.pom === 'number' ? l.pom : Math.min(0.12, L.d * Math.min(2, Math.sqrt(sc)));
    uM[i].set(t[1], t[2], t[3], 1 / (t[0] * sc));
    uR[i].set(t[4], t[5], t[6], l.rough !== undefined ? l.rough - t[7] : 0);
    uP[i].set(depth, L.n * (l.normal ?? 1), l.wet || 0, isGreen(l.id) ? 1 : 0);
    const c = tint != null ? rgb(tint) : [1, 1, 1]; uT[i].set(c[0], c[1], c[2], tint != null ? 1 : 0);
    uX[i].set(L.keep, L.tri || L.k === 'stone' ? 1 : 0, l.moss ?? (L.k === 'stone' && L.tri ? -1 : 0), L.sss);
  });
  const b = S.b, s0 = splatTex(S, 0), s1 = M > 4 ? splatTex(S, 4) : null;
  const water = typeof o.water === 'number' ? o.water : -1e5;
  const uni = { tTA: U(A.a), tTN: U(A.n), tS0: U(s0), tS1: U(s1 || s0), uTM: U(uM), uTR: U(uR), uTP: U(uP), uTT: U(uT), uTX: U(uX),
    uTB: U(new THREE.Vector4(b[0], b[1], 1 / (b[2] - b[0]), 1 / (b[3] - b[1]))), uTW: U(new THREE.Vector4(water, o.wetBand ?? T.wetM, o.variation ?? 1, o.blend ?? T.blendDepth)) };
  const steep = !!o._steep, vcol = !!o._vcol;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  patch(mat, {
    key: `wterr${M}${steep ? 's' : ''}${vcol ? 'c' : ''}`, uniforms: uni,
    vHead: `attribute vec3 tA; varying vec3 vTA; varying vec3 vTL;${vcol ? 'attribute vec3 tC; varying vec3 vTC;' : ''}`,
    vWorld: `vTA = tA; vTL = position;${vcol ? 'vTC = tC;' : ''}`,
    fHead: `#define NL ${M}
      uniform highp sampler2DArray tTA, tTN; uniform sampler2D tS0, tS1; uniform vec4 uTM[NL], uTR[NL], uTP[NL], uTT[NL], uTX[NL], uTB, uTW; uniform float uAutumn;
      varying vec3 vTA; varying vec3 vTL; ${vcol ? 'varying vec3 vTC;' : ''}
      float pL = 0., pLod = 0.;
      float pomH(vec2 p){ return textureLod(tTN, vec3(p, pL), pLod).b; }
      ${POM}
      vec3 tAlb(int i, vec2 uv, vec2 gx, vec2 gy){ return textureGrad(tTA, vec3(uv, float(i)), gx, gy).rgb; }
      vec3 tNrm(int i, vec2 uv, vec2 gx, vec2 gy){ return textureGrad(tTN, vec3(uv, float(i)), gx, gy).rgb; }`,
    fColor: '',
    fMap: `
    vec3 toP = vW - cameraPosition; float dist = length(toP); vec3 rd = toP / max(dist, 1e-4);
    vec3 dpx = dFdx(vW), dpy = dFdy(vW);
    float foot = max(length(dpx), length(dpy)), footMin = max(min(length(dpx), length(dpy)), 1e-5);
    vec2 wp = vTL.xz;
    vec3 n1 = texture2D(tNoise, wp * .045).rgb, n2 = texture2D(tNoise, wp * .31 + 3.7).rgb;
    float mac = texture2D(tNoise, wp * .008 + 1.3).r;

    // layer weights
    float w[NL];
    #if NL > 1
    vec2 suv = (wp - uTB.xy + (n2.rg - .5) * 1.2) * uTB.zw;
    vec4 s0 = texture2D(tS0, suv);
    for (int i = 0; i < NL; i++) if (i < 4) w[i] = s0[i];
    #if NL > 4
    vec4 s1 = texture2D(tS1, suv);
    for (int i = 4; i < NL; i++) w[i] = s1[i - 4];
    #endif
    #else
    w[0] = 1.;
    #endif
    int dom = 0; float best = -1.;
    for (int i = 0; i < NL; i++) if (w[i] > best) { best = w[i]; dom = i; }

    // projection: from above, or from the side on cliffs
    vec2 base = vec2(wp.x, wp.y), gx = dpx.xz, gy = dpy.xz;
    vec3 Tg = normalize(vec3(1., 0., 0.) - gWN * gWN.x), Bg = normalize(cross(gWN, Tg));
    ${steep ? `
    vec3 an = abs(gWN);
    float sideK = 1. - smoothstep(.55, .75, an.y + (n2.r - .5) * .12);
    bool side = sideK > .5;
    if (side) {
      if (an.x > an.z) { float sg = -sign(gWN.x); base = vec2(vTL.z * sg, -vTL.y); gx = vec2(dpx.z * sg, -dpx.y); gy = vec2(dpy.z * sg, -dpy.y); Tg = vec3(0., 0., sg); }
      else { float sg = sign(gWN.z); base = vec2(vTL.x * sg, -vTL.y); gx = vec2(dpx.x * sg, -dpx.y); gy = vec2(dpy.x * sg, -dpy.y); Tg = vec3(sg, 0., 0.); }
      Tg = normalize(Tg - gWN * dot(gWN, Tg)); Bg = normalize(cross(gWN, Tg));
    }` : ''}

    // parallax on the dominant layer
    vec2 off = vec2(0.); float hit = 0.;
    #if POM_MAX > 1
    {
      float D = uTP[dom].x, k = uTM[dom].w;
      float pK = (1. - smoothstep(uPom.y * .5, uPom.y * .85, dist)) * smoothstep(.7, 2.5, D / footMin);
      if (pK > .01 && D > 0.) {
        pL = float(dom); pLod = max(0., log2(mix(footMin, foot, .35) * k * float(textureSize(tTN, 0).x)));
        float Dm = D * pK, c = max(-dot(rd, gWN), .15); vec3 rt = rd - gWN * dot(rd, gWN);
        vec2 duv = vec2(dot(rt, Tg), -dot(rt, Bg));
        float tEnd = Dm / c, steps = pomSteps(c, tEnd / foot);
        float t = pomMarch(base * k, duv * k, c, 0., Dm, tEnd, false, steps, hit);
        off = duv * t;
        float lc = dot(uSunD, gWN);
        if (lc > 0.) { vec3 lt = uSunD - gWN * lc; gSun = mix(1., pomShadow((base + off) * k, vec2(dot(lt, Tg), -dot(lt, Bg)) * k, lc, Dm, hit), pK * .8); }
      }
    }
    #endif
    base += off;

    // far away a second, larger and turned copy hides the tiling
    float farK = smoothstep(${glf(T.farFromM)}, ${glf(T.farToM)}, dist);
    mat2 rot = mat2(.8, .6, -.6, .8) * ${glf(T.farTileK)};
    float mixK = smoothstep(.35, .65, n1.g) * .55;

    vec3 col = vec3(0.); vec2 nn = vec2(0.); float rgh = 0., hh = 0., wet = 0., green = 0., sss = 0., mossK = 0.;
    vec3 cs[NL]; vec3 ns[NL]; float top = -1.;
    for (int i = 0; i < NL; i++) {
      cs[i] = vec3(0.); ns[i] = vec3(.5, .5, .5);
      if (w[i] < .02) { w[i] = 0.; continue; }
      float k = uTM[i].w; vec2 uv = base * k + float(i) * .37, ax = gx * k, ay = gy * k;
      vec3 c = tAlb(i, uv, ax, ay);
      #if S3Q > 0
      vec3 nm = tNrm(i, uv, ax, ay);
      #if S3Q > 1
      if (farK > .01 || mixK > .01) {
        vec3 c2 = tAlb(i, rot * uv + .5, rot * ax, rot * ay);
        float m = max(farK * .75, mixK * (1. - uTX[i].y));
        c = mix(c, c2, m);
        if (farK > .3) nm = mix(nm, tNrm(i, rot * uv + .5, rot * ax, rot * ay), farK * .6);
      }
      #endif
      #else
      vec3 nm = vec3(.5, .5, clamp(luma(c) / max(luma(uTM[i].rgb), .01) * .5, 0., 1.));
      #endif
      cs[i] = c; ns[i] = nm;
      w[i] = w[i] + nm.b * .5 * smoothstep(0., .3, w[i]);
      top = max(top, w[i]);
    }
    float sum = 0.;
    for (int i = 0; i < NL; i++) { w[i] = w[i] > 0. ? max(w[i] - top + uTW.w, 0.) : 0.; sum += w[i]; }
    for (int i = 0; i < NL; i++) {
      if (w[i] <= 0.) continue;
      float f = w[i] / sum; vec3 c = cs[i]; float h = ns[i].b, l0 = luma(c);
      if (uTT[i].a > 0.) {
        vec3 mean = max(uTM[i].rgb, vec3(.004));
        vec3 ratio = clamp(c / mean, 0., 3.); float det = clamp(l0 / luma(mean), 0., 3.);
        c = uTT[i].rgb * mix(vec3(det), ratio, .25 + uTX[i].x * .75);
      }
      col += c * f; nn += (ns[i].xy * 2. - 1.) * uTP[i].y * f; hh += h * f;
      rgh += (uTR[i].x + uTR[i].y * h + uTR[i].z * l0 + uTR[i].w) * f;
      wet += uTP[i].z * f; green += uTP[i].w * f; sss += uTX[i].w * f;
      mossK += (uTX[i].z < 0. ? .25 + uAge.y * .6 : uTX[i].z) * f;
    }
    ${vcol ? 'col *= vTC;' : ''}

    // broad variation: sun-dried and lush patches in grass, mottling elsewhere
    float var = uTW.z;
    col *= mix(1., .8 + .4 * mac, var) * mix(1., .9 + .2 * n1.r, var);
    vec3 lush = vec3(.82, 1.02, .9), dry = vec3(1.28, 1.02, .62);
    col *= mix(vec3(1.), mix(lush, dry, smoothstep(.3, .75, n1.r * .6 + mac * .5)), green * var * .8);
    if (uAutumn > 0.) col = mix(col, vec3(luma(col)) * vec3(1.9, 1.05, .35), green * uAutumn * (.35 + .4 * n1.g));
    else col *= mix(vec3(1.), uLeaf, green * .6);

    float hollow = (1. - hh) * (1. - hh);
    gAO = vTA.x * (1. - hollow * .3);
    #if S3Q > 0
    if (mossK > 0.) {
      float m = smoothstep(.55 - mossK * .3, .75 - mossK * .25, n2.r * .6 + hollow * .3 + max(gWN.y, 0.) * .25) * sat(mossK * 2.);
      col = mix(col, mix(vec3(.05, .09, .015), vec3(.13, .19, .03), n2.g), m * .8); rgh = mix(rgh, .95, m);
    }
    #endif
    // damp ground along the shore and after rain
    float shore = 1. - smoothstep(uTW.x, uTW.x + uTW.y * (.6 + .8 * n2.r), vTL.y);
    wet = max(max(wet, shore * .85), uWet);
    if (wet > .01) {
      float pud = smoothstep(.55, .65, n1.r * .5 + n2.g * .35 + (1. - hh) * .3) * smoothstep(.9, .98, gWN.y) * uWet * (1. - green * .7);
      col *= mix(1., .58, wet * (1. - green * .5)); rgh = mix(rgh, mix(.32, .05, pud), sat(wet) * (1. - green * .6)); nn *= 1. - pud;
    }
    diffuseColor.rgb = col;
    gRim = .03; gSss = sss + green * .15; gSssC = vec3(1., 1.05, .6); gSheen = green * .25;
    vec3 gN = normalize(gWN + Tg * nn.x + Bg * nn.y);`,
    fRough: 'float roughnessFactor = clamp(rgh, .05, 1.);',
    fNormal: 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);',
  });
  mat.name = 'terrain'; mat.userData.terrain = true;
  mat.addEventListener('dispose', () => { s0.dispose(); s1?.dispose(); });
  return mat;
}

export function createTerrain(R) {
  return function terrain(o = {}) {
    o = o || {};
    const lvl = R.q.detail ?? 3;
    const b = rectOf(o, [-100, -100, 100, 100]), W = b[2] - b[0], D = b[3] - b[1];
    const hf = heightFn(o), flat = hf.flat !== undefined;
    // plain floors in built materials keep the library material
    const baseId = typeof o.mat === 'string' ? resolveId(o.mat) : null;
    const layered = o.layers || o.materials || o.mats || o.preset || o.biome || o.paint || o.weights || o.splat || o.paths || o.path || typeof o.mat === 'function' || o.color || o.colors;
    let res = o.res || o.segments || Math.ceil(Math.max(W, D) / (o.cell || T.cellM));
    if (Array.isArray(res)) res = Math.max(...res);
    res = Math.max(1, Math.min(Math.round(res), o.res ? Math.max(T.maxRes[lvl], lvl ? 256 : 96) : T.maxRes[lvl]));
    if (o.res && lvl === 0) res = Math.min(res, 96);
    if (flat && !o.color) res = 1;
    const nx = W >= D ? res : Math.max(1, Math.round(res * W / D)), nz = D >= W ? res : Math.max(1, Math.round(res * D / W));
    const F = new Field(b, hf, nx, nz);

    const nV = F.H.length, P = new Float32Array(nV * 3), N = new Float32Array(nV * 3), UV = new Float32Array(nV * 2), TA = new Float32Array(nV * 3);
    const cav = flat || o.ao === false ? null : F.cavity();
    const colFn = typeof o.color === 'function' ? o.color : typeof o.colors === 'function' ? o.colors : typeof o.vertexColor === 'function' ? o.vertexColor : null;
    const C = colFn ? new Float32Array(nV * 3) : null;
    let steep = false;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const k = j * F.W + i, x = b[0] + i * F.dx, z = b[1] + j * F.dz, y = F.H[k];
      P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z; UV[k * 2] = x; UV[k * 2 + 1] = -z;
      let ax = 0, ay = 1, az = 0;
      if (!flat) {
        const l = F.get(i - 1, j), r = F.get(i + 1, j), u = F.get(i, j - 1), d = F.get(i, j + 1);
        ax = (l - r) / ((i > 0 && i < nx ? 2 : 1) * F.dx); az = (u - d) / ((j > 0 && j < nz ? 2 : 1) * F.dz);
        const len = Math.hypot(ax, 1, az); ax /= len; ay = 1 / len; az /= len;
        if (ay < 0.72) steep = true;
      }
      N[k * 3] = ax; N[k * 3 + 1] = ay; N[k * 3 + 2] = az;
      TA[k * 3] = cav ? Math.min(1, cav[k]) : 1;
      if (C) { let c = colFn(x, z, y, Math.acos(Math.min(1, ay)) * 180 / Math.PI); c = c == null ? [1, 1, 1] : rgb(c); C[k * 3] = c[0]; C[k * 3 + 1] = c[1]; C[k * 3 + 2] = c[2]; }
    }
    const I = nV > 65535 ? new Uint32Array(nx * nz * 6) : new Uint16Array(nx * nz * 6); let q = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * F.W + i, c = a + F.W, bb = a + 1, d = c + 1, H = F.hole;
      if (!H || !(H[a] || H[c] || H[bb])) { I[q++] = a; I[q++] = c; I[q++] = bb; }
      if (!H || !(H[bb] || H[c] || H[d])) { I[q++] = bb; I[q++] = c; I[q++] = d; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
    geo.setIndex(new THREE.BufferAttribute(q === I.length ? I : I.slice(0, q), 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();

    let mat, S = null, A = null;
    const water = o.water ?? (typeof R.def?.water === 'number' && !flat ? R.def.water : undefined);
    if (o.material?.isMaterial) mat = o.material;
    else if (!layered && (o.plain || (typeof o.mat === 'string' && (!baseId || !isNatural(baseId))))) {
      const mo = {}; for (const k of ['tint', 'scale', 'rough', 'wet', 'moss', 'wear', 'grime', 'pom']) if (o[k] !== undefined) mo[k] = o[k];
      mat = R.material(o.mat || 'grass', { ...mo, uv: 'mesh' });
    } else {
      const opts = { ...o, water, color: undefined, tint: o.tint ?? (typeof o.color === 'string' ? o.color : undefined) };
      const simple = !layered && (o.auto === false);
      const n = simple ? 4 : Math.max(16, Math.min(T.maxSplat[lvl], Math.ceil(Math.max(W, D) / T.splatM)));
      S = bakeSplat(opts, F, n, resolveId);
      const ids = S.layers.map(l => l.id);
      A = layerArray(ids, ids.length > 5 ? Math.min(512, T.texSize[lvl]) : T.texSize[lvl], lvl === 0);
      geo.setAttribute('tA', new THREE.BufferAttribute(TA, 3));
      if (C) geo.setAttribute('tC', new THREE.BufferAttribute(C, 3));
      mat = terrainMaterial(S, A, { ...opts, _steep: steep, _vcol: !!C });
    }
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'terrain';
    mesh.receiveShadow = true; mesh.castShadow = o.shadow ?? (!flat && F.hi - F.lo > 4 && lvl >= 2);
    mesh.userData.s3skip = !!A;
    const only = baseId || 'grass';
    Object.assign(mesh.userData, {
      terrain: true, bounds: b, field: F, splat: S, ready: A?.ready,
      heightAt: (x, z) => F.at(x, z), normalAt: (x, z) => F.normal(x, z), slopeAt: (x, z) => F.slope(x, z),
      matAt: (x, z) => (S ? S.matAt(x, z) : only),
      // how much of the ground here is covered by layers matching `what` (an id, a list or a test)
      cover: (x, z, what) => { const t = typeof what === 'function' ? what : Array.isArray(what) ? id => what.includes(id) : what ? id => id === (resolveId(what) || what) : isGreen; return S ? S.cover(x, z, t) : +t(only); },
      layers: S ? S.layers.map(l => l.id) : [only],
      dispose() { if (mesh.userData.gone) return; mesh.userData.gone = true; geo.dispose(); if (A) { mat.dispose(); release(A); } mesh.removeFromParent(); },
    });
    return mesh;
  };
}
