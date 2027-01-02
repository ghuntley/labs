// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { tex, touch } from './assets.js';
import { ALBEDO } from './baked.js';
import { DEPTH } from './relief.js';
import { SURF_VHEAD, SURF_VBEGIN, SCATTER, surfaceUniforms, surfHead, surfMap, surfColor, surfNormal, surfLight, SURF_ROUGH, SURF_METAL } from './surface.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uSnow: { value: 0 }, uBake: { value: 1 }, uLoose: { value: new THREE.Color(0, 0, 0) }, uPit: { value: new THREE.Vector4(0, 0, 0, 0) }, uSee: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlick: { value: 1 }, uAmb: { value: new THREE.Color(0.3, 0.3, 0.35) },
  // relief steps, reach in metres, self-shadow steps, silhouette cutting
  uPom: { value: new THREE.Vector4(0, 0, 0, 0) }, uLamp: { value: new THREE.Vector4() }, tWear: { value: null },
  uBounce: { value: new THREE.Color(0, 0, 0) }, uRimC: { value: new THREE.Color(0, 0, 0) }, uGreen: { value: new THREE.Vector3() },
};
// tier: 0 bare, 1 phones, 2 tablets and laptops, 3 and 4 desktops
export const settings = { detail: true, tier: 2 };
const POM = [[0, 0, 0, 0], [6, 8, 0, 0], [10, 16, 3, 1], [20, 28, 6, 1], [32, 44, 10, 1]];
export function setTier(t, detail) { settings.tier = t; settings.detail = detail; easeRelief(1); }
// When frames run long the relief is marched more coarsely and less far.
export function easeRelief(k) { const [n, r, s, c] = POM[settings.tier]; U.uPom.value.set(n && Math.max(4, Math.round(n * k)), r * k, k < 0.8 ? 0 : s, c); }
const DIRECT = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
// Adds light scattered beneath the surface to every direct light.
export function scatter(src, tint, k) {
  return src.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(DIRECT, DIRECT + SCATTER(tint, k)));
}

// roughness scale, metalness, normal strength
const SURF = {
  ice: [0.6, 0, 0.8], wood: [0.7, 0, 0.8], panel: [0.7, 0, 1], boards: [0.8, 0, 1], metal: [0.8, 0.7, 1], iron: [0.8, 0.6, 1],
  floor: [0.9, 0, 1], cobble: [0.9, 0, 1.2], flag: [0.8, 0, 1], paving: [0.7, 0, 1], snow: [0.9, 0, 0.8], drift: [0.9, 0, 1], mud: [0.7, 0, 1],
  leather: [0.8, 0, 1], brocade: [0.8, 0, 1],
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
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; varying vec3 vWN; uniform float uSnow; uniform float uBake; uniform vec3 uLoose; uniform float uFlick; uniform vec3 uAmb; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC;';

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

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
export function patch(mat, key, o = {}) {
  noiseTexture();
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.baked ? 'attribute vec3 bake; varying vec3 vBake;' : '') + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;' + (o.baked ? 'vBake = bake;' : '') + '\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
        #endif
        vW = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn);`);
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (o.baked ? 'varying vec3 vBake;' : '') + (o.see ? 'uniform vec4 uSee;' : '') + (o.fhead || ''))
      .replace('#include <map_fragment>', o.seeLate ? (o.map || '') + SEE : (o.see ? SEE : '') + (o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        nT = ${o.nTap || 'texture2D(normalMap, vNormalMapUv).xyz'};
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (o.metal || ''))
      .replace('#include <normal_fragment_maps>', o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <aomap_fragment>', (o.baked ? `reflectedLight.indirectDiffuse = diffuseColor.rgb * vBake * uBake * mix(1., uFlick, smoothstep(.0, .5, vBake.r - vBake.b));
        reflectedLight.indirectSpecular *= clamp(dot(vBake, vec3(.33)) * 1.5, 0., 1.5);` : `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);`) + `
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    if (o.sss) f = scatter(f, o.sss[0], o.sss[1]);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  mat.userData.maps = [mat.map, mat.normalMap, ...Object.values(o.uniforms || {}).map(u => u.value)].filter(t => t?.isTexture);
  return mat;
}

const cache = new Map();
export const isTex = n => n in ALBEDO;
export const useMaterial = m => { for (const t of m.userData.maps || []) touch(t); return m; };

// Surfaces that read the shape of the model they cover.
const BARE = /^(ice|peak|thrust|glow|pane|cinder|lava|glass|hull|leaf|banner|tent|fur|polyskin|canvas|pool|skin)$/;
export const shaped = name => settings.tier > 0 && !BARE.test(name);
export const reliefOf = name => DEPTH[name] || 0;
const wearMap = async () => (U.tWear.value = await tex('tex/wear.webp', { srgb: false }));
const TINT = { snow: 'vec3(.5,.75,1.)', drift: 'vec3(.5,.75,1.)' };

// The full surface: relief, wear, weathering and scattered light around a base material.
async function rich(mat, name, baked, { see = false, snow = '', color = '', light = '' } = {}) {
  const tier = settings.tier, textured = !!mat.map, pom = !!DEPTH[name] && textured, cut = pom && DEPTH[name] >= (tier >= 3 ? 0.015 : tier === 2 ? 0.03 : 1);
  const [, h] = await Promise.all([wearMap(), pom ? tex(`tex/${name}_h.webp`, { srgb: false }) : null]);
  const fam = name in TINT ? 'snow' : 'warm', sss = /^(snow|drift|wool|fleece|brocade|carpet)$/.test(name) || (!textured && name === 'plain');
  const uniforms = surfaceUniforms(THREE, name, baked); if (h) uniforms.tH = { value: h };
  const key = `rich${tier}${pom ? 'p' : ''}${cut ? 'c' : ''}${textured ? 't' : ''}${see ? 's' : ''}${baked ? 'B' : ''}${sss ? fam : ''}`;
  patch(mat, key, {
    baked, see, seeLate: see, uniforms, vhead: SURF_VHEAD, vbegin: SURF_VBEGIN, fhead: surfHead(pom),
    map: surfMap(tier, pom, textured, cut), nTap: 'textureGrad(normalMap, sUv, sDx, sDy).xyz',
    color: color + surfColor(tier, pom, baked) + snow,
    rough: SURF_ROUGH + SNOWR, metal: SURF_METAL + SNOWM, normal: surfNormal(pom, textured),
    light: surfLight(baked) + light,
    sss: sss ? [TINT[name] || 'vec3(1.,.7,.5)', 'gSss'] : null,
  });
  mat.userData.maps.push(U.tWear.value);
  return mat;
}

export function material(name, baked = false) {
  const k = name + (baked ? '*' : '') + (settings.tier >= 2 ? '2' : settings.tier);
  if (!cache.has(k)) cache.set(k, make(name, baked).catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}

const WEATHER = `{
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  diffuseColor.rgb *= .8 + .4*w1;
  diffuseColor.rgb *= .9 + .2*w2;
  diffuseColor.rgb *= 1. - uWet*.35;
}`;
// Snow settles on anything that faces the sky.
const SNOW = `float snowK = 0.;
if (uSnow > 0.) {
  float sn = texture2D(uNoise, vW.xz*.35 + vW.y*.2).r*.6 + texture2D(uNoise, vW.xz*1.7+vW.y).b*.4;
  snowK = smoothstep(.0, .25, normalize(vWN).y - (1.05 - uSnow*.75) + (sn-.5)*.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82,.86,.92)*(.92+.12*sn), snowK);
}`;
const SNOWR = 'roughnessFactor = mix(roughnessFactor, .75, snowK);';
const SNOWM = 'metalnessFactor *= 1. - snowK;';
// Fine wear on surfaces that carry no scanned maps: `grit` varies roughness and tilts the normal.
const GRIT = s => `vec3 gw = abs(normalize(vWN)); vec2 gp = (gw.y > .6 ? vW.xz : gw.x > gw.z ? vW.zy : vW.xy) * ${s};
  vec3 grit = texture2D(uNoise, gp).rgb - .5;`;
const GRITN = k => `normal = normalize(normal + vec3(grit.gb * ${k} * (1. - smoothstep(6., 30., length(vViewPosition))), 0.));`;
const NOSNOW = 'float snowK = 0.;';
const CLOTH = 'diffuseColor.rgb *= .86 + .28 * texture2D(uNoise, vMapUv * .37).r;';
const SHEEN = 'reflectedLight.indirectDiffuse += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.) * .6;';

async function make(name, baked) {
  const base = { vertexColors: true }, K = baked ? 'B' : '', snow = baked ? NOSNOW : SNOW;
  const P = (m, key, o = {}) => patch(m, key + K, { ...o, baked });
  if (name === 'ice') {
    const [map, nmap, crag] = await Promise.all([tex('tex/ice.webp'), settings.detail ? tex('tex/ice_n.webp', { srgb: false }) : null, tex('tex/cragface_n.webp', { srgb: false })]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: 0.35, metalness: 0 });
    return P(mat, 'ice' + (settings.tier ? 't' : ''), {
      uniforms: { tCrag: { value: crag } }, fhead: 'uniform sampler2D tCrag; float gIce = 1.;',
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
        ${snow} gIce = 1. - snowK;`,
      rough: 'roughnessFactor = mix(.1 + deep * .25 + rime * .4, .8, snowK);',
      normal: `{ vec2 bx = (cx_.xy * 2. - 1.) * tw.x, by = (cy_.xy * 2. - 1.) * tw.y, bz = (cz_.xy * 2. - 1.) * tw.z;
        vec3 pw = vec3(0., bx.y, bx.x) + vec3(by.x, 0., by.y) + vec3(bz.x, bz.y, 0.);
        normal = normalize((viewMatrix * vec4(normalize(iw + pw * (.4 - snowK * .25)), 0.)).xyz); }`,
      light: `{ float fr = pow(1.-saturate(dot(normal, normalize(vViewPosition))), 3.);
        float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 2.);
        reflectedLight.indirectDiffuse += iceC * vec3(.7, 1., 1.25) * (uAmb * .4 + uSunC * (.05 + .14 * back)) * (1.-snowK) * vColor.rgb * vAO;
        reflectedLight.indirectSpecular += uAmb * fr * .5 * (1.-snowK); }`,
      sss: settings.tier ? ['vec3(.4,.8,1.)', '.7 * gIce'] : null,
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
        float sn = smoothstep(.62, .74, iw.y + (rl - .07) * 3. + (g - .5) * .35 + (1. - smoothstep(0., 60., vW.y)) * .1);
        diffuseColor.rgb = mix(rc * 1.6 * vColor.rgb, vec3(.8, .84, .9), sn);`,
      color: '',
      normal: `{ vec2 bx = (rx_.xy * 2. - 1.) * tw.x, bz = (rz_.xy * 2. - 1.) * tw.z;
        normal = normalize((viewMatrix * vec4(normalize(iw + (vec3(0., bx.y, bx.x) + vec3(bz.x, bz.y, 0.)) * 1.2), 0.)).xyz); }`,
      light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.1, .16, .25) * sn;',
    });
  }
  if (isTex(name)) {
    const [r, m, n] = SURF[name] || [1, 0, 1];
    const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`), settings.detail || settings.tier ? tex(`tex/${name}_n.webp`, { srgb: false }) : null]);
    // tints are authored against a mid albedo, so lift very dark scans a little
    const a = ALBEDO[name], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1;
    const white = name === 'snow' || name === 'drift';
    const k = white ? 0.8 / l : name === 'basalt' ? 5 : name === 'scanA' ? 4.5 : name === 'carpet' ? 7 : name === 'brocade' ? 3.6 : name.startsWith('scan') ? 1.5 : Math.min(2.4, Math.max(0.8, Math.sqrt(0.22 / l)));
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: r * (nmap ? 1 : 0.8), metalness: m, normalScale: new THREE.Vector2(n, n) });
    mat.color.setScalar(k);
    const see = !baked && /^(scan|bark|basalt)/.test(name);
    if (settings.tier) return rich(mat, name, baked, white
      ? { snow: NOSNOW, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.1,.16,.25);' }
      : { see, color: WEATHER, snow: baked ? NOSNOW : SNOW.replace('(sn-.5)*.5', '(sn-.5)*.5 + (hgt-.55)*.2 + .02*step(1e-6, vShell.x)'), light: baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;' });
    return P(mat, white ? 'snowsurf' : see ? 'wild' : 'surf', white ? { color: NOSNOW, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.1,.16,.25);' } : { see, color: WEATHER + snow, rough: SNOWR, metal: SNOWM, light: baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;' });
  }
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
    case 'cinder': {
      // Distant volcanic flanks: ash, scree and snow caught in the gullies.
      const [map, nmap] = await Promise.all([tex('tex/cragface.webp'), tex('tex/cragface_n.webp', { srgb: false })]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, roughness: 0.95 });
      return P(mat, 'cinder', {
        uniforms: { tCrag: { value: nmap } },
        vhead: 'varying vec2 vCU;', vbegin: 'vCU = uv;', fhead: 'varying vec2 vCU; uniform sampler2D tCrag;',
        map: `vec3 iw = normalize(vWN); vec3 tw = pow(abs(iw), vec3(3.)); tw /= tw.x + tw.y + tw.z; float sc = .009;
          vec3 rc = texture2D(map, vW.zy * sc).rgb * tw.x + texture2D(map, vW.xz * sc).rgb * tw.y + texture2D(map, vW.xy * sc).rgb * tw.z;
          vec3 rx_ = texture2D(tCrag, vW.zy * sc).xyz, rz_ = texture2D(tCrag, vW.xy * sc).xyz, ry_ = texture2D(tCrag, vW.xz * sc).xyz;
          float rl = dot(rc, vec3(.33));`,
        color: `vec2 cu = vec2(vCU.x*12., vCU.y*2.4);
          float w = texture2D(uNoise, vCU*vec2(3.,1.5)).g-.5;
          float g1 = texture2D(uNoise, cu+w*.6).r, g2 = texture2D(uNoise, cu*vec2(3.,3.)+w).g, g3 = texture2D(uNoise, vCU*vec2(70.,24.)).b;
          float gg = g1*.5+g2*.32+g3*.18;
          vec3 ash = mix(vec3(.035,.03,.03), vec3(.14,.11,.1), gg) * (.55 + rl*6.) * vColor.rgb;
          float sn = smoothstep(.55,.7, gg + (1.-vCU.y)*.2 - .12 + uSnow*.12 - smoothstep(.75,1.,vCU.y)*.4 + (rl-.07)*2.2 + (iw.y-.75)*.5);
          diffuseColor.rgb = mix(ash, vec3(.7,.74,.8)*(.75+.35*g3), sn*.9);`,
        normal: `{ vec2 bx = (rx_.xy * 2. - 1.) * tw.x, bz = (rz_.xy * 2. - 1.) * tw.z, by = (ry_.xy * 2. - 1.) * tw.y;
          normal = normalize((viewMatrix * vec4(normalize(iw + (vec3(0., bx.y, bx.x) + vec3(bz.x, bz.y, 0.) + vec3(by.x, 0., by.y)) * 1.3), 0.)).xyz); }`,
      });
    }
    case 'lava': {
      noiseTexture();
      const mat = new THREE.MeshBasicMaterial({ ...base });
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uNoise; uniform float uTime; uniform float uGlow;')
          .replace('#include <color_fragment>', `vec2 q = vW.xz*.02 + vec2(0., uTime*.01);
            float n = texture2D(uNoise,q).r*.6+texture2D(uNoise,q*3.1-uTime*.004).g*.4;
            float hot = smoothstep(.35,.7,n);
            diffuseColor.rgb = mix(vec3(.3,.03,.0), vec3(6.,1.8,.3), hot*hot) * vColor.rgb * uGlow;`);
      };
      mat.customProgramCacheKey = () => 'lava';
      return mat;
    }
    case 'glass': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.1, metalness: 0.8, envMapIntensity: 1.4 }), 'glass', {
      color: GRIT('.6') + 'float smudge = smoothstep(.45, .8, texture2D(uNoise, gp * 2.3 + .4).g);', rough: 'roughnessFactor += max(grit.r, 0.) * .3 + smudge * .18;', normal: GRITN('.06') });
    case 'gloss': if (settings.tier) return rich(new THREE.MeshStandardMaterial({ ...base, roughness: 0.3, metalness: 0.1 }), 'gloss', baked, { snow });
      return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.3, metalness: 0.1 }), 'gloss', {
      color: GRIT('1.4') + snow, rough: 'roughnessFactor += grit.r * .16;' + SNOWR, metal: SNOWM, normal: GRITN('.08') });
    case 'steel': if (settings.tier) return rich(new THREE.MeshStandardMaterial({ ...base, roughness: 0.36, metalness: 1 }), 'steel', baked, { snow });
      return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.36, metalness: 1 }), 'steel', {
      color: GRIT('1.7') + snow, rough: 'roughnessFactor += grit.r * .3;' + SNOWR, metal: SNOWM, normal: GRITN('.12') });
    case 'hull': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.28, metalness: 0.9, envMapIntensity: 1.4 }), 'hull', {
      vhead: 'varying vec3 vO;', vbegin: 'vO = position;', fhead: 'varying vec3 vO; uniform vec3 uRimC;',
      color: `vec2 hp = vec2(atan(vO.x, vO.z) * 6., vO.y * .25); hp.x += mod(floor(hp.y), 2.) * .5;
        vec2 hc = floor(hp), hf = fract(hp) - .5; float hid = fract(sin(dot(hc, vec2(12.9, 78.2))) * 437.5);
        vec2 g = .5 - abs(hf); float hseam = 1. - smoothstep(.0, .025, min(g.x, g.y));
        // some plates split again, and rivets run inside the seams
        if (hid > .6) hseam = max(hseam, (1. - smoothstep(.0, .015, abs(hf.y))) * .7);
        vec2 rv = vec2(fract(hp.x * 8.) - .5, (g.y - .06) * 8.); float rivet = smoothstep(.22, .1, length(rv));
        float scorch = texture2D(uNoise, vec2(hp.x * .15, hp.y * .03)).g * (1. - smoothstep(5., 45., vO.y));
        diffuseColor.rgb *= (.86 + .24 * hid) * (1. - hseam * .45) * (1. + rivet * .15) * (1. - scorch * .6);
        float frost = smoothstep(.4,.7,texture2D(uNoise, vO.xy*.08+vO.z*.05).r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8), frost*.5);`,
      rough: 'roughnessFactor += texture2D(uNoise, vO.xy*.3+vO.z*.2).r*.3 + (hid - .5) * .15 + hseam * .3 + frost * .3;',
      metal: 'metalnessFactor *= 1. - frost * .5;',
      normal: '{ vec2 e = (1. - smoothstep(.0, .05, g)) * sign(hf); normal = normalize(normal + vec3(e * .35 + (vec2(hid, fract(hid * 7.)) - .5) * .04, 0.)); }',
      light: 'reflectedLight.indirectSpecular += uRimC * 2. * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 4.);' });
    case 'leaf': {
      const map = await tex('tex/foliage.webp', { repeat: false });
      const mat = new THREE.MeshStandardMaterial({ ...base, map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
      mat.shadowSide = THREE.DoubleSide;
      return P(mat, 'leaf' + (settings.tier ? 't' : ''), {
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
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * (back*.2 + .03); }`,
        sss: settings.tier ? ['vec3(.8,1.,.5)', '.5'] : null,
      });
    }
    case 'banner': case 'tent': {
      const [map, nmap] = await Promise.all([tex('tex/wool.webp'), settings.detail || settings.tier ? tex('tex/wool_n.webp', { srgb: false }) : null]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, side: THREE.DoubleSide, roughness: nmap ? 1 : 0.9, normalScale: new THREE.Vector2(0.8, 0.8) });
      mat.color.setScalar(2.2);
      return P(mat, name + (settings.tier ? 't' : ''), name === 'banner' ? {
        vbegin: 'transformed += normal * (sin(uTime*3.1 + position.x*1.3 + position.y*1.1 + position.z*.9) * .07 + sin(uTime*5.3+position.y*3.)*.02) * uWind;',
        light: 'reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * .12 * saturate(dot(-normal, uSunV));' + SHEEN,
        color: CLOTH, sss: settings.tier ? ['vec3(1.,.8,.6)', '.6'] : null,
      } : { light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * .4;' + SHEEN, color: CLOTH, sss: settings.tier ? ['vec3(1.,.7,.5)', '.8'] : null });
    }
    case 'fur': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 1 }), 'fur', {
      fhead: `float pelt(vec2 p){ vec2 w = texture2D(uNoise, p*.9).rg - .5; vec2 q = mat2(.8,.6,-.6,.8)*p + w*.25;
        return texture2D(uNoise, q*vec2(7.,4.)).b*.45 + texture2D(uNoise, (p+w*.1)*vec2(14.,9.)).g*.35 + texture2D(uNoise, q*2.5).r*.2; }`,
      color: `vec3 fw = abs(normalize(vWN)); vec2 fp = fw.y > .6 ? vW.xz : fw.x > fw.z ? vW.zy : vW.xy;
        float fz = pelt(fp), mot = texture2D(uNoise, fp*1.3).g;
        diffuseColor.rgb *= (.55 + .9*fz) * (.7 + .6*mot);`,
      normal: `{ float e = .012; vec2 d = vec2(pelt(fp+vec2(e,0.))-fz, pelt(fp+vec2(0.,e))-fz); normal = normalize(normal + vec3(d*1.6, 0.)); }`,
      light: (baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;') + 'reflectedLight.indirectDiffuse += (reflectedLight.directDiffuse+reflectedLight.indirectDiffuse) * pow(1.-saturate(dot(normal, normalize(vViewPosition))),2.) * (.5 + fz);' });
    case 'polyskin': {
      // The tent wall: quilted gores with stitched seams, a little daylight soaking through. uv: one unit per gore.
      const map = await tex('tex/wool.webp');
      const mat = new THREE.MeshStandardMaterial({ ...base, map, side: THREE.DoubleSide, roughness: 0.75 });
      return P(mat, 'polyskin', {
        vhead: 'varying vec2 vSU;', vbegin: 'vSU = uv;', fhead: 'varying vec2 vSU;',
        map: `vec2 q = vSU * vec2(1., 4.); float weave = dot(texture2D(map, vSU*vec2(3.,6.)).rgb, vec3(.33)) / .42;
          vec2 cell = fract(q); vec2 sd = min(cell, 1.-cell);
          float seam = smoothstep(.0, .02, sd.x) * mix(.6, 1., smoothstep(.0, .02, sd.y));
          float puff = sin(cell.x*3.1416);
          float wr = texture2D(uNoise, vSU*vec2(1.2,2.5)).g*.6 + texture2D(uNoise, vSU*vec2(4.,1.5)).r*.4;
          float stitch = step(.5, fract(q.y*30.)) * smoothstep(.006, .0, abs(sd.x-.03));
          diffuseColor.rgb = vec3(.5) * (.85+.15*weave) * (.7+.3*seam) * (.9+.12*puff) * (.85+.3*wr) + stitch*.06;`,
        normal: `{ float e = .02; vec2 d = vec2(texture2D(uNoise, (vSU+vec2(e,0.))*vec2(1.2,2.5)).g, texture2D(uNoise, (vSU+vec2(0.,e))*vec2(1.2,2.5)).g) - texture2D(uNoise, vSU*vec2(1.2,2.5)).g;
          normal = normalize(normal + vec3(d*3. + vec2(cos(cell.x*3.1416)*.15, 0.), 0.)); }`,
        light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.05,.08,.14) * smoothstep(.3, 1., vSU.y) * (.4+.6*seam) * (.6+.8*wr) * uBake;',
      });
    }
    case 'canvas': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.5 }), 'canvas', {
      // an oil landscape in the Gethenian manner: layered ranges under a heavy sky
      vhead: 'varying vec2 vPU;', vbegin: 'vPU = uv;', fhead: 'varying vec2 vPU;',
      color: `vec2 p = vPU; float sd = fract(vColor.r*7.31 + vColor.g*3.17);
        vec3 hi = mix(vec3(.12,.16,.22), vec3(.2,.17,.15), sd), lo = mix(vec3(.55,.45,.32), vec3(.45,.5,.55), sd);
        float cl = texture2D(uNoise, p*vec2(.5,1.2)+sd).r;
        vec3 c = mix(lo, hi, smoothstep(.3, 1., p.y)) * (.7+.6*cl);
        c += lo * .5 * exp(-length((p-vec2(.3+sd*.4,.5))*vec2(1.3,1.))*5.);
        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          float n = texture2D(uNoise, vec2(p.x*(.35+fi*.15)+sd+fi*.21, .1+fi*.2)).g;
          float ridge = .52 - fi*.12 + (abs(n-.5)*2.-.4)*(.45-fi*.08) + (texture2D(uNoise, vec2(p.x*2., fi*.3)).b-.5)*.05;
          vec3 lc = mix(lo*.55, vec3(.04,.05,.05), fi/3.);
          float face = texture2D(uNoise, vec2(p.x*1.5+fi, p.y*1.2)).r;
          lc *= .7+.6*face;
          lc = mix(lc, lo*.9, smoothstep(.05, .0, ridge-p.y)*step(fi, 1.5)*smoothstep(.4,.6,face)*.7);
          c = mix(c, lc, smoothstep(.004, -.004, p.y-ridge));
        }
        float stroke = texture2D(uNoise, p*vec2(3.,6.)).b;
        vec2 e = min(p, 1.-p); diffuseColor.rgb = c * (.85+.3*stroke) * (.6+.4*smoothstep(0.,.25,min(e.x,e.y)));` });
    case 'pool': return P(new THREE.MeshStandardMaterial({ ...base, color: 0x020508, roughness: 0.12 }), 'pool', {
      normal: '{ vec2 w = texture2D(uNoise, vW.xz*.8+uTime*.05).rg-.5; normal = normalize(normal+vec3(w*.25,0.)); }',
      light: 'reflectedLight.indirectSpecular *= .25; reflectedLight.directSpecular *= .5;' });
    case 'skin': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.55 }), 'hide', { sss: ['vec3(1.,.4,.25)', '1.'] });
    default: if (settings.tier) return rich(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'plain', baked, { snow, color: 'diffuseColor.rgb *= .88 + .24*texture2D(uNoise, vW.xz*.7+vW.y*.6).r;' });
      return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'plain', {
      color: GRIT('2.2') + 'diffuseColor.rgb *= .88 + .24*texture2D(uNoise, vW.xz*.7+vW.y*.6).r;' + snow, rough: 'roughnessFactor += grit.r * .25;' + SNOWR, normal: GRITN('.15') });
  }
}
