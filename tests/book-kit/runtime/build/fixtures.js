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

// True when every stand-in flame in `geom` has an effect beside it. Dense clusters carry effects on only some candles.
export function flamesCovered(geom, list, matrix = null) {
  const G = geom.userData.groups || [], P = geom.attributes.position, idx = geom.index?.array, v = new THREE.Vector3();
  const reach = list.map(f => ({ p: f.pos, r: (f.name === 'candle' ? TUNING.flameReachM : 1) * Math.max(1, f.scale || 1) })).filter(f => f.p);
  for (const g of geom.groups) {
    if (!G[g.materialIndex]?.params?.flame) continue;
    for (let i = g.start; i < g.start + g.count; i += 3) {
      v.fromBufferAttribute(P, idx ? idx[i] : i); if (matrix) v.applyMatrix4(matrix);
      if (!reach.some(({ p, r }) => (v.x - p[0]) ** 2 + (v.y - p[1]) ** 2 + (v.z - p[2]) ** 2 < r * r)) return false;
    }
  }
  return true;
}

// Hands flames to the fx module, all or none: stand-in flames stay unless fx has a finished effect for each and the tier can afford them.
export function makeFx(engine, list, parent, o = {}) {
  const fx = engine.services.fx, hs = [], none = { list: hs, dispose() {} };
  if (!fx || !list.length || list.length > (o.max ?? tier(TUNING.maxFx, engine.q))) return none;
  const ready = n => { if (!fx.info) return true; const i = fx.info(n); return !!i && i.ready !== false; };
  if (!list.every(f => ready(f.name))) return none;
  const end = () => { for (const h of hs) (h.stop || h.dispose || h.remove)?.call(h); hs.length = 0; };
  for (const f of list) {
    const { name, target, ...k } = f;
    k.light ??= false;   // props and scenes carry their own lights
    let h = null;
    try {
      h = target ? fx.attach?.(name, target, k) : fx.spawn?.(name, { ...k, pos: parent ? new THREE.Vector3(...k.pos).applyMatrix4(parent.matrixWorld).toArray() : k.pos });
    } catch (e) { /* unknown effect names are skipped */ }
    if (!h || h.alive === false) { end(); return none; }
    hs.push(h);
  }
  return { list: hs, dispose: end };
}
