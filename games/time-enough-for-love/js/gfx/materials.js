// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
import * as THREE from './three.js';
import { tex, touch } from './assets.js';
import { ALBEDO } from './baked.js';
import { DEPTH, family, POM, pomHead, DECAL_HEAD, SHELL_V, SHELL_VB, SHELL_F, FRAME, MARCH, AGE, AGE_R, AGE_M, MICRO, BEVEL, FILL } from './surface.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uSnow: { value: 0 }, uBake: { value: 1 }, uLoose: { value: new THREE.Color(0, 0, 0) }, uPit: { value: new THREE.Vector4(0, 0, 0, 0) }, uSee: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlick: { value: 1 }, uAmb: { value: new THREE.Color(0.3, 0.3, 0.35) },
  uSunW: { value: new THREE.Vector4(0, 1, 0, 0) }, uBounce: { value: new THREE.Color(0, 0, 0) }, uRimL: { value: new THREE.Color(0, 0, 0) }, uAge: { value: 1 }, uMoss: { value: 0 }, uRelief: { value: 1 },
};
export const settings = { detail: true, maps: true, pom: 3, shell: true };

// roughness scale, metalness, normal strength
const SURF = {
wood: [0.7, 0, 0.8], panel: [0.7, 0, 1], boards: [0.8, 0, 1], metal: [0.8, 0.7, 1], iron: [0.8, 0.6, 1],
  floor: [0.9, 0, 1], cobble: [0.9, 0, 1.2], flag: [0.8, 0, 1], paving: [0.7, 0, 1], snow: [0.9, 0, 0.8], drift: [0.9, 0, 1], mud: [0.7, 0, 1],
  leather: [0.8, 0, 1], marble: [0.5, 0, 0.6], tiles: [0.6, 0, 1], rust: [0.9, 0.4, 1],
  planks: [1.4, 0, 0.7], timber: [1.4, 0, 0.8], deck: [1.3, 0, 1], cloth: [1.5, 0, 1], wool: [1.4, 0, 1], bark: [1.25, 0, 1.2], pale: [1.4, 0, 1],
};
// Joints between made panels, in texture repeats.
const SEAMS = { concrete: [0.75, 0.5, 0.7], metal: [1, 1, 0.6], floor: [0.5, 0.5, 0.6], rust: [0.5, 0.5, 0.6] };
export const decalAtlas = () => tex('tex/decals.webp', { repeat: false });
// Some scans lean one way; take the lean out so the surface still faces its true direction.
const LEAN = { planks: [0.16, 0.22], mud: [0.06, 0.06], old: [-0.19, -0.16], snow: [-0.15, -0.15], cobble: [-0.07, -0.07], pale: [-0.06, -0.06] };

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
  const S = o.shell && settings.shell ? o.shell : null, pom = S?.h ? POM[settings.pom] : null;
  const uni = { ...o.uniforms };
  if (S) {
    uni.uSurf = { value: new THREE.Vector4(S.depth || 0, S.fam || 0, S.wear ?? 0.6, (S.bevel || 0.012) * (S.scratch ? -1 : 1)) };
    uni.uSeam = { value: new THREE.Vector4(...(S.seam || [1, 1, 0]), Math.min(1, 0.25 + (S.depth || 0) * 30)) };
    if (pom) uni.tH = { value: S.h };
    if (S.decals) uni.tDecal = { value: S.decals };
  }
  const sHead = S ? `\n${SHELL_F}uniform vec4 uSunW; uniform vec3 uBounce, uRimL; uniform float uAge, uMoss;\n${o.baked ? '' : '#define OUTDOORS\n'}${S.sss ? `#define SSS ${S.sss}\n` : ''}${S.micro && settings.pom > 1 ? `#define MICRO ${S.micro}\n` : ''}${S.decals ? '#define DECALS' + DECAL_HEAD : ''}${pom ? 'uniform sampler2D tH;' + pomHead(pom) : ''}\n` : '';
  const sMap = S ? FRAME + (pom ? MARCH : '') + (o.map || '#ifdef USE_MAP\ndiffuseColor *= textureGrad(map, suv, gx, gy);\n#endif') : o.map || '#include <map_fragment>';
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.baked ? 'attribute vec3 bake; varying vec3 vBake;' : '') + (S ? SHELL_V : '') + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;' + (o.baked ? 'vBake = bake;' : '') + '\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (S ? SHELL_VB : '') + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
        #endif
        vW = (modelMatrix * wp4).xyz; vWN = normalize(mat3(modelMatrix) * wn);`);
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (o.baked ? 'varying vec3 vBake;' : '') + (o.see ? 'uniform vec4 uSee;' : '') + sHead + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.see ? SEE : '') + sMap)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (S ? AGE : '') + (o.color || ''))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (S ? AGE_M : ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        #ifdef USE_NORMALMAP
        nT = ${S ? 'textureGrad(normalMap, suv, gx, gy)' : 'texture2D(normalMap, vNormalMapUv)'}.xyz;
        #endif
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        ${S ? AGE_R : ''}
        roughnessFactor = clamp(mix(roughnessFactor, .3, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);
        ${o.wet || ''}`)
      .replace('#include <normal_fragment_maps>', o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <clearcoat_normal_fragment_maps>', S ? MICRO + BEVEL : '')
      .replace('#include <aomap_fragment>', (o.baked ? `reflectedLight.indirectDiffuse = diffuseColor.rgb * vBake * uBake * mix(1., uFlick, smoothstep(.0, .5, vBake.r - vBake.b));
        reflectedLight.indirectSpecular *= clamp(dot(vBake, vec3(.33)) * 1.5, 0., 1.5);` : `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);`) + `
        ${S ? FILL : ''}
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  const full = key + (S ? `S${pom ? settings.pom : 0}${S.sss || ''}${S.micro && settings.pom > 1 ? S.micro : ''}${S.decals ? 'D' : ''}` : '');
  mat.customProgramCacheKey = () => full;
  mat.userData.maps = [mat.map, mat.normalMap, ...Object.values(uni).map(u => u.value)].filter(t => t?.isTexture);
  return mat;
}

const cache = new Map();
export const isTex = n => n in ALBEDO;
export const useMaterial = m => { for (const t of m.userData.maps || []) touch(t); return m; };

export const hasShell = name => !/^(glow|thrust|pane|stars|screen|leaf|peak|glass|canvas|pool)$/.test(name);
export function material(name, baked = false) {
  const k = name + (baked ? '*' : '') + (settings.shell ? settings.pom : '-');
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
const NOSNOW = 'float snowK = 0.;';

async function make(name, baked) {
  const base = { vertexColors: true }, K = baked ? 'B' : '', snow = baked ? NOSNOW : SNOW;
  const P = (m, key, o = {}) => patch(m, key + K, { ...o, baked });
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
    const fam = family(name), depth = DEPTH[name] || 0;
    const least = settings.pom > 1 ? 0.004 : 0.01;
    const [map, nmap, h, decals] = await Promise.all([tex(`tex/${name}.webp`), settings.maps ? tex(`tex/${name}_n.webp`, { srgb: false }) : null,
      settings.shell && settings.pom && depth >= least ? tex(`tex/${name}_h.webp`, { srgb: false }) : null,
      settings.shell && fam < 3 && !/^(roof|slate|panel|wood|marble|iron)$/.test(name) ? decalAtlas() : null]);
    // tints are authored against a mid albedo, so lift very dark scans a little
    const a = ALBEDO[name], l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1;
    const white = name === 'snow' || name === 'drift';
    const k = white ? 0.8 / l : name === 'carpet' ? 7 : Math.min(2.4, Math.max(0.8, Math.sqrt(0.22 / l)));
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: r * (nmap ? 1 : 0.8), metalness: m, normalScale: new THREE.Vector2(n, n) });
    mat.color.setScalar(k);
    const see = !baked && /^(bark|stone|rock)/.test(name);
    const sh = { uniforms: { uLean: { value: new THREE.Vector2(...(LEAN[name] || [0, 0])) } }, fhead: 'uniform vec2 uLean;' };
    const level = 'nT.xy += uLean * .5;';
    const shell = { h, depth, fam, decals, wear: [0.6, 0.7, 0.8, 0.3, 0.15][fam], bevel: fam === 0 ? 0.02 : 0.01, seam: SEAMS[name], sss: white ? 'vec3(.7,.85,1.)' : name === 'marble' ? 'vec3(.5,.45,.4)' : fam === 3 && name !== 'leather' ? 'vec3(.25)' : null };
    return P(mat, white ? 'snowsurf' : see ? 'wild' : 'surf', white ? { ...sh, shell, color: NOSNOW, rough: level, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.1,.16,.25);' } : { ...sh, shell, see, color: WEATHER + snow, rough: level + SNOWR, light: baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;' });
  }
  switch (name) {
    case 'thrust': case 'glow': {
      const mat = new THREE.MeshBasicMaterial({ ...base, name });
      mat.onBeforeCompile = sh => { sh.uniforms.uGlow = U.uGlow; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * 4. * uGlow;'); };
      mat.customProgramCacheKey = () => 'glow';
      return mat;
    }
    case 'pane': {
      // A window seen from inside: sky and far roofs beyond the glass. uv runs 0..1 across the opening.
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
            // a little grime in the corners of the frame
            vec2 e2 = min(vU, 1. - vU); float edge = min(e2.x, e2.y * 1.4);
            float fz = texture2D(uNoise, vW.xy * 1.3 + vW.z).b;
            c = mix(c, sky * (.7 + .5 * fz), smoothstep(.12, .0, edge + (fz - .5) * .1) * .4);
            diffuseColor.rgb = c * 2.1 * uGlow;`);
      };
      mat.customProgramCacheKey = () => 'pane';
      return mat;
    }
    case 'stars': case 'screen': {
      // A viewport onto deep space, or a glowing display. uv runs 0..1 across the opening.
      noiseTexture();
      const mat = new THREE.MeshBasicMaterial({ ...base, side: THREE.DoubleSide });
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vU;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz; vU = uv;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vW; varying vec2 vU; uniform sampler2D uNoise; uniform float uTime; uniform float uGlow;
          float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }`)
          .replace('#include <color_fragment>', name === 'stars' ? `
            vec3 vd = normalize(vW - cameraPosition);
            vec2 q = vec2(atan(vd.x, -vd.z), vd.y);
            float n = texture2D(uNoise, q * .6).r * .6 + texture2D(uNoise, q * 1.7).g * .4;
            vec3 c = vColor.rgb * pow(saturate(n * 1.4 - .35), 3.) * .5 + vec3(.004, .006, .012);
            for (int i = 0; i < 2; i++) {
              vec2 g = q * (i == 0 ? 90. : 200.); vec2 id = floor(g); float h = hs(id + float(i) * 7.);
              vec2 o = fract(g) - .5 - (vec2(hs(id + 3.), hs(id + 9.)) - .5) * .6;
              c += mix(vec3(1., .85, .7), vec3(.7, .8, 1.), hs(id + 5.)) * step(.9, h) * smoothstep(.25, 0., length(o)) * (1. + 4. * pow(fract(h * 91.), 4.));
            }
            vec2 pc = (q - vec2(.25, -.75)) / .8; float l = length(pc);
            if (l < 1.) {
              vec3 nn = vec3(pc, sqrt(1. - l * l)); float lit = saturate(dot(nn, normalize(vec3(-.6, .7, .3))));
              vec2 su = pc / (nn.z + .4) * .5;
              float land = smoothstep(.48, .56, texture2D(uNoise, su).r), cl = smoothstep(.5, .75, texture2D(uNoise, su * vec2(1., 2.) + uTime * .002).g);
              vec3 s = mix(mix(vec3(.03, .1, .25), vec3(.25, .22, .14), land), vec3(.9), cl * .8);
              c = s * lit * 1.6 + vec3(.2, .45, 1.) * pow(l, 6.) * lit * 2.;
            }
            c += vec3(.2, .45, 1.) * exp(-max(l - 1., 0.) * 25.) * step(1., l) * .8 * saturate(.6 - pc.x);
            diffuseColor.rgb = c * uGlow;` : `
            vec2 g = vU; float row = floor(g.y * 14.); float fy = fract(g.y * 14.);
            float len = .2 + .7 * hs(vec2(row, floor(uTime * .7 + row * .3)));
            float txt = step(.3, fy) * step(fy, .7) * step(.06, g.x) * step(g.x, len * .55) * step(.25, hs(vec2(floor(g.x * 60.), row)));
            float wave = smoothstep(.03, 0., abs(g.y - .68 - .12 * sin(g.x * 30. + uTime * 3.) * sin(g.x * 7. + uTime))) * step(.62, g.x);
            float bars = step(.62, g.x) * step(g.y, .1 + .3 * hs(vec2(floor(g.x * 24.), floor(uTime * 2.)))) * step(.1, g.y) * step(.3, fract(g.x * 24.));
            vec2 e = min(g, 1. - g); float fr = smoothstep(.03, .02, min(e.x, e.y));
            float scan = .85 + .15 * sin(g.y * 200. + uTime * 5.);
            diffuseColor.rgb = vColor.rgb * (.12 + txt * 1.2 + wave * 2. + bars * .8 + fr * .8) * scan * 1.6 * uGlow;`);
      };
      mat.customProgramCacheKey = () => name;
      return mat;
    }
    case 'glass': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.8, envMapIntensity: 1.4 });
    case 'gloss': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.3, metalness: 0.1 }), 'gloss', { shell: { fam: 0, wear: 0.35, scratch: true, bevel: 0.008, micro: '.25', seam: baked ? [0.6, 0.6, 0.5] : null }, color: snow, rough: 'roughnessFactor += (texture2D(uNoise, vW.xy*1.3+vW.z*.7).g-.5)*.2;' + SNOWR });
    case 'steel': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.36, metalness: 1 }), 'steel', { shell: { fam: 2, wear: 0.6, bevel: 0.006, micro: '.5' },
      color: snow, rough: "roughnessFactor += (texture2D(uNoise, vW.xy*1.7+vW.z).r-.5)*.3;" + SNOWR });
    case 'chrome': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.12, metalness: 1, envMapIntensity: 1.5 }), 'chrome', { shell: { fam: 2, wear: 0.2, bevel: 0.005 },
      rough: 'roughnessFactor += texture2D(uNoise, vW.xy*.8+vW.z*.5).r*.18;' });
    case 'hull': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.38, metalness: 0.5, envMapIntensity: 1.3 }), 'hull', { shell: { fam: 2, wear: 0.7, bevel: 0.015, micro: '.4' },
      // painted plating with panel seams and a little grime
      vhead: 'varying vec2 vHU;', vbegin: 'vHU = uv;', fhead: 'varying vec2 vHU;',
        color: `vec2 hu = vHU * vec2(1., 1.6); hu.x += floor(hu.y) * .37; vec2 g = abs(fract(hu) - .5);
        float hseam = smoothstep(.485, .5, max(g.x, g.y)); float cell = fract(sin(dot(floor(hu), vec2(12.9, 78.2))) * 437.5);
        float hgrime = texture2D(uNoise, vHU * .4).r;
        // a row of rivets inside each seam
        vec2 rv = fract(hu * 12.) - .5; float rivet = smoothstep(.16, .08, length(rv)) * step(.4, max(g.x, g.y)) * (1. - hseam);
        diffuseColor.rgb *= (.9 + .15 * cell) * (1. - hseam * .45) * (.85 + .25 * hgrime) * (1. + rivet * .25);` + snow,
      rough: 'roughnessFactor += (hgrime - .5) * .3 + cell * .1 + hseam * .3;' + SNOWR });
    case 'leaf': {
      const map = await tex('tex/foliage.webp', { repeat: false });
      const mat = new THREE.MeshStandardMaterial({ ...base, map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
      mat.shadowSide = THREE.DoubleSide;
      return P(mat, 'leaf', {
        see: !baked, vhead: '',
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
        fhead: 'uniform vec3 uLeafTint; uniform vec3 uBounce;',
        // light scattering through the leaf, and a little bounced up from the ground
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.1, 1.25, .6) * uSunC * (back*.35 + .04);
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * .6; }`,
      });
    }
    case 'banner': case 'tent': {
      const [map, nmap] = await Promise.all([tex('tex/wool.webp'), settings.maps ? tex('tex/wool_n.webp', { srgb: false }) : null]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, side: THREE.DoubleSide, roughness: nmap ? 1.4 : 0.9 });
      mat.color.setScalar(2.2);
      const shell = { fam: 3, wear: 0, sss: 'vec3(.8)' };
      return P(mat, name, name === 'banner' ? { shell,
        vbegin: 'transformed += normal * (sin(uTime*3.1 + position.x*1.3 + position.y*1.1 + position.z*.9) * .07 + sin(uTime*5.3+position.y*3.)*.02) * uWind;',
        light: 'reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * .12 * saturate(dot(-normal, uSunV));',
      } : { shell, light: 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * .4;' });
    }
    case 'fur': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 1 }), 'fur', { shell: { fam: 3, wear: 0, sss: 'vec3(.4,.3,.25)' },
      fhead: `float pelt(vec2 p){ vec2 w = texture2D(uNoise, p*.9).rg - .5; vec2 q = mat2(.8,.6,-.6,.8)*p + w*.25;
        return texture2D(uNoise, q*vec2(7.,4.)).b*.45 + texture2D(uNoise, (p+w*.1)*vec2(14.,9.)).g*.35 + texture2D(uNoise, q*2.5).r*.2; }`,
      color: `vec3 fw = abs(normalize(vWN)); vec2 fp = fw.y > .6 ? vW.xz : fw.x > fw.z ? vW.zy : vW.xy;
        float fz = pelt(fp), mot = texture2D(uNoise, fp*1.3).g;
        diffuseColor.rgb *= (.55 + .9*fz) * (.7 + .6*mot);`,
      normal: `{ float e = .012; vec2 d = vec2(pelt(fp+vec2(e,0.))-fz, pelt(fp+vec2(0.,e))-fz); normal = normalize(normal + vec3(d*1.6, 0.)); }`,
      light: (baked ? '' : 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uLoose;') + 'reflectedLight.indirectDiffuse += (reflectedLight.directDiffuse+reflectedLight.indirectDiffuse) * pow(1.-saturate(dot(normal, normalize(vViewPosition))),2.) * (.5 + fz);' });
    case 'sail': {
      const [map, nmap] = await Promise.all([tex('tex/cloth.webp'), settings.maps ? tex('tex/cloth_n.webp', { srgb: false }) : null]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, side: THREE.DoubleSide, roughness: nmap ? 1.5 : 0.9 });
      mat.color.setScalar(1.6);
      return P(mat, 'sail', { shell: { fam: 3, wear: 0.2, sss: 'vec3(.8,.7,.55)' },
        vbegin: 'transformed += normal * sin(uTime*2.3 + position.x*.8 + position.y*.6 + position.z*.5) * .02 * uWind;',
        color: 'diffuseColor.rgb *= .85 + .3*texture2D(uNoise, vW.xy*.5+vW.z*.4).r;' + snow, rough: SNOWR,
        light: 'reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * .1 * saturate(dot(-normal, uSunV));' });
    }
    case 'canvas': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.5 }), 'canvas', {
      // an oil landscape: layered ranges under a heavy sky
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
    case 'pool': return P(new THREE.MeshStandardMaterial({ ...base, color: 0x0a2028, roughness: 0.12 }), 'pool', {
      normal: '{ vec2 w = texture2D(uNoise, vW.xz*.8+uTime*.05).rg-.5; normal = normalize(normal+vec3(w*.25,0.)); }',
      light: 'reflectedLight.indirectSpecular *= .8; reflectedLight.directSpecular *= .6;' });
    case 'frond': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'frond', { shell: { fam: 3, wear: 0, sss: 'vec3(1.,1.2,.5)' },
      color: 'diffuseColor.rgb *= .85 + .3 * texture2D(uNoise, vW.xz * .4 + vW.y * .2).r;' });
    case 'skin': return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.55 }), 'hide', { shell: { fam: 3, wear: 0, sss: 'vec3(1.,.4,.25)' } });
    default: return P(new THREE.MeshStandardMaterial({ ...base, roughness: 0.7 }), 'plain', { shell: { fam: 0, wear: 0.4, bevel: 0.008, micro: '.8' },
      color: 'float grain = texture2D(uNoise, vW.xz*.7+vW.y*.6).r; diffuseColor.rgb *= .88 + .24*grain;' + snow,
      rough: 'roughnessFactor += (grain-.5)*.3 + (texture2D(uNoise, vW.xy*3.1+vW.z*2.3).b-.5)*.2;' + SNOWR });
  }
}
