// Refinements for the streets, the title and the Midnight Shift. See tests/dark-city/ACTS.md.
import title from './title.js';
import goodwinSt from './goodwin.js';
import district from './district.js';
import avenue from './avenue.js';
import alley from './alley.js';
import goodwins from './scenes/goodwins.js';
import drives from './scenes/drives.js';
import tail from './scenes/alley.js';

// Every shot in these scenes is composed by hand, so the shared camera is asked to leave the framing alone.
const scenes = {};
for (const [id, fn] of Object.entries({ ...goodwins, ...drives, ...tail })) scenes[id] = sc => ({ ...fn(sc), keepFrames: true });

export default { sets: { title, goodwinSt, district, avenue, alley }, dress: {}, scenes };
