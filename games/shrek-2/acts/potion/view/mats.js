// Materials for act 2's models. Most come from the shared library; the rest are standard materials
// extended through the renderer's hooks.
import * as THREE from '../../../vendor/three.module.min.js';
import { MATDEFS, TEXMEAN } from './matdefs.js';

const u = value => ({ value });
// Shared by every act 2 surface. potG x: glow gain, y: lamp gain, z: wind.
export const G = { potG: u(new THREE.Vector4(1, 1, 1, 0)), potT: u(0) };

let R = null, level = 2, full = true;
const cache = new Map(), used = new Set();

export const tex = (name, srgb, repeat = true) => R.assets.texture(`assets/potion/tex/${name}.webp`, { srgb, repeat, aniso: level > 1 ? 8 : 2 });
export function initShade(r) { R = r; level = r.q?.level ?? 2; full = !!r.extend; }
export const shadeLevel = () => level;

const HEAD = 'uniform vec4 potG; uniform float potT;\n';
// Adds GLSL to a shaded material. Without the shared renderer the material stays plain.
export function extend(m, code, uni = {}) {
  if (!full) return m;
  const head = m.s2?.ext?.code?.fpars?.includes(HEAD) ? '' : HEAD;
  return R.extend(m, { ...code, fpars: head + (code.fpars || '') }, { ...G, ...uni });
}
export const cloneMat = m => (R.clone ? R.clone(m) : m.clone());
export function lit(params, hints = { lite: true }) { const m = new THREE.MeshStandardMaterial(params); R.shade(m, hints); return m; }
// A private copy of a library material that can be animated or extended.
export const libMat = (id, p = {}) => cloneMat(R.material(id, p));

// Material by table name. `v` selects a variant: { sway, swayH, p: {library params}, glow }.
export function material(name, v = {}) {
  const k = name + (Object.keys(v).length ? JSON.stringify(v) : '');
  if (!cache.has(k)) cache.set(k, make(name, v));
  return cache.get(k);
}
// Marks library textures in use again after a trim.
export const touch = () => R.loadMaterials?.([...used]);

async function make(name, v) {
  const d = MATDEFS[name] || MATDEFS.plaster;
  if (d.lib) {
    used.add(d.lib);
    const p = { ...(d.nat ? {} : { tint: '#ffffff' }), vertexColors: true, ...d.p, ...v.p };
    if (level < 2) p.noEdges = true;
    if (!full) { const m = R.material(d.lib, p).clone(); m.vertexColors = true; if (p.double) m.side = THREE.DoubleSide; return m; }
    return R.material(d.lib, p);
  }
  if (d.tex) {
    const { rough = 1, normal = 1, ...hints } = { ...d.p, ...v.p };
    const [c, n, r] = await Promise.all([tex(d.tex, true), level > 0 && tex(d.tex + '_n'), level > 0 && tex(d.tex + '_r')]);
    const m = new THREE.MeshStandardMaterial({ map: c, vertexColors: true, roughness: rough });
    if (n && full) { m.normalMap = n; m.normalScale.set(normal, normal); m.roughnessMap = r; m.aoMap = r; m.aoMapIntensity = 0.6; } else { m.roughness = 0.6 * rough; delete hints.pom; }
    if (level < 2) hints.noEdges = true;
    m.name = 'pot_' + name;
    R.shade(m, hints);
    if (d.soft) {
      // Seen from afar: calm the pattern and streak it with weather.
      const k = (TEXMEAN[d.tex] || [0.4, 0.4, 0.4]).map(x => x.toFixed(3)).join(', ');
      extend(m, { color: `{ vec3 mu = vec3(${k});
        #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
        mu *= vColor.rgb;
        #endif
        float st = texture2D(s2Noise, vec2((vS2W.x + vS2W.z) * .05, vS2W.y * .006)).r, bl = texture2D(s2Noise, vec2(vS2W.x - vS2W.z, vS2W.y) * .012).g;
        diffuseColor.rgb = mix(diffuseColor.rgb, mu, ${d.soft.toFixed(2)}) * ${d.p.kind === 'stone' && !d.calm ? '(.72 + .4 * st + .2 * bl)' : '(.93 + .14 * bl)'}; }` });
    }
    return d.cap ? mossCap(m, d.cap) : m;
  }
  if (d.x === 'scan') return scanMat(name, d, v);
  if (d.x === 'leaf') return leafMat(d.still ? { still: 1, ...v } : v, d.atlas);
  return special(d.x, v, d);
}

// Scanned props sharing one atlas.
async function scanMat(name, d, v) {
  const { rough = 1, normal = 1, metal = 0, ...hints } = { ...d.p, ...v.p };
  const [c, n, r] = await Promise.all([tex(d.atlas, true, false), level > 0 && tex(d.atlas + '_n', false, false), level > 0 && tex(d.atlas + '_r', false, false)]);
  const m = new THREE.MeshStandardMaterial({ map: c, vertexColors: true, roughness: rough });
  if (n && full) {
    m.normalMap = n; m.normalScale.set(normal, normal); m.roughnessMap = r; m.aoMap = r; m.aoMapIntensity = 0.7;
    if (metal) { m.metalnessMap = r; m.metalness = metal; }
  } else m.roughness = 0.8 * rough;
  m.name = 'pot_' + name;
  R.shade(m, { ...hints, noEdges: true });
  return d.cap ? mossCap(m, v.cap ?? d.cap) : m;
}

// A cushion of moss on whatever faces the sky, creeping down the flanks in tongues.
// cap: [coverage 0..1, creep up from the floor in metres].
async function mossCap(m, [k, creep = 0]) {
  if (!full || !k) return m;
  const moss = await tex('mossfloor', true);
  const f = x => x.toFixed(3);
  return extend(m, {
    fpars: 'uniform sampler2D potMoss; float potMk = 0.;',
    rough: `{
      vec3 wn = inverseTransformDirection(normalize(vNormal), viewMatrix);
      vec2 wp = vS2W.xz + vS2W.y * vec2(.37, .61);
      float n1 = texture2D(s2Noise, wp * .11).r, n2 = texture2D(s2Noise, wp * .53).g, n3 = texture2D(s2Noise, vec2(vS2W.x + vS2W.z, vS2W.y * .35) * .4).b;
      float lum = dot(diffuseColor.rgb, vec3(.3, .6, .1));
      float e = wn.y - ${(1.25 - k).toFixed(3)} + (n1 - .5) * .9 + (n2 - .5) * .45 + (n3 - .5) * .5;
      ${creep ? `e = max(e, (${f(creep)} - (vS2W.y - s2Env.x)) / ${f(creep)} * .8 - .1 + (n3 - .5) * 1.3 + (n1 - .5) * .8);` : ''}
      potMk = smoothstep(0., .12, e);
      vec3 mc = texture2D(potMoss, wp * .45).rgb * (.8 + .5 * n1);
      mc *= mix(.55, 1.1, smoothstep(0., .35, e)) * clamp(.6 + lum * 3., .7, 1.25);
      diffuseColor.rgb = mix(diffuseColor.rgb, mc, potMk);
      roughnessFactor = mix(roughnessFactor, .95, potMk);
    }`,
    normal: 'normal = normalize(mix(normal, normalize(vNormal), potMk * .7));',
    emit: 's2Sheen = potMk * .5; s2Sss = potMk * .3; s2ScatterC = vec3(.8, 1., .4);',
  }, { potMoss: u(moss) });
}

async function special(x, v, d = {}) {
  const gain = { potK: u(v.glow ?? 1) };
  switch (x) {
    case 'glow': case 'lamp': {
      const m = lit({ vertexColors: true, roughness: 0.4, emissive: full ? 0x000000 : 0x806040 });
      m.name = 'pot_' + x;
      return extend(m, { fpars: 'uniform float potK;', emit: `totalEmissiveRadiance = diffuseColor.rgb * ${x === 'glow' ? '3.0 * potG.x' : '1.6 * potG.y'} * potK; diffuseColor.rgb *= .2;` }, gain);
    }
    case 'glass': return glassMat(v);
    case 'brew': return brewMat(v);
    case 'potion': return potionMat(v);
    case 'phial': return phialMat(v);
    case 'flow': return flowMat({ vc: true, ...v });
    case 'leaf': return leafMat(v);
    case 'deco': case 'decolit': {
      if (d.relief && level > 0 && full) {
        const [c, n, r] = await Promise.all([tex(d.atlas, true, false), tex(d.atlas + '_n', false, false), tex(d.atlas + '_r', false, false)]);
        const m = new THREE.MeshStandardMaterial({ map: c, vertexColors: true, roughness: 1, metalness: 1, alphaTest: 0.4, normalMap: n, roughnessMap: r, metalnessMap: r, aoMap: r, aoMapIntensity: 0.6 });
        m.name = 'pot_' + d.atlas; R.shade(m, { kind: 'none', grime: 0.05, wear: 0, macro: 0.1, noEdges: true, sheen: 0.2 });
        return m;
      }
      const map = await tex(d.atlas, true, false);
      const m = lit({ map, vertexColors: true, roughness: 0.65, alphaTest: 0.4 }, x === 'deco' ? { kind: 'none', grime: 0.05, macro: 0.1, noEdges: true } : { lite: true });
      m.name = 'pot_' + x;
      if (x === 'decolit') extend(m, { fpars: 'uniform float potK;', emit: 'totalEmissiveRadiance = diffuseColor.rgb * 1.8 * potG.y * potK; diffuseColor.rgb *= .2;' }, gain);
      return m;
    }
  }
  return R.material('plaster');
}

export function glassMat(v = {}) {
  const m = lit({ vertexColors: v.vc ?? true, color: v.color ?? 0xffffff, roughness: 0.05, transparent: true, opacity: v.opacity ?? 0.16, depthWrite: false, side: THREE.DoubleSide }, { lite: true, rim: 0 });
  m.name = 'pot_glass';
  return extend(m, { out: `{ float fr = .04 + .96 * pow(1. - saturate(abs(dot(normal, geometryViewDir))), 5.);
    float a = clamp(diffuseColor.a + fr * (1. - diffuseColor.a), 0., 1.);
    outgoingLight = (totalDiffuse * diffuseColor.a + totalSpecular * 1.5 + totalEmissiveRadiance) / max(a, .02); diffuseColor.a = a; }` });
}

// Bottled magic: lit from within, brighter at the rim, slowly churning. userData.K.value scales the glow.
export function potionMat(v = {}) {
  const m = lit({ vertexColors: v.vc ?? true, color: v.color ?? 0xffffff, roughness: 0.12, emissive: full ? 0 : (v.color ?? 0x406080) }, { lite: true, coat: 1, rim: 0 });
  m.name = 'pot_potion';
  const K = (m.userData.K = u(v.glow ?? 1));
  if (v.glass) {
    // Liquid seen through thick glass: deep colour at the heart, a bright meniscus, rising motes and a hard glint.
    return extend(m, { fpars: 'uniform float potK;', emit: `{
    vec3 vd = normalize(vViewPosition); float nv = saturate(dot(normal, vd)), fr = pow(1. - nv, 2.5);
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    vec2 q = vec2(vS2W.x + vS2W.z, vS2W.y) * 2.2;
    float sw = texture2D(s2Noise, q * .5 + vec2(0., -potT * .05)).g, mo = smoothstep(.72, .8, texture2D(s2Noise, q * 1.7 + vec2(.3, -potT * .11)).b);
    vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.3, .6, .1)); c = max(mix(vec3(l), c, 1.25), 0.);
    float heart = .35 + .9 * nv * nv + .5 * saturate(wn.y);
    vec3 e = c * heart * (.7 + .6 * sw) * 1.25 * potG.x * potK + c * mo * .8 * potK;
    e += mix(c, vec3(1.), .35) * fr * .35 * min(potK, 1.5);
    float gl = smoothstep(.93, .97, dot(normal, normalize(vec3(-.55, .45, .7)))) + .5 * smoothstep(.95, .98, dot(normal, normalize(vec3(.7, .1, .7))));
    totalEmissiveRadiance = e + vec3(1., .97, .92) * gl * (.5 + dot(s2Ambient, vec3(.6)));
    diffuseColor.rgb *= .15; }` }, { potK: K });
  }
  return extend(m, { fpars: 'uniform float potK;', emit: `{
    float fr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.);
    float sw = texture2D(s2Noise, vS2W.xy * 1.3 + vS2W.z * .9 + vec2(0., -potT * .12)).g;
    totalEmissiveRadiance = diffuseColor.rgb * 1.5 * potG.x * potK * (.6 + .8 * sw) + mix(diffuseColor.rgb, vec3(1.), .5) * fr * .6 * min(potK, 1.5);
    diffuseColor.rgb *= .25; }` }, { potK: K });
}

// A whole stoppered bottle in one draw. UV x: 0 liquid, .5 empty glass, 1 cork. UV y: height through the liquid.
// The strength of the vertex or instance colour sets how brightly that bottle glows.
export function phialMat(v = {}) {
  const m = lit({ vertexColors: true, roughness: 0.1, emissive: full ? 0 : 0x201810 }, { lite: true, rim: 0 });
  m.name = 'pot_phial';
  const K = (m.userData.K = u(v.glow ?? 1));
  return extend(m, {
    vpars: 'varying vec2 potUv;', vbegin: 'potUv = uv;',
    fpars: 'varying vec2 potUv; uniform float potK; float potZ;',
    color: 'potZ = potUv.x;',
    rough: 'roughnessFactor = potZ > .75 ? .9 : .16;',
    emit: `{
    vec3 c = diffuseColor.rgb; float g = max(max(c.r, c.g), max(c.b, 1e-3)); vec3 hue = c / g;
    vec3 vd = normalize(vViewPosition); float nv = saturate(dot(normal, vd)), fr = pow(1. - nv, 3.);
    float amb = dot(s2Ambient, vec3(.33));
    float gl = smoothstep(.95, .985, dot(normal, normalize(vec3(-.5, .5, .7)))) + .4 * smoothstep(.96, .99, dot(normal, normalize(vec3(.75, .15, .65))));
    vec3 spec = vec3(1., .95, .88) * gl * (.08 + amb * .8);
    if (potZ > .75) { diffuseColor.rgb = vec3(.13, .08, .045); totalEmissiveRadiance = vec3(0.); }
    else if (potZ > .25) {
      diffuseColor.rgb = hue * .02 + .01;
      totalEmissiveRadiance = hue * (fr * .35 + .03 * (1. - potUv.y)) * g * potK * potG.x + spec * .6 + vec3(.5, .48, .45) * fr * amb * .3;
    } else {
      float t = potUv.y;
      float sw = texture2D(s2Noise, vec2(vS2W.x + vS2W.z, vS2W.y - potT * .08) * 1.6).g;
      float men = smoothstep(.93, 1., t), foot = smoothstep(0., .3, t);
      vec3 deep = hue * hue * hue;
      vec3 e = mix(deep * .35, hue * hue * 1.1, nv * nv * nv) * (.6 + .6 * sw) * (.5 + .5 * foot) + hue * men * .25;
      totalEmissiveRadiance = e * g * g * 1.0 * potK * potG.x + deep * fr * .3 * g * potK + spec * .7;
      diffuseColor.rgb = deep * .1;
    } }`,
  }, { potK: K });
}

// Leaf cards: soft volume normals on both faces, light through the leaves, wind, and parting around bodies.
async function leafMat(v, atlas = 'leaves') {
  const map = await tex(atlas, true, false);
  const flat = !!v.flat || !!v.still;
  const m = lit({ map, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: flat ? 0.9 : 0.7 }, flat ? { lite: true, sss: 0.2, thin: 0, rim: 0 } : { lite: true, sss: 0.8, sssColor: '#c8e060', thin: 0.8, rim: 0.5 });
  m.name = 'pot_leaf';
  if (level >= 3) m.alphaToCoverage = true;
  const ground = v.swayH > 0;
  return extend(m, {
    vpars: 'uniform vec4 potW; uniform vec4 potG; uniform float potT; uniform vec4 s2Wind; uniform vec4 s2Push[4];',
    vbegin: `{
      mat4 sm = modelMatrix;
      #ifdef USE_INSTANCING
      sm = modelMatrix * instanceMatrix;
      #endif
      vec3 w = (sm * vec4(transformed, 1.)).xyz;
      float hgt = max(transformed.y, 0.);
      float k = ${ground ? 'clamp(hgt / potW.y, 0., 1.3)' : 'clamp(hgt * .08, 0., 1.2) + .3'};
      float ph = dot(w.xz, vec2(.23, .17)), ws = min(s2Wind.z, 3.) * potG.z;
      float gust = .6 + .5 * sin(potT * .8 + ph * .3);
      vec2 d = s2Wind.xy * (gust + .4 * sin(potT * 2.1 + ph)) * potW.x * ws * k;
      vec3 dw = vec3(d.x, 0., d.y) + vec3(sin(potT * 5. + w.x * 2.3 + w.y), sin(potT * 4.3 + w.z * 2.1), cos(potT * 4.7 + w.y * 3. + w.x)) * .018 * ws * k;
      ${ground ? 'for (int i = 0; i < 4; i++) { vec4 b = s2Push[i]; if (b.w <= 0.) continue; vec2 o = w.xz - b.xz; float l = length(o); float f = (1. - smoothstep(b.w * .4, b.w + .5, l)) * step(abs(w.y - b.y), 1.5); dw.xz += o / max(l, .01) * f * .35 * k; dw.y -= f * .2 * k; }' : ''}
      transformed += inverse(mat3(sm)) * dw;
      ${v.fade ? `#ifdef USE_INSTANCING
      transformed *= 1. - smoothstep(potW.z * .75, potW.z, distance(sm[3].xyz, cameraPosition));
      #endif` : ''}
    }`,
    // Keep coverage in the distance, where mip levels thin the leaves out.
    color: `diffuseColor.rgb *= 1. - .25 * s2Env.y;
      ${level > 0 ? '{ vec2 tq = vMapUv * 2048.; float lod = max(0., .5 * log2(max(dot(dFdx(tq), dFdx(tq)), dot(dFdy(tq), dFdy(tq))))); diffuseColor.a *= 1. + min(lod, 5.) * .22; }' : ''}
      ${atlas === 'leaves2' && !flat ? '{ float hv = texture2D(s2Noise, vS2W.xz * .017 + vS2W.y * .01).r; diffuseColor.rgb *= mix(vec3(.9, 1., 1.05), vec3(1.12, 1.03, .85), hv); }' : ''}`,
    rough: 'roughnessFactor = mix(roughnessFactor, .4, s2Env.y * .7);',
    normal: 'normal = normalize(vNormal);',
    // Inner leaves, painted darker, also take less sky light.
    emit: atlas === 'leaves2' && !flat ? '#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )\n{ float sh = clamp(vColor.g, 0., 1.); s2Occ = mix(.65, 1., smoothstep(.3, 1., sh)); s2Thin *= mix(.5, 1.2, sh); }\n#endif' : '',
  }, { potW: u(new THREE.Vector4(flat ? 0 : v.sway ?? 0.05, v.swayH || 1, v.fade || 0, 0)) });
  if (flat) m.polygonOffset = true, m.polygonOffsetFactor = -1, m.polygonOffsetUnits = -2;
}

// Flowing, glowing liquid for pours, pipes and floods. UV v runs along the flow.
// userData.F.potF: speed, scale, glow, edge fade.
export function flowMat(o = {}) {
  const m = lit({ vertexColors: !!o.vc, color: o.color ?? 0xffffff, roughness: 0.15, side: o.side ? THREE.DoubleSide : THREE.FrontSide, transparent: !!o.opacity || !!o.edge, opacity: o.opacity ?? 1, emissive: full ? 0 : (o.color ?? 0x604080) }, { lite: true, rim: 0 });
  m.name = 'pot_flow';
  const F = (m.userData.F = { potF: u(new THREE.Vector4(o.speed ?? 1.5, o.scale ?? 0.6, o.glow ?? 1.6, o.edge ?? 0)), potC: u(new THREE.Color(o.color2 ?? 0xffffff)) });
  return extend(m, {
    vpars: 'varying vec2 potUv;', vbegin: 'potUv = uv;',
    fpars: 'varying vec2 potUv; uniform vec4 potF; uniform vec3 potC; vec3 potN;',
    color: `{ vec2 q = potUv * potF.y; q.y -= potT * potF.x * potF.y;
      potN = texture2D(s2Noise, q).rgb * .6 + texture2D(s2Noise, q * vec2(2.3, 1.7) + vec2(.3, -potT * potF.x * potF.y * .7)).gbr * .4;
      ${o.edge ? 'diffuseColor.a *= smoothstep(0., potF.w, min(potUv.x, 1. - potUv.x) + (potN.g - .5) * .3);' : ''} }`,
    normal: 'normal = normalize(normal + (potN - .5) * .5);',
    emit: `{ float c = smoothstep(.35, .7, potN.r), b = smoothstep(.62, .7, potN.b);
      float fr = pow(1. - saturate(abs(dot(normal, normalize(vViewPosition)))), 3.);
      vec3 base = diffuseColor.rgb;
      totalEmissiveRadiance = mix(base * .6, mix(base, potC, .35) * 1.3, c) * potF.z * potG.x * (1. + b * .6) + mix(base, vec3(1.), .5) * fr * .5 * potF.z;
      diffuseColor.rgb *= .2; }`,
  }, F);
}

// The surface of a simmering vat. UV runs outward from the centre in v (0..1) and around in u.
export function brewMat(o = {}) {
  const m = lit({ vertexColors: o.vc ?? true, color: o.color ?? 0xffffff, roughness: 0.2, emissive: full ? 0 : 0x406040 }, { lite: true, rim: 0 });
  m.name = 'pot_brew';
  const K = (m.userData.K = u(o.glow ?? 1));
  m.userData.reactive = 0.3;
  return extend(m, {
    vpars: 'varying vec2 potUv;', vbegin: 'potUv = uv;',
    fpars: 'varying vec2 potUv; uniform float potK; vec3 potN; float potR;',
    color: `{ vec2 p = potUv - .5; potR = length(p) * 2.; float a = atan(p.y, p.x) + potT * .25 + potR * 2.5;
      vec2 q = vec2(cos(a), sin(a)) * potR * .9;
      potN = texture2D(s2Noise, q * .7).rgb * .55 + texture2D(s2Noise, q * 1.9 + vec2(potT * .03, 0.)).gbr * .45; }`,
    normal: 'normal = normalize(normal + (potN - .5) * .35);',
    emit: `{ vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.3, .6, .1)); c = max(mix(vec3(l), c, 1.1), 0.);
      float sw = smoothstep(.36, .7, potN.r), bub = smoothstep(.68, .76, potN.b);
      float rim = smoothstep(.82, 1., potR);
      vec3 e = c * (.3 + .85 * sw) * (1.15 - .5 * potR) + mix(c, vec3(1.), .45) * (bub * .45 + rim * .3 * (.5 + potN.g));
      totalEmissiveRadiance = e * potG.x * potK; diffuseColor.rgb *= .1; }`,
  }, { potK: K });
}
