// The two tendencies and what each can do. Shared by campaign and arena.
import { T } from './tuning.js';

export const NONE = 0, RHETOR = 1, INCANTER = 2;
export const FACTIONS = [
  { id: NONE, key: 'none', name: 'Fid', plural: 'Fids', color: '#e0b060', glyph: '◇', school: 'The Discipline', creed: 'Learn first. Weigh everything.', cooldown: T.focusCooldownS,
    powers: [{ key: 'focus', name: 'Focus', cost: 1, world: 'Reveals hidden lore and quickens your stride for a while.', dialog: "Diax's Rake: clears away one false answer." }] },
  { id: RHETOR, key: 'rhetor', name: 'Rhetor', plural: 'Rhetors', color: '#e0485a', glyph: '◆', school: 'Procian · Syntactic Faculty', cooldown: T.rhetorCooldownS,
    creed: 'Change the past, and gladly. Whoever holds the records and the memories holds what happened.',
    lore: 'Heirs of Saunt Proc and the Sphenics of Ethras, who held that meaning lives in language and culture. Folklore says Rhetors alter the past by manipulating memories and other records, and are glad to do it.',
    powers: [
      { key: 'revise', name: 'Revise', cost: 1, world: 'Rewrite the record: the nearest source a rival claimed was yours all along.', dialog: 'Erase a wrong answer you gave and answer again, or strike one false answer from the record.' },
      { key: 'misdirect', name: 'Misdirect', cost: 1, world: 'Hypotrochian Transquaestiation: change the subject and rivals lose their thread.', dialog: 'Change the subject so your opponents hesitate.' }] },
  { id: INCANTER, key: 'incanter', name: 'Incanter', plural: 'Incanters', color: '#4aa8ff', glyph: '▲', school: 'Halikaarnian · Semantic Faculty', cooldown: T.incanterCooldownS,
    creed: 'Steer toward another future, and only with reluctance. Disciplined foresight forges the path.',
    lore: 'Heirs of Saunt Halikaarn, Protas and Hylaea, who held that symbols bear real meaning. Folklore says Incanters alter physical reality. Fraa Jad teaches that consciousness steers among Narratives toward a different future.',
    powers: [
      { key: 'foresee', name: 'Foresight', cost: 1, world: 'See ahead: hidden things are revealed and what you learn counts double for a while.', dialog: 'Try your next answer in a side Narrative. An error costs nothing; being right pays a quarter more.' },
      { key: 'shift', name: 'Shift', cost: 1, world: 'Step through a neighboring cosmos and arrive far ahead.', dialog: 'Converge: a correct answer to this question is worth 60% more.' }] },
];
export const other = f => (f === RHETOR ? INCANTER : f === INCANTER ? RHETOR : NONE);
