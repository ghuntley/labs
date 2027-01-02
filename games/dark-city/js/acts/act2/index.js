// Refinements for act 2: the sets of the middle of the film and the staging of chapters 8 to 14.
// See tests/dark-city/ACTS.md for the contract.
import chamber from './sets/chamber.js';
import goodwin from './sets/goodwin.js';
import midnight from './sets/midnight.js';
import council_ from './scenes/council.js';
import goodwins_ from './scenes/goodwins.js';
import midnight_ from './scenes/midnight.js';

export default {
  sets: { chamber, goodwin, midnight },
  dress: {  },
  scenes: { ...council_, ...goodwins_, ...midnight_ },
  images: {},
  extra: [],
};
