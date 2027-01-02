// The film in twenty-three chapters. `film` is the span in seconds of the reference frames.
// Each chapter lives in js/acts/<by>/<id>.js and its voices in assets/voice/<id>.bin.
export const ACTS = [
  { id: 'act1', title: 'The rug' },
  { id: 'act2', title: 'The ringer' },
  { id: 'act3', title: 'In the parlance' },
  { id: 'act4', title: 'Abiding' },
];
const C = (act, by, id, title, a, b, blurb) => ({ act, by, id, title, film: [a, b], blurb });
export const CHAPTERS = [
  C('act1', 'early', 'tumbleweed', 'Way Out West', 30, 339, 'A tumbleweed, a carton of half-and-half and a case of mistaken identity.'),
  C('act1', 'lanes', 'tied', 'Tied the Room Together', 339, 604, 'Walter has a theory about who owes whom a rug.'),
  C('act1', 'early', 'achiever', 'Achiever of the Year', 604, 988, 'The other Jeffrey Lebowski receives a visitor in Pasadena.'),
  C('act1', 'lanes', 'over-the-line', 'Over the Line', 988, 1202, 'A show dog comes bowling and Smokey’s toe wanders.'),
  C('act1', 'early', 'ransom', 'What Makes a Man', 1202, 1504, 'Messages pile up and a millionaire weeps by the fire.'),
  C('act1', 'lanes', 'quintana', 'Nobody Messes with Jesus', 1504, 1768, 'A showboat in purple and a warning about next week’s match.'),
  C('act2', 'early', 'dream', 'High and Dry', 1768, 1893, 'A nap on the new rug ends somewhere over Los Angeles.'),
  C('act2', 'early', 'ringer', 'The Ringer', 1893, 2239, 'One simple handoff. Walter has a simpler plan.'),
  C('act2', 'lanes', 'shabbos', 'Day of Rest', 2239, 2559, 'The car is gone, and with it some very important papers.'),
  C('act2', 'early', 'loft', 'Strongly Expressed', 2559, 2893, 'Maude Lebowski explains whose rug that really was.'),
  C('act2', 'early', 'limo', 'New Information', 2893, 3171, 'From one limousine into another, less friendly one.'),
  C('act2', 'late', 'marmot', 'Nice Marmot', 3171, 3458, 'Coffee, a candlelit bath and uninvited guests.'),
  C('act3', 'lanes', 'stranger', 'Sometimes the Bear', 3458, 3702, 'A low night at the bar and a stranger with advice.'),
  C('act3', 'late', 'autobahn', 'Autobahn', 3702, 4021, 'A techno-pop past, a thorough doctor and a careless flick.'),
  C('act3', 'late', 'larry', 'Is This Your Homework?', 4021, 4425, 'Modern dance, then a visit to a ninth grader in North Hollywood.'),
  C('act3', 'late', 'treehorn', 'Garden Party', 4425, 4820, 'Jackie Treehorn mixes a strong drink in Malibu.'),
  C('act3', 'late', 'gutterballs', 'Gutterballs', 4820, 5047, 'Darkness washes over the Dude, and then the music starts.'),
  C('act4', 'late', 'malibu', 'Stay Out of Malibu', 5047, 5238, 'A long night with the chief of police and a cab driver.'),
  C('act4', 'early', 'morning', 'A Complicated Case', 5238, 5538, 'Maude is waiting at home, and the pieces finally fit.'),
  C('act4', 'early', 'dafino', 'Brother Shamus', 5538, 5681, 'The man in the blue Beetle introduces himself.'),
  C('act4', 'late', 'showdown', 'Where’s the Money', 5681, 5973, 'Pancakes for the nihilists and a reckoning in Pasadena.'),
  C('act4', 'lanes', 'nihilists', 'Without a Hostage', 5973, 6269, 'Three men in the parking lot still want paying.'),
  C('act4', 'late', 'abides', 'The Dude Abides', 6269, 6758, 'A coffee can, a windy cliff and one more round.'),
];
CHAPTERS.forEach((c, i) => { c.i = i; c.n = i + 1; });
export const chapterIndex = id => { const n = Number(id); return Number.isInteger(n) && n >= 1 && n <= CHAPTERS.length ? n - 1 : CHAPTERS.findIndex(c => c.id === id); };
