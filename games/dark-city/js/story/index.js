import { parse } from './lines.js';
import a1 from './lines1.js';
import a2 from './lines2.js';
import a3 from './lines3.js';
import a4 from './lines4.js';

// [id, act, title, one-line description]
const C = [
  ['waking', 1, 'Room 614', 'A man wakes in a cold bath with no name.'],
  ['lobby', 1, 'Three Weeks', 'The hotel sleeps, then wakes at the chime.'],
  ['limbo', 1, 'The Limbo Room', 'Emma visits a doctor her husband never mentioned.'],
  ['inspector', 1, 'J. Murdoch', 'Trying on names. Inspector Bumstead takes the case.'],
  ['automat', 1, 'The Automat', 'A locked window opens by itself.'],
  ['precinct', 1, 'Missing Persons', 'Walenski\'s files, Emma\'s report, May\'s apartment.'],
  ['billboard', 1, 'The Water Is Fine', 'Something inside him refuses to sleep.'],
  ['council', 2, 'Council Below', 'The Strangers gather. A drive home.'],
  ['homecoming', 2, 'Homecoming', 'A wife he cannot remember, and a door where none was.'],
  ['bathhouse', 2, 'The Baths', 'Overheard through the steam.'],
  ['walenski', 2, 'Circles', 'Eddie Walenski has covered his walls.'],
  ['laboratory', 2, 'The Memory Works', 'Mixing a life to order.'],
  ['midnight', 2, 'Midnight', 'The city sleeps and rebuilds itself.'],
  ['goodwins', 2, 'The Goodwins', 'A poor family grows rich in their sleep.'],
  ['imprint', 3, 'Second Edition', 'Mr. Hand takes on a human past.'],
  ['subway', 3, 'End of the Line', 'Every train leads back.'],
  ['riverside', 3, 'By the River', 'A stranger with borrowed memories.'],
  ['neptune', 3, 'Neptune\'s Kingdom', 'Uncle Karl\'s slides of a sunny childhood.'],
  ['drawing', 3, 'The Drawing', 'A child saw who came.'],
  ['guidebook', 3, 'Blank Pages', 'Where did the day go?'],
  ['rooftops', 3, 'Over the Roofs', 'Flight across a city in motion.'],
  ['interrogation', 4, 'Daylight', 'Two questions the inspector cannot answer.'],
  ['glass', 4, 'Through the Glass', 'What cannot be faked.'],
  ['syringe', 4, 'The Syringe', 'All the answers, in one dose.'],
  ['canal', 4, 'The Canal', 'The truth, told on black water.'],
  ['edge', 4, 'The Edge', 'Beyond the painted sea.'],
  ['remember', 4, 'Remember', 'A lifetime of lessons.'],
  ['duel', 4, 'Will Against Will', 'The duel with Mr. Book.'],
  ['dawn', 4, 'Shell Beach', 'Making the world again.'],
];

export const CHAPTERS = C.map(([id, act, title, blurb], i) => ({ id, n: i + 1, act, title, blurb }));
export const ACTS = ['', 'The Stray', 'Midnight', 'Borrowed Lives', 'The Edge of the World'];
const SRC = { ...a1, ...a2, ...a3, ...a4 };
const cache = {};
export const lines = id => (cache[id] ||= parse(SRC[id] || '', id));
export const chapter = id => CHAPTERS.find(c => c.id === id || c.n === +id);
export const SCRIPTS = Object.keys(SRC);
