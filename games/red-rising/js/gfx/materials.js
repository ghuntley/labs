// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { tex, touch } from './assets.js';
import { ALBEDO } from './baked.js';
import { DEPTH } from './relief.js';
import * as SF from './surface.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uSnow: { value: 0 }, uBake: { value: 1 }, uLoose: { value: new THREE.Color(0, 0, 0) }, uFloor: { value: 0 }, uBounce: { value: new THREE.Color(0, 0, 0) }, uRimW: { value: new THREE.Color(0, 0, 0) }, uSee: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlick: { value: 1 }, uAmb: { value: new THREE.Color(0.3, 0.3, 0.35) },
};
// pom: ray-march steps for relief (0 off). clip: cut relief out of silhouettes.
export const settings = { detail: true, pom: 16, clip: true };

// roughness scale, metalness, normal strength
const SURF = {
  ice: [0.6, 0, 0.8], wood: [0.7, 0, 0.8], panel: [0.7, 0, 1], boards: [0.8, 0, 1], metal: [0.8, 0.7, 1], iron: [0.8, 0.6, 1],
  floor: [0.9, 0, 1], cobble: [0.9, 0, 1.2], flag: [0.8, 0, 1], paving: [0.7, 0, 1], snow: [0.9, 0, 0.8], drift: [0.9, 0, 1], mud: [0.7, 0, 1],
  leather: [0.8, 0, 1], brocade: [0.8, 0, 1], marble: [0.5, 0, 0.6], rust: [0.9, 0.4, 1],
};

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

const VHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; varying vec3 vWN; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; varying vec3 vWN; uniform float uSnow; uniform float uBake; uniform vec3 uLoose; uniform float uFlick; uniform vec3 uAmb; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC; uniform vec3 uBounce; uniform vec3 uRimW;';

// Rocks and foliage between the lens and the player dissolve away.
const SEE = `if (uSee.w > 0.) {
  vec3 ax = uSee.xyz - cameraPosition; float al = length(ax); ax /= al;
  vec3 rel = vW - cameraPosition; float along = dot(rel, ax);
  if (along < al - .7) {
    float rad = length(rel - ax * along) / max(along, .4) * al;
    float k = max((1. - smoothstep(.7, 1.5, rad)) * (1. - smoothstep(al - 1.6, al - .7, along)), 1. - smoothstep(.5, 1.1, along)) * uSee.w;
    if (k > fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))))) discard;
  }
}
`;

// Light thrown back up from the ground, and a soft rim from the sky behind.
const BOUNCE = `{ vec3 bw = inverseTransformDirection(normal, viewMatrix);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * saturate(.6 - bw.y * .6) * vAO;
  float rimF = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.);
  reflectedLight.indirectDiffuse += uRimW * rimF * saturate(bw.y * .5 + .6) * vAO * (.3 + diffuseColor.rgb); }`;

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
export function patch(mat, key, o = {}) {
  noiseTexture();
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.baked ? 'attribute vec3 bake; varying vec3 vBake;' : '') + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;' + (o.baked ? 'vBake = bake;' : '') + (o.alpha ? '' : '\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif'))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
        #endif
        vW = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn);`);
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (o.baked ? 'varying vec3 vBake;' : '') + (o.see ? 'uniform vec4 uSee;' : '') + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.see ? SEE : '') + (o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        nT = texture2D(normalMap, vNormalMapUv).xyz;
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <normal_fragment_maps>', o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <aomap_fragment>', (o.baked ? `reflectedLight.indirectDiffuse = diffuseColor.rgb * vBake * uBake * mix(1., uFlick, smoothstep(.0, .5, vBake.r - vBake.b));
        reflectedLight.indirectSpecular *= clamp(dot(vBake, vec3(.33)) * 1.5, 0., 1.5);` : `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);`) + `
        ${o.light || ''}
        ${o.baked || o.flat ? '' : BOUNCE}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  mat.userData.maps = [mat.map, mat.normalMap, ...Object.values(o.uniforms || {}).map(u => u.value)].filter(t => t?.isTexture);
  return mat;
}

const cache = new Map();
export const isTex = n => n in ALBEDO;
export const hasEdges = n => !/^(glow|leaf|glass|pane|holo|vista|grid|lava|facade|banner|tent|fur|thrust|peak|ice|pool|skin|scan.*)$/.test(n);
export const useMaterial = m => { for (const t of m.userData.maps || []) touch(t); return m; };

// A backend chosen through seam.js may supply its own surfaces; returning nothing keeps these.
let provider = null;
export const provideMaterials = f => { provider = f; };
export function material(name, baked = false) {
  return provider?.(name, baked) || legacyMaterial(name, baked);
}
export function legacyMaterial(name, baked = false) {
  const k = name + (baked ? '*' : '') + settings.pom + settings.clip + settings.detail;
  if (!cache.has(k)) cache.set(k, make(name, baked).catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}

// Snow settles on anything that faces the sky.
const SNOW = `float snowK = 0.;
if (uSnow > 0.) {
  float sn = texture2D(uNoise, vW.xz*.35 + vW.y*.2).r*.6 + texture2D(uNoise, vW.xz*1.7+vW.y).b*.4;
  snowK = smoothstep(.0, .25, normalize(vWN).y - (1.05 - uSnow*.75) + (sn-.5)*.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82,.86,.92)*(.92+.12*sn), snowK);
}`;
const SNOWR = 'roughnessFactor = mix(roughnessFactor, .75, snowK);';
const NOSNOW = 'float snowK = 0.;';
const SNOWLITE = 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.1,.16,.25);';

async function make(name, baked) {
  const base = { vertexColors: true }, K = baked ? 'B' : '', snow = baked ? NOSNOW : SNOW;
  const P = (m, key, o = {}) => patch(m, key + K, { ...o, baked });
  if (name === 'ice') {
    const [map, nmap, crag] = await Promise.all([tex('tex/ice.webp'), settings.detail ? tex('tex/ice_n.webp', { srgb: false }) : null, tex('tex/cragface_n.webp', { srgb: false })]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: 0.35, metalness: 0 });
    return P(mat, 'ice', {
      uniforms: { tCrag: { value: crag } }, fhead: 'uniform sampler2D tCrag;',
      color: `vec3 vd = normalize(cameraPosition - vW); vec3 iw = normalize(vWN);
        vec3 tw = pow(abs(iw), vec3(4.)); tw /= tw.x + tw.y + tw.z;
        // triplanar so tall faces never smear
        float sc = .05;
        vec3 cx_ = texture2D(tCrag, vW.zy * sc).xyz, cy_ = texture2D(tCrag, vW.xz * sc).xyz, cz_ = texture2D(tCrag, vW.xy * sc).xyz;
        vec3 cragT = cx_ * tw.x + cy_ * tw.y + cz_ * tw.z;
        vec2 su = abs(iw.y) > .7 ? vW.xz : vec2(vW.x * tw.z + vW.z * tw.x + vW.x * .3, vW.y);
        float deep = texture2D(uNoise, (su - vd.xz * .6) * .07).g;
        float deep2 = texture2D(uNoise, (su - vd.xz * 1.6) * .023).r;
        float streak = texture2D(uNoise, vec2(su.x * .12, su.y * .03)).b;
        float band = sin(vW.y * 2.3 + deep2 * 9. + deep * 3.) * .5 + .5;
        vec3 iceC = mix(vec3(.1, .24, .36), vec3(.42, .6, .7), smoothstep(.2, .85, deep * .5 + deep2 * .5 + streak * .15));
        iceC *= .92 + .12 * smoothstep(.3, .9, band);
        float cr = smoothstep(.3, .65, dot(texture2D(map, su * .3).rgb, vec3(.33)));
        float rime = smoothstep(.45, .8, streak * .4 + deep * .5 + cragT.b * .3);
        diffuseColor.rgb = mix(mix(iceC, vec3(.7, .8, .88), cr * .35), vec3(.78, .84, .9), rime * .45) * vColor.rgb;
        ${snow}`,
      rough: 'roughnessFactor = mix(.1 + deep * .25 + rime * .4, .8, snowK);',
      normal: `{ vec2 bx = (cx_.xy * 2. - 1.) * tw.x, by = (cy_.xy * 2. - 1.) * tw.y, bz = (cz_.xy * 2. - 1.) * tw.z;
        vec3 pw = vec3(0., bx.y, bx.x) + vec3(by.x, 0., by.y) + vec3(bz.x, bz.y, 0.);
        normal = normalize((viewMatrix * vec4(normalize(iw + pw * (.4 - snowK * .25)), 0.)).xyz); }`,
      light: `{ float fr = pow(1.-saturate(dot(normal, normalize(vViewPosition))), 3.);
        float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 2.);
        reflectedLight.indirectDiffuse += iceC * vec3(.7, 1., 1.25) * (uAmb * .4 + uSunC * (.05 + .14 * back)) * (1.-snowK) * vColor.rgb * vAO;
        reflectedLight.indirectSpecular += uAmb * fr * .5 * (1.-snowK); }`,
    });
  }
  if (name === 'peak') {
    // Far summits: dark rock with snow lying in the couloirs and on the gentler faces.
    const [map, nmap] = await Promise.all([tex('tex/cragface.webp'), tex('tex/cragface_n.webp', { srgb: false })]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, roughness: 0.9 });
    return P(mat, 'peak', {
      uniforms: { tCrag: { value: nmap } }, fhead: 'uniform sampler2D tCrag;',
      map: `vec3 iw = normalize(vWN); vec3 tw = pow(abs(iw), vec3(3.)); tw /= tw.x + tw.y + tw.z; float sc = .012;
        vec3 rc = texture2D(map, vW.zy * sc).rgb * tw.x + texture2D(map, vW.xz * sc).rgb * tw.y + texture2D(map, vW.xy * sc).rgb * tw.z;
        vec3 rx_ = texture2D(tCrag, vW.zy * sc).xyz, rz_ = texture2D(tCrag, vW.xy * sc).xyz;
        float rl = dot(rc, vec3(.33));
        float g = texture2D(uNoise, vW.xz * .004 + vW.y * .002).r;
        float sn = smoothstep(.62, .74, uSnow * .3 - .3 + iw.y + (rl - .07) * 3. + (g - .5) * .35 + (1. - smoothstep(0., 60., vW.y)) * .1);
        diffuseColor.rgb = mix(rc * 1.6 * vColor.rgb, vec3(.8, .84, .9), sn);`,
      color: '',
      normal: `{ vec2 bx = (rx_.xy * 2. - 1.) * tw.x, bz = (rz_.xy * 2. - 1.) * tw.z;
        normal = normalize((viewMatrix * vec4(normalize(iw + (vec3(0., bx.y, bx.x) + vec3(bz.x, bz.y, 0.)) * 1.2), 0.)).xyz); }`,
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.1, .16, .25) * sn;',
    });
  }
  if (isTex(name)) {
    const [r, m, n] = SURF[name] || [1, 0, 1];
    const depth = DEPTH[name] || 0, pom = settings.pom > 0 && depth >= 0.006;
    const [map, nmap, hmap] = await Promise.all([tex(`tex/${name}.webp`), settings.detail ? tex(`tex/${name}_n.webp`, { srgb: false }) : null, pom ? tex(`tex/${name}_h.webp`, { srgb: false }) : null]);
    // tints are authored against a mid albedo, so lift very dark scans a little
    const a = ALBEDO[name], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1;
    const white = name === 'snow' || name === 'drift';
    const k = white ? 0.8 / l : name === 'basalt' ? 5 : name === 'scanA' ? 4.5 : name === 'carpet' ? 7 : name === 'brocade' ? 3.6 : name.startsWith('scan') ? 1.5 : Math.min(2.4, Math.max(0.8, Math.sqrt(0.22 / l)));
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: r * (nmap ? 1 : 0.8), metalness: m, normalScale: new THREE.Vector2(n, n) });
    mat.color.setScalar(k);
    const see = !baked && /^(scan|bark|basalt)/.test(name);
    const kind = /metal|iron|rust/.test(name) ? 'metal' : /concrete|marble|floor|plaster/.test(name) ? 'slab' : /wood|panel|planks|timber|boards|raw/.test(name) ? 'wood' : /wool|fleece|leather|brocade|carpet/.test(name) ? 'soft' : /rock|cliff|cave|basalt|bark|scan|snow|drift|mud|mars|dirt|scree/.test(name) ? 'wild' : 'stone';
    const W = { metal: [1, 1, 0.8, 1], slab: [name === 'plaster' ? 0 : name === 'marble' ? 1 : 0.75, 0.6, name === 'marble' ? 0.25 : 0.7, 0], wood: [0, 0.8, 0.6, 0], soft: [0, 0, 0.2, 0], wild: [0, 0, 0.5, 0], stone: [0, 0.7, 0.9, 0] }[kind];
    const clip = pom && settings.clip && !baked && !see && !white && depth >= 0.012;
    const defs = pom ? `#define POM\n${settings.clip && !baked ? '#define POMSHADOW\n' : ''}${clip ? '#define POMCLIP\n' : ''}` : '';
    const soak = { marble: 1, pale: 0.35, wool: 0.5, fleece: 0.5, leather: 0.25, brocade: 0.3 }[name] || 0;
    const uni = { uSurf: { value: new THREE.Vector4(depth * 1.3, settings.pom, clip ? 1 : 0, baked ? 0 : soak) }, uWear: { value: new THREE.Vector4(W[0], W[1], W[2] * (baked ? 0.5 : 1), W[3]) }, tH: { value: hmap } };
    const loose = baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;';
    if (!settings.detail) return P(mat, white ? 'snowlite' : see ? 'wildlite' : 'lite', white
      ? { light: SNOWLITE }
      : { see, uniforms: uni, vhead: SF.EDGE_V.vhead, vbegin: SF.EDGE_V.vbegin, fhead: SF.SURF_HEAD, color: SF.SURF_LITE + snow, rough: SNOWR, light: loose });
    const common = { uniforms: uni, vhead: SF.EDGE_V.vhead, vbegin: SF.EDGE_V.vbegin, fhead: '\n' + defs + SF.SURF_HEAD, map: SF.SURF_MAP + SF.SURF_VARS, normal: SF.SURF_NORMAL };
    if (white) return P(mat, 'snowsurf' + defs, { ...common, color: NOSNOW, rough: SF.SURF_ROUGH, light: SF.SURF_LIGHT + SNOWLITE });
    return P(mat, (see ? 'wild' : 'surf') + defs, { ...common, see, color: SF.SURF_COLOR + snow, rough: SF.SURF_ROUGH + SNOWR, light: SF.SURF_LIGHT + loose });
  }
  // untextured paint and bare metal share the wear and imperfections of scanned surfaces
  const bare = (mat, key, wear, rough = '') => {
    const uniforms = { uSurf: { value: new THREE.Vector4() }, uWear: { value: new THREE.Vector4(...wear) } };
    const head = { uniforms, vhead: SF.EDGE_V.vhead, vbegin: SF.EDGE_V.vbegin, fhead: SF.SURF_HEAD };
    if (!settings.detail) return P(mat, key + 'lite', { ...head, color: SF.SURF_LITE + snow, rough: rough + SNOWR });
    return P(mat, key, { ...head, map: SF.SURF_MAP + SF.SURF_VARS, normal: SF.SURF_NORMAL, color: SF.SURF_COLOR + snow, rough: SF.SURF_ROUGH + rough + SNOWR });
  };
  switch (name) {
    case 'thrust': case 'glow': {
      const mat = new THREE.MeshBasicMaterial({ ...base, name });
      mat.onBeforeCompile = sh => { sh.uniforms.uGlow = U.uGlow; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 4. * uGlow;'); };
      mat.customProgramCacheKey = () => 'glow';
      return mat;
    }
    case 'pane': {
      // A window seen from inside: sky and far roofs beyond leaded, frosted glass. uv runs 0..1 across the opening.
      noiseTexture();
      const mat = new THREE.MeshBasicMaterial({ ...base, side: THREE.DoubleSide });
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vU; varying vec3 vN;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz; vU = uv; vN = normalize(mat3(modelMatrix)*normal);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vU; varying vec3 vN; uniform sampler2D uNoise; uniform float uTime; uniform float uGlow;')
          .replace('#include <color_fragment>', `
            vec3 vd = normalize(vW - cameraPosition); vec3 tg = normalize(vec3(-vN.z, 0., vN.x) + 1e-4);
            float h = dot(vd, tg) / max(abs(dot(vd, vN)), .25) + dot(vW, tg) * .05, el = vd.y;
            float lum = dot(vColor.rgb, vec3(.33));
            vec3 sky = vColor.rgb * mix(1.5, .75, smoothstep(-.1, .6, el));
            sky *= .8 + .4 * texture2D(uNoise, vec2(h * .3 + uTime * .004, el * .8)).r;
            float ridge = .02 + (texture2D(uNoise, vec2(h * .25, .3)).g - .5) * .5;
            float cell = floor(h * 9.); float roof = -.06 + fract(sin(cell * 91.7) * 437.5) * .12 + (.5 - abs(fract(h * 9.) - .5)) * .08;
            vec3 c = mix(sky, sky * vec3(.5, .55, .65), smoothstep(.01, -.01, el - ridge) * .7);
            vec3 town = sky * vec3(.22, .22, .26);
            vec2 lit = vec2(h * 60., el * 60.); float win = step(.82, fract(sin(dot(floor(lit), vec2(12.9, 78.2))) * 437.5)) * step(.3, fract(lit.x)) * step(.3, fract(lit.y));
            town += vec3(1., .55, .2) * win * (1. - smoothstep(.25, .5, lum)) * 1.5;
            c = mix(c, town, smoothstep(.005, -.005, el - roof));
            c = mix(c, sky * .8, smoothstep(-.25, -.6, el));
            // frost creeping in from the frame
            vec2 e2 = min(vU, 1. - vU); float edge = min(e2.x, e2.y * 1.4);
            float fz = texture2D(uNoise, vW.xy * 1.3 + vW.z).b * .6 + texture2D(uNoise, vW.zy * 3.1 + vW.x).g * .4;
            float frost = smoothstep(.28, .0, edge + (fz - .5) * .35) ;
            c = mix(c, sky * (.7 + .5 * fz), frost * .75);
            // leaded diamonds
            vec2 g = vec2(dot(vW, tg), vW.y) * vec2(5., 3.4); g = vec2(g.x + g.y, g.x - g.y);
            vec2 gf = abs(fract(g) - .5); float lead = smoothstep(.455, .49, max(gf.x, gf.y));
            c *= .88 + .24 * fract(sin(dot(floor(g), vec2(7.1, 157.3))) * 91.3);
            c = mix(c, c * .08, lead * .85);
            diffuseColor.rgb = c * 2.1 * uGlow;`);
      };
      mat.customProgramCacheKey = () => 'pane';
      return mat;
    }
    case 'holo': case 'vista': {
      // Light seen through a surface. holo: a projected display. vista: open country and far towers beyond clear glass.
      noiseTexture();
      const mat = new THREE.MeshBasicMaterial({ ...base, side: THREE.DoubleSide });
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vU; varying vec3 vN;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz; vU = uv; vN = normalize(mat3(modelMatrix)*normal);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vU; varying vec3 vN; uniform sampler2D uNoise; uniform float uTime; uniform float uGlow;\nfloat hs(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }')
          .replace('#include <color_fragment>', name === 'holo' ? `
            vec2 p = vU; float sd = floor(vW.x * .37 + vW.z * .21);
            vec3 c = vColor.rgb * .12;
            // the pyramid of the Society over rows of figures
            vec2 q = (p - vec2(.5, .55)) * vec2(1., 1.1);
            float tri = max(abs(q.x) * .87 + q.y * .5, -q.y) - .16;
            c += vColor.rgb * (smoothstep(.015, .0, abs(tri)) * 1.6 + smoothstep(.0, -.02, tri) * .25 + smoothstep(.008, .0, abs(fract(q.y * 9.) - .5) * .1) * step(tri, 0.) * .8);
            vec2 g = vec2(p.x * 24., p.y * 30. + floor(uTime * 2.)); float row = step(.45, hs(floor(g) + sd)) * step(.3, fract(g.y));
            c += vColor.rgb * row * .5 * (step(p.x, .22) + step(.78, p.x)) * step(.1, p.y) * step(p.y, .9);
            c += vColor.rgb * .5 * step(p.y, .06 + .1 * hs(vec2(floor(p.x * 30.), floor(uTime * 3.)))) * step(.3, p.x) * step(p.x, .7) * step(.3, fract(p.x * 30.));
            vec2 e = min(p, 1. - p); c += vColor.rgb * smoothstep(.02, .01, min(e.x, e.y));
            c *= .8 + .2 * sin(p.y * 300.) ; c += vColor.rgb * .15 * smoothstep(.1, 0., abs(fract(p.y - uTime * .2) - .5));
            diffuseColor.rgb = c * 1.6 * uGlow;` : `
            vec3 vd = normalize(vW - cameraPosition); vec3 tg = normalize(vec3(-vN.z, 0., vN.x) + 1e-4);
            float h = dot(vd, tg) / max(abs(dot(vd, vN)), .25) + dot(vW, tg) * .03, el = vd.y;
            vec3 sky = vColor.rgb * mix(vec3(1.5, 1.45, 1.4), vec3(.45, .65, 1.1), smoothstep(-.05, .6, el));
            float cl = smoothstep(.5, .8, texture2D(uNoise, vec2(h * .25 + uTime * .003, el * 1.2)).r) * smoothstep(0., .2, el);
            vec3 c = mix(sky, vColor.rgb * 1.6, cl * .6);
            float ridge = .05 + (texture2D(uNoise, vec2(h * .2, .3)).g - .5) * .5;
            c = mix(c, mix(sky, vec3(.35, .3, .32) * vColor.rgb, .55), smoothstep(.005, -.005, el - ridge));
            float cell = floor(h * 14.); float tw = hs(vec2(cell, 3.)); float top = tw > .6 ? (tw - .6) * .7 : -1.;
            float inT = step(el, top) * step(.25, fract(h * 14.)) * step(fract(h * 14.), .75);
            c = mix(c, mix(sky, vec3(.6, .58, .55) * vColor.rgb, .6), inT);
            float land = -.03 + (texture2D(uNoise, vec2(h * .5, .7)).b - .5) * .12;
            vec3 gr = mix(vec3(.12, .2, .06), vec3(.25, .3, .1), texture2D(uNoise, vec2(h, el * 4.) * 1.5).g) * vColor.rgb * 1.4;
            c = mix(c, mix(sky * .8, gr, smoothstep(0., .25, land - el)), smoothstep(.004, -.004, el - land));
            diffuseColor.rgb = c * 1.5 * uGlow;`);
      };
      mat.customProgramCacheKey = () => name;
      return mat;
    }
    case 'facade': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.25, metalness: 0.6 }), 'facade', {
      // Curtain wall of a tower: one uv unit is 24 m, six floors of eight bays.
      vhead: 'varying vec2 vFU;', vbegin: 'vFU = uv;', fhead: 'varying vec2 vFU; float fh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
      color: `vec2 fg = vFU * vec2(8., 6.) + floor(vW.xz / 90.) * 0.; vec2 fc = fract(fg), fi = floor(fg) + floor(vW.x / 60.) * 7. + floor(vW.z / 60.) * 13.;
        float fwin = step(.12, fc.x) * step(.25, fc.y) * step(abs(vWN.y), .7);
        float flit = step(.62, fh(fi)) * (.4 + .6 * fh(fi + 3.1)) + step(.93, fh(vec2(fi.y, 1.))) * .5;
        diffuseColor.rgb = mix(vColor.rgb * .55, vColor.rgb * vec3(.08, .11, .15), fwin);`,
      rough: 'roughnessFactor = mix(.6, .12, fwin);',
      out: 'outgoingLight += mix(vec3(1., .7, .4), vec3(.6, .8, 1.), step(.8, fh(fi + 9.))) * fwin * flit * 1.3 * smoothstep(.6, .1, dot(uAmb, vec3(.33)));' });
    case 'grid': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.4 }), 'grid', {
      vhead: 'varying vec2 vGU;', vbegin: 'vGU = uv;', fhead: 'varying vec2 vGU;',
      color: 'vec2 gg = abs(fract(vGU * 4.) - .5); float gline = smoothstep(.46, .49, max(gg.x, gg.y)); vec3 gc = vColor.rgb; diffuseColor.rgb = gc * .06;',
      out: 'outgoingLight += gc * (gline * 2. + .08 + .1 * sin(vW.y * 4. - uTime * 3.));' });
    case 'lava': {
      noiseTexture();
      const mat = new THREE.MeshBasicMaterial({ ...base });
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uNoise; uniform float uTime; uniform float uGlow;')
          .replace('#include <color_fragment>', `vec2 q = vW.xz*.06 + vW.y*.05;
            vec2 wq = q + (texture2D(uNoise, q*.7 + uTime*.01).rg - .5) * .6;
            float n = texture2D(uNoise, wq + uTime*.008).r*.6 + texture2D(uNoise, wq*3.1 - uTime*.012).g*.4;
            float crack = smoothstep(.08, .0, abs(texture2D(uNoise, wq*1.7).b - .5));
            float hot = clamp(smoothstep(.55,.8,n) + crack*.7, 0., 1.);
            diffuseColor.rgb = mix(vec3(.05,.01,.004), mix(vec3(.6,.07,.005), vec3(1.4,.32,.03), hot*hot), hot) * vColor.rgb * uGlow;`);
      };
      mat.customProgramCacheKey = () => 'lava';
      return mat;
    }
    case 'glass': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.8, envMapIntensity: 1.4 });
    case 'gloss': return bare(new THREE.MeshStandardMaterial({ ...base, roughness: 0.3, metalness: 0.1 }), 'gloss', [0, 0.5, 0.25, 0]);
    case 'steel': return bare(new THREE.MeshStandardMaterial({ ...base, roughness: 0.36, metalness: 1 }), 'steel', [0, 0.8, 0.4, 1], 'roughnessFactor += (texture2D(uNoise, vW.xy*1.7+vW.z).r-.5)*.3;');
    case 'leaf': {
      const map = await tex('tex/foliage.webp', { repeat: false });
      const mat = new THREE.MeshStandardMaterial({ ...base, map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
      mat.shadowSide = THREE.DoubleSide;
      return P(mat, 'leaf', {
        see: !baked, vhead: '', fhead: 'uniform vec3 uLeafTint;',
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + position.x*.7;
          float k = uWind * clamp(position.y*.08, 0., 1.2);
          transformed.x += sin(uTime*1.3+ph)*.1*k + sin(uTime*4.1+ph*3.+position.z)*.02*k;
          transformed.z += cos(uTime*1.1+ph)*.07*k; }`,
        color: `float lf = dot(diffuseColor.rgb, vec3(.33)); diffuseColor.rgb *= uLeafTint;
          if (uSnow > 0.) { float sn = texture2D(uNoise, vW.xz*.9+vW.y*.7).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85,.88,.94)*(.7+lf), smoothstep(.68,.85, sn*.6 + vWN.y*.3 + uSnow*.35)); }`,
        normal: 'normal = normalize(vNormal);',
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.1, 1.2, .7) * uSunC * (back*.3 + .04); }`,
      });
    }
    case 'banner': case 'tent': {
      const map = await tex('tex/wool.webp');
      const mat = new THREE.MeshStandardMaterial({ ...base, map, side: THREE.DoubleSide, roughness: 0.9 });
      mat.color.setScalar(2.2);
      return P(mat, name, name === 'banner' ? {
        vbegin: 'transformed += normal * (sin(uTime*3.1 + position.x*1.3 + position.y*1.1 + position.z*.9) * .07 + sin(uTime*5.3+position.y*3.)*.02) * uWind;',
        light: 'reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * .12 * saturate(dot(-normal, uSunV));',
      } : { light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * .4;' });
    }
    case 'fur': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 1 }), 'fur', {
      fhead: `float pelt(vec2 p){ vec2 w = texture2D(uNoise, p*.9).rg - .5; vec2 q = mat2(.8,.6,-.6,.8)*p + w*.25;
        return texture2D(uNoise, q*vec2(7.,4.)).b*.45 + texture2D(uNoise, (p+w*.1)*vec2(14.,9.)).g*.35 + texture2D(uNoise, q*2.5).r*.2; }`,
      color: `vec3 fw = abs(normalize(vWN)); vec2 fp = fw.y > .6 ? vW.xz : fw.x > fw.z ? vW.zy : vW.xy;
        float fz = pelt(fp), mot = texture2D(uNoise, fp*1.3).g;
        diffuseColor.rgb *= (.55 + .9*fz) * (.7 + .6*mot);`,
      normal: `{ float e = .012; vec2 d = vec2(pelt(fp+vec2(e,0.))-fz, pelt(fp+vec2(0.,e))-fz); normal = normalize(normal + vec3(d*1.6, 0.)); }`,
      light: (baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;') + 'reflectedLight.indirectDiffuse += (reflectedLight.directDiffuse+reflectedLight.indirectDiffuse) * pow(1.-saturate(dot(normal, normalize(vViewPosition))),2.) * (.5 + fz);' });
    case 'pool': return P(new THREE.MeshStandardMaterial({ ...base, color: 0x020508, roughness: 0.12 }), 'pool', {
      normal: '{ vec2 w = texture2D(uNoise, vW.xz*.8+uTime*.05).rg-.5; normal = normalize(normal+vec3(w*.25,0.)); }',
      light: 'reflectedLight.indirectSpecular *= .25; reflectedLight.directSpecular *= .5;' });
    case 'skin': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.55 }), 'hide', { light: 'reflectedLight.indirectDiffuse += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * vec3(.25, .08, .04);' });
    default: return bare(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'plain', [0, 0.4, 0.4, 0]);
  }
}
