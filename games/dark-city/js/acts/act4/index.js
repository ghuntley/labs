// Refinements for act 4. See contract in tests/dark-city/ACTS.md.
import edge from './edge.js';
import canal from './canal.js';
import sky from './sky.js';
import pier from './pier.js';
import station from './station.js';
import grill from './grill.js';
import visit from './visit.js';
import outskirts from './outskirts.js';
import canalEnd from './canalend.js';
import fremont from './fremont.js';
import orbit from './orbit.js';
import school from './school.js';
import supper from './supper.js';
import scenes from './scenes.js';

const rebuild = build => base => ({ ...base, build });
const pic = n => `act4/${n}.webp`;

export default {
  sets: {
    edge: rebuild(edge),
    canal: rebuild(canal),
    sky: rebuild(sky),
    pier: rebuild(pier),
    station: rebuild(station),
    grill: rebuild(grill),
    visit: rebuild(visit),
    outskirts: rebuild(outskirts),
    canalEnd: rebuild(canalEnd),
    fremont: rebuild(fremont),
    orbit: rebuild(orbit),
    school: rebuild(school),
    supper: rebuild(supper),
  },
  dress: {
  },
  scenes,
  images: {
    a4mural: pic('mural'), a4guide: [1, 2, 3, 4].map(i => pic('guide' + i)),
    a4guide1: pic('guide1'), a4guide2: pic('guide2'), a4guide3: pic('guide3'), a4guide4: pic('guide4'),
    a4poster1: pic('poster1'), a4poster2: pic('poster2'), a4map: pic('citymap'), a4chalk: pic('chalk'),
  },
  extra: [],
};
