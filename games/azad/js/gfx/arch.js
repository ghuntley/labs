// Architecture kit: PBR surfaces (base colour, normal + height, and occlusion/roughness/metalness maps)
// merged per material, with UVs in metres. Surfaces carry silhouette parallax occlusion, panel seams,
// smudges and scratches, weathering and worn edges; boxes are built with bevelled arrises.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch } from './models.js';
import { shade, TIERS, pomHead, light, normalXY } from './shade.js';

// [metres per repeat, relief depth in metres, seam spacing x and y in metres, how readily it wears]
const SURF = {
  planks: [3, 0.012, 0, 0, 1], walnut: [2, 0.006, 0, 0, 1], panel: [3, 0.05, 0, 0, 0.8], marble: [3, 0.006, 0, 0, 0.5], tiles: [4, 0.008, 0, 0, 0.4],
  plaster: [4, 0.015, 0, 0, 1], castle: [4, 0.09, 0, 0, 1], blocks: [4, 0.06, 0, 0, 1], flag: [5, 0.06, 0, 0, 0.8],
  metal: [3, 0.014, 2.4, 1.6, 1], concrete: [5, 0.012, 4, 2.5, 1], carpet: [3, 0.006, 0, 0, 0.3], linen: [3, 0.006, 0, 0, 0.3], velvet: [2, 0.012, 0, 0, 0.4],
  stone: [3, 0.03, 0, 0, 0.8], ash: [5, 0.04, 0, 0, 0.3], grass: [5, 0.05, 0, 0, 0],
};
const CLOTH = new Set(['velvet', 'carpet', 'linen']), POLISHED = new Set(['marble', 'tiles']);
const SCATTER = { marble: [0.5, 0.42, 0.36, 0], linen: [0.8, 0.7, 0.55, 0.8], velvet: [0.5, 0.4, 0.4, 0], grass: [0.5, 0.7, 0.2, 0.2] };
const deep = name => (SURF[name] || SURF.stone)[1] >= 0.05;
const scaleOf = mat => (SURF[[].concat(mat)[0]] || [3])[0];
const mats = new Map();

export const maps = name => Promise.all([tex(`t_${name}.webp`), tex(`n_${name}.webp`, { srgb: false }), tex(`m_${name}.webp`, { srgb: false })]);

const VS = 'attribute vec4 aClip; attribute vec4 aForm; varying vec4 vClip; varying vec4 vForm; varying vec3 vWp; varying vec3 vWn;\n';

function fragment(t, name) {
  const seams = SURF[name]?.[2] > 0, cloth = CLOTH.has(name), metal = name === 'metal', sc = SCATTER[name];
  const head = `varying vec4 vClip; varying vec4 vForm; varying vec3 vWp; varying vec3 vWn; uniform vec4 uSurf; uniform vec2 uSeam;
  vec2 gM; float gLod; // metres per uv unit, mip level
  ${seams ? `// panel seams in a staggered bond
  vec2 bond(vec2 m){ vec2 q = m / uSeam; q.x += mod(floor(q.y), 2.) * .5; return q; }
  vec2 seamAt(vec2 m){ return (.5 - abs(fract(bond(m)) - .5)) * uSeam; }
  float seamId(vec2 m){ vec2 q = floor(bond(m)); return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }` : ''}
  ${t ? pomHead(t) + `
  float relief(vec2 uv){ float h = textureLod(normalMap, uv, gLod).b;
    ${seams ? 'vec2 s = seamAt(uv * gM); h = mix(h, .8, .6) * smoothstep(.004, .03, min(s.x, s.y));' : ''}
    return h; }` : ''}`;

  const march = t ? `
  float dist = length(vViewPosition);
  vec3 Vv = vViewPosition / dist;
  vec3 Tn = normalize(vTangent), Bn = normalize(vBitangent), Nn = normalize(vNormal);
  #ifdef DOUBLE_SIDED
    if (!gl_FrontFacing) Nn = -Nn;
  #endif
  vec3 V = vec3(dot(Vv, Tn), dot(Vv, Bn), dot(Vv, Nn));
  float D = min(uSurf.x, vForm.z);
  float fade = pomFade(D, dist);
  if (fade > .01) {
    D *= fade;
    // march along the ray in metres; on a curve the surface falls away beneath it
    float k = vForm.x * V.x * V.x + vForm.y * V.y * V.y;
    float vz = max(V.z, k > .05 ? .04 : .16);
    float sEnd = D / vz; bool open = false;
    if (k > 1e-3) {
      float disc = vz * vz - 2. * k * D;
      if (disc < 0.) { sEnd = 2. * vz / k; open = true; } else sEnd = (vz - sqrt(disc)) / k;
    }
    vec2 dir = -V.xy / gM;
    vec2 lim = vec2(dir.x > 0. ? vClip.z : vClip.x, dir.y > 0. ? vClip.w : vClip.y);
    vec2 se = abs(lim - uv) / max(abs(dir), vec2(1e-6));
    float sEdge = min(se.x, se.y);
    if (sEdge < sEnd) { sEnd = sEdge; open = true; }
    float n = pomSteps(vz, fade), ds = sEnd / n;
    float s0 = 0., s1 = 0., g0 = (1. - relief(uv)) * D, g1 = g0; bool hit = g0 <= 1e-4;
    if (!hit) for (int i = 1; i <= POM_MAX; i++) {
      if (float(i) > n) break;
      s1 = float(i) * ds;
      g1 = (1. - relief(uv + dir * s1)) * D - (vz * s1 - .5 * k * s1 * s1);
      if (g1 <= 1e-5) { hit = true; break; }
      s0 = s1; g0 = g1;
    }
    if (!hit && open) discard;
    if (hit && s1 > 0.) {
      #if POM_REFINE > 0
      for (int i = 0; i < POM_REFINE; i++) {
        float sm = .5 * (s0 + s1), gm = (1. - relief(uv + dir * sm)) * D - (vz * sm - .5 * k * sm * sm);
        if (gm <= 0.) { s1 = sm; g1 = gm; } else { s0 = sm; g0 = gm; }
      }
      #endif
      s1 = mix(s0, s1, clamp(g0 / max(g0 - g1, 1e-6), 0., 1.));
    }
    uv += dir * s1;
    float z0 = clamp(vz * s1 - .5 * k * s1 * s1, 0., D);
    #if POM_SHADE > 0
    vec3 Lv = (viewMatrix * vec4(uSun, 0.)).xyz; vec3 L = vec3(dot(Lv, Tn), dot(Lv, Bn), dot(Lv, Nn));
    if (L.z > .02 && z0 > D * .04) {
      float sh = 0.; vec2 ld = L.xy / max(L.z, .2) / gM;
      for (int i = 1; i <= POM_SHADE; i++) {
        float f = float(i) / float(POM_SHADE), rise = z0 * f * (f * .7 + .3);
        sh = max(sh, ((z0 - rise) - (1. - relief(uv + ld * rise)) * D) / D * (1. - f * .5));
      }
      azSunVis = mix(1., 1. - smoothstep(.03, .35, sh) * .85, fade);
    }
    #endif
    cav = mix(1., 1. - z0 / D * .45, fade * smoothstep(.005, .05, uSurf.x));
  }` : '';

  const body = `
  vec2 uv = vMapUv; gM = vec2(vForm.w, uSurf.y);
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  gLod = max(0., .5 * log2(max(max(dot(gx, gx), dot(gy, gy)), 1e-12) * uSurf.z * uSurf.z) - .5);
  float cav = 1.;
  ${march}
  vec3 pomTex = textureGrad(normalMap, uv, gx, gy).rgb;
  vec3 orm = textureGrad(aoMap, uv, gx, gy).rgb;
  vec4 alb = textureGrad(map, uv, gx, gy);
  diffuseColor *= alb;
  float rgh = roughness * orm.g, met = metalness * orm.b, occ = orm.r * cav;
  vec2 m = uv * gM; vec2 tilt = vec2(0.);
  ${seams ? `{ vec2 s = seamAt(m); float e = min(s.x, s.y), px = max(length(gx * gM), length(gy * gM));
    float joint = (1. - smoothstep(.006, .016 + px, e)) * (1. - smoothstep(.05, .2, px));
    float id = seamId(m); diffuseColor.rgb *= (.94 + .12 * id) * (1. - joint * ${metal ? '.6' : '.4'}); rgh += (id - .5) * .12 + joint * .3; occ *= 1. - joint * .6;
    tilt += sign(fract(bond(m)) - .5) * (1. - smoothstep(0., .045, s)) * ${metal ? '.5' : '.3'} * (1. - smoothstep(.02, .1, px)); }` : ''}

  // wear, laid out in world space so that it never repeats with the scan
  vec3 wn = normalize(vWn); float up = wn.y, wall = 1. - abs(up);
  vec2 wp = abs(up) > .7 ? vWp.xz : vec2(vWp.x * wn.z - vWp.z * wn.x, vWp.y);
  vec3 wa = wearA(wp * .11), wf = wearA(wp * .47 + .37);
  float age = uAge.x * uSurf.w, low = 1. - pomTex.b;
  // imperfections: smudges and fine scratches break up the gloss
  float gloss = 1. - smoothstep(.35, .8, rgh);
  rgh += (wf.g - .5) * .22 * (.4 + gloss) + wf.b * .25 * gloss;
  diffuseColor.rgb *= .9 + .2 * wa.r;
  diffuseColor.rgb += wf.b * .025 * gloss;
  ${cloth ? 'diffuseColor.rgb *= 1. - smoothstep(.55, .95, wa.r) * uAge.x * .25;' : `{
    vec3 wb = wearB(wp * vec2(.16, .09));
    // grime climbs from the floor and settles in the joints; streaks run down walls
    float foot = (1. - smoothstep(0., 1. + wa.r * 2.2, vWp.y)) * step(.3, wall);
    float streak = smoothstep(.55, .9, wb.r) * wall * smoothstep(.3, .7, wa.r);
    float dirt = clamp((foot * .8 + streak * .6 + low * .35 * wa.g + smoothstep(.6, .95, wa.r) * .35) * age, 0., 1.);
    diffuseColor.rgb *= mix(vec3(1.), uGrime, dirt * .75); rgh = mix(rgh, .95, dirt * .6); met *= 1. - dirt * .7;
    ${metal ? '' : 'float crack = wearB(wp * .23 + .5).b * smoothstep(.55, .8, wa.g) * age; diffuseColor.rgb *= 1. - crack * .6; occ *= 1. - crack * .5;'}
    // dust, moss or soot on whatever faces up
    float top = smoothstep(.5, .9, up), settle = smoothstep(.45, .8, wa.r * .6 + low * .5 + wb.g * .3);
    float moss = uAge.z * settle * (.3 + .7 * max(top, foot));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .1, .03) * (.6 + .8 * wf.g), moss * .8); rgh = mix(rgh, 1., moss);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.2 + .015, top * settle * age * .3 * (1. - uAge.z));
    diffuseColor.rgb *= 1. - uAge.w * (.2 + .5 * streak + .3 * wa.r) * .7;
    // edge wear: exposed arrises are rubbed pale and chipped
    vec4 de = max(vec4((uv - vClip.xy) * gM, (vClip.zw - uv) * gM), 0.);
    float ed = min(min(de.x, de.y), min(de.z, de.w));
    float chip = wearB(wp * .9).g;
    if (ed < .2 || vColor.g > 0.) {
      float worn = max(vColor.g, 1. - smoothstep(0., .03 + .14 * chip, ed)) * uAge.y * uSurf.w;
      worn = clamp(worn * smoothstep(.2, .6, chip + worn * .25), 0., 1.);
      ${metal ? 'worn *= smoothstep(.4, .75, chip); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.45, .44, .42), worn * .6); met = max(met, worn * .8); rgh = mix(rgh, .3, worn);'
        : 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.45 + .035, worn * .7); rgh = mix(rgh, rgh * .8, worn * .6);'}
      // a rounded arris catches the light even where the hull is sharp
      tilt += ((1. - smoothstep(0., .04, de.zw)) - (1. - smoothstep(0., .04, de.xy))) * .6;
    }
  }`}
  ${sc ? `azScatter = vec3(${sc.slice(0, 3).map(v => v.toFixed(2)).join(', ')}); azThin = ${sc[3].toFixed(2)};` : ''}`;
  return { head, body };
}

export function surf(name, tint = 0xffffff, o = {}) {
  const key = `${name}|${tint}|${o.r ?? ''}|${o.side ?? ''}|${o.e ?? ''}|${o.m ?? ''}|${shade.rich}`;
  if (mats.has(key)) return mats.get(key);
  const [scale, depth, sx, sy, wear] = SURF[name] || SURF.stone;
  const p = maps(name).then(([map, normalMap, orm]) => {
    const P = { map, normalMap, aoMap: orm, color: tint, roughness: o.r ?? 1, metalness: o.m ?? 1, vertexColors: true, side: o.side ?? THREE.FrontSide };
    let m;
    if (shade.rich && CLOTH.has(name)) m = new THREE.MeshPhysicalMaterial({ ...P, sheen: name === 'velvet' ? 1 : 0.4, sheenRoughness: 0.5, sheenColor: new THREE.Color(tint).lerp(new THREE.Color(1, 1, 1), 0.3) });
    else if (shade.rich && POLISHED.has(name)) m = new THREE.MeshPhysicalMaterial({ ...P, clearcoat: 0.5, clearcoatRoughness: 0.15 });
    else m = new THREE.MeshStandardMaterial(P);
    if (o.e) { m.emissive = new THREE.Color(o.e); m.emissiveIntensity = o.ei ?? 0.5; }
    m.userData.scale = scale; m.userData.shared = true;
    const u = { uSurf: { value: new THREE.Vector4(depth, scale, normalMap.image?.width || 512, wear) }, uSeam: { value: new THREE.Vector2(sx || 1, sy || 1) } };
    const kind = `${sx > 0}|${CLOTH.has(name)}|${name === 'metal'}|${SCATTER[name] || ''}`;
    return patch(m, 'arch' + kind, sh => {
      const { head, body } = fragment(TIERS[shade.tier], name);
      Object.assign(sh.uniforms, u);
      sh.vertexShader = VS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvClip = aClip; vForm = aForm; vWp = (modelMatrix * vec4(position, 1.)).xyz; vWn = mat3(modelMatrix) * normal;');
      light(sh, { head, scatter: !!SCATTER[name] && shade.tier > 1 });
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', body).replace('#include <color_fragment>', '')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rgh, .05, 1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = met;')
        .replace('#include <normal_fragment_maps>', normalXY().replace('mapN.xy *= normalScale;', 'mapN.xy = mapN.xy * normalScale + tilt;'))
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= alb.rgb;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= (1.-smoothstep(.3,.6,rgh));\n#endif')
        // vertex shade is contact occlusion, so it dims ambient light rather than the base colour
        .replace('#include <aomap_fragment>', `float ao = occ * vColor.r; reflectedLight.indirectDiffuse *= ao;
          reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), ao, material.roughness);
          reflectedLight.directDiffuse *= mix(1., vColor.r, .5) * mix(1., cav, .5);`);
    });
  });
  mats.set(key, p); return p;
}

/** A lit fitting: a PBR body that also emits. */
export function lamp(color, gain = 1, o = {}) {
  const c = new THREE.Color(color);
  return new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.25), emissive: c, emissiveIntensity: gain, roughness: 0.3, metalness: 0, ...o });
}

const FAR = 1e4, OPEN = [-FAR, -FAR, FAR, FAR];

/** Gives any three.js geometry the attributes the surface shader reads. o: { ku, kv, depth, mu } */
export function prepare(geo, { ku = 0, kv = 0, depth = 1, mu = 3 } = {}) {
  const n = geo.attributes.position.count;
  if (!geo.index) geo.setIndex([...Array(n).keys()]);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  geo.computeTangents();
  const T = geo.attributes.tangent.array;
  for (let i = 0; i < n; i++) if (!(Math.hypot(T[i * 4], T[i * 4 + 1], T[i * 4 + 2]) > 0.5)) T.set([1, 0, 0, 1], i * 4);
  const C = new Float32Array(n * 3), K = new Float32Array(n * 4), F = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { C[i * 3] = 1; K.set(OPEN, i * 4); F.set([ku, kv, depth, mu], i * 4); }
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setAttribute('aClip', new THREE.BufferAttribute(K, 4)); geo.setAttribute('aForm', new THREE.BufferAttribute(F, 4));
  return geo;
}

/** Gives any geometry the same PBR set. A tube's radius lets the relief carve its outline. */
export async function dressed(geo, name, tint, ru = 1, rv = 1) {
  const uv = geo.attributes.uv, tp = geo.type === 'TubeGeometry' ? geo.parameters : null;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  prepare(geo, tp ? { kv: 1 / tp.radius, depth: tp.radius * 0.16, mu: tp.path.getLength() / ru } : { depth: 0 });
  const m = new THREE.Mesh(geo, await surf(name, tint)); m.receiveShadow = true; m.userData.own = true; return m;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Collects quads per material. Vertex colour r darkens toward the floor for contact shading; g marks bevels. */
export class Arch {
  constructor() { this.b = new Map(); this.M = new THREE.Matrix4(); this.stack = []; this.shade = 1; this.feet = []; }
  bucket(mat) { const k = JSON.stringify([].concat(mat)); if (!this.b.has(k)) this.b.set(k, { mat: typeof mat === 'string' ? [mat] : mat, P: [], N: [], T: [], U: [], C: [], K: [], F: [] }); return this.b.get(k); }
  push(x, y, z, ry = 0) { this.stack.push(this.M.clone()); this.M.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); return this; }
  pop() { this.M = this.stack.pop(); return this; }
  world(p) { return new THREE.Vector3(...p).applyMatrix4(this.M).toArray(); }
  get turn() { return Math.atan2(this.M.elements[8], this.M.elements[10]); }

  /**
   * Quad a,b,c,d counter-clockwise seen from the front.
   * o.cut: exposed edges, as letters l r b t in uv or as a uv rectangle; o.n: per-corner normals;
   * o.ku, o.kv: curvature; o.depth: limit on relief; o.bev: bevel wear.
   */
  quad(mat, a, b, c, d, uv, sh, o = {}) {
    const B = this.bucket(mat), s = scaleOf(B.mat[0]), pts = [a, b, c, d];
    let n = cross(sub(c, a), sub(d, b));
    if (dot(n, n) < 1e-14) return;
    n = norm(n);
    if (!uv) { const w = len(a, b) / s, h = len(a, d) / s; uv = [[0, 0], [w, 0], [w, h], [0, h]]; }
    // tangent frame from the uv layout
    let e1 = sub(b, a), e2 = sub(d, a), t1 = [uv[1][0] - uv[0][0], uv[1][1] - uv[0][1]], t2 = [uv[3][0] - uv[0][0], uv[3][1] - uv[0][1]];
    if (Math.abs(t1[0] * t2[1] - t1[1] * t2[0]) < 1e-9 || dot(e1, e1) < 1e-10 || dot(e2, e2) < 1e-10) { e1 = sub(c, a); e2 = sub(d, b); t1 = [uv[2][0] - uv[0][0], uv[2][1] - uv[0][1]]; t2 = [uv[3][0] - uv[1][0], uv[3][1] - uv[1][1]]; }
    const det = t1[0] * t2[1] - t2[0] * t1[1] || 1e-9;
    const tu = [0, 1, 2].map(i => (e1[i] * t2[1] - e2[i] * t1[1]) / det), tv = [0, 1, 2].map(i => (e2[i] * t1[0] - e1[i] * t2[0]) / det);
    const mu = o.mu || Math.min(20, Math.max(0.2, Math.hypot(...tu) || s));
    const T = norm(tu), hand = dot(cross(n, T), tv) < 0 ? -1 : 1;
    let clip = OPEN;
    if (Array.isArray(o.cut)) clip = o.cut;
    else if (o.cut) {
      const us = uv.map(q => q[0]), vs = uv.map(q => q[1]);
      clip = [o.cut.includes('l') ? Math.min(...us) : -FAR, o.cut.includes('b') ? Math.min(...vs) : -FAR, o.cut.includes('r') ? Math.max(...us) : FAR, o.cut.includes('t') ? Math.max(...vs) : FAR];
    }
    const e = this.M.elements;
    const X = p => [e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]];
    const R = p => [e[0] * p[0] + e[4] * p[1] + e[8] * p[2], e[1] * p[0] + e[5] * p[1] + e[9] * p[2], e[2] * p[0] + e[6] * p[1] + e[10] * p[2]];
    const W = pts.map(X), nw = R(n), N = o.n ? o.n.map(R) : [nw, nw, nw, nw], tw = R(T);
    const form = [o.ku || 0, o.kv || 0, o.depth ?? 1, mu];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      B.P.push(W[i][0], W[i][1], W[i][2]); B.N.push(N[i][0], N[i][1], N[i][2]); B.T.push(tw[0], tw[1], tw[2], hand); B.U.push(uv[i][0], uv[i][1]);
      B.C.push((sh ? sh[i] : 1) * this.shade, o.bev || 0, 0); B.K.push(clip[0], clip[1], clip[2], clip[3]); B.F.push(form[0], form[1], form[2], form[3]);
    }
  }

  /**
   * Box standing on y. Deep-relief masonry keeps a sharp hull whose outline the relief carves;
   * everything else gets bevelled arrises. skip: faces to leave out (nsewt); 'B' adds the underside.
   */
  box(mat, x, y, z, w, h, d, skip = '', o = {}) {
    const name = [].concat(mat)[0], s = scaleOf(mat), thin = Math.min(w, h, d);
    if (w <= 0 || h <= 0 || d <= 0) return;
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    const grounded = y0 < 0.01, g = grounded ? [0.6, 0.6, 1, 1] : null, bottom = skip.includes('B');
    if (grounded && h > 0.15) this.feet.push({ c: this.world([x, y, z]), w, d, h, ry: this.turn });
    const off = Math.abs(x * 7.13 + z * 3.71 + y * 1.37) % 1;
    const bev = o.bev ?? (deep(name) ? 0 : Math.min(0.025, thin * 0.12));
    const on = f => (f === 'B' ? bottom : !skip.includes(f));
    // origin, u axis, v axis, width, height, thickness, key, neighbours left right below above
    const F = [
      [[x0, y0, z1], [1, 0, 0], [0, 1, 0], w, h, d, 's', 'weBt'], [[x1, y0, z0], [-1, 0, 0], [0, 1, 0], w, h, d, 'n', 'ewBt'],
      [[x1, y0, z1], [0, 0, -1], [0, 1, 0], d, h, w, 'e', 'snBt'], [[x0, y0, z0], [0, 0, 1], [0, 1, 0], d, h, w, 'w', 'nsBt'],
      [[x0, y1, z1], [1, 0, 0], [0, 0, -1], w, d, h, 't', 'wesn'], [[x0, y0, z0], [1, 0, 0], [0, 0, 1], w, d, h, 'B', 'wens'],
    ];
    for (const [O, A, Bv, fw, fh, th, key, nb] of F) {
      if (!on(key)) continue;
      const ex = [...nb].map(on), ins = ex.map(q => (q ? bev : 0));
      const P = (u, v) => [O[0] + A[0] * u + Bv[0] * v, O[1] + A[1] * u + Bv[1] * v, O[2] + A[2] * u + Bv[2] * v];
      const u0 = ins[0], u1 = fw - ins[1], v0 = ins[2], v1 = fh - ins[3];
      const Q = (u, v) => [u / s + off, v / s + off * 0.7];
      const lo = Q(u0, v0), hi = Q(u1, v1);
      const cut = [ex[0] ? lo[0] : -FAR, ex[2] ? lo[1] : -FAR, ex[1] ? hi[0] : FAR, ex[3] ? hi[1] : FAR];
      this.quad(mat, P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), [lo, Q(u1, v0), hi, Q(u0, v1)], key !== 't' && key !== 'B' ? g : null,
        { cut: bev ? cut.map((q, i) => q + (i < 2 ? -0.04 : 0.04) / s) : cut, depth: bev ? 0.004 : th * 0.22 });
    }
    if (!bev) return;
    // bevel strips share their neighbours' normals, so each arris shades round
    const c = [x, y + h / 2, z], E = [w / 2, h / 2, d / 2], face = [['w', 'e'], ['B', 't'], ['n', 's']];
    const live = (sg, ax) => on(face[ax][sg[ax] > 0 ? 1 : 0]);
    const at = (sg, ax) => [0, 1, 2].map(i => c[i] + sg[i] * (E[i] - (i === ax || !live(sg, i) ? 0 : bev)));
    const nrm = (sg, ax) => [0, 1, 2].map(i => (i === ax ? sg[i] : 0));
    const strip = (q, ns) => {
      const mid = [0, 1, 2].map(i => (q[0][i] + q[1][i] + q[2][i]) / 3 - c[i]);
      if (dot(cross(sub(q[1], q[0]), sub(q[2], q[0])), mid) < 0) { q = [q[2], q[1], q[0], q[3] === q[2] ? q[2] : q[3]]; ns = [ns[2], ns[1], ns[0], ns[3]]; }
      const L = len(q[0], q[1]) / s;
      this.quad(mat, ...q, [[off, off], [off + L, off], [off + L, off + 0.01], [off, off + 0.01]], null, { n: ns, bev: 1, depth: 0 });
    };
    for (let ax = 0; ax < 3; ax++) {
      const i = (ax + 1) % 3, j = (ax + 2) % 3;
      for (const si of [-1, 1]) for (const sj of [-1, 1]) {
        const a = [0, 0, 0], b = [0, 0, 0]; a[i] = b[i] = si; a[j] = b[j] = sj; a[ax] = -1; b[ax] = 1;
        if (live(a, i) && live(a, j)) strip([at(a, i), at(b, i), at(b, j), at(a, j)], [nrm(a, i), nrm(a, i), nrm(a, j), nrm(a, j)]);
      }
    }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
      const sg = [i, j, k]; if (![0, 1, 2].every(ax => live(sg, ax))) continue;
      const p = at(sg, 2), q = nrm(sg, 2); strip([at(sg, 0), at(sg, 1), p, p], [nrm(sg, 0), nrm(sg, 1), q, q]);
    }
  }
  floor(mat, x0, z0, x1, z1, y = 0) { const s = scaleOf(mat); this.quad(mat, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [[x0 / s, -z1 / s], [x1 / s, -z1 / s], [x1 / s, -z0 / s], [x0 / s, -z0 / s]]); }
  ceil(mat, x0, z0, x1, z1, y) { this.quad(mat, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]); }
  disc(mat, r, y = 0, seg = 48, down = false, r0 = 0) {
    const s = scaleOf(mat);
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2, P = (t, R) => [Math.cos(t) * R, y, Math.sin(t) * R];
      const q = down ? [P(a, r0 + 0.001), P(a, r), P(b, r), P(b, r0 + 0.001)] : [P(a, r0 + 0.001), P(b, r0 + 0.001), P(b, r), P(a, r)];
      this.quad(mat, ...q, q.map(p => [p[0] / s, p[2] / s]));
    }
  }
  /** Surface of revolution seen from inside (or outside). prof: [[r, y], ...] going up. cut: 'b' and/or 't' expose the ends. */
  shell(mat, prof, { seg = 48, a0 = 0, a1 = Math.PI * 2, out = false, sz = 1, skip, cut = '', depth } = {}) {
    const s = scaleOf(mat), R = Math.max(prof[0][0], 1), full = a1 - a0 > 6.28;
    const dirs = prof.slice(1).map((p, j) => { const dr = p[0] - prof[j][0], dy = p[1] - prof[j][1], l = Math.hypot(dr, dy) || 1; return out ? [dy / l, -dr / l] : [-dy / l, dr / l]; });
    const bend = j => (j <= 0 || j >= dirs.length ? 0 : Math.acos(Math.max(-1, Math.min(1, dirs[j - 1][0] * dirs[j][0] + dirs[j - 1][1] * dirs[j][1]))));
    const soft = j => j > 0 && j < dirs.length && bend(j) < 0.6;
    // a hard corner is exposed when the surface turns away from the viewer
    const convex = j => {
      if (j <= 0 || j >= dirs.length || soft(j)) return false;
      const b = [prof[j + 1][0] - prof[j][0], prof[j + 1][1] - prof[j][1]];
      return b[0] * dirs[j - 1][0] + b[1] * dirs[j - 1][1] < 0;
    };
    const vs = [0]; for (let j = 0; j < dirs.length; j++) vs.push(vs[j] + Math.hypot(prof[j + 1][0] - prof[j][0], prof[j + 1][1] - prof[j][1]) / s);
    const gone = (i, j) => !!skip && (full || (i >= 0 && i < seg)) && j >= 0 && j < dirs.length && skip((i + seg) % seg, j);
    for (let j = 0; j < dirs.length; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], v = vs[j], dv = vs[j + 1] - v;
      const mixN = k => { const a = dirs[j][0] + dirs[k][0], b = dirs[j][1] + dirs[k][1], l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
      const n0 = soft(j) ? mixN(j - 1) : dirs[j], n1 = soft(j + 1) ? mixN(j + 1) : dirs[j];
      const rm = Math.max(0.3, (r0 + r1) / 2), ku = out ? Math.abs(dirs[j][0]) / rm : 0;
      const kv = out && (soft(j) || soft(j + 1)) ? (bend(j) + bend(j + 1)) / 2 / Math.max(0.1, dv * s) : 0;
      const cb = (j === 0 && cut.includes('b')) || convex(j), ct = (j === dirs.length - 1 && cut.includes('t')) || convex(j + 1);
      for (let i = 0; i < seg; i++) {
        if (gone(i, j)) continue;
        const a = a0 + ((a1 - a0) * i) / seg, b = a0 + ((a1 - a0) * (i + 1)) / seg, P = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r * sz];
        const Nn = (t, n) => norm([Math.cos(t) * n[0], n[1], (Math.sin(t) * n[0]) / sz]);
        const u0 = (a * R) / s, u1 = (b * R) / s, k0 = j === 0 && y0 < 0.1 ? 0.6 : 1;
        const o = { cut: [gone(i - 1, j) ? u0 : -FAR, cb || gone(i, j - 1) ? v : -FAR, gone(i + 1, j) ? u1 : FAR, ct || gone(i, j + 1) ? v + dv : FAR], ku, kv, depth: depth ?? (out ? rm * 0.1 : 1), mu: Math.max(0.2, (s * rm) / R) };
        if (out) this.quad(mat, P(b, r0, y0), P(a, r0, y0), P(a, r1, y1), P(b, r1, y1), [[u1, v], [u0, v], [u0, v + dv], [u1, v + dv]], [k0, k0, 1, 1], { ...o, n: [Nn(b, n0), Nn(a, n0), Nn(a, n1), Nn(b, n1)] });
        else this.quad(mat, P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), P(a, r1, y1), [[u0, v], [u1, v], [u1, v + dv], [u0, v + dv]], [k0, k0, 1, 1], { ...o, n: [Nn(a, n0), Nn(b, n0), Nn(b, n1), Nn(a, n1)] });
      }
    }
  }
  /** Wall in local x from -w/2..w/2 at z=0 facing +z, with rectangular openings [[cx, y0, w, h]]. */
  wall(mat, w, h, holes = [], depth = 0.6, y0 = 0) {
    const s = scaleOf(mat);
    const uniq = l => [...new Set(l.map(v => +v.toFixed(4)))].sort((a, b) => a - b);
    const xs = uniq([-w / 2, w / 2, ...holes.flatMap(([c, , hw]) => [c - hw / 2, c + hw / 2])]);
    const ys = uniq([y0, y0 + h, ...holes.flatMap(([, hy, , hh]) => [hy, hy + hh]).filter(v => v > y0 && v < y0 + h)]);
    const nx = xs.length - 1, ny = ys.length - 1;
    const hole = (i, j) => { const mx = (xs[i] + xs[i + 1]) / 2, my = (ys[j] + ys[j + 1]) / 2; return holes.some(([c, hy, hw, hh]) => Math.abs(mx - c) < hw / 2 && my > hy && my < hy + hh); };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      if (hole(i, j)) continue;
      const a = xs[i], b = xs[i + 1], lo = ys[j], hi = ys[j + 1], k = lo < 0.01 ? 0.65 : 1;
      // how far the solid runs before it meets an opening
      let l = i, r = i, d = j, t = j;
      while (l > 0 && !hole(l - 1, j)) l--; while (r < nx - 1 && !hole(r + 1, j)) r++;
      while (d > 0 && !hole(i, d - 1)) d--; while (t < ny - 1 && !hole(i, t + 1)) t++;
      const cut = [l > 0 ? xs[l] / s : -FAR, d > 0 ? ys[d] / s : -FAR, r < nx - 1 ? xs[r + 1] / s : FAR, t < ny - 1 ? ys[t + 1] / s : FAR];
      this.quad(mat, [a, lo, 0], [b, lo, 0], [b, hi, 0], [a, hi, 0], [[a / s, lo / s], [b / s, lo / s], [b / s, hi / s], [a / s, hi / s]], [k, k, 1, 1], { cut });
    }
    for (const [c, hy, hw, hh] of holes) {
      const a = c - hw / 2, b = c + hw / 2, t = hy + hh, d = -depth;
      this.quad(mat, [a, hy, 0], [a, hy, d], [a, t, d], [a, t, 0], null, null, { cut: 'l' }); this.quad(mat, [b, hy, d], [b, hy, 0], [b, t, 0], [b, t, d], null, null, { cut: 'r' });
      this.quad(mat, [a, t, d], [b, t, d], [b, t, 0], [a, t, 0], null, null, { cut: 't' }); this.quad(mat, [a, hy, 0], [b, hy, 0], [b, hy, d], [a, hy, d], null, null, { cut: 'b' });
    }
  }
  /** A run of moulding along local x, standing out from a wall at z=0. prof: [[out, y], ...] from bottom to top. */
  mould(mat, x0, x1, prof, caps = true) {
    const s = scaleOf(mat); let v = 0;
    for (let j = 0; j < prof.length - 1; j++) {
      const [o0, y0] = prof[j], [o1, y1] = prof[j + 1], dv = Math.hypot(o1 - o0, y1 - y0) / s;
      this.quad(mat, [x0, y0, o0], [x1, y0, o0], [x1, y1, o1], [x0, y1, o1], [[x0 / s, v], [x1 / s, v], [x1 / s, v + dv], [x0 / s, v + dv]], null, { depth: 0.008, bev: dv * s < 0.07 ? 0.6 : 0 });
      v += dv;
      if (caps && Math.abs(y1 - y0) > 1e-4) {
        this.quad(mat, [x1, y0, o0], [x1, y0, 0], [x1, y1, 0], [x1, y1, o1], [[o0 / s, y0 / s], [0, y0 / s], [0, y1 / s], [o1 / s, y1 / s]], null, { depth: 0 });
        this.quad(mat, [x0, y0, 0], [x0, y0, o0], [x0, y1, o1], [x0, y1, 0], [[0, y0 / s], [o0 / s, y0 / s], [o1 / s, y1 / s], [0, y1 / s]], null, { depth: 0 });
      }
    }
  }
  /** Framed panels across a wall face at z, each frame and field bevelled. */
  panels(mat, x0, x1, y0, y1, n, { frame = 0.08, out = 0.06, z = 0 } = {}) {
    const w = (x1 - x0) / n, iw = w - frame * 3, ih = y1 - y0 - frame * 3, cy = (y0 + y1) / 2, b = { bev: Math.min(0.02, out * 0.35) };
    for (let i = 0; i < n; i++) {
      const cx = x0 + w * (i + 0.5);
      this.box(mat, cx, cy - ih / 2 + frame * 1.5, z + out * 0.3, iw - frame * 3, ih - frame * 3, out * 0.6, 'nB', { bev: Math.min(0.03, out * 0.5) });
      for (const sy of [-1, 1]) this.box(mat, cx, cy + (sy * ih) / 2 - frame / 2, z + out / 2, iw + frame, frame, out, 'nB', b);
      for (const sx of [-1, 1]) this.box(mat, cx + (sx * iw) / 2, cy - ih / 2 + frame / 2, z + out / 2, frame, ih - frame, out, 'nt', b);
    }
  }
  async build(parent, { shadow = false } = {}) {
    const jobs = [...this.b.values()].map(async B => {
      const g = new THREE.BufferGeometry(), at = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
      at('position', B.P, 3); at('normal', B.N, 3); at('tangent', B.T, 4); at('uv', B.U, 2); at('color', B.C, 3); at('aClip', B.K, 4); at('aForm', B.F, 4);
      const m = new THREE.Mesh(g, await surf(B.mat[0], B.mat[1] ?? 0xffffff, B.mat[2] || {}));
      m.receiveShadow = true; m.castShadow = shadow; m.userData.own = true; parent.add(m);
    });
    await Promise.all(jobs); this.b.clear();
    return parent;
  }
}
