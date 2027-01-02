// Refinements for the streets, the title and the Midnight Shift. See tests/dark-city/ACTS.md.
import title from './title.js';
import goodwinSt from './goodwin.js';
import goodwins from './scenes/goodwins.js';

export default { sets: { title, goodwinSt }, dress: {}, scenes: { ...goodwins } };
