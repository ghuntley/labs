// Built-in gpu material families.
import * as THREE from '../three.gpu.js';
import { uniform, vec3 } from '../tsl.js';
import { defineFamily, defineFallback } from './lighting.js';
import { FALLBACKS } from './fallback/families.js';
import { surfaceBackend } from './fallback/surface.js';
import { lit } from './material.js';
import { EFFECTS } from './effects.js';
import { rgb } from '../core/descriptors.js';

function unlit(p, engine, emissive) {
  const base = new THREE.Color().setRGB(...rgb(p.emissive ?? p.color ?? [1, 1, 1])); let gain = emissive ? p.intensity ?? p.emissiveIntensity ?? 4 : p.intensity ?? 1;
  const g = uniform(new THREE.Vector3(base.r, base.g, base.b).multiplyScalar(gain));
  const m = lit(engine, { map: p.map || null, color: [1, 1, 1], transparent: !!p.transparent || (p.opacity ?? 1) < 1, opacity: p.opacity ?? 1, side: p.side ?? (p.double ? THREE.DoubleSide : THREE.FrontSide),
    vertexColors: !!p.vertexColors, depthWrite: p.depthWrite ?? true, alphaTest: p.alphaTest || 0, ...(p.blending !== undefined ? { blending: p.blending } : {}) },
  { unlit: true, fog: p.fog !== false, castShadow: p.castShadow, uniforms: { _gain: g }, surface(s) { s.albedo = vec3(s.albedo).mul(g); } });
  if (emissive) m.userData.emit = p.emit === false ? [0, 0, 0] : [base.r * gain * 0.5, base.g * gain * 0.5, base.b * gain * 0.5];
  const kit = m.userData.kit, set = kit.set, get = kit.get;
  kit.set = (n, v) => {
    if (n === 'color' || n === 'emissive') base.setRGB(...rgb(v)); else if (n === 'intensity' || n === 'emissiveIntensity') gain = v; else return set(n, v);
    g.value.set(base.r, base.g, base.b).multiplyScalar(gain); return kit;
  };
  kit.get = n => (n === 'intensity' ? gain : get(n));
  return m;
}

export function registerFamilies(owner) {
  for (const [n, f] of Object.entries(EFFECTS)) defineFallback(n, f, true);
  for (const [n, f] of Object.entries(FALLBACKS)) defineFallback(n, f, n === 'forcefield');
  owner.impl.surfaceBackend = surfaceBackend;
  defineFamily('standard', (p, e) => lit(e, p));
  defineFallback('unlit', (p, e) => unlit(p, e, false), true);
  defineFallback('emissive', (p, e) => unlit(p, e, true), true);
}
