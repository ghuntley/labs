// Refinements for act 2: the sets of the middle of the film and the staging of chapters 8 to 14.
// See tests/dark-city/ACTS.md for the contract.
import baths from './sets/baths.js';
import chamber from './sets/chamber.js';
import eddie from './sets/eddie.js';
import goodwin from './sets/goodwin.js';
import home from './sets/home.js';
import midnight from './sets/midnight.js';
import stairwell from './sets/stairwell.js';
import works from './sets/works.js';
import bathhouse_ from './scenes/bathhouse.js';
import council_ from './scenes/council.js';
import goodwins_ from './scenes/goodwins.js';
import homecoming_ from './scenes/homecoming.js';
import laboratory_ from './scenes/laboratory.js';
import midnight_ from './scenes/midnight.js';
import walenski_ from './scenes/walenski.js';

export default {
  sets: { baths, chamber, eddie, goodwin, home, midnight, stairwell, works },
  dress: {  },
  scenes: { ...bathhouse_, ...council_, ...goodwins_, ...homecoming_, ...laboratory_, ...midnight_, ...walenski_ },
  images: {},
  extra: [],
};
