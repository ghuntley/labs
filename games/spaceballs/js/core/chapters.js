// The running order. `src` is the range of scenes in the reference transcript.
export const ACTS = [
  { id: 'runaway', title: 'The Runaway Bride' },
  { id: 'vega', title: 'The Moon of Vega' },
  { id: 'city', title: 'Spaceball City' },
  { id: 'maid', title: 'Mega Maid' },
];
const ch = (id, act, title, src, blurb) => ({ id, act, title, src, blurb });
// Where each chapter starts in the film, in seconds.
const FILM = [0, 433, 578, 826, 1019, 1104, 1189, 1361, 1609, 1860, 2095, 2233, 2446, 2626, 2819, 2883, 2995, 3213, 3343, 3503, 3654, 3773, 3833, 4033, 4129, 4337, 4590, 4810, 5070, 5285, 5455];
export const CHAPTERS = [
  ch('arrival', 'runaway', 'We Brake for Nobody', [1, 3], 'An endless warship arrives. Its commander cannot breathe.'),
  ch('runaway', 'runaway', 'Going to the Chapel', [4, 6], 'Princess Vespa walks down the aisle, and keeps walking.'),
  ch('debt', 'runaway', 'A Million Spacebucks', [7, 8], 'Lone Starr and Barf get a call from their creditor.'),
  ch('beam', 'runaway', 'Beam Me Down, Snotty', [9, 12], 'President Skroob tries the transporter.'),
  ch('gunners', 'runaway', 'Across Her Nose', [13, 17], 'The finest gunners in the fleet open fire.'),
  ch('deal', 'runaway', 'Save the Car', [18, 19], 'King Roland hires the only help available.'),
  ch('jam', 'runaway', 'Radar, Jammed', [20, 22], 'Raspberry. Only one man would dare.'),
  ch('rescue', 'runaway', 'Matched Luggage', [23, 26], 'A daring rescue with far too many suitcases.'),
  ch('ludicrous', 'runaway', 'Ludicrous Speed', [27, 31], 'Light speed is too slow.'),
  ch('crash', 'vega', 'Crash Landing', [32, 34], 'Eagle 5 meets the desert. So does the hair dryer.'),
  ch('cassette', 'vega', 'Instant Cassette', [35, 35], 'When will then be now?'),
  ch('campfire', 'vega', 'Under the Stars', [36, 36], 'A quiet night, until the alarm.'),
  ch('dinks', 'vega', 'One More Dune', [37, 39], 'The long march, and some very small rescuers.'),
  ch('temple', 'vega', 'Merchandising', [40, 41], 'Yogurt reveals where the real money is made.'),
  ch('comb', 'vega', 'Comb the Desert', [42, 43], 'Orders are orders.'),
  ch('training', 'vega', 'Schwartz Training', [44, 44], 'Lift the statue. Mind the foot.'),
  ch('kidnap', 'vega', 'Fooled You', [45, 49], 'A familiar voice in the night.'),
  ch('dolls', 'city', 'Knock Next Time', [50, 51], 'Dark Helmet enjoys some private time with his action figures.'),
  ch('combination', 'city', '1-2-3-4-5', [52, 52], 'The stupidest combination in the galaxy.'),
  ch('disguise', 'city', 'No Parking', [53, 56], 'Two borrowed uniforms and one tail too many.'),
  ch('breakout', 'city', 'Stunt Doubles', [57, 58], 'Shoot, dodge and dive under the closing door.'),
  ch('rampage', 'city', 'Not the Hair', [59, 59], 'They shot the princess’s hair.'),
  ch('metamorphosis', 'maid', 'Ready, Kafka?', [60, 70], 'Spaceball One becomes something with a vacuum.'),
  ch('reverse', 'maid', 'Suck to Blow', [71, 75], 'Flip the switch from a very long way off.'),
  ch('infiltrate', 'maid', 'In One Ear', [76, 80], 'Through the ear canal to the big red button.'),
  ch('duel', 'maid', 'The Schwartz Ring', [80, 80], 'Lone Starr finally meets Dark Helmet, face to visor.'),
  ch('countdown', 'maid', 'Abandon Ship', [81, 89], 'Three minutes, one bear, and no cancel button.'),
  ch('special', 'maid', 'The Special', [90, 95], 'Order the soup.'),
  ch('fortune', 'maid', 'Check the Cookie', [96, 101], 'A fortune, a U-turn and an unscheduled landing.'),
  ch('finale', 'maid', 'The Short Short Version', [102, 103], 'Somebody is getting married today.'),
];
CHAPTERS.forEach((c, i) => { c.i = i; c.film = [FILM[i], FILM[i + 1]]; });
export const chapter = id => CHAPTERS.find(c => c.id === id);
