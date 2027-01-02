// Lead characters of Shrek 2. See README.md.
import { who } from '../core/ids.js';
import { SOCKETS } from '../core/rig.js';
import { standIn } from '../app/standin.js';
import { createLibrary } from './runtime/library.js';
import { LIGHT } from './runtime/shade.js';
import { TUNE } from './runtime/tuning.js';
import { SKELS, LOOKS } from './looks.js';
import { STYLE } from './style.js';
import { PROXIES } from './proxies.js';
import { unpackProxy } from './runtime/proxy.js';
import { VISEME_KEYS, LEGACY } from './runtime/face.js';

const defs = {};
function defOf(ref) {
  const w = who(ref); let key = `${w.id}:${w.look}`;
  if (!LOOKS[key]) key = `${w.id}:${w.def.looks[0]}`;
  if (!LOOKS[key]) return [null, null];
  if (!defs[key]) {
    const L = LOOKS[key], st = { ...(STYLE[w.id] || {}), ...(STYLE[key] || {}) };
    defs[key] = { ...L, ...st, bones: SKELS[L.b], face: { ...(L.face || {}), ...(st.face || {}) }, eyes: L.eyes && { ...L.eyes, ...(st.eyes || {}) }, proxy: PROXIES[key] && unpackProxy(PROXIES[key]) };
  }
  return [key, defs[key]];
}

// Hands rim, fill and bounce light to the game renderer when it offers them.
export function hostHook(R) {
  if (!R?.extend || !R.shade || !R.uniforms?.s2Rim) return null;
  return m => {
    const d = m.userData; if (!d.castPost) return m;
    d.hosted = true; m.defines = { ...(m.defines || {}), CAST_HOST: '' };
    if (d.eye) d.cast.uFill = R.uniforms.s2Fill || d.cast.uFill;
    R.shade(m, { character: true, kind: 'character', rim: d.eye ? 0 : 1, fill: d.eye ? 0.5 : 1 });
    R.extend(m, { pre: d.castPre || '', light: d.castPost });
    return m;
  };
}

export async function createCast(R) {
  const lib = createLibrary(R, {
    base: 'assets/cast/', sockets: SOCKETS, hook: hostHook(R),
    fallback(fig) { const s = standIn(`${fig.id}:${fig.look}`); fig.root.add(s.root); },
  });
  return {
    lib, light: LIGHT, tuning: TUNE, visemes: { keys: VISEME_KEYS, legacy: LEGACY },
    has: ref => !!defOf(ref)[0],
    looks: () => Object.keys(LOOKS),
    async preload(refs) { await Promise.allSettled((refs || []).map(r => { const [k, d] = defOf(r); return k && lib.load(k, d); })); },
    // Synchronous. A look that was not preloaded gets its true skeleton now and its meshes when they arrive.
    create(ref, o = {}) { const [k, d] = defOf(ref); return k ? lib.create(k, d, o) : standIn(ref, o); },
    ready: () => lib.ready(),
    trim() { lib.trim(); },
  };
}
