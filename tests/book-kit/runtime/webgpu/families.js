// Built-in gpu material families.
import { defineFamily, defineFallback } from './lighting.js';
import { FALLBACKS } from './fallback/families.js';
import { surfaceBackend } from './fallback/surface.js';
import { lit } from './material.js';
import { rgb } from './shared/desc.js';

export function registerFamilies(owner) {
  for (const [n, f] of Object.entries(FALLBACKS)) defineFallback(n, f);
  owner.impl.surfaceBackend = surfaceBackend;
  defineFamily('standard', (p, e) => lit(e, p));
  defineFamily('unlit', (p, e) => { const k = p.intensity ?? 1, c = rgb(p.color).map(x => x * k); return lit(e, { ...p, color: c }, { unlit: true, fog: p.fog !== false, castShadow: !!p.castShadow }); });
  defineFamily('emissive', (p, e) => {
    const c = rgb(p.emissive ?? p.color ?? [1, 1, 1]), k = p.emissiveIntensity ?? p.intensity ?? 4;
    const m = lit(e, { roughness: 0.4, ...p, color: p.base ?? [0.02, 0.02, 0.02], emissive: c, emissiveIntensity: k, map: p.emissiveMap ? p.map : null, emissiveMap: p.emissiveMap || p.map || null }, { castShadow: false });
    m.userData.emit = p.emit === false ? [0, 0, 0] : c.map(x => x * k);
    return m;
  });
}
