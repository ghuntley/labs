// The man who may be calling from no-man's land. Who he is stays hidden;
// everything heard or glimpsed is evidence, and no single piece is proof.
import { PASSWORDS, WRONG_WORDS, PATROL, HOME, OTHER_TOWNS, FOE_NAMES } from './story.js';

export const KINDS = { own: 34, foe: 24, lure: 27, none: 15 };

// Likelihood of each observation given who is really there.
export const CLUES = {
  // Overheard while keeping still and listening.
  heard: {
    own: { plea: 5, mates: 4, mother: 2, foreign: 0.3, whisper: 0.4, metal: 0.6, wind: 0.5, same: 0.5 },
    foe: { plea: 3, mates: 0.2, mother: 5, foreign: 5, whisper: 0.4, metal: 0.5, wind: 0.5, same: 0.6 },
    lure: { plea: 4, mates: 2.5, mother: 0.8, foreign: 1.2, whisper: 4, metal: 3.5, wind: 0.4, same: 4 },
    none: { plea: 1.5, mates: 0.3, mother: 0.8, foreign: 0.3, whisper: 0.8, metal: 2.5, wind: 7, same: 2 },
  },
  // "Who's out there?"
  who: {
    own: { name: 7, garble: 2, friend: 1, silence: 1, plea: 1.5 },
    foe: { name: 0.3, garble: 2, friend: 5, silence: 1.5, plea: 3 },
    lure: { name: 3.5, garble: 2, friend: 4, silence: 1, plea: 2 },
    none: { name: 0, garble: 1.5, friend: 0, silence: 7, plea: 1 },
  },
  // "Give the password."
  word: {
    own: { right: 6, wrong: 1, forgot: 3, silence: 1, friend: 0.3 },
    foe: { right: 0.2, wrong: 0.8, forgot: 2, silence: 3, friend: 5 },
    lure: { right: 1.8, wrong: 4, forgot: 3, silence: 1.5, friend: 2.5 },
    none: { right: 0, wrong: 0, forgot: 0.3, silence: 8, friend: 0 },
  },
  // "Where are you from?" Only useful if the officer named the patrol.
  home: {
    own: { right: 7, wrong: 0.7, forgot: 2, silence: 1 },
    foe: { right: 0.1, wrong: 1.5, forgot: 3, silence: 3 },
    lure: { right: 1.2, wrong: 5, forgot: 3, silence: 1.5 },
    none: { right: 0, wrong: 0.2, forgot: 0.3, silence: 8 },
  },
  // Seen from the parapet under a light.
  seen: {
    own: { one: 7, two: 0.4, helmetRound: 4, helmetDeep: 0.4, nothing: 1.5, still: 1 },
    foe: { one: 7, two: 0.4, helmetRound: 0.4, helmetDeep: 4, nothing: 1.5, still: 1 },
    lure: { one: 4, two: 5, helmetRound: 1.5, helmetDeep: 2.5, nothing: 1.5, still: 0.3 },
    none: { one: 1, two: 0.2, helmetRound: 0.5, helmetDeep: 0.3, nothing: 7, still: 4 },
  },
};

export function makeCaller(r, kind) {
  kind ??= r.weighted(KINDS);
  const wi = r.int(0, PASSWORDS.length - 1);
  const names = r.shuffle(PATROL);
  return {
    kind, spot: r.int(0, 2),
    word: PASSWORDS[wi], wrongWord: WRONG_WORDS[r.chance(0.6) ? wi : r.int(0, WRONG_WORDS.length - 1)],
    patrol: [names[0], names[1]], man: names[0], other: names[1], stranger: names[2],
    foeName: r.pick(FOE_NAMES), foeAge: r.int(18, 24),
    // A lure sometimes knows less than a name on our roll.
    lureName: r.chance(0.65) ? names[0] : names[2],
    canCrawl: kind === 'lure' ? true : kind === 'none' ? false : r.chance(0.4),
  };
}

export function observe(r, caller, channel, avoid) {
  const table = { ...CLUES[channel][caller.kind] };
  if (avoid) for (const a of avoid) if (table[a] !== undefined) table[a] *= 0.25;
  for (const k in table) if (table[k] <= 0) delete table[k];
  return r.weighted(table);
}

// Posterior over kinds after a list of [channel, outcome]. Used by tests and the autopilot.
export function believe(evidence) {
  const p = { ...KINDS };
  for (const [ch, out] of evidence) for (const k in p) {
    const t = CLUES[ch][k]; let tot = 0; for (const o in t) tot += t[o];
    p[k] *= ((t[out] ?? 0) + 0.05) / tot;
  }
  let s = 0; for (const k in p) s += p[k];
  for (const k in p) p[k] /= s || 1;
  return p;
}

// Calls that start the encounter and recur. Deliberately alike for every kind.
export const CALLS = [
  { id: 'help1', text: 'Help me! … Help me!' },
  { id: 'help2', text: 'Is anybody there?' },
  { id: 'help3', text: 'Help me! Somebody help me!' },
  { id: 'help4', text: 'Please… I can’t get up…' },
  { id: 'help5', text: 'Over here… please…' },
  { id: 'help6', text: 'Don’t leave me out here…' },
];

// Each returns { voice: clip id or null, text, note } — note goes in the evidence log.
export function phrase(caller, ch, out, r) {
  const c = caller;
  const claimed = c.kind === 'lure' ? c.lureName : c.man;
  switch (ch + ':' + out) {
    case 'heard:plea': return r.pick([
      { voice: 'cold', text: 'So cold… it’s so cold…', note: 'He says he is cold.' },
      { voice: 'water', text: 'Water, please… have you got any water?', note: 'He is asking for water.' },
      { voice: 'legs', text: 'My legs… I can’t feel my legs…', note: 'He says his legs are gone.' }]);
    case 'heard:mates': return { voice: 'mates_' + c.other, text: `Tell the sergeant… ${c.other} has had it…`, note: `He spoke of the sergeant, and said ${c.other} was dead.` };
    case 'heard:mother': return c.kind === 'foe' || (c.kind === 'lure' && r.chance(0.5))
      ? { voice: 'mutter', text: 'Mutter… Mutter, hilf mir…', note: 'He is calling for his mother. It did not sound English.' }
      : { voice: 'mother', text: 'Mother… Mum, I’m sorry…', note: 'He is calling for his mother.' };
    case 'heard:foreign': return r.pick([
      { voice: 'hilfe', text: 'Hilfe! Hilfe! Hilf mir doch!', note: 'A word that was not English: “Hilfe”.' },
      { voice: 'wasser', text: 'Wasser… bitte, Wasser…', note: 'He begged for water in the other side’s tongue.' }]);
    case 'heard:whisper': return { voice: 'whisper', text: '(a second voice, low and quick)', note: 'A second voice seemed to whisper near him.' };
    case 'heard:metal': return { voice: null, sfx: 'clink', text: '(metal knocks on metal)', note: 'Metal knocking on metal out there.' };
    case 'heard:wind': return { voice: 'moan', sfx: 'wirewind', text: '(a long moan — or the wind in the wire)', note: 'It may only have been wind in the wire.' };
    case 'heard:same': return { voice: 'help1', text: 'Help me! … Help me!', again: true, note: 'The same cry, in exactly the same way each time.' };
    case 'who:name': return { voice: 'itsme_' + claimed, text: `It’s me, ${claimed}! From the patrol!`, note: `Says he is ${claimed}.`, claim: claimed };
    case 'who:garble': return { voice: 'garble', text: '…it’s… (the rain takes the rest)', note: 'Gave a name the rain swallowed.' };
    case 'who:friend': return { voice: 'friend', text: 'Friend! Friend… no shoot…', note: 'Calls himself a friend. The words come out foreign.' };
    case 'who:silence': return { voice: null, text: '(only the rain)', note: 'No answer when asked his name.' };
    case 'who:plea': return { voice: 'help5', text: 'Please… over here… please…', note: 'Only begged when asked his name.' };
    case 'word:right': return { voice: 'word_' + c.word, text: `${c.word}… the word is ${c.word}…`, note: `Password given: “${c.word}”. Correct.`, good: true };
    case 'word:wrong': return { voice: 'word_' + c.wrongWord, text: `${c.wrongWord}… the word is ${c.wrongWord}!`, note: `Password given: “${c.wrongWord}”. Wrong.`, good: false };
    case 'word:forgot': return { voice: 'forgot', text: 'I can’t remember it… my head hurts…', note: 'Says he cannot remember the password.' };
    case 'word:silence': return { voice: null, text: '(only the rain)', note: 'No answer to the challenge.' };
    case 'word:friend': return { voice: 'kamerad', text: 'Kamerad! Kamerad! No word… friend!', note: 'Answered the challenge with “Kamerad”.' };
    case 'home:right': return { voice: 'home_' + HOME[c.man], text: `${HOME[c.man]}… I come from ${HOME[c.man]}…`, note: `Says he comes from ${HOME[c.man]}. That is ${c.man}’s home.`, good: true };
    case 'home:wrong': { const t = r.pick(OTHER_TOWNS); return { voice: 'home_' + t, text: `${t}… I come from ${t}!`, note: `Says he comes from ${t}. ${c.man} is from ${HOME[c.man]}.`, good: false }; }
    case 'home:forgot': return { voice: 'forgot2', text: 'Home… I want to go home…', note: 'Would not, or could not, name his home.' };
    case 'home:silence': return { voice: null, text: '(only the rain)', note: 'No answer about home.' };
    case 'seen:one': return { text: 'One man, lying in the crater. An arm moves.', note: 'In the light: one man alone, moving.' };
    case 'seen:two': return { text: 'A man in the crater — and another shape flat behind him.', note: 'In the light: a second shape behind him.' };
    case 'seen:helmetRound': return { text: 'The flat brim of a helmet like yours.', note: 'In the light: a flat-brimmed helmet like ours.' };
    case 'seen:helmetDeep': return { text: 'A deep helmet, low over the neck. Not one of ours.', note: 'In the light: one of their helmets.' };
    case 'seen:nothing': return { text: 'Mud, water, wire. You cannot make out anyone.', note: 'In the light: nobody to be seen.' };
    case 'seen:still': return { text: 'Something like a coat, caught on the wire, lifting.', note: 'In the light: a coat snagged on wire.' };
  }
  return { text: '…', note: '' };
}
