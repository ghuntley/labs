// Anchors, colliders and floors of each set, fetched as needed.
import { asset } from './rev.js';
const cache = {};
let reader = async name => { const r = await fetch(asset(`layouts/${name}.json`)); if (!r.ok) throw new Error(`No layout for set ${name}`); return r.json(); };
export const setReader = fn => { reader = fn; };
export async function layout(name) {
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`Bad set name ${name}`);
  return (cache[name] ||= await reader(name));
}
export async function layoutsFor(ch) {
  const out = {}; await Promise.all([...new Set(ch.scenes.map(s => s.set))].map(async n => { out[n] = await layout(n); })); return out;
}
