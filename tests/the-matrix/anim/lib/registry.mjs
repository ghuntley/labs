// Clip registry used by the clip definition modules.
import { CLIPS } from '../../../../games/the-matrix/core/vocab.js';
export { CLIPS };
export const DEFS = {};
let group = 'misc';
export const section = g => { group = g; };

// def(name, build, meta). build(m) returns a Seq, where m = {dur, hits, hit, ...defaults}.
// meta may override dur/hits/loop/hold/upper and add fields for CLIP_META.
export function def(name, build, meta = {}) {
  if (DEFS[name]) throw new Error('duplicate clip ' + name);
  const base = CLIPS[name] || { dur: 1, loop: false, hold: false, upper: false, root: false, hits: [] };
  const m = { ...base, hits: [...base.hits], ...meta };
  m.hit = m.hits[0] ?? m.dur * 0.4;
  DEFS[name] = { name, group, build, m, extra: !CLIPS[name] };
}
// Hidden variant used only by the runtime (not listed in CLIP_META).
export function variant(name, build, meta = {}) { def(name, build, { ...meta, hidden: true }); }
