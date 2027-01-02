// Views for the rebuilt act sets and props.
// `sets[id](B, def, original)` replaces a set builder; `original(B, def)` builds the first version.
import vault from './sets/vault.js';
import temple, { urn } from './sets/temple.js';
import yard from './sets/yard.js';
import { or } from './models.js';

export const sets = { vault, temple, yard };
// `models[id](V, prop)` replaces or adds a model factory, including 'act/name' ids.
export const models = { 'vega/urn': or('vega/urn', urn) };
// `dress[id](B, def, out)` may add to any built set before B.finish(), and return { update, reset, dispose }.
export const dress = {};
// Stand-in for a prop that would otherwise be a plain shape. Return a factory (V, prop) or null.
export const shape = (V, prop) => null;
export const preload = (id, V) => null;
export const screens = {};
export const plays = {};
