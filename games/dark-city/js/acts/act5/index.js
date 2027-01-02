// Refinements for the streets, the title and the Midnight Shift. See tests/dark-city/ACTS.md.
import title from './title.js';
import goodwinSt from './goodwin.js';
import district from './district.js';
import goodwins from './scenes/goodwins.js';

export default { sets: { title, goodwinSt, district }, dress: {}, scenes: { ...goodwins } };
