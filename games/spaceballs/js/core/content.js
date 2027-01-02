// Everything playable, gathered from the modules that provide it.
import { CHAPTERS, chapter } from './chapters.js';
import * as shared from '../sets/index.js';
import * as fleet from '../fleet/index.js';
import * as play from '../play/index.js';
import { arena } from '../play/demo.js';
import * as runaway from '../acts/runaway/index.js';
import * as vega from '../acts/vega/index.js';
import * as city from '../acts/city/index.js';
import * as maid from '../acts/maid/index.js';
import * as fxIds from '../fx/ids.js';
import * as audioIds from '../audio/ids.js';
import * as animIds from '../anim/meta.js';
import * as castIds from '../cast/ids.js';
import * as stage from '../stage/index.js';
import { LINES } from '../lines/index.js';

export const studio = { look: 'studio', bounds: [-8, -8, 8, 8], room: [-8, 0.2, -8, 8, 5, 8], marks: { a: [1, 0, 0, -1.57], b: [-1, 0, 0, 1.57], mid: [0, 0, 0, 0] }, shots: { est: { pos: [0, 2, -6], at: [0, 1.2, 2], fov: 50 } } };
const mods = [shared, fleet, play, runaway, vega, city, maid];
const merge = k => Object.assign({}, ...mods.map(m => m[k] || {}));
const extra = {};
for (const m of [...mods, fxIds, audioIds, animIds, castIds]) for (const [k, l] of Object.entries(m.extra || {})) (extra[k] ||= []).push(...l);
const sets = { studio, arena, ...merge('sets') }, models = merge('models');
const over = (a = {}, b) => { const o = { ...a, ...b }; for (const k of ['marks', 'props', 'shots', 'variants', 'st']) if (a[k] && b[k]) o[k] = { ...a[k], ...b[k] }; return o; };
for (const [id, s] of Object.entries(stage.sets || {})) sets[id] = typeof s === 'function' ? s(sets[id]) : over(sets[id], s);
for (const [id, m] of Object.entries(stage.models || {})) models[id] = over(models[id], m);
for (const [k, l] of Object.entries(stage.extra || {})) (extra[k] ||= []).push(...l);
export const content = { sets, models, plays: merge('plays'), extra };
const loaders = merge('chapters');
export const hasChapter = id => !!loaders[id];
export async function loadChapter(id) {
  const [ch, lines, common] = await Promise.all([loaders[id](), LINES[id] ? LINES[id]() : {}, LINES.common ? LINES.common() : {}]);
  return { ch: { ...chapter(id), ...ch, id }, lines: { ...common, ...lines } };
}
export { CHAPTERS };
