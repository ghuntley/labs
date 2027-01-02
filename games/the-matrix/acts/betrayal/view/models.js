// Models other sets can host through `btr-kit`, and the loader for the area modules that build them.
import { THREE, isFallback, kitScene, proto, dispose, retain } from './core.js';
import { addDecals } from './decals.js';
import { cat } from './cat.js';
export { cat };

const LOAD = { city: () => import('./areas/city.js'), home: () => import('./areas/home.js'), hotel: () => import('./areas/hotel.js'), cavity: () => import('./areas/cavity.js'), shop: () => import('./areas/shop.js') };
const GUEST = { 'neb-core': 'shop', lafayette: 'hotel' };
const loaded = new Map();
/** An area module, with its signs registered. */
export function area(name) {
  if (!loaded.has(name)) loaded.set(name, LOAD[name]().then(m => { if (m.decals) addDecals(m.decals); return m; }));
  return loaded.get(name);
}
async function find(kind) {
  // Hosted props mostly come from these two.
  for (const n of ['hotel', 'shop', 'city', 'home', 'cavity']) { const m = await area(n); if (m.kinds?.[kind]) return [n, m.kinds[kind]]; }
  return [null, null];
}

/** Rides along in shared sets as a temporary prop, drawing torches and head-worn props. */
async function guest(V) {
  const id = V.g?.setId, [A, { torches, cleared }] = await Promise.all([GUEST[id] ? area(GUEST[id]) : {}, import('./set.js')]);
  const release = retain(V), ends = [];
  const g = new THREE.Group(), S = { V, R: V.R, root: g, def: {}, q: V.q, ups: [], lights: [], t: 0, dim: 1, fb: isFallback(V.R), flash: V.settings?.flash ?? 1, guest: true, release, onDispose: f => ends.push(f) }, worn = new Map();
  torches(S); cleared(S);
  const room = S.fb ? [] : (V.R.sys?.lights?.list || []).filter(l => !l.temp && !l.fxOwned && !l.native);
  const kept = room.map(l => [l, l.intensity, l.distance]);
  g.userData.S = S;
  try { await A.guests?.[id]?.(S, { V, room, kept }); } catch (e) { release(); throw e; }
  let done = false;
  const end = () => { if (done) return; done = true; S.rig?.off(); S.extraDispose?.(); for (const f of ends) f(); for (const [l, i, d] of kept) { l.intensity = i; l.distance = d; } release(); dispose(g); for (const c of [...g.children]) if (c.isMxLight) c.remove(); };
  g.addEventListener('removed', end);
  setTimeout(() => { if (!g.parent) end(); }, 1000);
  g.userData.update = dt => {
    const G = V.g; if (!G) return; S.t += dt; S.g = G; for (const f of S.ups) f(dt, G);
    for (const a of G.actors.values()) {
      let w = worn.get(a);
      if (!a.data.wear) { if (w) w.visible = false; continue; }
      if (!a.visible) continue;
      const fig = V.figure(a); if (!fig) continue;
      if (!w) { w = A.worn?.[a.data.wear]?.(a.data.wear) || null; worn.set(a, w); }
      if (!w) continue;
      w.visible = true; const sock = fig.socket('head'); if (w.parent !== sock) sock.add(w);
    }
  };
  return g;
}

export async function kit(V, p) {
  const kind = p.data?.kind || p.kind;
  if (kind === 'guest') return guest(V);
  if (kind === 'wreck') { const o = await (await import('./wreck.js')).wreckage(V, p); o.addEventListener('removed', () => o.userData.dispose()); return o; }
  const [n, f] = await find(kind); return f ? hosted(V, n, K => f(K, p, V, null)) : new THREE.Group();
}
export async function sedan(V) { await area('city'); return hosted(V, 'city', K => proto(K, 'k_car')); }
/** A prop living in someone else's set keeps the kit loaded until it is removed. */
async function hosted(V, n, make) {
  const release = retain(V); let o;
  try { o = make(await kitScene(V, release, n)); } catch (e) { release(); throw e; }
  const end = () => { dispose(o); release(); };
  o.addEventListener('removed', end);
  // The shell drops props whose set went away while they loaded.
  setTimeout(() => { if (!o.parent) end(); }, 1000);
  return o;
}
