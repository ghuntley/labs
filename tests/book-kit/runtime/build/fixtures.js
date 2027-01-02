// Lights and effects carried by props.
import * as THREE from '../three.js';
import { TUNING, tier } from './tuning.js';
import { color } from './materials.js';

const weight = l => (l.priority || 1) * (l.intensity ?? 5) * (l.size ? Math.min(4, l.size[0] * l.size[1]) : 1);

function normalise(l) {
  const d = { ...l };
  if (d.type === 'rect') d.type = 'area';
  if (d.type === 'tube' && d.to) {
    const a = new THREE.Vector3(...d.pos), b = new THREE.Vector3(...d.to), ax = b.clone().sub(a);
    d.length = ax.length(); d.axis = ax.normalize().toArray(); d.pos = a.add(b).multiplyScalar(0.5).toArray();
  }
  return d;
}

export function makeLights(engine, list, o = {}) {
  const kit = !!engine.impl?.addLight, full = kit && engine.impl.mode?.lighting !== 'host';
  const max = o.max ?? tier(full ? TUNING.maxKitLights : TUNING.maxLights, engine.q), maxSh = tier(full ? TUNING.maxKitShadowLights : TUNING.maxShadowLights, engine.q), k = o.scale ?? 1;
  const chosen = list.filter(l => (l.intensity ?? 5) > 0).sort((a, b) => weight(b) - weight(a)).slice(0, max);
  const out = []; let sh = 0;
  const add = kit ? d => (engine.addLight ? engine.addLight(d) : engine.impl.addLight(d)) : null;
  for (const l of chosen) {
    const d = normalise(l); d.intensity = (d.intensity ?? 5) * k;
    const shadow = !!d.shadow && sh < maxSh; if (shadow) sh++;
    if (add) {
      const w = { ...d, shadow: shadow ? 'static' : false };
      if (d.follow) { w.offset = d.pos; w.pos = [0, 0, 0]; }   // the engine adds offset and pos, then applies the followed transform
      delete w.to; out.push({ ...d, handle: add(w) }); continue;
    }
    const c = color(d.color); let L;
    const range = d.range || 12;
    if (d.type === 'spot') { L = new THREE.SpotLight(c, d.intensity, range, d.angle ?? 0.6, d.penumbra ?? 0.5, 2); }
    else if (d.type === 'area') {
      const [w, h] = d.size || [1, 1]; L = new THREE.SpotLight(c, d.intensity * w * h, range, 1.4, 1, 2);
    } else L = new THREE.PointLight(c, d.intensity, range, 2);
    L.position.fromArray(d.pos);
    if (L.target) { L.target.position.fromArray(d.pos).add(new THREE.Vector3(...(d.dir || [0, -1, 0]))); }
    if (shadow && engine.q.shadow) { L.castShadow = true; L.shadow.mapSize.set(1024, 1024); L.shadow.bias = -0.002; L.shadow.normalBias = 0.02; L.shadow.camera.near = 0.05; L.shadow.camera.far = range; }
    const parent = d.follow || o.parent || engine.scene; parent.add(L); if (L.target) parent.add(L.target);
    out.push({ ...d, handle: { light: L, remove() { L.removeFromParent(); L.target?.removeFromParent(); L.dispose?.(); } } });
  }
  return { list: out, dispose() { for (const l of out) l.handle?.remove?.(); out.length = 0; } };
}

export function makeFx(engine, list, parent) {
  const fx = engine.services.fx, hs = [];
  if (fx) for (const f of list.slice(0, tier(TUNING.maxFx, engine.q))) {
    const { name, target, ...o } = f;
    try {
      const h = target ? fx.attach?.(name, target, o) : fx.spawn?.(name, { ...o, pos: parent ? new THREE.Vector3(...o.pos).applyMatrix4(parent.matrixWorld).toArray() : o.pos });
      if (h) hs.push(h);
    } catch (e) { /* unknown effect names are skipped */ }
  }
  return { list: hs, dispose() { for (const h of hs) (h.stop || h.dispose || h.remove)?.call(h); hs.length = 0; } };
}
