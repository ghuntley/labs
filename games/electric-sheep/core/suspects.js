// Generated travellers for the Flying Wedge checkpoint. Shared by the browser and the hub.
import { rng } from './rng.js';
import { BANK, dress } from './bank.js';
export { CRUEL } from './bank.js';
import { PROFILES } from './vk.js';

export const FACES = [
  { actor: 'vera', f: 1, voice: 'vera' }, { actor: 'agnes', f: 1, voice: 'agnes' }, { actor: 'tomas', voice: 'tomas' }, { actor: 'otto', voice: 'otto' }, { actor: 'kenji', voice: 'tomas' },
  { actor: 'barbour', voice: 'tomas', cloth: [0.7, 0.9, 1.2, 0.2] }, { actor: 'milt', voice: 'otto', cloth: [1.3, 0.9, 0.7, 0.3] }, { actor: 'pilsen', f: 1, voice: 'agnes', cloth: [0.7, 1.0, 1.1, 0.2] },
  { actor: 'sloat', voice: 'otto', cloth: [0.8, 0.8, 1.2, 0.4] }, { actor: 'marsten', f: 1, voice: 'vera', cloth: [1.3, 0.8, 0.8, 0.3], hair: [0.5, 0.4, 0.4, 0.3] },
];
export const WEDGE_VOICES = ['vera', 'agnes', 'tomas', 'otto'];
const FIRST_F = ['Greta', 'Mara', 'Ilse', 'Corinne', 'Wanda', 'Odile', 'Petra', 'June', 'Sabine', 'Lorna', 'Esther', 'Nadia'];
const FIRST_M = ['Emil', 'Walter', 'Laszlo', 'Curtis', 'Anton', 'Felix', 'Hollis', 'Ruben', 'Desmond', 'Ivo', 'Caspar', 'Lowell'];
const LAST = ['Varga', 'Kovac', 'Okonjo', 'Brandt', 'Moreau', 'Tanaka', 'Sorensen', 'Abara', 'Lindqvist', 'Falk', 'Duarte', 'Novak', 'Reyes', 'Whitlock', 'Haas', 'Imre'];
const JOBS = [
  ['night-shift sorter', 'the algae works on Third Street'], ['dental technician', 'a clinic in the Sunset'], ['tram mechanic', 'the Muni yards'],
  ['insurance adjuster', 'Pacific Mutual'], ['radio repairer', 'a stall on Valencia'], ['schoolteacher', 'a half-empty school in Daly City'],
  ['freight clerk', 'the Oakland docks'], ['hotel porter', 'the Mark Hopkins'], ['filter salesman', 'door to door in the Richmond'],
  ['projectionist', 'a cinema on Market'], ['records typist', 'the Hall of Records'], ['line cook', 'an all-night diner in the Mission'],
];
export const COVER = [
  ['Says they have lived in the city for nine years.', 'Nine years in town, but the residence card was issued in March.', 'The old card was lost in a move. Check with the registrar.'],
  ['Carries a letter of employment.', 'The employer on this letter closed before the war.', 'It reopened under the same name. Ask anyone on the block.'],
  ['Claims to keep two cats at home.', 'No feed purchases on record for either cat.', 'My neighbour buys the feed for the whole floor.'],
  ['Travel permit lists Seattle as origin.', 'No shuttle from Seattle landed on the date stamped here.', 'I came down by road. The clerk stamped the wrong box.'],
  ['Hands are unmarked for the stated trade.', 'Your hands do not match twenty years of that work.', 'I wear gloves. Some of us take care.'],
  ['Gives a next of kin in Fresno.', 'The number for your next of kin rings in an empty exchange.', 'She moved last month. I have not had the new number.'],
  ['Paid the toll in pre-war scrip.', 'This scrip has not circulated on Earth since the colonies opened.', 'It was my father\'s. I have been saving it.'],
  ['No medical check on file this year.', 'Every regular is checked monthly. You have missed eleven.', 'I was ill, then ashamed to go in. That is all.'],
];
export const LIES = ['Records are often wrong. You know how the bureaus are.', 'I cannot account for clerical errors.', 'That proves nothing. Look again.', 'Someone has tampered with the file.'];
export const OPENERS = ['Is this going to take long? I have a shift.', 'I have done nothing wrong, officer.', 'Another checkpoint. Fine. Ask.', 'Please, I just want to get home.', 'Let us be efficient about this.'];

export const LEVELS = [
  ['open', 'open', 'flat', 'mimic'],
  ['open', 'nervous', 'flat', 'mimic', 'guarded'],
  ['nervous', 'guarded', 'mimic', 'actor', 'open'],
  ['guarded', 'nervous', 'veteran', 'actor', 'cruel', 'mimic'],
];

export function suspect(seed, level = 0) {
  const R = rng(seed * 2654435761 + level);
  const pool = LEVELS[Math.min(LEVELS.length - 1, Math.max(0, level))];
  // keep the odds near even whatever the pool
  const want = R() < 0.5 ? 'android' : 'human';
  const profile = R.pick(pool.filter(p => PROFILES[p].truth === want));
  const face = R.int(0, FACES.length - 1), F = FACES[face];
  const name = `${R.pick(F.f ? FIRST_F : FIRST_M)} ${R.pick(LAST)}`;
  const [job, place] = R.pick(JOBS);
  const pick = (cat, n) => R.shuffle(BANK.filter(q => q.cat === cat)).slice(0, n).map(q => dress(q.id, profile, want));
  const covers = R.shuffle(COVER).slice(0, 2);
  const probes = covers.map((c, i) => {
    const lie = want === 'android' ? i === 0 || R() < 0.4 : R() < 0.15;
    return { id: 'p' + i, cat: 'probe', label: ['Check the papers', 'Press the detail'][i], text: c[1], lie, answer: lie ? R.pick(LIES) : c[2], expr: lie ? 'cold' : 'nervous',
      w: lie && want === 'human' ? { reflex: -0.5, late: -0.5, flat: 0.5 } : undefined };
  });
  const questions = [...pick('base', 1), ...pick('animal', 3), ...pick('bait', 1), ...pick('social', 1), ...pick('self', 1), ...(level >= 1 ? pick('trap', 1) : []), ...probes];
  for (const q of questions) { if (q.cat === 'trap') { q.cost = 2; q.heat = 0.25; } if (!q.w) delete q.w; }
  if (level >= 2) {
    const q = questions[2];
    q.evade = { text: R.pick(['What kind of question is that?', 'I would rather not discuss animals.', 'Is this really standard procedure?']) };
  }
  return { id: 'g' + seed, seed, name, actor: F.actor, voice: F.voice, look: { cloth: F.cloth, hair: F.hair }, profile, truth: want, job, place,
    file: `${job[0].toUpperCase() + job.slice(1)}, ${place}. ${covers[0][0]} ${covers[1][0]}`, opener: R.pick(OPENERS),
    patience: 7, heat: 0.1 + level * 0.05, minQ: 3, questions, level };
}

// Points for one verdict at the checkpoint.
export function bounty(right, good, n, streak) {
  if (!right) return 0;
  return 100 + good * 20 + (n > 0 && good === n ? 50 : 0) + Math.min(streak, 10) * 10;
}
