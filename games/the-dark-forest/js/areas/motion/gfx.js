// motion: drawing hooks. See tests/the-dark-forest/tools/README.md.
import { loadMore } from '../../gfx/motion.js';
export const build = {};
export const models = {};
export const surfaces = {};
export const modes = {};
export const ground = {};
export async function init(v) {}
export function needs(v, g, n) {}
export async function fetch(v, g) {
  // the extra takes are fetched alongside; until they arrive the core library stands in
  if (v.R.level !== 'min' && v.castOf(g).length + g.m.L.crowd.length) { const p = loadMore(); if (v.R.fixed) await p; }
}
export function setup(v, g) {}
export function handle(v, e) {}
export function cue(v, c, again) {}
export function relit(v, env, look) {}
export function update(v, dt, t) {}
export function frame(v, dt) {}
export function clear(v) {}
