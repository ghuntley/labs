// Every view module, gathered.
import { screens } from './screens.js';
import * as shared from '../sets/view.js';
import * as fleet from '../fleet/view.js';
import * as play from '../play/view.js';
import * as runaway from '../acts/runaway/view.js';
import * as vega from '../acts/vega/view.js';
import * as city from '../acts/city/view.js';
import * as maid from '../acts/maid/view.js';
import * as stage from '../stage/view.js';
const mods = [{ screens }, shared, fleet, { plays: play.views }, runaway, vega, city, maid];
const merge = k => Object.assign({}, ...mods.map(m => m[k] || {}));
const sets = merge('sets');
for (const [id, fn] of Object.entries(stage.sets || {})) { const was = sets[id]; sets[id] = (B, def) => fn(B, def, was); }
export const lib = { sets, models: { ...merge('models'), ...stage.models }, screens: { ...merge('screens'), ...stage.screens }, plays: { ...merge('plays'), ...stage.plays },
  dress: stage.dress || {}, shape: stage.shape, preload: (m, V) => Promise.all([...mods, stage].map(x => x.preload?.(m, V))) };
