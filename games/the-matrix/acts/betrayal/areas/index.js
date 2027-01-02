// Data owned by each area of act 3. Pure, so tests and the simulation can read it.
import * as city from './city.js';
import * as home from './home.js';
import * as hotel from './hotel.js';
import * as cavity from './cavity.js';
import * as shop from './shop.js';

export const AREAS = { city, home, hotel, cavity, shop };
export const AREA_OF = { alley: 'city', drive: 'city', tenement: 'city', streets: 'city', oracle: 'home', stairs: 'hotel', eighth: 'hotel', walls: 'cavity', tvshop: 'shop' };
const merge = k => Object.assign({}, ...Object.values(AREAS).map(a => a[k] || {}));
export const SHAFTS = merge('shafts'), DRESSING = merge('dressing'), MOOD = merge('mood');
