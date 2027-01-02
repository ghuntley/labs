// Materials for act 2's models. Most come from the shared library; the rest are standard materials
// extended through the renderer's hooks.
import * as THREE from '../../../vendor/three.module.min.js';
import { MATDEFS } from './matdefs.js';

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
  return R.extend(m, { ...code, fpars: HEAD + (code.fpars || '') }, { ...G, ...uni });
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
    return R.shade(m, hints);
  }
  return special(d.x, v);
}

async function special(x, v) {
  const gain = { potK: u(v.glow ?? 1) };
  switch (x) {
    case 'glow': case 'lamp': {
      const m = lit({ vertexColors: true, roughness: 0.4, emissive: full ? 0x000000 : 0x806040 });
      m.name = 'pot_' + x;
      return extend(m, { fpars: 'uniform float potK;', emit: `totalEmissiveRadiance = diffuseColor.rgb * ${x === 'glow' ? '3.0 * potG.x' : '1.6 * potG.y'} * potK; diffuseColor.rgb *= .2;` }, gain);
    }
    case 'glass': return glassMat(v);
    case 'potion': return potionMat(v);
    case 'flow': return flowMat({ vc: true, ...v });
    case 'leaf': return leafMat(v);
    case 'deco': case 'decolit': {
      const map = await tex('deco', true, false);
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
  return extend(m, { fpars: 'uniform float potK;', emit: `{
    float fr = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.);
    float sw = texture2D(s2Noise, vS2W.xy * 1.3 + vS2W.z * .9 + vec2(0., -potT * .12)).g;
    totalEmissiveRadiance = diffuseColor.rgb * 1.5 * potG.x * potK * (.6 + .8 * sw) + mix(diffuseColor.rgb, vec3(1.), .5) * fr * .6 * min(potK, 1.5);
    diffuseColor.rgb *= .25; }` }, { potK: K });
}

// Leaf cards: soft volume normals on both faces, light through the leaves, wind, and parting around bodies.
async function leafMat(v) {
  const map = await tex('leaves', true, false);
  const m = lit({ map, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 }, { lite: true, sss: 0.8, sssColor: '#c8e060', thin: 0.8, rim: 0.5 });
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
    }`,
    color: 'diffuseColor.rgb *= 1. - .25 * s2Env.y;',
    rough: 'roughnessFactor = mix(roughnessFactor, .4, s2Env.y * .7);',
    normal: 'normal = normalize(vNormal);',
  }, { potW: u(new THREE.Vector4(v.sway ?? 0.05, v.swayH || 1, 0, 0)) });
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
