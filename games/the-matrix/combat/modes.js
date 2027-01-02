// Standalone combat modes. Same shape as chapters; the shell lists MODES and shows HELP.
import { TUNE } from './tuning.js';

export const sets = {};
export const models = { 'combat-block': () => import('./props.js').then(m => m.block), 'combat-arena': () => import('./props.js').then(m => m.arena) };

export const MODES = {
  ladder: { title: 'Dojo ladder', blurb: 'Climb eight bouts from street brawlers to Agent Smith. Each win loads a new skill.' },
  survival: { title: 'Construct survival', blurb: `Hold out for up to ${TUNE.modes.waves} waves. Pick an upgrade after each one.` },
  arena: { title: 'Arena', blurb: 'A short sparring test.', hidden: true },
};

export const HELP = [
  'Chain light strikes, then end with a heavy. The number of lights before it picks the ender: a sweep, a launcher, a spin or a flurry.',
  'An amber chevron over an attacker means you can counter. Counter at the last moment for a perfect parry.',
  'A red spiked burst or violet jaws cannot be blocked. Dodge. Dodging late slows time and powers up your next strike.',
  'Hold counter to block. Without a gun, holding aim also blocks.',
  'Tough opponents guard. Heavy strikes and counters wear down the amber guard bar until it breaks.',
  'Heavy while pulling away throws. Heavy near an armed enemy disarms them. Interact does either.',
  'Special finishes a weakened enemy, or spends half your focus on a signature move.',
  'Bullet time drains focus. Hits, counters, kills and near misses refill it.',
  'Dodge while firing to dive in slow motion. Dodge without moving as an Agent opens fire to bend away from the bullets.',
  'When Smith springs back and leaps at you, strike to meet him in mid-air.',
  'Agents slip past gunfire. Keep shooting until they tire, shoot point blank, or fight them hand to hand.',
  'Near cover, crouch or interact to get behind it. Fire or aim to look out, jump to vault over, and pull away to leave. Slides and dives that end at cover settle in behind it.',
  'Sprint and jump beside a wall to run along it. Crouch while sprinting to slide.',
  'On a gamepad the right trigger fires while armed, and D-pad up toggles bullet time. Click the left stick once to sprint.',
  'On a touch screen, holding Hit keeps striking and holding Fire keeps shooting at the nearest target. Dodge takes cover, Swap picks up weapons, and with a gun in hand Heavy also counters, disarms and finishes.',
  'On a touch screen, push the stick fully to sprint, dodge onward at a sprint to slide, and tap an opponent to lock on.',
];

export const chapters = {
  ladder: () => import('./ladder.js'),
  survival: () => import('./survival.js'),
  // The original proving ground, kept for links and tests that open ?ch=arena.
  arena: async () => ({ default: {
    id: 'arena', lines: {}, sets: ['dojo'], cast: ['neo', 'morpheus'], mode: true,
    beats: [{ id: 'fight', title: 'Sparring', set: 'dojo', async run(g) {
      g.hero('neo:dojo', 'neo', { kit: 'hero' });
      await g.fight({ text: 'Defeat your opponents', waves: [{ foes: [{ type: 'sparring', at: 'morpheus' }] }, { foes: [{ type: 'thug', at: ['a', 'b'], n: 2 }] }] });
    } }],
  } }),
};

// Best results per mode. The view keeps them in local storage; headless runs keep them in memory.
export function record(g, key, value, lower = false) {
  const R = g.combat.records, old = R[key];
  const best = old === undefined || (lower ? value < old : value > old);
  if (best && !g.auto) { R[key] = value; g.event('record', { key, value }); }
  return { best: best && old !== undefined, old };
}
// Summary the shell shows on the result screen. The shell prints the score itself and has room for six stats.
export const RANKS = ['', 'C', 'B', 'A', 'S'];
export function setResult(g, won, title, text, stats, grade) { return (g.vars.result = { won: !!won, title, text, stats: stats.filter(Boolean).slice(0, 6).map(([k, v]) => [k, String(v)]), ...(grade ? { grade } : {}) }); }
export const num = n => Math.round(n).toLocaleString('en-US');
export const clock = sec => { const s = Math.round(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const pause = (g, s) => g.wait(g.quick ? Math.min(s, 0.1) : s);
