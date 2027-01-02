// Surfaces, dressing names and atlas cells declared per set by the texture scripts (texlib.declare).
import subway from './subway.js';
import street from './street.js';
import tenement from './tenement.js';
import hotel from './hotel.js';
import city from './city.js';
import sewer from './sewer.js';

const all = [subway, street, tenement, hotel, city, sewer];
const join = k => Object.assign({}, ...all.map(a => a[k]));
export const EXTRA = { surface: join('surface'), dress: join('dress'), cells: join('cells'), atlas: new Set(all.flatMap(a => a.atlas || [])) };
// Atlases keep their detail on lower tiers.
export const isAtlas = n => n === 'decal' || n === 'signs' || n.startsWith('scan_') || EXTRA.atlas.has(n);
