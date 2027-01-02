// Fairy-tale friends, creatures and hand props. See README.md.
import { who } from '../core/ids.js';
import { SOCKETS } from '../core/rig.js';
import { standIn } from '../app/standin.js';
import { createLibrary } from './runtime/library.js';
import { LIGHT } from './runtime/shade.js';
import { TUNE } from './runtime/tuning.js';
import { SKELS, LOOKS } from './looks.js';
import { STYLE } from './style.js';
import { createProps } from './props.js';
import { animate } from './anim/index.js';

const defs = {};
function defOf(ref) {
  const w = who(ref); let key = `${w.id}:${w.look}`;
  if (!LOOKS[key]) key = `${w.id}:${w.def.looks[0]}`;
  if (!LOOKS[key]) return [null, null];
  if (!defs[key]) {
    const L = LOOKS[key], st = { ...(STYLE[w.id] || {}), ...(STYLE[key] || {}) };
    defs[key] = { ...L, ...st, bones: SKELS[L.b], face: { ...(L.face || {}), ...(st.face || {}) }, eyes: L.eyes && { ...L.eyes, ...(st.eyes || {}) } };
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

export async function createBeasts(R) {
  const hook = hostHook(R);
  const lib = createLibrary(R, {
    base: 'assets/beasts/', sockets: SOCKETS, hook,
    fallback(fig) { const s = standIn(`${fig.id}:${fig.look}`); fig.root.add(s.root); },
  });
  const props = createProps(R, lib);
  if (R?.renderer) props.load();   // nearly every chapter holds something
  return {
    lib, light: LIGHT, tuning: TUNE,
    has: ref => !!defOf(ref)[0],
    looks: () => Object.keys(LOOKS),
    async preload(refs) { await Promise.allSettled([props.load(), ...(refs || []).map(r => { const [k, d] = defOf(r); return k && lib.load(k, d); })]); },
    // Synchronous. A look that was not preloaded gets its true skeleton now and its meshes when they arrive.
    create(ref, o = {}) {
      const [k, d] = defOf(ref); if (!k) return standIn(ref, o);
      const fig = lib.create(k, d, o);
      if (d.coats) fig.uniforms.uCoat.value.set(d.coats[Math.abs(Math.floor(o.seed ?? 0)) % d.coats.length]);
      animate(fig, d, o, R); return fig;
    },
    // o (optional): { char, look, height, socket } of the holder.
    prop: (id, o = {}) => props.make(id, o || {}),
    ready: () => Promise.all([lib.ready(), props.ready()]).then(() => {}),
    trim() { lib.trim(); props.trim(); },
  };
}
