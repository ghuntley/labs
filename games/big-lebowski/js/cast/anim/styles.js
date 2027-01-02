// How a line is carried in the body: which performances suit each mood, and the attitude held under them.
// Pure data.

// style: groups of the performance bank, most fitting first. amp: size of the gestures.
// lean: forward pitch of the torso. chin: head pitch. tilt: head roll. sh: shoulders raised. shrug, laugh: chance of opening with one.
// space: the region gestures keep to (shape.js). both: chance that both hands join in. hit: strokes laid on stressed words, and `hits` their chance.
export const STYLES = {
  calm: { use: ['calm', 'open', 'easy'], amp: 0.8, both: 0.3, hit: ['offer', 'press'], hits: 0.15 },
  warm: { use: ['open', 'calm', 'easy'], amp: 0.9, both: 0.45, hit: ['offer', 'self'], hits: 0.2, lean: 0.04, tilt: 0.05 },
  easy: { use: ['easy', 'calm'], amp: 0.75, both: 0.15, space: 'loose', hit: ['flick', 'wave'], hits: 0.3, lean: -0.05, chin: -0.03, tilt: 0.05, sh: -0.03 },
  cool: { use: ['cool', 'easy'], amp: 0.8, both: 0.2, hit: ['wave', 'flick'], hits: 0.2, lean: -0.06, chin: -0.06 },
  proud: { use: ['proud', 'open', 'show'], amp: 1, both: 0.35, hit: ['finger', 'chop', 'offer'], hits: 0.4, lean: -0.07, chin: -0.1, sh: 0.02 },
  firm: { use: ['proud', 'calm'], amp: 0.8, both: 0.15, space: 'forth', hit: ['chop', 'press', 'finger', 'jab'], hits: 0.5, lean: 0.07, chin: 0.05 },
  cold: { use: ['calm', 'cool'], amp: 0.5, both: 0.1, lean: 0.03, chin: 0.06 },
  lively: { use: ['lively', 'open'], amp: 1.05, both: 0.55, lean: 0.06, chin: -0.04, sh: 0.04 },
  angry: { use: ['angry'], amp: 1, both: 0.15, space: 'forth', hit: ['jab', 'chop', 'pound', 'jab', 'finger'], hits: 0.7, lean: 0.12, chin: 0.06, sh: 0.08 },
  irked: { use: ['angry', 'open', 'proud'], amp: 0.8, both: 0.3, space: 'forth', hit: ['chop', 'jab', 'press', 'wave'], hits: 0.4, lean: 0.05, chin: 0.03, sh: 0.05 },
  nervous: { use: ['nervous', 'calm'], amp: 0.85, both: 0.4, lean: 0.05, sh: 0.1, chin: 0.03 },
  frantic: { use: ['frantic', 'lively', 'nervous'], amp: 1.1, both: 0.7, lean: 0.06, sh: 0.12 },
  low: { use: ['low', 'easy', 'calm'], amp: 0.55, both: 0.15, space: 'loose', lean: 0.08, chin: 0.14, sh: -0.05 },
  plead: { use: ['nervous', 'open'], amp: 0.9, both: 0.5, hit: ['offer', 'self', 'halt'], hits: 0.3, lean: 0.12, chin: -0.06, sh: 0.08, tilt: 0.06 },
  hush: { use: ['calm', 'nervous'], amp: 0.45, both: 0.1, space: 'loose', lean: 0.14, sh: 0.06, chin: 0.05 },
  flat: { use: ['calm', 'easy'], amp: 0.3, both: 0, space: 'loose' },
  doubt: { use: ['open', 'calm'], amp: 0.9, both: 0.5, hit: ['offer'], hits: 0.3, lean: -0.04, tilt: 0.1, chin: -0.04, shrug: 0.3 },
  woozy: { use: ['woozy', 'easy'], amp: 0.7, both: 0.2, space: 'loose', tilt: 0.1, sh: -0.04 },
  mirth: { use: ['lively', 'easy'], amp: 0.9, both: 0.3, lean: -0.05, chin: -0.08, laugh: 0.5 },
  sly: { use: ['cool', 'calm'], amp: 0.6, both: 0.15, hit: ['pinch', 'finger'], hits: 0.3, lean: 0.1, chin: 0.06, tilt: 0.05 },
};

const OF = {};
for (const [s, list] of Object.entries({
  calm: 'calm curious solemn', warm: 'warm hopeful earnest innocent relieved', easy: 'mellow folksy tender', cool: 'smug sarcastic wry',
  proud: 'proud pompous', firm: 'firm stern', cold: 'cold menace', lively: 'joy excited smile playful surprise awe', angry: 'angry furious outraged shout',
  irked: 'irritated exasperated contempt defiant bitter', nervous: 'anxious flustered fear tense urgent', frantic: 'panic', low: 'sad grief weary wistful guilty pain groan',
  plead: 'pleading', hush: 'whisper', flat: 'flat deadpan bored', doubt: 'confused incredulous', woozy: 'dazed', mirth: 'laugh amused', sly: 'sly scheming',
})) for (const m of list.split(' ')) OF[m] = s;

// Words in a line's direction that say more about the body than the mood does.
const CUES = [
  [/\b(whisper|under (his|her) breath|confidential|aside|conspirat)/i, 'hush'],
  [/\b(shrug|who knows|beats me|no idea)/i, 'doubt'],
  [/\b(chuckl|laughing|giggl|cackl)/i, 'mirth'],
  [/\b(slurr|drunk|tipsy|woozy|groggy|half asleep|drowsy)/i, 'woozy'],
  [/\b(bellow|roar|explod|erupt|scream|shriek)/i, 'angry'],
  [/\b(lectur|orat|pontific|grandly|grandiose|declaim|proclaim)/i, 'proud'],
  [/\b(rambl|drawl|unhurried|lazy|languid|amble|ambling)/i, 'easy'],
  [/\b(monotone|deadpan|flatly|bored)/i, 'flat'],
  [/\b(frantic|hysteric|panick)/i, 'frantic'],
];
const BIG = /\b(wav|gestur|flail|sweep|throw\w* up|expansive|wild|animated|jab|point|slam|pound|bang)/i;
const SMALL = /\b(still|stiff|motionless|clipped|curt|terse|restrain|measur|barely|mutter|mumbl|understated|minimal)/i;

const HITS = [[/\b(jab|point|accus|finger)/i, 'jab'], [/\b(chop|emphat|insist|each word|enunciat)/i, 'chop'], [/\b(pound|slam|bang|fist|thump|hammer)/i, 'pound'],
  [/\b(lectur|admonish|warn|scold)/i, 'finger'], [/\b(dismiss|wav\w* (it |the whole thing )?(off|away)|brush)/i, 'wave'], [/\b(calm(ing)? (him|her|them)|placat|sooth|steady)/i, 'press'], [/\b(halt|stop|hold (on|up))/i, 'halt']];
const MILD = new Set(['calm', 'warm', 'easy', 'cool', 'firm', 'irked', 'nervous', 'low', 'doubt', 'proud']);
export const styleOf = mood => OF[mood] || 'calm';

/** The manner of one line: { name, S, amp }. */
export function readLine(line) {
  let name = styleOf(line.mood);
  const note = line.note || '';
  for (const [re, s] of CUES) if (re.test(note)) { if (MILD.has(name) || s === 'hush' || s === 'mirth') name = s; break; }
  const S = STYLES[name];
  let amp = S.amp * (0.7 + 0.6 * (line.energy ?? 0.45));
  if (BIG.test(note)) amp *= 1.25; if (SMALL.test(note)) amp *= 0.6;
  if (line.dur && line.dur < 1.1) amp *= 0.6;
  // a stroke the direction or the words themselves call for
  let hit = null;
  for (const [re, h] of HITS) if (re.test(note)) { hit = h; break; }
  return { name, S, amp: Math.min(1.2, amp), hit };
}

// What a listener's body does with what it hears.
export const HEAR = { calm: 'calm', warm: 'calm', easy: 'easy', cool: 'easy', proud: 'proud', firm: 'calm', cold: 'calm', lively: 'lively', angry: 'angry', irked: 'angry',
  nervous: 'nervous', frantic: 'nervous', low: 'low', plead: 'nervous', hush: 'calm', flat: 'calm', doubt: 'calm', woozy: 'easy', mirth: 'lively', sly: 'calm' };
