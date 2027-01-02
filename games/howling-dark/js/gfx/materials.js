// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { ALBEDO } from './baked.js';
import { SURF, FINISH, RELIEF, CARVED, SCATTER, SEAMS, ageOf } from '../surfaces.js';
import { RELIEF_VERT_HEAD, RELIEF_VERT, RELIEF_HEAD, RELIEF_MAIN } from './reliefglsl.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uBounce: { value: new THREE.Color(0, 0, 0) }, uRimW: { value: new THREE.Color(0, 0, 0) }, uAge: { value: new THREE.Vector4(1, 0, 0.5, 0) }, // grime, floor height, dust
};
export const settings = { detail: true, form: true, relief: 24, reach: 40 };

export function noiseTexture() {
  if (U.uNoise.value) return U.uNoise.value;
  const N = 256, d = new Uint8Array(N * N * 4);
  let s = 12345; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, r); return (x, y) => {
    const fx = x / N * cells, fy = y / N * cells, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const at = (a, b) => g[((b % cells) * cells) + (a % cells)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }; };
  const chans = [0, 1, 2].map(c => [4, 8, 16, 32, 64].map(n => layer(c === 2 ? n * 2 : n)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    for (let c = 0; c < 3; c++) { let t = 0, a = 0.5, n = 0; for (const l of chans[c]) { t += l(x, y) * a; n += a; a *= 0.55; } d[(y * N + x) * 4 + c] = Math.max(0, Math.min(255, ((t / n - 0.5) * 1.8 + 0.5) * 255)); }
    d[(y * N + x) * 4 + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (U.uNoise.value = t);
}

const VHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC; uniform vec3 uBounce; uniform vec3 uRimW; uniform vec4 uAge;';

// Direct light, with relief shadows and light scattered beneath the surface folded in.
export const DIRECT = `
float gShade = 1.; vec3 gShadeDir = vec3(0.); vec3 gScatter = vec3(0.); float gThrough = 0.;
void RE_Direct_Aged(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial M, inout ReflectedLight R) {
  IncidentLight l = L;
  if (gShade < 1. && dot(l.direction, gShadeDir) > .999) l.color *= gShade;
  RE_Direct_Physical(l, P, N, V, CN, M, R);
  #ifdef SCATTER
  float nl = dot(N, l.direction);
  // light wraps past the terminator, reddened on its way through
  vec3 wrapd = max(saturate((vec3(nl) + gScatter * .6) / (1. + gScatter * .6)) - saturate(nl), 0.);
  R.directDiffuse += wrapd * l.color * M.diffuseColor * RECIPROCAL_PI * 1.6;
  if (gThrough > 0.) {
    vec3 H = normalize(l.direction + N * .35);
    float back = pow(saturate(dot(V, -H)), 4.) + .25 * saturate(-nl);
    R.directDiffuse += back * gThrough * gScatter * l.color * M.diffuseColor * RECIPROCAL_PI;
  }
  #endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Aged
`;

// Ageing shared by every solid surface: smudged and scratched finishes, grime creeping up from
// the floor and streaking down walls, dust settling on top, and wear along outer edges.
const AGE_HEAD = 'uniform sampler2D tWear; uniform vec4 uWear;';
const AGE = `
float aWear = 0., aGrime = 0., aSmudge = 0., aScratch = 0.;
{
  vec3 wN = inverseTransformDirection(normalize(vNormal), viewMatrix);
  vec3 an = abs(wN);
  vec2 wq = an.y > .7 ? vW.xz : an.x > an.z ? vW.zy : vW.xy;
  #ifdef FORM
  vec2 iq = rUv * uTile;
  #else
  vec2 iq = wq;
  #endif
  vec3 imp = texture2D(tWear, iq * .83).rgb;
  float broad = texture2D(uNoise, wq * .061 + .37).g;
  aSmudge = (imp.r - .5) * uWear.z;
  #ifdef FINE
  aScratch = imp.g * uWear.z * smoothstep(.35, .7, broad + .15);
  #endif
  float up = smoothstep(.6, .95, wN.y), wall = 1. - smoothstep(.5, .8, an.y);
  float streak = texture2D(uNoise, vec2((vW.x + vW.z) * .45, vW.y * .035)).r;
  float foot = (1. - smoothstep(0., .5 + broad * 1.4, vW.y - uAge.y)) * step(uAge.y - 2., vW.y);
  aGrime = uWear.y * uAge.x * saturate(foot * wall * .8 + smoothstep(.55, .85, streak) * wall * .45 + smoothstep(.5, .8, broad) * .35 + (1. - vAO) * .5);
  float dust = up * uWear.y * uAge.z * smoothstep(.3, .75, broad * .6 + imp.r * .5) * step(uAge.y + .4, vW.y);
  #ifdef FORM
  float reachE = .012 + .05 * imp.b;
  aWear = (1. - smoothstep(reachE * .4, reachE, rEdge)) * step(.25, imp.b + .35 * (1. - rEdge / .03)) * uWear.x;
  aWear *= 1. - smoothstep(25., 60., length(vViewPosition));
  #endif
  vec3 base = diffuseColor.rgb;
  diffuseColor.rgb = mix(base, base * vec3(.62, .56, .5) + vec3(.012, .01, .008), aGrime * .7);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .18, .16), dust * .35);
  aGrime = max(aGrime, dust);
  if (aWear > 0.) {
    vec3 worn = uWear.w < .5 ? base * 1.35 + .03 : uWear.w < 1.5 ? vec3(.56, .57, .58) : uWear.w < 2.5 ? min(base * 1.5 + .12, vec3(1.)) : base * 1.3 + vec3(.04, .03, .02);
    diffuseColor.rgb = mix(diffuseColor.rgb, worn, aWear * .85);
  }
  diffuseColor.rgb += aScratch * .02;
  diffuseColor.rgb *= (1. + rPanel * .08) * (1. - rSeam * .6);
}`;
const AGE_ROUGH = `
roughnessFactor += rPanel * .05 + rSeam * .3 + aSmudge * .3 * (1.2 - roughnessFactor) + aScratch * .18;
roughnessFactor = mix(roughnessFactor, max(roughnessFactor, .85), aGrime * .6);
roughnessFactor = mix(roughnessFactor, uWear.w < .5 ? .8 : uWear.w < 2.5 ? .3 : .6, aWear);`;
const AGE_METAL = 'if (uWear.w > .5 && uWear.w < 2.5) metalnessFactor = mix(metalnessFactor, 1., aWear); else metalnessFactor *= 1. - aGrime * .5;';

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
export function patch(mat, key, o = {}) {
  noiseTexture();
  const form = !!o.age && settings.form, relief = form && o.relief, fine = settings.detail;
  const defs = (form ? '#define FORM\n' : '') + (relief ? '#define RELIEF\n' : '') + (relief && settings.relief > 16 ? '#define RELIEF_SHADOW\n' : '') + (relief && o.carve ? '#define CARVE\n' : '') + (fine ? '#define FINE\n' : '') + (o.scatter ? '#define SCATTER\n' : '');
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (form ? RELIEF_VERT_HEAD : '') + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;\n' + (o.alpha ? '' : '#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif\n') + (form ? RELIEF_VERT : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
        #endif
        vW = (modelMatrix * wp4).xyz;`);
    const map = form ? `${RELIEF_MAIN}\nvec2 rGx = dFdx(vMapUv), rGy = dFdy(vMapUv);\ndiffuseColor *= textureGrad(map, rUv, rGx, rGy);` : '#include <map_fragment>';
    let f = defs + sh.fragmentShader.replace('#include <common>', FHEAD + (form ? RELIEF_HEAD + AGE_HEAD + 'uniform float uTile;' : '') + (o.scatter ? 'uniform vec4 uScatter;' : '') + (o.fhead || ''))
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + DIRECT)
      .replace('#include <map_fragment>', (o.map || map))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || '') + (form ? AGE : ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        nT = ${form ? 'textureGrad(normalMap, rUv, rGx, rGy)' : 'texture2D(normalMap, vNormalMapUv)'}.xyz;
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        ${form ? AGE_ROUGH : ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness;\n' + (o.metal || '') + (form ? AGE_METAL : ''))
      .replace('#include <normal_fragment_maps>', (o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`) + (form ? '\nnormal = normalize(normal + rBend);' : ''))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (relief ? 'gShade = rShadow; gShadeDir = uSunV;\n' : '') + (o.scatter ? 'gScatter = uScatter.rgb; gThrough = uScatter.a;\n' : '') + (o.pre || ''))
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);
        ${relief ? 'reflectedLight.indirectDiffuse *= rCav; reflectedLight.indirectSpecular *= rCav; reflectedLight.directDiffuse *= mix(1., rCav, .5);' : ''}
        ${form ? `{ // light thrown back up off the floor, and a rim to lift shapes off the background
          vec3 bN = inverseTransformDirection(normal, viewMatrix);
          reflectedLight.indirectDiffuse += material.diffuseColor * uBounce * saturate(.55 - bN.y * .6) * vAO * (1. - smoothstep(2., 14., vW.y - uAge.y));
          float rimF = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.);
          reflectedLight.indirectSpecular += uRimW * rimF * saturate(bN.y * .5 + .6) * vAO * (.4 + .6 * (1. - roughnessFactor));
        }` : ''}
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key + defs;
  mat.userData.u = o.uniforms;
  return mat;
}

const cache = new Map();
export const tier = () => `${settings.detail}${settings.form}${settings.relief}`;
// After a change of quality: what is on screen eases off at once, and the next place is built afresh.
export function retier() {
  for (const job of cache.values()) job.then(m => { const u = m.userData.u?.uRelief; if (u && !settings.relief) u.value.x = 0; else if (u) u.value.z = Math.min(u.value.z, settings.relief); }, () => {});
  cache.clear();
}
export const isTex = n => n in ALBEDO;

export function material(name) {
  if (!cache.has(name)) cache.set(name, make(name).catch(e => { cache.delete(name); throw e; }));
  return cache.get(name);
}

const WEATHER = `{
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  diffuseColor.rgb *= .78 + .44*w1;
  diffuseColor.rgb *= .9 + .2*w2;
  diffuseColor.rgb *= 1. - uWet*.35;
}`;

const maps = async name => Promise.all([tex(`tex/${name}.webp`), tex(`tex/${name}_n.webp`, { srgb: false })]);
// A tinted finish. Its colour map is centred on 0.8, so the tint comes through unchanged on average.
async function finish(name, extra = {}, Kind = THREE.MeshStandardMaterial) {
  const [src, r, m, n] = FINISH[name], [map, normalMap] = await maps(src);
  const mat = new Kind({ vertexColors: true, map, normalMap, roughness: r, metalness: m, normalScale: new THREE.Vector2(n, n), ...extra });
  mat.color.setScalar(1.25);
  return mat;
}
const scatter = (name, through = 0) => (SCATTER[name] ? { scatter: true, uniforms: { uScatter: { value: new THREE.Vector4(...SCATTER[name], through) } } } : { uniforms: {} });
// A solid surface with relief, wear and weathering.
async function aged(mat, name, key, o = {}, tile = 3) {
  const depth = settings.relief && (settings.relief > 6 || RELIEF[name] >= 0.018) ? RELIEF[name] || 0 : 0, sc = scatter(name);
  const [wear, height] = await Promise.all([tex('tex/wear.webp', { srgb: false }), depth ? tex(`tex/${name}_h.webp`, { srgb: false }) : null]);
  const far = name === 'facade' || name === 'cliff' ? 6 : name === 'flesh' ? 3 : 1;
  return patch(mat, key, { ...o, age: true, relief: !!height, carve: settings.relief > 12 && (CARVED.has(name) || depth >= 0.02), scatter: sc.scatter, uniforms: { ...sc.uniforms, ...o.uniforms,
    tWear: { value: wear }, tHeight: { value: height }, uWear: { value: new THREE.Vector4(...(o.wear || ageOf(name))) }, uTile: { value: tile },
    uRelief: { value: new THREE.Vector4(depth, name === 'facade' ? 0.02 : 0.035, settings.relief, settings.reach * far) },
    uSeam: { value: SEAMS[name] ? SEAMS[name][2] : 0 } } });
}
const coat = (clearcoat, clearcoatRoughness) => (settings.detail ? [{ clearcoat, clearcoatRoughness }, THREE.MeshPhysicalMaterial] : [{}]);

async function make(name) {
  const base = { vertexColors: true };
  if (name === 'facade') {
    const [map, nmap] = await Promise.all([tex('tex/facade.webp'), tex('tex/facade_n.webp', { srgb: false })]);
    return aged(new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: 1, metalness: 0.3 }), name, 'facade', {
      out: 'outgoingLight += diffuseColor.rgb * smoothstep(.08, .3, diffuseColor.r + diffuseColor.g) * 2.2;' }, 24);
  }
  if (isTex(name)) {
    const [r, m, n] = SURF[name] || [1, 0, 1];
    const [map, nmap] = await maps(name);
    // tints are authored against a mid albedo, so lift very dark scans a little
    const a = ALBEDO[name], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1, k = name === 'onyx' ? 4 : Math.min(4, Math.max(0.8, (0.2 / l) ** 0.65));
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: r, metalness: m, normalScale: new THREE.Vector2(n, n) });
    mat.color.setScalar(k);
    if (name === 'velvet') return aged(mat, name, 'velvet', { color: WEATHER,
      // the soft sheen of piled cloth at grazing angles
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * reflectedLight.indirectDiffuse * 2. * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);' });
    if (name === 'onyx') return aged(mat, name, 'onyx', { color: 'diffuseColor.rgb = .018 + diffuseColor.rgb * .5 / (1. + diffuseColor.rgb * 5.);' });
    return name === 'marble' ? aged(mat, name, 'polished') : aged(mat, name, 'surf', { color: WEATHER });
  }
  switch (name) {
    case 'glow': {
      const mat = new THREE.MeshBasicMaterial({ ...base });
      mat.onBeforeCompile = sh => { sh.uniforms.uGlow = U.uGlow; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 4. * uGlow;'); };
      mat.customProgramCacheKey = () => 'glow';
      return mat;
    }
    case 'glass': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.6 }), 'glass');
    case 'gloss': return aged(await finish('gloss', ...coat(0.6, 0.12)), 'gloss', 'gloss', {}, 1.5);
    case 'steel': return aged(await finish('steel'), 'steel', 'steel', {
      // grime gathers where the finish is roughest and dulls the metal
      metal: 'metalnessFactor *= 1. - .5 * smoothstep(.45, .7, nT.b);' }, 1.5);
    case 'chrome': return aged(await finish('chrome', { envMapIntensity: 1.5 }), 'chrome', 'chrome', {}, 1.5);
    case 'crystal': return patch(await finish('crystal'), 'crystal', { ...scatter('crystal', 0.5),
      out: `{ float fr = pow(1.-saturate(dot(normal, normalize(vViewPosition))), 2.);
        float veins = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.3)*.02 + vec2(0., uTime*.01)).r;
        outgoingLight = outgoingLight*.6 + diffuseColor.rgb * (.08 + .9*fr + veins*veins*.9); }` });
    case 'fluid': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.2 }), 'fluid', {
      out: `{ float nv = saturate(dot(normal, normalize(vViewPosition)));
        vec2 q = vec2(vW.x + vW.z, vW.y);
        float sw = texture2D(uNoise, q * vec2(.5, .3) + vec2(0., -uTime * .03)).r;
        float sh = smoothstep(.42, .62, texture2D(uNoise, vec2(nv * 1.3 + floor(vW.x * .2), vW.y * .22 + sin(uTime * .5) * .02)).g) * smoothstep(.2, .8, nv);
        vec2 bq = vec2(q.x * 9., q.y * 5. - uTime * 1.2); vec2 bc = floor(bq);
        float bub = step(.93, fract(sin(dot(bc, vec2(12.9, 78.2))) * 437.5)) * smoothstep(.3, .1, length(fract(bq) - .5));
        vec3 c = diffuseColor.rgb;
        outgoingLight = outgoingLight * .5 + c * (.12 + .75 * nv * nv) * (.6 + .8 * sw) * (1. - sh * .85) + c * pow(1. - nv, 3.) * .8 + c * bub * 1.5; }` });
    case 'flesh': return aged(await finish('flesh', ...coat(0.5, 0.2)), 'flesh', 'flesh', {
      wear: [0, 0, 0.6, 3],
      vbegin: 'transformed += normal * sin(uTime*1.4 + position.x*1.3 + position.y*.9 + position.z) * .04;',
      color: `{ float vn = texture2D(uNoise, vec2(vW.x+vW.z, vW.y)*.35).r; float vn2 = abs(texture2D(uNoise, vec2(vW.x-vW.z, vW.y)*.8).g-.5);
        diffuseColor.rgb *= mix(vec3(.55,.4,.5), vec3(1.), smoothstep(.3,.7,vn)) * mix(.6, 1., smoothstep(0.,.05,vn2)); }`,
      // light bleeding through thin flesh
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.5, .22, .2) * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * .5;',
      out: 'outgoingLight += diffuseColor.rgb * vec3(.10,.12,.16) * (.4 + pow(1.-saturate(dot(normal, normalize(vViewPosition))), 2.));' });
    case 'leaf': {
      const map = await tex('tex/foliage.webp', { repeat: false });
      const mat = new THREE.MeshStandardMaterial({ ...base, map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 });
      mat.shadowSide = THREE.DoubleSide;
      return patch(mat, 'leaf', {
        uniforms: { uLeafTint: U.uLeafTint },
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + position.x*.7;
          float k = uWind * clamp(position.y*.08, 0., 1.2);
          transformed.x += sin(uTime*1.3+ph)*.12*k + sin(uTime*4.1+ph*3.+position.z)*.025*k;
          transformed.z += cos(uTime*1.1+ph)*.08*k; }`,
        fhead: 'uniform vec3 uLeafTint;',
        color: 'diffuseColor.rgb *= uLeafTint;',
        normal: 'normal = normalize(vNormal);',
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * (back*.18 + .02); }`,
      });
    }
    case 'cloth2': case 'sail': {
      const [map, normalMap] = await maps('cloth');
      return patch(new THREE.MeshStandardMaterial({ ...base, map, normalMap, side: THREE.DoubleSide, roughness: 1 }), 'sail', { ...scatter('sail', 0.8),
        vbegin: 'transformed += normal * sin(uTime*2.3 + position.x*.8 + position.y*.6 + position.z*.5) * .04 * uWind;' });
    }
    default: return aged(await finish('plain'), 'plain', 'plain', {
      color: 'diffuseColor.rgb *= .92 + .16*texture2D(uNoise, vW.xz*.7+vW.y*.6).r;' }, 1.5);
  }
}
