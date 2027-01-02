// cast: drawing hooks. See tests/the-dark-forest/tools/README.md.
import * as THREE from '../../gfx/three.js';
import { dress } from '../../cast.js';
import { prepare, trim } from '../../gfx/actors.js';
import { setLod, LOD, tier, castLight } from './person.js';

export const build = {};
export const models = {};
export const surfaces = {};
export const modes = {};
export const ground = {};
export async function init(v) {}
export function needs(v, g, n) {}
export async function fetch(v, g) {
  const b = g.beat, jobs = new Map();
  const want = (id, cheap) => { const d = dress(id, b); if (d.costume || cheap) jobs.set(`${d.body}|${d.costume}|${cheap}`, [d.body, d.costume, cheap]); };
  for (const a of v.castOf(g)) want(a.id, false);
  for (const c of g.m.L.crowd) want(c.model, true);
  await Promise.all([...jobs.values()].map(j => prepare(...j)));
}
const each = (v, fn) => { for (const f of v.figs?.values() || []) if (f.def.cast) fn(f); for (const e of v.crowd || []) if (e.f.def.cast) fn(e.f); };
export function setup(v, g) {
  const L = v.L, out = !L.indoor && !L.float && !L.space;
  each(v, f => { f.wind = out ? Math.min(1.5, (v.sc.env?.wind ?? 1) * 0.6) : 0; });
  trim([2, 4, 6, 10][tier()]);
}
export function handle(v, e) {}
export function cue(v, c, again) {}
export function relit(v, env, look) {}
export function update(v, dt, t) {}
const _p = new THREE.Vector3();
export function frame(v, dt) {
  const cam = v.R.cam, zoom = Math.min(1.6, Math.max(0.3, Math.tan((cam.fov * Math.PI) / 360) / 0.466)), o = v.opts || {};
  castLight.uFlashK.value = o.flash ?? 1;
  each(v, f => {
    f.motion = o.motion ?? 1;
    const d = _p.copy(f.root.position).setY(f.root.position.y + f.height * 0.8).distanceTo(cam.position) * zoom;
    const h = 1.1, l = f.lod;
    let n = d < LOD[0] * (l > 0 ? 1 / h : 1) ? 0 : d < LOD[1] * (l > 1 ? 1 / h : 1) ? 1 : 2;
    if (f.o.crowd) n = Math.max(n, 1);
    setLod(f, n); f.faceLive = d < 12;
  });
}
export function clear(v) {}
