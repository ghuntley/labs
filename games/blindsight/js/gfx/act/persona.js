// How each person carries themselves. Angles in radians, the rest are ratios.
// lean: forward bend of the spine. chin: + down. tilt: head roll. shrug: shoulders up. round: shoulders forward.
// spread: arms held out. stance: feet apart (m). weight: hips shifted to one side (m). twist: chest turned.
const BASE = {
  expr: 1, lips: 1, gesture: 0.8, still: 0, tempo: 1, blink: 1, avert: 1, saccade: 1, head: 1, asym: 0.15, side: 1,
  lean: 0, chin: 0, tilt: 0, shrug: 0, round: 0, spread: 0, stance: 0, weight: 0, twist: 0, breath: 1,
  moves: null, rest: null, restK: 0.3, face: null, hold: null, prop: null, tic: 0, tremor: 0, tap: 0,
  idle: ['idle', 'idle2', 'idle3'], sit: ['sit', 'sit2', 'sit4'], table: ['table', 'table2'], listen: ['listen', 'listen2', 'idle'],
  say: null, fidget: ['touch', 'scratch', 'look', 'roll'], sitFidget: ['sitTouch', 'sitLook'], walk: 'walk', nod: 1, empathy: 1,
};

export const PEOPLE = {
  susan: { expr: 0.95, gesture: 0.8, lean: 0.03, tilt: 0.025, chin: 0, rest: 'warm', restK: 0.25, face: { eyeWideL: 0.08, eyeWideR: 0.08 }, blink: 0.85, nod: 1.2, empathy: 1.1, side: 1, moves: ['count', 'pinch', 'press'],
    idle: ['idle', 'idle2'], sit: ['sit', 'sit4'], say: { neutral: ['say', 'sayCalm', 'say4'], thinking: ['say4', 'say5', 'sayCalm'], warm: ['sayCalm', 'sayCalm2'] }, fidget: ['touch', 'look'] },
  sascha: { face: null, blink: 1, moves: ['dismiss', 'point'], expr: 1.05, lips: 1.05, gesture: 1.05, tempo: 1.15, lean: -0.07, chin: -0.08, tilt: -0.06, twist: 0.16, weight: 0.035, stance: 0.05, asym: 0.4, side: -1,
    rest: 'smug', restK: 0.35, hold: 'hips', nod: 0.5, empathy: 0.5, avert: 0.5, idle: ['idle3', 'seethe'], sit: ['sit2'], table: ['table2'], listen: ['listenAngry', 'listen2'],
    say: { neutral: ['sayCool', 'sayProud'], thinking: ['sayCool'], angry: ['sayAngry', 'sayAngry2'], disgust: ['sayCool', 'sayAngry'], amused: ['sayCool', 'sayExcited'] }, fidget: ['roll'] },
  michelle: { moves: ['low', 'self'], expr: 1, lips: 0.85, gesture: 0.55, tempo: 0.85, lean: 0.07, chin: 0.1, tilt: 0.07, round: 0.1, shrug: 0.04, stance: -0.03, avert: 1.8, blink: 1.1, saccade: 1.3,
    rest: 'warm', restK: 0.3, face: { browInnerUp: 0.15 }, hold: 'clasp', nod: 1.2, empathy: 1.5, idle: ['idle2'], sit: ['sit3', 'sit'], listen: ['listen', 'listenNervous'],
    say: { neutral: ['sayCalm', 'say'], warm: ['sayCalm'], afraid: ['sayNervous'] }, fidget: ['touch'] },
  cruncher: { expr: 0.3, lips: 0.75, gesture: 0.1, tempo: 0.7, lean: 0.13, chin: 0.22, round: 0.14, shrug: 0.05, twist: -0.2, avert: 3, away: 0.45, blink: 0.6, head: 0.4,
    rest: 'cold', restK: 0.5, face: { browDownL: 0.2, browDownR: 0.2 }, hold: 'self', nod: 0, empathy: 0.1, idle: ['still'], sit: ['sit3'], listen: ['still'], fidget: [], sitFidget: [] },
  panic: { face: null, moves: ['halt'], expr: 1.1, lips: 1.2, gesture: 1.2, tempo: 1.4, lean: 0.1, shrug: 0.1, round: 0.1, blink: 1.5, saccade: 2.5, avert: 2, breath: 2.5, tremor: 0.6,
    rest: 'afraid', restK: 0.6, idle: ['fret'], sit: ['sitFret'], listen: ['listenNervous'], say: { neutral: ['sayNervous'], afraid: ['sayNervous'] }, fidget: [] },

  bates: { expr: 0.8, gesture: 0.5, moves: ['press', 'chop', 'point'], tempo: 0.95, lean: -0.03, chin: 0.04, spread: 0.07, stance: 0.07, shrug: -0.02, avert: 0.4, blink: 0.7, saccade: 0.7, head: 0.7, asym: 0.2,
    rest: 'determined', restK: 0.25, hold: 'behind', prop: 'ball', nod: 0.7, empathy: 0.6, idle: ['still', 'idle'], sit: ['sit3', 'sit'], listen: ['listen'], walk: 'brisk',
    say: { neutral: ['say', 'say4'], determined: ['say4', 'say5'], angry: ['sayAngry'] }, fidget: ['roll'], sitFidget: [] },
  dead: { expr: 0, gesture: 0, still: 1, blink: 0, avert: 0, saccade: 0, head: 0.1, breath: 0, rest: null, hold: null, prop: null, face: { eyeWideL: 0.3, eyeWideR: 0.3 } },

  ike: { expr: 0.95, lips: 1, gesture: 1.15, tempo: 1.15, lean: 0.1, chin: -0.03, tilt: 0.025, round: 0.1, shrug: 0.04, weight: -0.025, asym: 0.25, side: -1, tic: 1,
    blink: 1.15, saccade: 1.5, avert: 1.1, head: 1, rest: 'amused', restK: 0.25, nod: 1.2, moves: ['raise', 'pinch', 'count', 'aside'], idle: ['idle3', 'wait', 'idle2'], sit: ['sit2', 'sit4', 'sit'],
    say: { neutral: ['say3', 'say4', 'say5'], thinking: ['say3', 'say5', 'say2'], amused: ['say3', 'say5', 'sayExcited2'], warm: ['say3', 'sayCalm2'] },
    fidget: ['scratch', 'touch', 'shake'], sitFidget: ['sitTouch', 'sitLook'] },

  sarasti: { expr: 0.65, lips: 0.9, gesture: 0, moves: ['beckon', 'point'], still: 1, tempo: 1, lean: 0.05, chin: 0.1, tilt: 0, spread: 0.04, blink: 0.15, avert: 0, saccade: 0.15, head: 0.5, breath: 0.3, snap: 1,
    rest: 'cold', restK: 0.4, hold: 'steeple', nod: 0, empathy: 0, idle: ['still'], sit: ['sit3'], table: ['sit3'], listen: ['still'], fidget: [], sitFidget: [], walk: 'walk' },
  vamp: { expr: 0.3, gesture: 0, still: 1, blink: 0.1, avert: 0, saccade: 0.1, breath: 0.2, snap: 1, idle: ['still'], listen: ['still'], fidget: [], walk: 'stroll' },
  captain: { expr: 0.15, gesture: 0, still: 1, blink: 0, avert: 0, saccade: 0, head: 0.2, chin: 0, tilt: 0.1, hold: null, rest: 'cold', restK: 0.3, idle: ['still'], listen: ['still'] },

  robert: { expr: 0.1, lips: 0.85, gesture: 0.3, moves: ['tap', 'low'], still: 0.6, tempo: 0.9, lean: -0.02, chin: 0.03, blink: 0.6, avert: 0.6, saccade: 0.8, head: 0.45, tremor: 1, tap: 1,
    prop: 'cigarette', nod: 0.4, empathy: 0, idle: ['still', 'idle'], sit: ['sit3'], table: ['table3'], listen: ['listen'], fidget: [], sitFidget: [],
    say: { neutral: ['say'], thinking: ['say'] } },

  chelsea: { expr: 1.05, gesture: 0.95, tempo: 1.05, tilt: 0.04, chin: -0.03, weight: 0.03, rest: 'warm', restK: 0.35, nod: 1.2, empathy: 1.4, asym: 0.2,
    idle: ['idle3', 'idle'], sit: ['sit2'], say: { neutral: ['say3', 'sayCalm2'], warm: ['sayCalm', 'say3'], amused: ['sayExcited2', 'say3'] }, fidget: ['touch'] },
  pag: { expr: 1.05, gesture: 0.95, lean: 0.05, tilt: 0.03, weight: 0.02, rest: 'warm', restK: 0.3, nod: 1.3, empathy: 1.3, sit: ['sit2'],
    say: { neutral: ['sayCalm2', 'say5', 'say3'], amused: ['sayCool', 'say3'] } },
  jim: { expr: 0.7, gesture: 0.5, moves: ['halt', 'press'], lean: -0.05, chin: -0.02, stance: 0.04, avert: 0.5, blink: 0.7, head: 0.7, rest: 'stern', restK: 0.25, hold: 'behind', nod: 0.6, empathy: 0.6,
    idle: ['still', 'idle'], listen: ['listen'], say: { neutral: ['say'], angry: ['argue', 'sayAngry'] }, fidget: [] },
  helen: { expr: 1, gesture: 0.8, lean: -0.05, chin: -0.07, tilt: 0.03, asym: 0.25, rest: 'smug', restK: 0.25, nod: 0.8, empathy: 0.6, idle: ['idle', 'idle3'],
    say: { neutral: ['sayProud', 'say'], warm: ['sayExcited', 'sayProud'], angry: ['sayAngry', 'sayAngry2'] }, fidget: ['touch'] },
  helenbed: { expr: 0.3, gesture: 0, still: 1, breath: 0.6 },
  kpag: { expr: 1.05, gesture: 0.7, tempo: 1.1, lean: 0.08, chin: 0.08, round: 0.1, shrug: 0.06, blink: 1.2, avert: 1.6, saccade: 1.5, breath: 1.5, rest: 'afraid', restK: 0.3,
    idle: ['fret'], listen: ['listenNervous'], say: { neutral: ['sayNervous'], sad: ['sayNervous'], grief: ['sayNervous'] }, fidget: [] },
  bully: { expr: 1, gesture: 1, tempo: 1.15, chin: -0.08, stance: 0.05, spread: 0.06, rest: 'smug', restK: 0.5, idle: ['seethe', 'wait'], listen: ['listenAngry'],
    say: { neutral: ['sayAngry', 'sayCool'], disgust: ['sayAngry', 'sayCool'] }, fidget: ['shake'] },
  crowd: { expr: 0.6, gesture: 0.8, idle: ['idle', 'idle2', 'idle3', 'wait', 'hold'], fidget: ['look', 'touch', 'scratch', 'drink'] },
};

export const personOf = model => (model === 'helenbed' ? model : /^bully/.test(model) ? 'bully' : /^civ/.test(model) ? 'crowd' : model === 'sarastiB' ? 'sarasti' : model.replace(/S$/, ''));
const FEMALE = new Set(['susan', 'bates', 'chelsea', 'helen', 'helenbed', 'vamp', 'civ2']);
export const isFemale = (model, meta) => (meta?.sex === 'f' || meta?.sex === 'm' ? meta.sex === 'f' : FEMALE.has(model) || FEMALE.has(personOf(model)));

const cache = new Map();
// The bearing of `who` speaking through `person`.
export function persona(person, who, meta = {}) {
  const key = person + '/' + (who || '');
  let p = cache.get(key); if (p) return p;
  const own = PEOPLE[person] || {}, alt = who && who !== person && PEOPLE[who];
  p = { ...BASE, ...own, ...(alt || {}), id: alt ? who : person, person };
  if (!alt && meta.expressiveness !== undefined && own.expr === undefined) p.expr = meta.expressiveness;
  if (alt && person === 'susan') { p.fidget = alt.fidget || []; p.moves = alt.moves || null; }
  cache.set(key, p); return p;
}

// Gesture takes by mood.
export const SAY = {
  neutral: ['say', 'say2', 'say4', 'say5', 'sayCalm'], warm: ['sayCalm', 'sayCalm2', 'say4'], joy: ['say3', 'sayExcited2', 'say5'], amused: ['say3', 'sayCool', 'sayCalm2', 'say5'], smug: ['sayProud', 'sayCool'], sly: ['sayCool', 'say4'],
  cold: ['say', 'say4'], stern: ['say2', 'say', 'say4'], angry: ['sayAngry', 'sayAngry2', 'argue'], afraid: ['sayNervous', 'say5'], surprised: ['say5', 'say3', 'sayExcited2'], awe: ['sayCalm2', 'say5'],
  sad: ['saySad', 'sayCalm', 'sayCalm2'], grief: ['saySad', 'sayNervous'], pain: ['sayNervous', 'saySad'], tired: ['sayCalm', 'sayCalm2'], disgust: ['sayCool', 'sayAngry'],
  determined: ['say2', 'sayProud', 'say5'], urgent: ['say2', 'say3', 'sayAngry', 'say5'], thinking: ['say', 'say3', 'say4', 'say5'],
};
export const LISTEN = { angry: 'listenAngry', disgust: 'listenAngry', afraid: 'listenNervous', urgent: 'listenNervous', grief: 'listenNervous', warm: 'listen2', amused: 'listen2', joy: 'listen2' };

// How pressing a moment is, 0..1, from what is said in it.
export function urgency(L) {
  if (!L) return 0;
  const base = { urgent: 1, afraid: 0.75, angry: 0.7, pain: 0.6, grief: 0.45, surprised: 0.35 }[L.mood] || 0;
  return Math.min(1, base * L.k * (0.5 + L.e * 0.7) + (L.flags.shout ? 0.3 : 0));
}
