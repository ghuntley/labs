// Refinements for act 2: the sets of the middle of the film and the staging of chapters 8 to 14.
// See tests/dark-city/ACTS.md for the contract.
import baths from './sets/baths.js';
import chamber from './sets/chamber.js';
import goodwin from './sets/goodwin.js';
import midnight from './sets/midnight.js';
import works from './sets/works.js';
import bathhouse_ from './scenes/bathhouse.js';
import council_ from './scenes/council.js';
import goodwins_ from './scenes/goodwins.js';
import laboratory_ from './scenes/laboratory.js';
import midnight_ from './scenes/midnight.js';

export default {
  sets: { baths, chamber, goodwin, midnight, works },
  dress: {  },
  scenes: { ...bathhouse_, ...council_, ...goodwins_, ...laboratory_, ...midnight_ },
  images: {},
  extra: [],
};
