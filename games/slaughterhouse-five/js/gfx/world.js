// Turns a set description into a lit three.js scene.
import { THREE, tex, raw } from './assets.js';
import { G, pendingTex, surface, patch, texScale, kitMaterial, finish, reliefOf, tier } from './materials.js';
import { marcher } from './relief.js';
import { marches } from './finish.js';
import { occupancy, exposure } from './solids.js';
import { placeDecals, placeClutter, floorFinder } from './scatter.js';
import { decalMeshes, clutterMesh, trimMesh } from './decals.js';
import { Batch, mesh, geometry, xform } from './props.js';
import { Emitter, weather, water, beam, glow, glows, underSurface, flames, FXU } from './fx.js';
import { LOOKS } from './looks.js';
import { lampSources } from './lamps.js';
import { DEMS } from '../texmeta.js';
import { MODELS } from '../../core/modelmeta.js';
import { rng, fbm, clamp, smooth } from '../../core/util.js';
import { TEX } from '../texmeta.js';
import { SIDE, INWARD, roomBox, itemBox, sideOf, Voxels, makeBake, aimAt, contactMap, groundContact, openings, sunThrough, wallPieces, viewMaterial } from './interior.js';

const NOBLOCK = new Set(['rug', 'windowframe', 'drapes', 'door', 'wallframe', 'pendant', 'bulb', 'lamp', 'chandelier', 'clanf', 'tablelamp', 'floorlamp', 'candle', 'mattress', 'papers', 'wallpaper', 'cross', 'eyechart', 'bigclock', 'showerhead', 'traction', 'blinds', 'sconce', 'domelight', 'tubelight', 'garland', 'bunting', 'litter', 'pipes', 'hull', 'hullfloor', 'porthole', 'column_cave']);
const col = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
const GEN = { floral: [1.2, 0.84, 0.8, 0.72], damask: [1.3, 0.74, 0.74, 0.74], stripe: [1.6, 0.7, 0.7, 0.7] };
// polished floors mirror the room a little
const GLOSS = { parquet: 0.26, floor: 0.18, lino: 0.16, oldlino: 0.14, floortiles: 0.22, checker: 0.24, marble: 0.5 };
const GENR = { floral: 1, damask: 1, stripe: 1 };

function parse(spec) {
  if (typeof spec === 'string' && spec[0] === '#') spec = ['plaster', { tint: spec, abs: true }];
  else if (typeof spec === 'string' && spec[0] === '=') { const [, c, r, m] = spec.split(' '); spec = ['plaster', { tint: c, abs: true, rough: +r || 0.6, metal: +m || 0, grime: 0, macro: 0.1, bump: 0.2, paint: true }]; }
  const [name, o = {}] = Array.isArray(spec) ? spec : [spec];
  return [name, o];
}
function meanOf(spec) {
  const [name, o] = parse(spec), m = TEX[name] || GEN[name] || [1, 0.5, 0.5, 0.5];
  if (o.abs && o.tint) return new THREE.Color(o.tint);
  return new THREE.Color().setRGB(m[1] ** 2.2, m[2] ** 2.2, m[3] ** 2.2).multiply(new THREE.Color(o.tint || '#ffffff'));
}
function matOf(spec, bake, weatherOn, extra) {
  const [name, o] = parse(spec);
  const { scale, ...rest } = o;
  const opt = { ...(bake ? { streak: 0.25 } : {}), ...(GENR[name] ? { rough: GENR[name], grime: 0.05, macro: 0.1 } : {}), ...extra, ...rest };
  return { key: JSON.stringify([name, opt]), name, fin: finish(name, opt), mat: surface(name, { bake, weather: weatherOn, ...opt }), scale: scale ?? GEN[name]?.[0] ?? texScale(name) };
}

// How hard time has been on a place.
const AGES = { ruins: 1, stockyard: 0.85, camp: 0.9, railyard: 0.85, locker: 0.9, factory: 0.9, barn: 0.85, shed: 0.85, infirmary: 0.8, boxcar: 0.95, coach: 0.7, mess: 0.75, showers: 0.7, workshop: 0.8, cottage: 0.7, inn: 0.65,
  cave: 0.6, field: 0.6, forest: 0.6, march: 0.6, nyc: 0.75, ilium: 0.7, bookshop: 0.65, motel: 0.5, rumpus: 0.55, dresden: 0.45, spring: 0.55, river: 0.55, canyon: 0.5, flats: 0.6, mountain: 0.5, suburb: 0.3,
  saucer: 0.08, zoo: 0.15, nursery: 0.1, ballroom: 0.15, banquet: 0.2, living: 0.2, pool: 0, cabin: 0.2, ward: 0.3, office: 0.25, limbo: 0, stadium: 0.3 };
const ageOf = (set, L) => (set.id === 'suburb:alley' ? 0.85 : set.id === 'field:golf' || set.id === 'field:garden' || set.id === 'river:fair' ? 0.2 : AGES[set.name] ?? (L.indoor ? 0.35 : 0.5));

const atlases = new Map();
function atlasMat(name, bake, rough = 0.6) {
  const key = name + bake + tier.detail; if (atlases.has(key)) return atlases.get(key);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, map: new THREE.Texture() });
  pendingTex.push(tex(name, { repeat: false }).then(t => { m.map = t; m.needsUpdate = true; }).catch(() => {}));
  const rich = tier.detail > 0, rug = name === 'rugs';
  patch(m, { key: `atlas${rich ? name : ''}`, bake, sheen: rich && rug, albedo: rich ? `gLum = dot(diffuseColor.rgb, vec3(0.333)) + texture2D(uNoise, vWPos.xz * ${rug ? '6.0' : '0.0'} + vWPos.xy * ${rug ? '0.0' : '9.0'}).b * 0.15; ${rug ? 'gSheen = 0.6;' : 'gRough = 0.35 + 0.3 * texture2D(uWear, vMapUv * 3.0).r;'}` : '',
    fhead: rich ? 'float gLum = 0.0;' : '',
    normal: rich ? `{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
      vec3 bn = abs(det) * normal - sign(det) * (dFdx(gLum) * r1 + dFdy(gLum) * r2) * ${rug ? '0.004' : '0.0015'}; if (dot(bn, bn) > 1e-24) normal = normalize(bn); }` : undefined });
  atlases.set(key, m); return m;
}

// ---------------------------------------------------------------- foliage
let leafMat = null, leafTier = null;
function foliageMat(q) {
  if (leafMat && leafTier === q) return leafMat;
  leafTier = q;
  const m = new THREE.MeshStandardMaterial({ alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true });
  m.map = new THREE.Texture(); m.alphaTest = 0.45;
  pendingTex.push(tex('foliage', { repeat: false }).then(t => { m.map = t; m.needsUpdate = true; }).catch(() => {}));
  leafMat = patch(m, {
    key: 'leaf' + (q.detail ? 1 : 0), sss: q.detail > 0, vhead: 'attribute float snowy; attribute float lcut; varying float vSnowy;', vmain: 'vSnowy = snowy; if (lcut > 0.5 && (lcut < 1.5 ? uCut.x : lcut < 2.5 ? uCut.y : lcut < 3.5 ? uCut.z : uCut.w) > 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);',
    vbegin: `float tip = fract(uv.y * 2.0);
      float sw = (sin(uTime * 1.3 + position.x * 0.7 + position.z * 0.5) * 0.04 + sin(uTime * 3.1 + position.x * 2.1) * 0.012) * uWind * (0.4 + tip); transformed.x += sw; transformed.z += sw * 0.6;
      vec2 away = position.xz - uHero.xz; float hd = length(away); if (hd < 0.9 && abs(position.y - uHero.y) < 1.2) { transformed.xz += away / max(hd, 0.05) * (0.9 - hd) * 0.35 * tip; transformed.y -= (0.9 - hd) * 0.15 * tip; }`,
    fhead: 'varying float vSnowy;',
    albedo: `if (vSnowy > 0.0) { float l = dot(diffuseColor.rgb, vec3(0.33)); float n = texture2D(uNoise, vWPos.xz * 0.8 + vWPos.y).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.9, 0.97), vSnowy * smoothstep(0.35, 0.6, n + l * 3.0 + (gl_FrontFacing ? 0.15 : -0.3))); }
      gSss = 0.8 * (1.0 - vSnowy * 0.7); gSssC = vec3(0.75, 1.0, 0.35); gThin = 1.0; gRough = 0.62;`,
    normal: 'normal = normalize(vNormal);',
    // light through the leaves
    light: `irradiance += uSunCol * ${q.detail ? '1.0' : '1.6'} * pow(max(dot(normalize(vWPos - cameraPosition), uSunDir), 0.0), 3.0);`,
  });
  return leafMat;
}

class Cards {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.s = []; this.i = []; this.k = 0; this.cut = 0; this.cuts = []; }
  // quad with centre-bottom o, half-width axis u, full-height axis v, atlas cell
  add(o, u, v, n, cell, c, snow = 0, centred = true) {
    const cx = (cell % 4) * 0.25, cy = cell < 4 ? 0.5 : 0, b = centred ? -0.5 : 0;
    const P = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
    for (const [a, t] of P) {
      const tt = t + b; this.p.push(o[0] + u[0] * a + v[0] * tt, o[1] + u[1] * a + v[1] * tt, o[2] + u[2] * a + v[2] * tt);
      this.n.push(n[0], n[1], n[2]); this.uv.push(cx + 0.001 + (a * 0.5 + 0.5) * 0.248, cy + 0.002 + t * 0.496); this.c.push(c[0], c[1], c[2]); this.s.push(snow); this.cuts.push(this.cut);
    }
    this.i.push(this.k, this.k + 1, this.k + 2, this.k, this.k + 2, this.k + 3); this.k += 4;
  }
  build(q, cast = true) {
    if (!this.k) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('snowy', new THREE.Float32BufferAttribute(this.s, 1)); g.setAttribute('lcut', new THREE.Float32BufferAttribute(this.cuts, 1));
    g.setIndex(this.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, foliageMat(q)); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
  }
}
const norm3 = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

function dressTree(cards, it, r, q) {
  const k = MODELS[it.m].k, s = it.s, c = Math.cos(it.ry), sn = Math.sin(it.ry);
  const W = ([x, y, z]) => [it.x + (x * c + z * sn) * s, it.y + y * s, it.z + (-x * sn + z * c) * s];
  const tint = new THREE.Color(it.leaf || '#ffffff');
  if (it.m.startsWith('fir')) {
    const snow = it.m.includes('snow') ? 1 : 0, lo = it.m.endsWith('lo');
    for (const key in k) {
      const [x, y, z] = k[key], L = Math.hypot(x, z) * 1.15, a = Math.atan2(z, x) - it.ry, dx = Math.cos(a), dz = Math.sin(a);
      const len = L * s, w = len * (lo ? 0.75 : 0.55), o = [it.x, it.y + (y + 0.5) * s, it.z];
      const v = [dx * len, -len * 0.45, dz * len], sh = 0.55 + 0.45 * (y / 14) + r() * 0.15, cc = [tint.r * sh, tint.g * sh, tint.b * sh];
      const n = norm3([dx * 0.7, 0.7, dz * 0.7]);
      // winding so the top faces up
      cards.add(o, [dz * w, w * 0.25, -dx * w], v, n, 3, cc, snow, false);
      if (!lo && q.detail > 0) cards.add(o, [dz * w * 0.3, w * 0.7, -dx * w * 0.3], v, n, 3, cc, snow * 0.5, false);
    }
    return;
  }
  const keys = Object.keys(k), per = q.detail > 1 ? 3 : 2;
  for (const key of keys) for (let i = 0; i < per; i++) {
    const p = W(k[key]); p[0] += r.range(-0.7, 0.7) * s; p[1] += r.range(-0.4, 0.8) * s; p[2] += r.range(-0.7, 0.7) * s;
    const a = r() * 6.28, t = r.range(-0.8, 0.8), sz = r.range(1.1, 1.7) * s * (q.detail > 1 ? 1 : 1.25);
    const n = norm3([p[0] - it.x, (p[1] - it.y - 4.5 * s) * 1.2 + 1, p[2] - it.z]);
    const sh = clamp(0.5 + (p[1] - it.y - 3 * s) / (6 * s), 0.45, 1.1) * r.range(0.85, 1.1);
    cards.add(p, [Math.cos(a) * sz, 0, Math.sin(a) * sz], [-Math.sin(a) * t * sz * 2, sz * 2 * Math.cos(t), Math.cos(a) * t * sz * 2], n, r() < 0.5 ? 0 : 1, [tint.r * sh, tint.g * sh, tint.b * sh]);
  }
}

// ---------------------------------------------------------------- terrain
let demBuf = null;
export async function loadDem() { demBuf = demBuf || await raw('dem.bin'); }
const mir = t => 1 - Math.abs(1 - (((t % 2) + 2) % 2));
function demAt(name, u, v) {
  const d = DEMS[name], a = new Uint16Array(demBuf, d.o, d.n * d.n), n = d.n;
  const x = clamp(u, 0, 0.999) * (n - 1), y = clamp(v, 0, 0.999) * (n - 1), i = x | 0, j = y | 0, fx = x - i, fy = y - j;
  const g = (p, q) => a[q * n + p] / 65535;
  return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy;
}

function terrainMat(t, q) {
  const [a, b = a, c = b] = t.tex;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const blank = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blank.needsUpdate = true;
  const flat = new THREE.DataTexture(new Uint8Array([128, 128, 230, 255]), 1, 1); flat.needsUpdate = true;
  const rs = t.rockScale || 1;
  const u = { tA: { value: blank }, tB: { value: blank }, tR: { value: blank }, nA: { value: flat }, nB: { value: flat }, nR: { value: flat },
    uSc: { value: new THREE.Vector3(1 / texScale(a), 1 / texScale(b), 1 / (texScale(c) * rs)) },
    uTA: { value: col(t.tintA || '#fff') }, uTB: { value: col(t.tintB || '#fff') }, uTR: { value: col(t.tintR || '#fff') }, uStrata: { value: t.strata || 0 }, tF: { value: blank }, uFar: { value: new THREE.Vector4(t.far ? 1 : 0, 1 / (texScale(t.far?.[0] || a) * (t.far?.[1] || 1)), t.far?.[2] || 60, t.far?.[3] || 200) } };
  const pend = [[a, 'tA', 't_'], [b, 'tB', 't_'], [c, 'tR', 't_'], [a, 'nA', 'n_'], [b, 'nB', 'n_'], [c, 'nR', 'n_'], ...(t.far ? [[t.far[0], 'tF', 't_']] : [])].map(([n, k, p]) => tex(p + n, { srgb: p === 't_' }).then(x => { u[k].value = x; }).catch(() => {}));
  const pom = !!q.pom && (t.inner || 60) < 500, tq = { pom: q.pom > 8 ? Math.min(q.pom, 20) : 8, pomShadow: q.pomShadow ? Math.min(8, q.pomShadow) : 0 };
  let owned = null;
  const soft = n => (/snow/.test(n) ? 1 : /grass/.test(n) ? 0.4 : 0);
  if (pom) {
    const S = q.detail > 1 ? 512 : 256, dep = n => Math.min(0.14, reliefOf(n) * (/grass/.test(n) ? 1.0 : 1.4));
    u.tH = { value: blank }; u.uDep = { value: new THREE.Vector4(dep(a), dep(b), Math.min(0.4, reliefOf(c) * Math.min(rs, 2)), 0) };
    u.uSoft = { value: new THREE.Vector2(soft(a), soft(b)) };
    pend.push(Promise.all([a, b, c].map(n => tex('h_' + n, { srgb: false }))).then(hs => {
      const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d', { willReadFrequently: true }), d = new Uint8Array(S * S * 4).fill(255);
      hs.forEach((h, k) => { x.drawImage(h.image, 0, 0, S, S); const px = x.getImageData(0, 0, S, S).data; for (let i = 0; i < S * S; i++) d[i * 4 + k] = px[i * 4]; });
      owned = new THREE.DataTexture(d, S, S); owned.wrapS = owned.wrapT = THREE.RepeatWrapping; owned.generateMipmaps = true; owned.minFilter = THREE.LinearMipmapLinearFilter; owned.magFilter = THREE.LinearFilter; owned.needsUpdate = true;
      u.tH.value = owned; u.uDep.value.w = Math.log2(S); m.userData.owned = owned;
    }).catch(() => {}));
  }
  const far = (q.pomFar || 10) * 0.9, Z = 'vec4(0.0)';
  patch(m, {
    key: `terrain${q.detail}.${pom ? tq.pom + '.' + tq.pomShadow + '.' + far : 0}`, uniforms: u, weather: !!t.weather, occ: true, keyShadow: pom && tq.pomShadow > 0, sss: pom && (soft(a) || soft(b)) > 0,
    fhead: `uniform sampler2D tA, tB, tR, nA, nB, nR, tF; uniform vec4 uFar; uniform vec3 uSc, uTA, uTB, uTR; uniform float uStrata; vec3 gN;
      ${pom ? `uniform sampler2D tH; uniform vec4 uDep; uniform vec2 uSoft; float gMix = 0.0, gLod = 0.0;
      // the march runs in metres over the ground; where two grounds meet the higher one shows through
      ${marcher('gnd', 'gMix < 0.02 ? textureLod(tH, q * uSc.x, gLod).r : gMix > 0.98 ? textureLod(tH, q * uSc.y, gLod).g : mix(textureLod(tH, q * uSc.x, gLod).r, textureLod(tH, q * uSc.y, gLod).g, gMix)', tq)}
      ${q.detail > 1 ? marcher('crag', 'textureLod(tH, q, gLod).b', { pom: 12, pomShadow: 0 }) : ''}` : ''}`,
    map: `
      vec3 wn = normalize(vWNrm); float nz = texture2D(uNoise, vWPos.xz * 0.013).r, nz2 = texture2D(uNoise, vWPos.xz * 0.11).g;
      float dist = length(vWPos - cameraPosition), farK = smoothstep(15.0, 80.0, dist);
      float mb = smoothstep(0.35, 0.65, vColor.r + (nz2 - 0.5) * 0.5);
      vec3 an = pow(abs(wn), vec3(4.0)); an /= an.x + an.y + an.z;
      float mr = clamp(smoothstep(0.82, 0.62, wn.y + (nz2 - 0.5) * 0.15) + vColor.g, 0.0, 1.0);
      vec2 gp = vWPos.xz, gx = dFdx(gp), gy = dFdy(gp);
      vec3 rp = vWPos * uSc.z;
      float cav = 1.0, nearK = 0.0;
      ${pom ? `if (uDep.w > 0.0 && dist < ${far.toFixed(1)}) {
        vec3 R = (vWPos - cameraPosition) / dist; float vn = -dot(R, wn), fade = (1.0 - smoothstep(${(far * 0.55).toFixed(1)}, ${far.toFixed(1)}, dist)) * uPomK;
        float foot = max(min(length(gx), length(gy)), 1e-4); nearK = fade;
        gMix = mb; gLod = max(0.0, uDep.w + log2(max(sqrt(length(gx) * length(gy)) * uSc.x, 1e-6)) );
        float D = mix(uDep.x, uDep.y, mb) * fade * (1.0 - mr);
        if (D > 0.002 && vn > 0.0) {
          vec3 W = R * (D / max(vn, 0.12)); float px = length(W.xz) / foot;
          if (px > 1.0) {
            int n = int(clamp(px * 0.7, 5.0, ${tq.pom.toFixed(1)})); float h; vec2 o = gp - W.xz * 0.45;
            float tt = gnd(o, W.xz, n, ${Z}, ${Z}, ${Z}, 0.0, ${tq.pom > 8 ? 'dither()' : '0.5'}, h);
            gp = o + W.xz * tt; cav = mix(1.0, 0.6 + 0.4 * smoothstep(0.0, 0.8, h), fade * clamp(D / 0.04, 0.3, 1.0));
            ${tq.pomShadow ? `float ln = dot(uKey.xyz, wn); if (uKeyOn > 0.0 && ln > 0.03 && tt > 0.03) gKeyVis = mix(1.0, gndS(gp, 1.0 - h, (uKey.xyz * (D / max(ln, 0.12))).xz), 0.8 * uKeyOn * fade);` : ''}
          }
        }
        if (mb > 0.02 && mb < 0.98) { float ha = textureLod(tH, gp * uSc.x, gLod).r, hb = textureLod(tH, gp * uSc.y, gLod).g;
          mb = mix(mb, clamp((mb - 0.5) * 2.5 + 0.5 + (hb - ha) * 1.6, 0.0, 1.0), fade); }
        ${q.detail > 1 ? `if (mr > 0.5 && vn > 0.0) {
          float Dr = uDep.z * fade; vec3 W = R * (Dr / max(vn, 0.15)) * uSc.z; bool sx = an.x > an.z && an.x > an.y, sy = !sx && an.y > an.z;
          vec2 r0 = sx ? rp.zy : sy ? rp.xz : rp.xy, rw = sx ? W.zy : sy ? W.xz : W.xy; float h;
          gLod = max(0.0, uDep.w + log2(max(foot * 2.0 * uSc.z, 1e-6)));
          float tt = crag(r0 - rw * 0.5, rw, 10, ${Z}, ${Z}, ${Z}, 0.0, dither(), h);
          rp += W * (tt - 0.5); cav = mix(cav, 0.6 + 0.4 * h, fade);
        }` : ''}
        gSss = mix(uSoft.x, uSoft.y, mb) * (1.0 - mr) * 0.6; gSssC = uSoft.x > 0.9 || uSoft.y > 0.9 ? vec3(0.5, 0.75, 1.0) : vec3(0.8, 1.0, 0.5);
      }` : ''}
      vec2 ua = gp * uSc.x, ub = gp * uSc.y;
      float macro = ${pom ? 'mix(0.35, 0.15, nearK)' : '0.35'};
      vec3 ca = mix(texture(tA, ua).rgb, texture(tA, vWPos.xz * uSc.x * 0.173 + 0.3).rgb, macro + farK * 0.5) * uTA;
      vec3 cb = mix(texture(tB, ub).rgb, texture(tB, vWPos.xz * uSc.y * 0.21).rgb, macro * 0.86 + farK * 0.5) * uTB;
      vec3 cr = (texture(tR, rp.zy).rgb * an.x + texture(tR, rp.xz).rgb * an.y + texture(tR, rp.xy).rgb * an.z) * uTR;
      if (uStrata > 0.0) { float sy = vWPos.y * 0.0016 + nz * 0.003; vec3 s3 = texture2D(uNoise, vec2(sy, 0.3)).rgb; float st = texture2D(uNoise, vec2(sy * 6.0, 0.7)).g;
        float gully = texture2D(uNoise, vec2((vWPos.x + vWPos.z) * 0.004, vWPos.y * 0.0006)).b;
        vec3 band = mix(vec3(1.35, 0.6, 0.36), vec3(1.3, 1.05, 0.8), smoothstep(0.4, 0.6, s3.r)); band = mix(band, vec3(0.8, 0.68, 0.66), smoothstep(0.55, 0.68, s3.g) * 0.7);
        cr = mix(cr, vec3(dot(cr, vec3(0.45))) * band * (0.7 + st * 0.6) * (0.7 + gully * 0.6), uStrata); }
      vec3 gc = mix(ca, cb, mb);
      if (uFar.x > 0.0) gc = mix(gc, texture2D(tF, vWPos.xz * uFar.y).rgb * uTA, smoothstep(uFar.z, uFar.w, dist) * 0.8);
      diffuseColor.rgb = mix(gc, cr, mr) * (0.8 + nz * 0.4) * vColor.b;
      vec3 na = mix(texture(nA, ua).xyz, texture(nB, ub).xyz, mb);
      bool sideX = an.x > an.z; vec3 nr = sideX ? texture(nR, rp.zy).xyz : texture(nR, rp.xy).xyz;
      vec2 dA = (na.xy * 2.0 - 1.0) * (1.0 - farK * 0.7), dR = nr.xy * 2.0 - 1.0;
      gN = normalize(wn + mix(vec3(dA.x, 0.0, dA.y), (sideX ? vec3(0.0, dR.y, dR.x) : vec3(dR.x, dR.y, 0.0)) * 0.8, mr));
      gRough = clamp(mix(na.z, nr.z, mr) + (nz2 - 0.5) * 0.15, 0.3, 1.0);
      gAO = cav; gCav = cav;`,
    color: '', normal: 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);',
  });
  return { m, pend };
}

function buildTerrain(set, q, group, pend) {
  const t = set.terrain, size = t.size || 600, n = Math.round((t.res || 128) * (q.detail ? 1 : 0.5));
  const [cx, cz] = t.center || [0, 0];
  const inner = t.inner || 60;
  const warpC = v => { const a = Math.abs(v), s = Math.sign(v); return s * (a < 0.6 ? a / 0.6 * inner : inner + ((a - 0.6) / 0.4) ** 2 * (size - inner)); };
  let g;
  if (t.polar) { // rings that widen with distance keep far cliffs crisp
    const na = n * 2, nr = n, pos = new Float32Array((na + 1) * (nr + 1) * 3), idx = [];
    for (let j = 0; j <= nr; j++) { const u = j / nr, r = u < 0.2 ? u / 0.2 * inner : inner * (size / inner) ** ((u - 0.2) / 0.8);
      for (let i = 0; i <= na; i++) { const a = i / na * Math.PI * 2; pos.set([Math.cos(a) * r, 0, Math.sin(a) * r], (j * (na + 1) + i) * 3); } }
    for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + na + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  } else { g = new THREE.PlaneGeometry(2, 2, n, n); g.rotateX(-Math.PI / 2); }
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  const H = (x, z) => {
    let y = set.ground ? set.ground(x, z) : 0;
    if (t.dem) { const [name, span, amp, ox = 0.5, oz = 0.5, r0 = inner, r1 = inner * 3] = t.dem; const d = Math.hypot(x - cx, z - cz); const k = smooth((d - r0) / (r1 - r0)); if (k > 0) y += (demAt(name, mir(ox + (x - cx) / span), mir(oz + (z - cz) / span)) - (t.demBase ?? 0.2)) * amp * k; }
    if (t.outer) y += t.outer(x, z);
    return y;
  };
  for (let i = 0; i < p.count; i++) {
    const x = cx + (t.polar ? p.getX(i) : warpC(p.getX(i))), z = cz + (t.polar ? p.getZ(i) : warpC(p.getZ(i))), y = H(x, z); p.setXYZ(i, x, y, z);
    const m = t.mask ? t.mask(x, z, y) : [smooth(fbm(x * 0.05, z * 0.05) * 2 + 0.3), 0, 1];
    c[i * 3] = m[0]; c[i * 3 + 1] = m[1] || 0; c[i * 3 + 2] = m[2] ?? 1;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
  const { m, pend: pd } = terrainMat(t, q); pend.push(...pd);
  const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.matrixAutoUpdate = false; group.add(me);
  return H;
}

// ---------------------------------------------------------------- signs
export function signTexture(text, w, h, o = {}) {
  const S = Math.min(1024, Math.max(128, 256 * Math.max(w, h) * (o.res || 1))), cw = w >= h ? S : S * w / h, ch = h >= w ? S : S * h / w;
  const c = document.createElement('canvas'); c.width = Math.max(32, cw | 0); c.height = Math.max(32, ch | 0);
  const x = c.getContext('2d');
  if (o.bg !== null) { x.fillStyle = o.bg || '#e8e0cc'; x.fillRect(0, 0, c.width, c.height); }
  if (o.draw) o.draw(x, c.width, c.height);
  if (o.border) { x.strokeStyle = o.border; x.lineWidth = c.height * 0.04; x.strokeRect(x.lineWidth, x.lineWidth, c.width - 2 * x.lineWidth, c.height - 2 * x.lineWidth); }
  if (text) {
    const lines = String(text).split('\n'); let fs = c.height / (lines.length * 1.35 + 0.5);
    const font = s => `${o.weight || 'bold'} ${s}px ${o.font || 'Georgia, "Times New Roman", serif'}`;
    x.font = font(fs); const mw = Math.max(...lines.map(l => x.measureText(l).width)); if (mw > c.width * 0.88) fs *= c.width * 0.88 / mw;
    x.font = font(fs); x.fillStyle = o.fg || '#1a1a1a'; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (o.neon) { x.shadowColor = o.fg; x.shadowBlur = fs * 0.4; }
    lines.forEach((l, i) => x.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * fs * 1.25));
  }
  if (o.after) o.after(x, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function weatherSign(x, w, h) {
  const r = rng(w * 7 + h);
  for (let i = 0; i < 40; i++) { const px = r() * w, py = r() * h, rad = (0.05 + r() * 0.2) * h, g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, 'rgba(60,40,20,.10)'); g.addColorStop(1, 'rgba(60,40,20,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,.12)'); g.addColorStop(0.2, 'rgba(0,0,0,0)'); g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(30,20,10,.22)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
}
const glowAt = (x, px, py, rad, c) => { const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); };
// Pictures painted for particular signs.
const ART = {
  // the guards' car: bunks, a stove and a table laid for supper
  heaven(x, w, h) {
    x.fillStyle = '#3a1c08'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) { x.fillStyle = `rgba(${120 + (i * 37) % 40},60,20,.5)`; x.fillRect(0, i * h / 12, w, h / 12 - 2); }
    glowAt(x, w * 0.5, h * 0.2, w * 0.8, 'rgba(255,190,100,1)'); glowAt(x, w * 0.72, h * 0.75, w * 0.4, 'rgba(255,110,30,1)');
    x.fillStyle = '#2a1406';
    for (const y of [0.35, 0.6, 0.85]) { x.fillRect(0, h * y, w * 0.3, h * 0.05); x.fillStyle = '#8a5a30'; x.fillRect(w * 0.02, h * (y - 0.06), w * 0.26, h * 0.06); x.fillStyle = '#2a1406'; }
    x.fillRect(w * 0.28, h * 0.2, w * 0.03, h); x.fillRect(w * 0.64, h * 0.62, w * 0.18, h * 0.38); x.fillRect(w * 0.71, 0, w * 0.04, h * 0.62);
    x.fillStyle = '#ffb040'; x.fillRect(w * 0.68, h * 0.72, w * 0.1, h * 0.1);
    x.fillStyle = '#e8d0a0'; x.fillRect(w * 0.36, h * 0.66, w * 0.24, h * 0.05); x.fillStyle = '#2a1406'; x.fillRect(w * 0.47, h * 0.7, w * 0.03, h * 0.3);
    x.fillRect(w * 0.4, h * 0.56, w * 0.025, h * 0.1); x.fillRect(w * 0.52, h * 0.6, w * 0.05, h * 0.06);
    x.fillStyle = '#fff0c0'; x.beginPath(); x.arc(w * 0.5, h * 0.16, w * 0.04, 0, 7); x.fill();
    x.strokeStyle = '#1a0c04'; x.lineWidth = w * 0.06; x.strokeRect(0, 0, w, h);
  },
  doorway(x, w, h) {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffd890'); g.addColorStop(0.65, '#e08a30'); g.addColorStop(0.66, '#8a4a18'); g.addColorStop(1, '#c87a30'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    glowAt(x, w * 0.5, h * 0.25, w * 0.6, 'rgba(255,250,220,1)');
    x.fillStyle = 'rgba(90,40,10,.7)'; x.fillRect(w * 0.15, h * 0.55, w * 0.7, h * 0.04); x.fillRect(w * 0.2, h * 0.58, w * 0.05, h * 0.15); x.fillRect(w * 0.75, h * 0.58, w * 0.05, h * 0.15);
    for (let i = 0; i < 4; i++) { x.fillRect(w * (0.25 + i * 0.15), h * 0.5, w * 0.02, h * 0.05); glowAt(x, w * (0.26 + i * 0.15), h * 0.49, w * 0.06, 'rgba(255,255,220,1)'); }
    x.strokeStyle = '#1a0c04'; x.lineWidth = w * 0.08; x.strokeRect(0, 0, w, h);
  },
  tv(x, w, h) {
    const r = rng(3); x.fillStyle = '#8090a8'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const v = 90 + r() * 160; x.fillStyle = `rgb(${v},${v},${v + 10})`; x.fillRect(r() * w, r() * h, 3, 2); }
    x.fillStyle = 'rgba(30,35,45,.6)'; x.fillRect(0, h * 0.7, w, h * 0.3); x.beginPath(); x.ellipse(w * 0.5, h * 0.45, w * 0.25, h * 0.05, -0.2, 0, 7); x.fill(); x.fillRect(w * 0.47, h * 0.25, w * 0.06, h * 0.4);
    const g = x.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.65); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.9)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  },
  space(x, w, h) {
    const r = rng(5); x.fillStyle = '#05030f'; x.fillRect(0, 0, w, h);
    glowAt(x, w * 0.3, h * 0.4, w * 0.5, 'rgba(120,60,200,.6)'); glowAt(x, w * 0.7, h * 0.6, w * 0.4, 'rgba(40,160,120,.45)'); glowAt(x, w * 0.55, h * 0.3, w * 0.25, 'rgba(220,120,160,.3)');
    for (let i = 0; i < 400; i++) { const s = r() < 0.05 ? 3 : 1.5; x.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; x.fillRect(r() * w, r() * h, s, s); }
    for (let i = 0; i < 7; i++) { x.strokeStyle = r.pick(['#80ffb0', '#c090ff', '#ffd080']); x.lineWidth = 2; x.globalAlpha = 0.6; x.beginPath(); x.moveTo(0, r() * h); x.bezierCurveTo(w * .3, r() * h, w * .6, r() * h, w, r() * h); x.stroke(); } x.globalAlpha = 1;
    const g = x.createRadialGradient(w * 0.68, h * 0.62, 2, w * 0.72, h * 0.68, w * 0.16); g.addColorStop(0, '#e0c0ff'); g.addColorStop(0.6, '#6a40a0'); g.addColorStop(1, '#100820'); x.fillStyle = g; x.beginPath(); x.arc(w * 0.72, h * 0.68, w * 0.14, 0, 7); x.fill();
  },
  clouds(x, w, h) {
    const r = rng(8), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a6ab0'); g.addColorStop(0.6, '#a8c8e8'); g.addColorStop(1, '#f0f4f8'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) glowAt(x, r() * w, h * (0.6 + r() * 0.4), h * (0.08 + r() * 0.12), 'rgba(255,255,255,.8)');
  },
  // a control room behind glass
  booth(x, w, h) {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#101820'); g.addColorStop(1, '#2a3a48'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    glowAt(x, w * 0.5, h * 0.1, w * 0.3, 'rgba(255,220,160,.5)');
    x.fillStyle = '#3a4650'; for (const px of [0.08, 0.2, 0.78]) { x.fillRect(w * px, h * 0.2, w * 0.1, h * 0.8); for (const o of [0.03, 0.07]) { x.fillStyle = '#8890a0'; x.beginPath(); x.arc(w * (px + o), h * 0.35, h * 0.06, 0, 7); x.fill(); } x.fillStyle = '#3a4650'; }
    x.fillStyle = '#0a0e12'; x.beginPath(); x.arc(w * 0.55, h * 0.42, h * 0.1, 0, 7); x.fill(); x.fillRect(w * 0.5, h * 0.52, w * 0.1, h * 0.5);
    x.fillStyle = '#1c242c'; x.fillRect(w * 0.3, h * 0.72, w * 0.45, h * 0.3);
    const r = rng(4); for (let i = 0; i < 24; i++) { x.fillStyle = r.pick(['#ffc060', '#ff5040', '#80ff90', '#ffc060']); x.fillRect(w * (0.32 + i * 0.017), h * (0.78 + (i % 3) * 0.05), w * 0.008, h * 0.025); }
    x.fillStyle = 'rgba(255,255,255,.06)'; x.beginPath(); x.moveTo(w * 0.6, 0); x.lineTo(w * 0.7, 0); x.lineTo(w * 0.6, h); x.lineTo(w * 0.5, h); x.fill();
  },
  nightsky(x, w, h) {
    const r = rng(8), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#050a1c'); g.addColorStop(1, '#1c2c50'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 80; i++) { x.fillStyle = `rgba(255,255,255,${r()})`; x.fillRect(r() * w, r() * h * 0.7, 1.5, 1.5); }
    for (let i = 0; i < 30; i++) glowAt(x, r() * w, h * (0.8 + r() * 0.2), h * 0.1, 'rgba(80,100,150,.4)');
  },
};
export function signMesh(s, bake) {
  if (s.stripe) s = { ...s, bg: '#111111', draw: (x, w, h) => { x.fillStyle = '#e87a1a'; for (let i = -h; i < w; i += h) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + h / 2, h); x.lineTo(i + h, 0); x.lineTo(i + h / 2, 0); x.fill(); } } };
  if (s.cowboy) s = { ...s, draw: (x, w, h) => { x.fillStyle = '#e8c890'; x.fillRect(0, 0, w, h * .6); x.fillStyle = '#4a3020'; x.beginPath(); x.ellipse(w / 2, h, w * .32, h * .38, 0, 0, 7); x.fill(); x.fillStyle = '#c89070'; x.beginPath(); x.arc(w / 2, h * .45, h * .16, 0, 7); x.fill(); x.fillStyle = '#3a2414'; x.fillRect(w * .28, h * .3, w * .44, h * .06); x.fillRect(w * .38, h * .12, w * .24, h * .2); } };
  if (s.books) s = { ...s, draw: (x, w, h) => { const r = rng(9); for (let j = 0; j < 3; j++) for (let i = 0; i < 26; i++) { x.fillStyle = r.pick(['#8a2a20', '#2a4a6a', '#c8a040', '#3a6a4a', '#d8d0c0', '#6a3a6a']); const bh = h * r.range(.2, .28); x.fillRect(i * w / 26 + 2, (j + 1) * h / 3 - bh - 6, w / 26 - 4, bh); } } };
  if (s.art && ART[s.art]) s = { ...s, draw: ART[s.art] };
  else if (s.text && !s.glow && !s.draw && s.bg !== null) s = { ...s, after: weatherSign };
  const t = s.tex || signTexture(s.text, s.w, s.h, s);
  const m = s.glow ? new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(s.glow, s.glow, s.glow), transparent: s.bg === null, side: s.two ? THREE.DoubleSide : THREE.FrontSide, fog: !s.nofog })
    : new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, transparent: s.bg === null, alphaTest: s.bg === null ? 0.3 : 0, emissive: s.emit ? 0xffffff : 0, emissiveMap: s.emit ? t : null, emissiveIntensity: s.emit || 0, side: s.two ? THREE.DoubleSide : THREE.FrontSide });
  const me = new THREE.Mesh(s.round ? new THREE.CircleGeometry(0.5, 40).scale(s.w, s.h, 1) : new THREE.PlaneGeometry(s.w, s.h), m); me.position.set(s.x, s.y, s.z); me.rotation.set(s.rx || 0, s.ry || 0, 0, 'YXZ'); me.receiveShadow = !s.glow;
  if (bake && !s.glow && !s.emit) {
    const o = [0, 0, 0], nx = Math.sin(s.ry || 0), nz = Math.cos(s.ry || 0); bake(s.x + nx * 0.3, s.y, s.z + nz * 0.3, nx, 0, nz, o, true);
    m.emissiveMap = t; m.emissive.setRGB(o[0] / Math.PI, o[1] / Math.PI, o[2] / Math.PI);
  }
  return me;
}

// ---------------------------------------------------------------- world
export class World {
  constructor(R) { this.R = R; this.group = null; this.gen = 0; }

  clear() {
    this.R.lamps = [];
    if (!this.group) return;
    this.R.scene.remove(this.group);
    this.group.traverse(o => {
      if (o.geometry && !o.userData.shared) o.geometry.dispose();
      if (o.userData.own) { o.material.map?.dispose(); o.material.dispose(); }
      if (o.isInstancedMesh) o.dispose();
    });
    for (const m of this.owned) { m.userData?.owned?.dispose(); m.dispose(); }
    for (const k in this.artT) this.artT[k].dispose();
    this.group = null;
  }

  async build(set, lookOver = {}) {
    const gen = ++this.gen, R = this.R, q = R.q;
    const L = { ...LOOKS[set.look], ...set.over, ...lookOver };
    if (set.terrain?.dem) await loadDem();
    const [az, el] = (L.sun || [30, 50]).map(THREE.MathUtils.degToRad);
    const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const fog = col(L.fog || '#808080', L.fogK ?? 1);
    const skyO = { mode: L.mode, sky: L.mode ? null : L.sky, gain: L.gain_ ?? 1, tint: L.tint, fog, haze: L.haze, zen: L.zen, hor: L.hor, k: L.k, smoke: L.smoke, stars: L.stars, sunCol: L.sunC, sunK: L.sunK ?? 0, ground: L.ground, indoor: L.indoor && !L.mode, hdri: L.mode ? L.hdri : null, hdriK: L.hdriK };
    const envO = L.indoor && !L.mode ? { ...skyO, sunK: 0 } : { ...skyO, gain: (L.gain_ ?? 1) };
    const env = await R.sky.set(envO, L.bg ? { ...L.bg, fog } : null, sunDir, () => gen === this.gen);
    if (gen !== this.gen) return false;
    this.clear();
    this.set = set; this.L = L; this.owned = []; this.emitters = []; this.movers = []; this.dyn = {}; this.tick = []; this.named = {}; this.swarm = null; this.cutaway = []; this.room = null; this.artT = {}; this.key = null; this.blocks = []; this.panes = null;
    const g = this.group = new THREE.Group(); R.scene.add(g);
    const r = rng(set.id + 'w');
    G.uCut.value.set(0, 0, 0, 0); G.uCutC.value = 0; G.uOccK.value = 0; R.anchor = null; R.vol = null; R.ssr = 0;
    if (R.spot) { R.spot.visible = false; R.spot.intensity = 0; }

    // daylight through the windows of a closed room
    const sh = set.shell || set.bakeBox, closed = set.shell && L.indoor && !sh.open && sh.ceil;
    const holes = set.shell && L.indoor ? openings(set) : [];
    const through = closed && L.day && q.shadow ? sunThrough(holes, L, set) : null;
    if (through) { sunDir.copy(through.dir); L.sunC = L.day[0]; L.sunI = L.day[1]; }

    R.scene.environment = env; R.scene.environmentIntensity = L.env;
    R.scene.fog.color.copy(fog); R.scene.fog.density = L.fogD; FXU.uFogC.value.copy(fog); FXU.uFogD.value = L.fogD;
    R.sky.mesh.visible = !L.indoor || !!L.mode || !!L.bg;
    R.r.setClearColor(closed ? col(L.fog || '#000000', 0.2) : fog, 1);
    R.sunDir.copy(sunDir); R.sun.color.set(L.sunC || '#ffffff'); R.sun.intensity = L.sunI || 0; R.sun.visible = true;
    R.sun.castShadow = q.shadow > 0 && (L.sunI || 0) > 0;
    R.sunCol.set(L.sunC || '#ffffff'); R.setShadow(L.shadow || 24); R.look = L;
    R.sun.shadow.normalBias = through ? 0.02 : 0.03; R.sun.shadow.bias = through ? -0.0003 : -0.0004;
    G.uSnow.value = L.snow || 0; G.uWet.value = L.wet || 0; G.uGlow.value = L.glow ?? 3; G.uLit.value = L.lit ?? 1.2;
    G.uWin.value.set(L.win || '#ffffff').multiplyScalar(L.winK ?? 1);
    G.uFogH.value.fromArray(L.fogH || [0, 0, 0.1]); G.uSunDir.value.copy(sunDir); G.uSunCol.value.set(L.sunC || '#000').multiplyScalar(L.indoor ? 0 : (L.sunI || 0) * 0.08);
    G.uBake.value = 1; G.uRefl.value = 0; G.uShade.value = L.shade ?? (L.indoor ? (L.night ? 1.1 : 0.5) : 0.6);

    // baked light for interiors
    const lights = set.lights.map(l => ({ ...l, c: new THREE.Color(l.color) }));
    this.lights = lights;
    this.glows = []; R.lamps = [];
    if (q.haze) lampSources(set).forEach((s, i) => { if (s) this.glows.push({ ...s, l: lights[i], c: lights[i].c, g: 0, d: 0 }); });
    const amb = L.amb || [0, 0, 0];
    let bake = null;
    if (L.indoor && sh) {
      const B0 = this.room = roomBox(sh), area = sh.w * sh.d;
      const extra = [];
      for (const l of lights) if (l.win && l.side) { [l.nx, l.nz] = INWARD[l.side]; l.x -= l.nx * 0.6; l.z -= l.nz * 0.6; l.range = Math.max(l.range, 11); if (through && l.side === through.side) l.i *= 0.8; }
      // every window lets some sky in
      const sky = col(L.win || '#ffffff');
      for (const h of holes) {
        if (h.dark || lights.some(l => l.win && Math.hypot(l.x - h.x, l.z - h.z) < 1.2)) continue;
        const [nx, nz] = INWARD[h.side], a = h.w * (h.y1 - h.y0);
        extra.push({ x: h.x + nx * 0.4, y: (h.y0 + h.y1) / 2, z: h.z + nz * 0.4, nx, nz, c: h.color ? col(h.color) : sky, i: (h.i ?? (L.night ? 0.8 : 3.5) * Math.min(1.5, a / 2.5)), range: h.range || 8 });
      }
      const bounce = [0, 0, 0];
      const floorC = meanOf(sh.floor), wallC = meanOf(typeof sh.wall === 'object' && !Array.isArray(sh.wall) ? sh.wall.n : sh.wall);
      if (through) {
        const sc = col(L.sunC, L.sunI);
        for (const h of holes) {
          if (h.side !== through.side || h.sun === false) continue;
          const y = (h.y0 + h.y1) / 2, t = Math.min(y / sunDir.y, 9), x = clamp(h.x - sunDir.x * t, B0.x0 + 0.5, B0.x1 - 0.5), z = clamp(h.z - sunDir.z * t, B0.z0 + 0.5, B0.z1 - 0.5);
          const a = h.w * (h.y1 - h.y0), c = sc.clone().multiply(new THREE.Color(0.25 + floorC.r, 0.25 + floorC.g, 0.25 + floorC.b));
          extra.push({ x, y: 0.5, z, c, i: a * 0.9, range: 9, soft: true });
        }
        R.anchor = new THREE.Vector3(sh.x, 0, sh.z); R.setShadow(Math.min(16, Math.hypot(sh.w, sh.d) / 2 + 1));
        if (L.vol) R.vol = { k: L.vol, min: [B0.x0, 0, B0.z0], max: [B0.x1, B0.h, B0.z1], maxD: 40, g: 0.35 };
      }
      // light that has bounced around the room
      let e = [0, 0, 0];
      for (const l of [...lights, ...extra]) if (!l.off) { const w = l.i / Math.max(20, area) * 0.12; e[0] += l.c.r * w; e[1] += l.c.g * w; e[2] += l.c.b * w; }
      const tintW = [wallC.r, wallC.g, wallC.b].map((v, i) => 0.35 + 0.65 * Math.min(1, (v + [floorC.r, floorC.g, floorC.b][i]) * 1.5));
      for (let i = 0; i < 3; i++) bounce[i] = Math.min(0.5, e[i]) * tintW[i] * (L.bounce ?? 1);

      // the strongest lamp casts real shadows
      if (R.spot && !set.noKey) {
        const cand = lights.filter(l => l.live && !l.off && !l.id && !l.win && l.i >= 3).sort((a, b) => (b.pri || 0) - (a.pri || 0) || b.i - a.i)[0];
        if (cand && (!through || L.night)) {
          this.key = cand; cand.share = 0.3; const s = R.spot; s.visible = true;
          const y = Math.min(B0.h - 0.15, Math.max(cand.y, 1.2) + (cand.y < 1.6 ? 0.9 : 0.1));
          const inx = clamp(cand.x, B0.x0 + 0.7, B0.x1 - 0.7), inz = clamp(cand.z, B0.z0 + 0.7, B0.z1 - 0.7);
          s.position.set(inx, y, inz); s.target.position.set(inx + (sh.x - inx) * 0.35, 0, inz + (sh.z - inz) * 0.35); s.target.updateMatrixWorld();
          s.color.copy(cand.c); s.distance = cand.range * 1.5; s.shadow.camera.far = cand.range * 1.5; s.shadow.camera.updateProjectionMatrix();
        }
      }
      let vox = null;
      if (q.detail > 0) {
        vox = new Voxels(B0, Math.max(q.detail > 1 ? 0.16 : 0.25, Math.cbrt(area * sh.h / 160000)));
        for (const it of set.items) if (!it.id && !it.hidden && !NOBLOCK.has(it.m) && it.cast !== false) vox.addItem(it);
        for (const b of set.boxes) if (b.h > 0.1 && Math.min(b.w, b.d) > 0.12) vox.addBox(b);
        for (const l of lights) vox.clear(l.x, l.y, l.z, 0.3);
        this.owned.push(contactMap(B0, vox));
      }
      bake = makeBake({ R: B0, vox, lights: [...lights, ...extra], amb, bounce, q });
      const [fname, fo] = parse(sh.floor), gloss = fo.refl ?? GLOSS[fname] ?? 0;
      if (gloss && q.refl) { R.ssr = 0.8; G.uRefl.value = 1; }
      this.gloss = gloss;
    } else if (L.indoor) {
      bake = (x, y, z, nx, ny, nz, o) => {
        o[0] = amb[0]; o[1] = amb[1]; o[2] = amb[2];
        for (const l of lights) {
          let dx = l.x - x, dy = l.y - y, dz = l.z - z; const d2 = dx * dx + dy * dy + dz * dz, R2 = l.range * l.range; if (d2 > R2) continue;
          const d = Math.sqrt(d2) || 1e-3; dx /= d; dy /= d; dz /= d;
          const nd = Math.max(0, (nx * dx + ny * dy + nz * dz) * 0.75 + 0.25), f = (1 - d2 / R2) ** 2 * l.i / (d2 + 1.5) * nd * (l.live ? 0.45 : 1);
          o[0] += l.c.r * f; o[1] += l.c.g * f; o[2] += l.c.b * f;
        }
      };
    } else {
      if (L.vol && q.shadow) R.vol = { k: L.vol, min: [-1e4, (set.bounds ? set.h(set.anchors.start.x, set.anchors.start.z) : 0) - 30, -1e4], max: [1e4, 1e4, 1e4], maxD: 70, g: 0.6, fall: 0.02, outside: 0.6 };
      if (L.ssr && L.wet && q.refl) { R.ssr = L.ssr; G.uRefl.value = 1; }
    }
    if (bake && !bake.aim && q.detail) { const ambL = (amb[0] + amb[1] + amb[2]) / 3; bake.aim = (x, y, z, nx, ny, nz, o) => aimAt(lights, x + nx * 0.2, y + ny * 0.2, z + nz * 0.2, ambL, o); }
    this.bake = bake;
    this.lightRig(set, L, sunDir, through);
    const B = new Batch(bake), pend = [];
    const wOn = !L.indoor;
    const seg = L.indoor ? (q.detail ? 0.8 : 1.6) : 6;
    const cutOn = !!closed && !set.cam.fixed && !set.cam.keep;
    this.canCut = cutOn;
    const cutFor = b => (cutOn ? sideOf(this.room, b) : 0);

    const groundAt = set.terrain ? (x, z) => (set.ground ? set.ground(x, z) : 0) : null;
    this.solid = occupancy(set.boxes, { ground: groundAt, room: set.shell ? { ...roomBox(set.shell), ceil: !!set.shell.ceil } : L.indoor ? { x0: -1e9, x1: 1e9, z0: -1e9, z1: 1e9, h: 1e9 } : null });
    this.solidBoxes = [];
    if (groundAt) B.ground = groundAt;
    if (set.shell) this.shell(B, set, seg, holes, through);
    if (set.terrain) { this.H = buildTerrain(set, q, g, pend); this.owned.push(g.children[g.children.length - 1].material); } else this.H = (x, z) => set.h(x, z);
    if (!L.indoor && q.detail && !set.noBody && set.bounds) {
      const [x0, z0, x1, z1] = set.bounds, st = set.anchors.start, R0 = q.detail > 1 ? 70 : 45;
      const cx = clamp(st.x, Math.min(x0 + R0, (x0 + x1) / 2), Math.max(x1 - R0, (x0 + x1) / 2)), cz = clamp(st.z, Math.min(z0 + R0, (z0 + z1) / 2), Math.max(z1 - R0, (z0 + z1) / 2));
      const box = [Math.max(x0 - 12, cx - R0), Math.max(z0 - 12, cz - R0), Math.min(x1 + 12, cx + R0), Math.min(z1 + 12, cz + R0)];
      const t = groundContact(set, (x, z) => set.h(x, z), box, q.detail > 1 ? 0.25 : 0.4); if (t) this.owned.push(t);
    }
    for (const b of set.boxes) {
      const M = matOf(b.mat, !!bake, wOn && b.weather !== false);
      B.cut = b.cut ? SIDE[b.cut] * (cutOn ? 1 : 0) : cutFor([b.x - b.w / 2, b.y, b.z - b.d / 2, b.x + b.w / 2, b.y + b.h, b.z + b.d / 2]);
      this.solidBox(B, M, M.key + (b.weather === false ? 'i' : ''), { ...b, scale: b.scale || M.scale, seg: b.seg || seg, shade: b.shade || null }, b);
    }
    B.cut = 0;
    const cards = new Cards(), grass = new Cards();
    const counts = {}; for (const it of set.items) counts[it.m] = (counts[it.m] || 0) + 1;
    let art = Math.floor(r() * 12);
    if (L.indoor) for (const it of set.items) { // things that can get between the camera and a face
      if (it.id || it.m === 'rug' || it.m === 'windowframe' || it.m === 'door' || it.m === 'wallframe' || it.m === 'hull' || it.side) continue;
      const b = itemBox(it); if (it.plant) b[4] += 0.8 * it.plant;
      if (b[4] - b[1] > 0.15 && b[4] > 0.6 && Math.max(b[3] - b[0], b[5] - b[2]) > 0.15) { b.small = Math.max(b[3] - b[0], b[5] - b[2]) < 0.6; this.blocks.push(b); }
    }
    this.inside = [];
    if (!L.indoor && set.cam.r) for (const it of set.items) { // furniture under a dome, for the shots through its glass
      if (it.id || it.m === 'rug' || Math.hypot(it.x, it.z) > set.cam.r) continue;
      const b = itemBox(it); if (it.plant) { const w = 0.4 * it.plant; b[4] += 0.8 * it.plant; b[0] -= w; b[2] -= w; b[3] += w; b[5] += w; }
      if (b[4] - b[1] > 0.15 && b[4] > 0.6) { b.small = Math.max(b[3] - b[0], b[5] - b[2]) < 0.6; this.inside.push(b); }
    }
    for (const it of set.items) {
      if (it.lod && q.detail < it.lod) continue;
      if (it.thin && r() > q.density) continue;
      if (it.id) { const o = mesh(it.m, { tint: it.tint }); xform(it).decompose(o.position, o.quaternion, o.scale); o.visible = !it.hidden; o.userData.shared = true; g.add(o); this.dyn[it.id] = o; continue; }
      if (it.tree && MODELS[it.m].k) dressTree(cards, it, r, q);
      B.cut = it.side ? (cutOn ? SIDE[it.side] : 0) : cutOn ? cutFor(itemBox(it)) : 0;
      if (cutOn && !B.cut && it.lod) { // dressing against a wall leaves with it
        const R = this.room, [c, gap] = [[1, it.z - R.z0], [2, R.z1 - it.z], [3, R.x1 - it.x], [4, it.x - R.x0]].sort((a, b) => a[1] - b[1])[0];
        if (gap < 0.75 && (it.plant || it.y + MODELS[it.m].b[4] > 0.9)) B.cut = c;
      }
      if (it.m === 'rug') { this.rug(B, it, it.art ?? Math.floor(r() * 4)); continue; }
      if (it.m === 'hedge' && q.detail) this.leafy(cards, it, r);
      if (it.m === 'wallframe') this.painting(B, it, it.art ?? art++);
      if (it.m === 'plantpot' || it.plant) { cards.cut = B.cut < 5 ? B.cut : 0; this.plant(cards, it, r); cards.cut = 0; }
      const inst = it.inst || (!bake && counts[it.m] > 6);
      if (it.m === 'windowframe' && it.side && sh && L.indoor) { B.add(it.m, { ...it, skipKind: 14, cast: true }); continue; }
      B.add(it.m, inst ? { ...it, inst: true } : set.dark && /lamp|sconce/.test(it.m) ? { ...it, unlit: true } : it);
    }
    B.cut = 0;
    if (set.grass && q.detail) {
      const [n, area, tint = '#ffffff', avoid, kind = 2, size = 1] = set.grass, tc = new THREE.Color(tint);
      for (let i = 0; i < n * q.density; i++) {
        const x = r.range(area[0], area[2]), z = r.range(area[1], area[3]); if (avoid?.(x, z)) continue;
        const y = this.H(x, z) - 0.05, a = r() * 3.14, s = r.range(0.3, 0.6) * size, k = r.range(0.7, 1.1), c = [tc.r * k, tc.g * k, tc.b * k];
        const cell = Array.isArray(kind) ? (fbm(x * 0.15, z * 0.15) > 0.12 ? kind[1] : kind[0]) : kind;
        for (const o of [0, 1.57]) grass.add([x, y, z], [Math.cos(a + o) * s, 0, Math.sin(a + o) * s], [0, s * 1.1, 0], [0, 1, 0], cell, c, 0, false);
      }
    }
    for (const [x, z, s, tint, cell] of set.shrubs || []) {
      const tc = new THREE.Color(tint || '#ffffff'), y = this.H(x, z);
      if (cell >= 4) { for (let i = 0; i < 3; i++) { const a = i * 1.05 + x; grass.add([x, y - 0.05, z], [Math.cos(a) * s * 0.8, 0, Math.sin(a) * s * 0.8], [0, s * 1.5, 0], [0, 1, 0], cell, [tc.r, tc.g, tc.b], 0, false); } continue; }
      if (!q.detail && (x * 7 | 0) % 2) continue;
      for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 0.5 * s; const p = [x + Math.cos(a) * d, y + s * r.range(0.4, 0.9), z + Math.sin(a) * d]; const b = r() * 6.28, k = 0.6 + 0.4 * (p[1] - y) / s; cards.add(p, [Math.cos(b) * s * 0.7, 0, Math.sin(b) * s * 0.7], [0.2 * s, s * 1.3, 0.1], norm3([Math.cos(a), 1, Math.sin(a)]), cell ?? i % 2, [tc.r * k, tc.g * k, tc.b * k]); }
    }
    B.build(g);
    if (q.detail && !set.noBody && !set.film) this.patina(g, set, holes, cutFor);
    const cm = cards.build(q, q.detail > 0); if (cm) g.add(cm);
    const gm = grass.build(q, false); if (gm) g.add(gm);

    const shared = {};
    for (let s of set.signs) {
      if (s.art && s.glow && !s.text) { const key = s.art + s.w / s.h; s = { ...s, tex: shared[key] ||= signTexture('', s.w, s.h, { ...s, draw: ART[s.art] }) }; }
      const m = signMesh(s, bake); m.userData.own = true; g.add(m); if (s.id) { this.dyn[s.id] = m; m.visible = !s.hidden; }
      else if (cutOn) { const c = cutFor([s.x - 0.05, s.y - s.h / 2, s.z - 0.05, s.x + 0.05, s.y + s.h / 2, s.z + 0.05]); if (c) this.cutaway.push([c, m]); }
    }
    // without volumetrics, soft cones stand in for the shafts of sun
    if (through && !q.vol && L.vol) for (const h of holes) if (h.side === through.side && h.sun !== false && !h.room && h.w * (h.y1 - h.y0) > 0.25) {
      const y = (h.y0 + h.y1) / 2, len = Math.min(8, y / sunDir.y), b = beam(L.sunC, h.w * 0.4, h.w * 0.6, len, Math.min(0.12, L.vol * L.sunI * 0.5));
      b.position.set(h.x, y, h.z); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDir); b.userData.own = true; g.add(b);
    }
    if (through && !set.weather && q.detail && L.vol > 0.02) { const w = weather('dust', Math.round(250 * q.parts), { k: L.night ? 0.3 : 0.6 }); this.owned.push(w.material); g.add(w); }
    for (const f of set.fx) {
      if (f.kind === 'beam') {
        const b = beam(f.color, f.r0, f.r1, f.len, f.k); b.position.set(f.x, f.y, f.z); if (f.to) b.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...f.to).sub(b.position).normalize()); if (f.rx) b.rotation.x = f.rx; if (f.rz) b.rotation.z = f.rz; if (f.ry) b.rotation.y = f.ry; b.userData.own = true; g.add(b); if (f.id) { this.dyn[f.id] = b; b.visible = !f.hidden; } continue;
      }
      if (f.kind === 'flames') { const o = flames(f.w, f.h, f.k); o.position.set(f.x, f.y, f.z); o.userData.own = true; g.add(o); continue; }
      if (f.kind === 'glows') { const o = glows(f.list, f.k, f.twinkle); this.owned.push(o.material); g.add(o); if (f.id) { this.dyn[f.id] = o; o.visible = !f.hidden; } continue; }
      if (f.kind === 'under') { const o = underSurface(f.w, f.d, f); o.position.set(f.x, f.y, f.z); o.userData.own = true; g.add(o); continue; }
      if (f.kind === 'glow') { const s = glow(f.color, f.size, f.k); s.position.set(f.x, f.y, f.z); s.userData.own = false; this.owned.push(s.material); g.add(s); if (f.id) { this.dyn[f.id] = s; s.visible = !f.hidden; } continue; }
      if (f.kind === 'water') { const w = water(f.w, f.d, { ...f, sky: f.sky ? col(f.sky, f.skyK ?? 1) : fog.clone().multiplyScalar(1.1), sunDir, sunCol: col(L.sunC || '#fff', (L.sunI || 0) * 0.4) }); w.position.set(f.x, f.y, f.z); w.userData.own = true; g.add(w); continue; }
      const e = new Emitter(f.kind, { ...f, gain: q.parts, k: f.k ?? (f.kind === 'smoke' || f.kind === 'steam' || f.kind === 'mist' ? (L.smokeK ?? (L.sunI > 2 ? 1 : 0.35)) : 1) });
      this.owned.push(e.mat); this.emitters.push(e); g.add(e.obj); if (f.id) this.dyn[f.id] = e;
    }
    if (set.weather) { const [k, n, o] = set.weather; const w = weather(k, Math.round(n * q.parts), { k: k === 'snow' || k === 'rain' || k === 'petals' ? clamp((L.sunI || 0) * 0.3 + 0.25, 0.3, 1.1) : 1, ...o }); this.owned.push(w.material); g.add(w); this.weather = w; } else this.weather = null;
    for (const m of set.movers) this.addMover(m);
    for (const c of set.custom || []) this.custom(c);
    // shared one-shot emitters
    this.puff = { boom: new Emitter('fire', { max: 120, rate: 0, size: [1.6, 0.4], v: [0, 2, 0], spread: 0.6, jit: 3, life: 0.7, drag: 3 }), smoke: new Emitter('dustpuff', { max: 80, drag: 1.5, size: [1, 4], life: 2.5, col: [0.3, 0.28, 0.26], a: 0.6, jit: 2, v: [0, 1.5, 0], k: 0.8 }), dust: new Emitter('dustpuff', { max: 80, drag: 2, k: L.indoor ? 0.4 : 0.8 }), snow: new Emitter('snowpuff', { max: 80, drag: 2, k: 0.8 }), glint: new Emitter('glint', { max: 120, drag: 2.5 }), warp: new Emitter('warp', { max: 160, drag: 1.5 }), calc: new Emitter('calc', { max: 150, k: 0.6 }) };
    for (const e of Object.values(this.puff)) { this.emitters.push(e); this.owned.push(e.mat); g.add(e.obj); }
    await Promise.all(pend); await R.settle();
    return gen === this.gen;
  }

  /** Decals, litter and broken outlines. */
  patina(g, set, holes, cutFor) {
    const q = this.R.q, L = this.L, age = G.uAge.value, snow = L.snow || 0, density = q.clutter || 0.5, bake = this.bake;
    const H = set.terrain ? this.H : undefined, floor = floorFinder(set, H);
    const add = (m, own) => { if (!m) return; g.add(m); if (own) this.owned.push(m.material); };
    const cutOf = d => (!this.canCut ? 0 : d.side ? SIDE[d.side] : d.box ? (d.box.cut ? SIDE[d.box.cut] : cutFor([d.box.x - d.box.w / 2, d.box.y, d.box.z - d.box.d / 2, d.box.x + d.box.w / 2, d.box.y + d.box.h, d.box.z + d.box.d / 2])) : 0);
    for (const m of decalMeshes(placeDecals(set, { age, holes, H, density: Math.min(1, density + 0.3), snow }), { bake, cutOf, H: H ? (x, z) => floor(x, z)?.y ?? 0 : null, lift: H ? 0.03 : 0.008 })) add(m, true);
    const tint = {}; if (set.terrain) set.terrain.tex.forEach((n, i) => { tint[n] ||= [n, { tint: [set.terrain.tintA, set.terrain.tintB, set.terrain.tintR][i] || '#ffffff' }]; });
    add(clutterMesh(placeClutter(set, { H, density, snow }), { bake, weather: !L.indoor, snow, ground: n => meanOf(tint[n] || n), seed: set.id.length * 7 + 1 }));
    const st = set.anchors.start;
    add(trimMesh(this.solidBoxes.filter(s => set.boxes.includes(s.b)).map(s => ({ ...s, col: meanOf(s.b.mat) })), { bake, weather: !L.indoor, snow, age, outdoor: !L.indoor, density, near: (x, z) => Math.hypot(x - st.x, z - st.z) < 80 }));
  }

  /** A box whose free edges are found, then either chamfered or left for the relief to carve. */
  solidBox(B, M, key, o, src = o) {
    const q = this.R.q;
    if (!q.detail || Math.min(o.w, o.h, o.d) < 0.012 || (o.skip || '').length >= 4) { B.box(key, M.mat, o); return; }
    const exp = exposure(src, this.solid), carve = M.fin.cut && marches(reliefOf(M.name), q) && Math.min(o.w, o.h, o.d) > 0.05;
    B.box(key, M.mat, { ...o, exp, carve, bevel: q.bevel && !carve ? (M.fin.bevel || 0.01) : 0 });
    if (exp.t) this.solidBoxes.push({ b: src, exp, M, cut: B.cut });
  }

  /** Shared light for relief shadows, bounce off the ground, rims on figures and the age of the place. */
  lightRig(set, L, sunDir, through) {
    const R = this.R, sunI = L.sunI || 0;
    G.uAge.value = L.age ?? set.age ?? ageOf(set, L);
    if (this.key && R.spot) { const p = R.spot.position; G.uKey.value.set(p.x, p.y, p.z, 1); G.uKeyOn.value = 1; G.uKeyC.value.copy(this.key.c).multiplyScalar(0.5); }
    else { G.uKey.value.set(sunDir.x, sunDir.y, sunDir.z, 0); G.uKeyOn.value = sunI > 0 ? clamp(sunI / 2, 0.35, 1) : 0; G.uKeyC.value.set(L.sunC || '#ffffff').multiplyScalar(sunI); }
    G.uLeak.value = L.indoor ? 0 : 1;
    // sunlight thrown back up by the ground
    G.uBounce.value.setRGB(0, 0, 0);
    if (!L.indoor && sunI > 0) {
      const t = set.terrain, disc = set.custom?.find(c => c.type === 'disc' && c.mat), gname = t ? t.tex[0] : set.boxes[0] ? parse(set.boxes[0].mat)[0] : null;
      const alb = disc ? meanOf(disc.mat) : gname ? meanOf(t ? [gname, { tint: t.tintA || '#ffffff' }] : set.boxes[0].mat) : col(L.ground || '#555555');
      const k = sunI * Math.max(0.25, sunDir.y) * (L.bounce ?? 0.55);
      G.uBounce.value.setRGB(Math.min(alb.r, 0.8) * k, Math.min(alb.g, 0.8) * k, Math.min(alb.b, 0.8) * k).multiply(col(L.sunC || '#ffffff'));
    }
    const rim = L.rim ?? (L.indoor ? (through ? 0.05 : 0.5) : 0.16);
    G.uRimC.value.copy(G.uKeyC.value).multiplyScalar(rim);
    if (!L.indoor) { const sky = col(L.fog || '#808080', 0.12 * (L.fogK ?? 1)); G.uRimC.value.add(sky); if (G.uKeyOn.value === 0) G.uKeyOn.value = 0.001; }
  }

  rug(B, it, n) {
    const s = it.s ?? 1, w = 3 * (Array.isArray(s) ? s[0] : s), d = 2 * (Array.isArray(s) ? s[2] : s), c = Math.cos(it.ry), sn = Math.sin(it.ry);
    const u = [c * w, 0, -sn * w], v = [-sn * d, 0, -c * d], t = new THREE.Color(it.tint || '#ffffff');
    B.quad('rugs', atlasMat('rugs', !!this.bake, 0.95), [it.x - u[0] / 2 - v[0] / 2, it.y + 0.012, it.z - u[2] / 2 - v[2] / 2], u, v, { seg: 0.5, cast: false, rect: [(n % 2) * 0.5, n < 2 ? 0.5 : 0, 0.5, 0.5], shade: () => [t.r, t.g, t.b] });
  }
  painting(B, it, n) {
    const s = it.s ?? 1, w = 0.68 * (Array.isArray(s) ? s[0] : s), h = 0.48 * (Array.isArray(s) ? s[1] : s), c = Math.cos(it.ry), sn = Math.sin(it.ry), o = 0.03;
    n %= 12;
    B.quad('art', atlasMat('art', !!this.bake, 0.45), [it.x - c * w / 2 + sn * o, it.y - h / 2, it.z + sn * w / 2 + c * o], [c * w, 0, -sn * w], [0, h, 0], { seg: 0.4, cast: false, rect: [(n % 4) * 0.25 + 0.002, (2 - Math.floor(n / 4)) / 3 + 0.003, 0.246, 0.327] });
  }
  leafy(cards, it, r) {
    const b = MODELS[it.m].b, s = it.s ?? 1, c = Math.cos(it.ry), sn = Math.sin(it.ry), w = (b[3] - b[0]) * s, h = b[4] * s, d = (b[5] - b[2]) * s;
    for (let i = 0; i < 16; i++) {
      const lx = r.range(-0.5, 0.5) * w, top = i % 3 === 0, lz = top ? r.range(-0.4, 0.4) * d : (i % 2 ? 0.5 : -0.5) * d, y = top ? h : r.range(0.3, 0.9) * h;
      const ox = lx * c + lz * sn, oz = -lx * sn + lz * c, a = it.ry + r.range(-0.5, 0.5), k = 0.6 + 0.4 * y / h;
      cards.add([it.x + ox, it.y + y, it.z + oz], [Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6], top ? [sn * 1.1, 0.2, c * 1.1] : [0, 1.1, 0], norm3([top ? 0 : lz * sn, 1, top ? 0 : lz * c]), i % 2, [k, k, k]);
    }
  }
  plant(cards, it, r) {
    const s = (it.s ?? 1) * (it.plant || 1), y = it.y + MODELS[it.m].b[4] * (it.s ?? 1) * 0.85;
    let k = [1, 1, 1];
    if (this.bake) { const o = [0, 0, 0]; this.bake(it.x, y + 0.4, it.z, 0, 1, 0, o, true); k = o.map(v => 0.9 + v * 2.5); }
    for (let i = 0; i < 3; i++) { const a = i * 1.05 + r(); cards.add([it.x, y, it.z], [Math.cos(a) * 0.45 * s, 0, Math.sin(a) * 0.45 * s], [0, 0.9 * s, 0], [0, 1, 0], 6, k, 0, false); }
  }

  shell(B, set, seg, holes, through) {
    const { w, d, h, x, z, floor, wall, ceil, wains, trim, open, beams } = set.shell, q = this.R.q, L = this.L;
    const x0 = x - w / 2, z0 = z - d / 2, x1 = x + w / 2, z1 = z + d / 2;
    const fine = q.detail ? clamp(Math.sqrt((2 * w * d + 2 * (w + d) * h) / (q.detail > 1 ? 9000 : 3500)), 0.22, 1.2) : seg;
    const ao = q.detail ? null : (px, py, pz) => {
      const e = [px - x0, x1 - px, pz - z0, z1 - pz, py, h - py].sort((m, n) => m - n);
      return 0.55 + 0.45 * smooth(e[1] / 1.2);
    };
    const Q = (spec, o, u, v, extra = {}) => { const M = matOf(spec, true, false, { shell: true, ...extra }); B.quad(M.key, M.mat, o, u, v, { seg: fine, max: 96, scale: M.scale, shade: ao }); };
    Q(floor, [x0, 0, z1], [w, 0, 0], [0, 0, -d], this.gloss ? { refl: this.gloss } : {});
    const cut = k => { B.cut = this.canCut ? SIDE[k] : 0; };
    cut('c');
    if (ceil) Q(ceil, [x0, h, z0], [w, 0, 0], [0, 0, d]);
    const sides = { n: [[x0, 0, z0], [w, 0, 0]], s: [[x1, 0, z1], [-w, 0, 0]], w: [[x0, 0, z1], [0, 0, -d]], e: [[x1, 0, z0], [0, 0, d]] };
    const view = L.view || ['garden', '#ffffff', 1.5];
    const centre = new THREE.Vector3(x, 1.6, z);
    let vi = 0;
    for (const k in sides) {
      if (open.includes(k)) continue; const [o, u] = sides[k];
      cut(k);
      const spec = typeof wall === 'object' && !Array.isArray(wall) ? wall[k] : wall;
      const horiz = k === 'n' || k === 's', len = horiz ? w : d, du = [u[0] / len, 0, u[2] / len], [nx, nz] = INWARD[k];
      const mine = holes.filter(hh => hh.side === k).map(hh => { const t = (hh.x - o[0]) * du[0] + (hh.z - o[2]) * du[2]; return { ...hh, a: t - hh.w / 2, b: t + hh.w / 2 }; });
      const at = (t, y, inset = 0) => [o[0] + du[0] * t + nx * inset, y, o[2] + du[2] * t + nz * inset];
      const piece = (sp, a, b, ya, yb) => { if (yb - ya > 1e-3 && b - a > 1e-3) Q(sp, at(a, ya), [du[0] * (b - a), 0, du[2] * (b - a)], [0, yb - ya, 0]); };
      const strip = (sp, t0, t1, y, hh, depth) => { // moulding along the wall
        const T = matOf(sp, true, false), p = at((t0 + t1) / 2, y), l = t1 - t0; if (l < 0.02) return;
        this.solidBox(B, T, T.key, { x: p[0], y, z: p[2], w: horiz ? l : depth, h: hh, d: horiz ? depth : l, seg: 1.5 });
      };
      const runs = (y, hh) => wallPieces(len, h, mine.filter(c => c.y0 < y + hh && c.y1 > y).map(c => ({ a: c.a - 0.05, b: c.b + 0.05, y0: 0, y1: h }))).map(p => [p[0], p[1]]);
      const wh = set.shell.wh || 1.0;
      for (const [a, b, ya, yb] of wallPieces(len, h, mine)) {
        if (wains) { piece(wains, a, b, ya, Math.min(yb, wh)); piece(spec, a, b, Math.max(ya, wh), yb); } else piece(spec, a, b, ya, yb);
      }
      if (trim && (wains || set.shell.skirt !== false) && !beams) {
        const T = '= ' + trim + ' 0.5';
        for (const [a, b] of runs(0, 0.14)) strip(T, a, b, 0, 0.14, 0.05);
        if (wains) for (const [a, b] of runs(wh - 0.03, 0.06)) strip(T, a, b, wh - 0.03, 0.06, 0.08);
        if (wains && q.detail && set.shell.panels !== false) { // raised panels
          for (const [a, b] of runs(0.2, wh - 0.3)) { const n = Math.floor((b - a) / 0.9); for (let i = 0; i < n; i++) { const pw = (b - a) / n, t = a + i * pw; strip(wains, t + 0.1, t + pw - 0.1, 0.26, wh - 0.42, 0.035); } }
        }
      }
      if (trim && ceil && !beams) { strip('= ' + trim + ' 0.6', 0, len, h - 0.1, 0.1, 0.1); if (q.detail) strip('= ' + trim + ' 0.6', 0, len, h - 0.16, 0.06, 0.05); }
      // reveals and the world outside
      let vm = null;
      for (const c of mine) {
        const dep = c.depth ?? 0.22, rv = c.reveal || (c.kind === 'window' ? '= ' + (c.it.tint || '#d8d2c4') + ' 0.6' : spec);
        const M = matOf(rv, true, false, { shell: true }), R4 = (p, uu, vv) => B.quad(M.key, M.mat, p, uu, vv, { seg: 1, scale: M.scale });
        const out = [-nx * dep, 0, -nz * dep], up = [0, c.y1 - c.y0, 0], ac = [du[0] * c.w, 0, du[2] * c.w];
        R4(at(c.a, c.y0), out, up); R4(at(c.b, c.y0), up, out);
        if (c.y0 > 0.01) R4(at(c.a, c.y0), ac, out);
        R4(at(c.a, c.y1), out, ac);
        if (c.frame) { const F = c.frame, fw = 0.08; strip(F, c.a - fw, c.a, c.y0, c.y1 - c.y0 + fw, 0.1); strip(F, c.b, c.b + fw, c.y0, c.y1 - c.y0 + fw, 0.1); strip(F, c.a - fw, c.b + fw, c.y1, fw, 0.1); if (c.y0 > 0.1) strip(F, c.a - fw, c.b + fw, c.y0 - fw, fw, 0.14); }
        if (c.bars) for (let i = 1; i < c.bars; i++) { const t = c.a + c.w * i / c.bars; strip(c.frame || '= #2a2a2a 0.5 0.6', t - 0.02, t + 0.02, c.y0, c.y1 - c.y0, 0.05); }
        if (c.slats) for (let i = 1; i < c.slats; i++) strip(c.frame || '= #2a2a2a 0.5 0.6', c.a, c.b, c.y0 + (c.y1 - c.y0) * i / c.slats, 0.035, 0.05);
        if (c.room) { this.alcove(B, c, at, du, nx, nz); continue; }
        let m;
        if (c.art) { const key = c.art; this.artT[key] ||= signTexture('', c.w, c.h, { draw: ART[key], res: c.res || 1 }); m = new THREE.MeshBasicMaterial({ map: this.artT[key], color: col('#ffffff', c.k || 1.5) }); }
        else if (c.glow) { m = new THREE.MeshBasicMaterial({ color: col(c.glow, c.k || 1.5) }); }
        else {
          const v = c.view || view;
          if (!vm || c.view) { const nv = viewMaterial(v[0], { tint: v[1], k: v[2], centre, shift: (vi++ * 0.37) % 0.6 - 0.3, scroll: L.scroll || 0, blur: L.night ? 1.5 : 0.6, lift: L.horizon || 0 }); this.owned.push(nv); if (this.canCut) this.cutaway.push([SIDE[k], nv]); if (c.view) m = nv; else vm = nv; }
          m = m || vm;
        }
        const me = new THREE.Mesh(new THREE.PlaneGeometry(c.w + 0.02, c.y1 - c.y0 + 0.02), m);
        me.position.fromArray(at((c.a + c.b) / 2, (c.y0 + c.y1) / 2, -dep)); me.rotation.y = Math.atan2(nx, nz);
        if (c.glow || c.art) { this.owned.push(m); if (this.canCut) this.cutaway.push([SIDE[k], me]); }
        this.group.add(me);
      }
    }
    cut('c');
    if (beams) { const M = matOf(beams, true, false); const along = w < d; const n = Math.floor((along ? d : w) / 2.5);
      for (let i = 1; i < n; i++) { const t = i / n; this.solidBox(B, M, M.key, along ? { x, y: h - 0.25, z: z0 + d * t, w, h: 0.25, d: 0.2, seg: 1.5 } : { x: x0 + w * t, y: h - 0.25, z, w: 0.2, h: 0.25, d, seg: 1.5 }); } }
    B.cut = 0;
    if (this.canCut) { // a soft dusk beyond the walls, seen when the camera steps outside
      const o = [0, 0, 0]; this.bake(x, 1.2, z, 0, 1, 0, o, true);
      const tint = new THREE.Color(o[0], o[1], o[2]); const lum = Math.max(tint.r, tint.g, tint.b, 1e-3); tint.multiplyScalar(Math.min(0.05, lum * 0.12) / lum);
      const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uC: { value: tint }, uB: { value: new THREE.Vector4(x, z, w / 2, d / 2) }, uBake: G.uBake },
        vertexShader: 'varying vec3 vW; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
        fragmentShader: 'uniform vec3 uC; uniform vec4 uB; uniform float uBake; varying vec3 vW; void main(){ vec2 e = max(abs(vW.xz - uB.xy) - uB.zw, 0.0); float f = exp(-length(e) * 0.35) * exp(-max(vW.y, 0.0) * 0.25); gl_FragColor = vec4(uC * (0.25 + f) * uBake, 1.0); }' });
      this.owned.push(m);
      const ap = new THREE.Mesh(new THREE.BoxGeometry(w + 16, 14, d + 16), m); ap.position.set(x, 6.95, z); ap.renderOrder = -5; this.group.add(ap);
    }
  }

  /** A glimpse of the next room through an open door. */
  alcove(B, c, at, du, nx, nz) {
    const o = c.room, D = o.d || 3, W = c.w + (o.wide ?? 2), H = o.h || 2.7, mid = (c.a + c.b) / 2, dep = c.depth ?? 0.22;
    const glowC = col(o.color || '#7090ff', o.k ?? 1);
    const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: glowC, roughness: 1, vertexColors: true, side: THREE.DoubleSide });
    const t = tex('t_' + (o.tex || 'plaster')).then(tt => { m.emissiveMap = tt; m.needsUpdate = true; }).catch(() => {}); pendingTex.push(t);
    this.owned.push(m);
    const pos = [], uv = [], cc = [], idx = [];
    const face = (p, u, v, k0, k1) => {
      const n = pos.length / 3, lu = Math.hypot(...u) / 2, lv = Math.hypot(...v) / 2;
      [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([a, b]) => { pos.push(p[0] + u[0] * a + v[0] * b, p[1] + u[1] * a + v[1] * b, p[2] + u[2] * a + v[2] * b); uv.push(a * lu, b * lv); const kk = k0 + (k1 - k0) * b; cc.push(kk, kk, kk); });
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    const A = [du[0] * W, 0, du[2] * W], O = [-nx * D, 0, -nz * D], U = [0, H, 0], l = mid - W / 2;
    face(at(l, 0, -dep - D), A, U, 1.0, 0.7); face(at(l, 0, -dep), U, O, 0.35, 0.8); face(at(l + W, 0, -dep), U, O, 0.35, 0.8);
    face(at(l, 0, -dep), A, O, 0.3, 0.7); face(at(l, H, -dep), A, O, 0.25, 0.5);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const me = new THREE.Mesh(geo, m); this.group.add(me); if (this.canCut) this.cutaway.push([SIDE[c.side], me]);
    // a lit window on the far wall
    if (o.props) for (const [pm, t, dd, ry = 0, sc = 1, py = 0] of o.props) {
      const pr = mesh(pm, { cast: false }); pr.userData.shared = true; pr.position.fromArray(at(mid + t, py, -dep - dd)); pr.rotation.y = Math.atan2(nx, nz) + ry; pr.scale.setScalar(sc); this.group.add(pr);
      if (this.canCut) this.cutaway.push([SIDE[c.side], pr]);
    }
    if (o.win !== false) {
      const wm = new THREE.MeshBasicMaterial({ color: glowC.clone().multiplyScalar(2.2) }); this.owned.push(wm);
      const wq = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.3), wm); wq.position.fromArray(at(mid + 0.2, 1.6, -dep - D + 0.02)); wq.rotation.y = Math.atan2(nx, nz); this.group.add(wq);
      const bar = new THREE.MeshBasicMaterial({ color: 0x050505 }); this.owned.push(bar);
      for (const [bw, bh] of [[0.05, 1.3], [1.1, 0.05]]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), bar); b.position.z = 0.01; wq.add(b); }
      if (this.canCut) this.cutaway.push([SIDE[c.side], wq]);
    }
  }

  /** How much furniture stands between two points. */
  /** How far the sightline from inside a dome to a point outside it passes from the nearest strut. */
  paneGap(from, to) {
    const P = this.panes; if (!P) return 9;
    const d = new THREE.Vector3().subVectors(to, from).normalize(), b = from.dot(d), c = from.lengthSq() - P.r * P.r, hit = d.multiplyScalar(-b + Math.sqrt(Math.max(0, b * b - c))).add(from), q = new THREE.Vector3();
    let m = 9; for (const s of P.segs) m = Math.min(m, s.closestPointToPoint(hit, true, q).distanceTo(hit));
    return m;
  }
  clutter(a, b, list = this.blocks) {
    let n = 0; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const seg = (o, t0, t1, m, below) => {
      for (let k = 0; k < 3 && t0 < t1; k++) {
        const p = k === 0 ? a.x : k === 1 ? a.y : a.z, d = k === 0 ? dx : k === 1 ? dy : dz, lo = o[k] - m, hi = o[k + 3] + m + (k === 1 ? below : 0);
        if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return false; continue; }
        let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v);
      }
      return t0 < t1;
    };
    for (const o of list) {
      const own = o.small ? 0.05 : 0.3;
      if (a.x > o[0] - own && a.x < o[3] + own && a.z > o[2] - own && a.z < o[5] + own) continue; // what the subject sits in
      // the line of sight, then the wider foreground close to the lens
      if (seg(o, 0.1, 1.05, 0.12, 0.15) || seg(o, 0.55, 1.1, 0.4, 0.5)) n++;
    }
    return n;
  }

  /** Take away the walls between the camera and the room. */
  cutFor(cam) {
    if (!this.canCut) return;
    const R = this.room, e = 0.12, c = [cam.z < R.z0 + e, cam.z > R.z1 - e, cam.x > R.x1 - e, cam.x < R.x0 + e, cam.y > R.h - 0.05].map(Number);
    G.uCut.value.set(c[0], c[1], c[2], c[3]); G.uCutC.value = c[4];
    for (const [s, o] of this.cutaway) { if (o.isMaterial) o.uniforms.uCutMe.value = c[s - 1]; else o.visible = !c[s - 1]; }
  }

  addMover(m) {
    const o = mesh(m.m, { tint: m.tint, cast: m.cast ?? true }); o.userData.shared = true; if (m.s) o.scale.setScalar(m.s);
    const pts = m.path.map(p => new THREE.Vector3(p[0], p[1] ?? 0, p[2])); const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const mv = { ...m, o, pts, len, total: len[len.length - 1], d: (m.phase || 0) * len[len.length - 1] };
    o.visible = !m.hidden; this.group.add(o); this.movers.push(mv); if (m.id) this.dyn[m.id] = o; this.place(mv, 0);
    return mv;
  }
  place(mv, dt) {
    mv.d += (mv.speed || 5) * dt;
    if (mv.once) mv.d = Math.min(mv.d, mv.total); else mv.d = ((mv.d % mv.total) + mv.total) % mv.total;
    let i = 1; while (i < mv.len.length - 1 && mv.len[i] < mv.d) i++;
    const a = mv.pts[i - 1], b = mv.pts[i], t = (mv.d - mv.len[i - 1]) / Math.max(1e-6, mv.len[i] - mv.len[i - 1]);
    mv.o.position.lerpVectors(a, b, clamp(t, 0, 1));
    if (mv.ground) mv.o.position.y = this.set.h(mv.o.position.x, mv.o.position.z);
    mv.o.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z) + (mv.flip ? Math.PI : 0), mv.roll || 0, 'YXZ');
  }

  custom(c) {
    const g = this.group;
    if (c.type === 'dome') {
      const geo = new THREE.IcosahedronGeometry(c.r, c.detail || 3);
      const wire = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), new THREE.LineBasicMaterial({ color: col(c.color || '#c8c0ff', c.k || 1), transparent: true, opacity: 0.55 }));
      const glass = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c.glass || '#8090c0', roughness: 0.05, metalness: 1, transparent: true, opacity: c.alpha ?? 0.12, side: THREE.DoubleSide, depthWrite: false }));
      const grp = new THREE.Group(); grp.add(glass, wire); grp.position.set(c.x || 0, c.y || 0, c.z || 0); this.owned.push(wire.material, glass.material); g.add(grp); if (c.id) this.dyn[c.id] = grp;
      if (c.struts) { // thicker struts
        const pos = wire.geometry.attributes.position, n = pos.count / 2, im = new THREE.InstancedMesh(new THREE.CylinderGeometry(c.struts, c.struts, 1, 5), new THREE.MeshStandardMaterial({ color: '#b8b8c8', metalness: 0.8, roughness: 0.35 }), n);
        const a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Matrix4(), qq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3();
        for (let i = 0; i < n; i++) { a.fromBufferAttribute(pos, i * 2); b.fromBufferAttribute(pos, i * 2 + 1); const d = b.clone().sub(a); s.set(1, d.length(), 1); qq.setFromUnitVectors(up, d.normalize()); im.setMatrixAt(i, m.compose(a.add(b).multiplyScalar(0.5), qq, s)); }
        this.owned.push(im.material); grp.add(im);
        if (!c.x && !c.z) { const segs = []; for (let i = 0; i < n; i++) { a.fromBufferAttribute(pos, i * 2); b.fromBufferAttribute(pos, i * 2 + 1); if (Math.max(a.y, b.y) > 0) segs.push(new THREE.Line3(a.clone(), b.clone())); } this.panes = { r: c.r, segs }; }
      }
    } else if (c.type === 'cyl' || c.type === 'disc' || c.type === 'sphere' || c.type === 'vault' || c.type === 'tube') {
      let geo;
      if (c.type === 'cyl') geo = new THREE.CylinderGeometry(c.r2 ?? c.r, c.r, c.h, c.n || 40, 1, !!c.open);
      else if (c.type === 'disc') { geo = new THREE.CircleGeometry(c.r, 48); geo.rotateX(-Math.PI / 2); }
      else if (c.type === 'sphere') geo = new THREE.SphereGeometry(c.r, c.seg || 40, (c.seg || 40) / 2, 0, Math.PI * 2, 0, c.half ? Math.PI / 2 : Math.PI);
      else if (c.type === 'vault') { geo = new THREE.CylinderGeometry(c.r, c.r, c.len, 32, 12, true, -Math.PI / 2, Math.PI); geo.rotateX(-Math.PI / 2); }
      else { geo = new THREE.CylinderGeometry(c.r, c.r, c.len, 32, 12, true); geo.rotateX(Math.PI / 2); }
      if (c.rough) { const p = geo.attributes.position, v = new THREE.Vector3(), fq = c.freq || 0.3; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + fbm(v.x * fq + v.y * fq * 0.7, v.z * fq + v.y * fq * 0.8) * c.rough; p.setXYZ(i, v.x * k, v.y * (c.type === 'vault' ? k : 1 + (k - 1) * 0.5), c.type === 'vault' || c.type === 'tube' ? v.z : v.z * k); } geo.computeVertexNormals(); }
      const cnt = geo.attributes.position.count; geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cnt * 3).fill(1), 3));
      let mat;
      if (c.basic) { mat = new THREE.MeshBasicMaterial({ color: col(c.basic, c.k || 1), side: THREE.DoubleSide, fog: false, transparent: c.alpha < 1, opacity: c.alpha ?? 1, depthWrite: !(c.alpha < 1) }); this.owned.push(mat); }
      else if (c.std) { mat = new THREE.MeshStandardMaterial({ side: c.inside ? THREE.BackSide : THREE.FrontSide, ...c.std }); this.owned.push(mat); }
      else {
        const [name, o = {}] = Array.isArray(c.mat) ? c.mat : [c.mat]; const sc = o.scale || texScale(name);
        const uv = geo.attributes.uv, su = (c.type === 'disc' ? 2 * c.r : 2 * Math.PI * c.r * (c.type === 'vault' ? 0.5 : 1)) / sc, sv = (c.type === 'disc' ? 2 * c.r : c.len || c.h || c.r * 2) / sc;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
        const { scale, ...rest } = o; mat = surface(name, { ...rest, bake: !!this.bake, weather: !this.L.indoor, side: c.inside ? THREE.BackSide : THREE.FrontSide });
        if (!c.inside && (c.type === 'cyl' || c.type === 'sphere')) { const aux = new Float32Array(cnt * 4); for (let i = 0; i < cnt; i++) aux.set([Math.min(1, c.r * 0.3), 0, 1 / c.r, 0], i * 4); geo.setAttribute('eaux', new THREE.BufferAttribute(aux, 4)); }
      }
      const me = new THREE.Mesh(geo, mat); me.position.set(c.x || 0, c.y || 0, c.z || 0); if (c.ry) me.rotation.y = c.ry; if (c.s) me.scale.fromArray(c.s);
      me.updateMatrix(); me.receiveShadow = true; me.castShadow = !!c.cast;
      if (this.bake && !c.basic && !c.std) {
        const p = geo.attributes.position, n = geo.attributes.normal, b = new Float32Array(cnt * 3), v = new THREE.Vector3(), w = new THREE.Vector3(), o = [0, 0, 0], sg = c.inside ? -1 : 1;
        const bd = this.bake.aim ? new Float32Array(cnt * 3) : null, dv = [0, 0, 0];
        for (let i = 0; i < cnt; i++) { v.fromBufferAttribute(p, i).applyMatrix4(me.matrix); w.fromBufferAttribute(n, i).transformDirection(me.matrix).multiplyScalar(sg); this.bake(v.x, v.y, v.z, w.x, w.y, w.z, o); b.set(o, i * 3);
          if (bd) { this.bake.aim(v.x, v.y, v.z, w.x, w.y, w.z, dv); bd.set(dv, i * 3); } }
        geo.setAttribute('bake', new THREE.BufferAttribute(b, 3)); if (bd) geo.setAttribute('bdir', new THREE.BufferAttribute(bd, 3));
      }
      g.add(me); if (c.id) { this.dyn[c.id] = me; me.visible = !c.hidden; }
    } else if (c.type === 'strands') {
      const r = rng(11), grp = new THREE.Group();
      for (let i = 0; i < (c.n || 24); i++) {
        const pts = [], a0 = r() * 6.28, R0 = r.range(c.r0 || 20, c.r1 || 80), y0 = r.range(c.y0 || 5, c.y1 || 40);
        for (let k = 0; k < 8; k++) { const a = a0 + k * 0.25; pts.push(new THREE.Vector3(Math.cos(a) * R0, y0 + Math.sin(k + i) * 4, Math.sin(a) * R0)); }
        const m = new THREE.MeshBasicMaterial({ color: col(r.pick(['#80ffb0', '#c090ff', '#ffd080', '#80c0ff']), 2.5), vertexColors: true, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
        const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, c.w || 0.08, 4), uv = geo.attributes.uv, cc = new Float32Array(uv.count * 3);
        for (let j = 0; j < uv.count; j++) cc.fill(Math.sin(uv.getX(j) * Math.PI) ** 1.5, j * 3, j * 3 + 3);
        geo.setAttribute('color', new THREE.BufferAttribute(cc, 3));
        this.owned.push(m); grp.add(new THREE.Mesh(geo, m));
      }
      g.add(grp); this.tick.push(dt => { grp.rotation.y += dt * 0.01; });
    } else if (c.type === 'swarm') { // instanced low-detail crowd of Tralfamadorians
      const n = Math.round(c.n * this.R.q.crowd), im = new THREE.InstancedMesh(geometry(c.m || 'tralf_lo'), kitMaterial({ weather: false }), n), r = rng(3), data = [];
      for (let i = 0; i < n; i++) { const a = r() * 6.283, d = c.r0 + Math.sqrt(r()) * (c.r1 - c.r0); data.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, y: (c.y || 0) + (d - c.r0) * (c.rise || 0), ry: Math.atan2(-Math.cos(a), -Math.sin(a)), s: r.range(1.3, 1.9) * (c.s || 1), ph: r() * 6 }); }
      const M = new THREE.Matrix4(); let t = 0; this.swarm = { mood: 0, shut: 0 };
      const upd = dt => { t += dt; const sw = this.swarm; sw.shut += ((sw.mood < 0 ? 1 : 0) - sw.shut) * Math.min(1, dt * 4);
        data.forEach((o, i) => { const hop = sw.mood > 0 ? Math.abs(Math.sin(t * 9 + o.ph)) * 0.25 : 0; im.setMatrixAt(i, xform({ x: o.x, y: o.y + hop, z: o.z, ry: o.ry, rz: Math.sin(t * 1.5 + o.ph) * 0.12, s: [o.s, o.s * (1 - sw.shut * 0.3), o.s] }, M)); }); im.instanceMatrix.needsUpdate = true; };
      upd(0); im.frustumCulled = false; im.userData.shared = true; g.add(im); this.tick.push(upd);
    } else if (c.type === 'planet') {
      const m = new THREE.ShaderMaterial({ fog: false, uniforms: { uA: { value: col(c.a || '#c08060') }, uB: { value: col(c.b || '#402060') }, uL: { value: new THREE.Vector3(...(c.l || [0.6, 0.4, 0.5])).normalize() }, uNoise: G.uNoise, uK: { value: c.k || 1 } },
        vertexShader: 'varying vec3 vN, vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 uA, uB, uL; uniform float uK; uniform sampler2D uNoise; varying vec3 vN, vP;
          void main(){ vec3 p = normalize(vP); float w = texture2D(uNoise, vec2(atan(p.z, p.x) * 0.3, p.y * 0.5)).r; float b = texture2D(uNoise, vec2(0.3, p.y * 0.8 + w * 0.15)).g;
            float l = smoothstep(-0.15, 0.8, dot(normalize(vN), uL)); gl_FragColor = vec4(mix(uB, uA, smoothstep(0.3, 0.7, b)) * (0.03 + l) * uK, 1.0); }` });
      this.owned.push(m); const me = new THREE.Mesh(new THREE.SphereGeometry(c.r, 48, 24), m); me.position.set(c.x, c.y, c.z); me.rotation.z = 0.3; g.add(me);
      if (c.ring) { const rm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false, uniforms: { uA: m.uniforms.uA, uB: m.uniforms.uB, uK: m.uniforms.uK, uNoise: G.uNoise, uR: { value: c.r } },
          vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `uniform vec3 uA, uB; uniform float uK, uR; uniform sampler2D uNoise; varying vec2 vP;
            void main(){ float t = (length(vP) / uR - 1.35) / 0.9; float b = texture2D(uNoise, vec2(t * 0.7, 0.37)).r * 0.6 + texture2D(uNoise, vec2(t * 2.3, 0.71)).g * 0.4;
              float a = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.8, t) * smoothstep(0.3, 0.65, b) * (1.0 - 0.85 * smoothstep(0.03, 0.0, abs(t - 0.62)));
              gl_FragColor = vec4(mix(uB, uA, 0.4 + b * 0.6) * 0.55 * uK, a * 0.6); }` }); this.owned.push(rm);
        const ring = new THREE.Mesh(new THREE.RingGeometry(c.r * 1.35, c.r * 2.25, 96), rm); ring.rotation.x = 1.62; me.add(ring); }
    } else if (c.type === 'clouds') {
      const e = new Emitter('mist', { x: 0, y: c.y, z: 0, spread: c.r || 600, size: [120, 160], life: 60, rate: 1.5, v: [0, 0, c.v || 20], a: 0.5, col: [1, 1, 1], k: c.k || 1.2, flat: 0.05, max: 100 });
      this.emitters.push(e); this.owned.push(e.mat); g.add(e.obj);
    }
  }

  show(id, on = true) { if (id.endsWith('*')) { for (const k in this.dyn) if (k.startsWith(id.slice(0, -1))) this.show(k, on); return; } const o = this.dyn[id]; if (!o) return; if (o instanceof Emitter) o.on = on; else o.visible = on; }

  lightAt(x, y, z, out) {
    if (!this.bake) return out.setRGB(0, 0, 0);
    const o = this._o || (this._o = [0, 0, 0]); this.bake(x, y, z, 0, 0.3, 0, o);
    return out.setRGB(o[0] * 0.22, o[1] * 0.22, o[2] * 0.22);
  }
  /** Light a person standing here. */
  lightActor(a, x, y, z) {
    if (!this.bake) return;
    if (!this.bake.toward || !a.setFill) { a.setLight(this.lightAt(x, y, z, this._c || (this._c = new THREE.Color()))); return; }
    const d = this._d || (this._d = new THREE.Vector3()), c = this._c || (this._c = new THREE.Color()), k = G.uBake.value * (this.L.fill ?? 1.5);
    const back = this.bake.toward(x, y, z, d, c);
    a.setFill(d, c, back, k);
  }

  update(dt, focus, t) {
    if (!this.group) return;
    for (const e of this.emitters) e.update(dt);
    for (const m of this.movers) if (m.o.visible) this.place(m, dt);
    for (const f of this.tick) f(dt, t);
    // nearest live lights go to the pool
    const fl = (l, i) => l.flicker ? 0.8 + 0.2 * Math.sin(t * 13 + i) * Math.sin(t * 7.3 + i * 2) + 0.1 * Math.sin(t * 23) : l.pulse ? 0.6 + 0.4 * Math.sin(t * l.pulse) : 1;
    if (this.key && this.R.spot) { const l = this.key; this.R.spot.intensity = l.off ? 0 : l.i * 1.5 * fl(l, 9) * (l.k ?? 1); }
    const pool = this.R.pool, cand = this.lights.filter(l => (l.live || !this.bake) && !l.off && l !== this.key);
    for (const l of cand) l.d = (l.x - focus.x) ** 2 + (l.z - focus.z) ** 2 - (l.pri || 0) * 100;
    cand.sort((a, b) => a.d - b.d);
    pool.forEach((p, i) => {
      const l = cand[i]; if (!l) { p.intensity = 0; return; }
      p.position.set(l.x, l.y, l.z); p.color.copy(l.c); p.distance = l.range * 1.3;
      p.intensity = l.i * (this.bake ? 0.9 : 2.5) * fl(l, i) * (l.k ?? 1);
    });
    if (this.glows.length) {
      // haze gathers around the nearest real lamps, and thins as the eye comes close to one
      const cam = this.R.cam.position, out = this.R.lamps = []; let sum = 0;
      for (const s of this.glows) { s.d = Math.hypot(s.x - cam.x, s.y - cam.y, s.z - cam.z); }
      this.glows.sort((a, b) => a.d - b.d);
      for (const s of this.glows) {
        if (out.length >= this.R.q.haze) break;
        if (s.l.off || s.d > 90) continue;
        s.g = Math.min(4, Math.sqrt(s.l.i)) * s.k * fl(s.l, s.x) * (s.l.k ?? 1) * smooth((s.d - 0.8) / 2.5) * smooth((90 - s.d) / 30);
        if (s.g > 0.01) { out.push(s); sum += s.g; }
      }
      if (sum > 8) for (const s of out) s.g *= 8 / sum;
    }
  }
}
