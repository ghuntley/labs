// land: drawing hooks. See tests/the-dark-forest/tools/README.md.
import { CRAWL } from './crawl.js';
import { FOREST } from './forest.js';

export const build = {};
export const models = {};
export const surfaces = {};
export const modes = { crawl: CRAWL, forest: FOREST };
export const ground = {};
export async function init(v) {}
export function needs(v, g, n) {}
export async function fetch(v, g) {}
export function setup(v, g) {}
export function handle(v, e) {}
export function cue(v, c, again) {}
export function relit(v, env, look) {}
export function update(v, dt, t) {}
export function frame(v, dt) {}
export function clear(v) {}
