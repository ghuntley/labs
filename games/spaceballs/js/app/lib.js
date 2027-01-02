// Every view module, gathered.
import { screens } from './screens.js';
import * as shared from '../sets/view.js';
import * as fleet from '../fleet/view.js';
import * as play from '../play/view.js';
import * as runaway from '../acts/runaway/view.js';
import * as vega from '../acts/vega/view.js';
import * as city from '../acts/city/view.js';
import * as maid from '../acts/maid/view.js';
const mods = [{ screens }, shared, fleet, { plays: play.views }, runaway, vega, city, maid];
const merge = k => Object.assign({}, ...mods.map(m => m[k] || {}));
export const lib = { sets: merge('sets'), models: merge('models'), screens: merge('screens'), plays: merge('plays'), preload: (m, V) => Promise.all(mods.map(x => x.preload?.(m, V))) };
