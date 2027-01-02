// Standalone challenges listed in the menu, and where the live modes take place.
import arena from './arena.js';
import { ROSTER } from '../core/net.js';

export const sets = { 'p-glade': arena };
export const models = {};
export const LIVE = { title: { set: 'p-glade', center: [0, 0, 0], stage: { variant: 'title' } }, brawl: { set: 'p-glade', center: [0, 0, 0], radius: 15 }, rush: { set: 'p-glade', center: [0, 0, 0], radius: 17, stage: { variant: 'day' } } };
export const HELP = ['Tap attack repeatedly for a combo. A heavy blow after two hits becomes a launcher; hold heavy to charge it.', 'Roll through an attack just before it lands for a perfect dodge.', 'Grab lighter foes or crates and throw them. Shields break under heavy blows.', 'Landing hits fills your power meter. Each hero has a different special move.'];

const SP = ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7'];
const hero = g => ROSTER[(g.opts.who || 0) % ROSTER.length];
const mode = (id, title, run, o = {}) => async () => ({ default: { id, mode: true, lines: {}, sets: ['p-glade'], cast: [...ROSTER, ...(o.cast || [])], beats: [{ id, title, set: 'p-glade', stage: o.stage, run }] } });
const FOES = ['pirate', 'knight:evil', 'knight:royal', 'witch', 'dwarf:evil', 'tree:plain'];

export const MODES = {
  skirmish: { title: 'Skirmish', blurb: 'Three waves of troublemakers in the glade.' },
  gauntlet: { title: 'Rogue\'s Gallery', blurb: 'Face Hook, the Cyclops, the Evil Queen and Charming in a row.' },
  gallop: { title: 'Royal Gallop', blurb: 'Ride a lap of the kingdom through as many gates as you can.' },
  flight: { title: 'Dragon Flight', blurb: 'Soar over the treetops on Dragon\'s back.' },
};
const lap = (r, y, n = 13, turns = 1, wob = 0.12) => Array.from({ length: n }, (_, i) => { const a = i / (n - 1) * Math.PI * 2 * turns; return [Math.sin(a) * r * (1 + wob * Math.sin(a * 3)), y ? y + Math.sin(a * 2) * 6 : 0, Math.cos(a) * r * (1 + wob * Math.sin(a * 3))]; });

export const chapters = {
  skirmish: mode('skirmish', 'Skirmish', async g => {
    g.hero(hero(g), 'start', { kit: 'fight' }); g.music('brawl', { level: 0.8 });
    const r = await g.brawl({ text: 'Clear the glade', waves: [
      { foes: [{ type: 'pirate', at: ['s0', 's1', 's7'], n: 3 }] },
      { foes: [{ type: 'guard', at: ['s2', 's6'], n: 2 }, { type: 'archer', at: 's0' }, { type: 'dwarf', at: ['s3', 's5'], n: 2 }] },
      { foes: [{ type: 'brute', at: 's0' }, { type: 'knight', at: 's4' }, { type: 'witch', at: 's2' }, { type: 'pirate', at: ['s6', 's1'], n: 2 }] }] });
    g.vars.result = { won: true, title: 'Glade cleared!', stats: [['Score', g.stats.score], ['Time', Math.round(r.time) + ' s'], ['Best combo', g.stats.combo]] };
  }, { cast: FOES }),
  gauntlet: mode('gauntlet', "Rogue's Gallery", async g => {
    const p = g.hero(hero(g), 'start', { kit: 'fight' }); g.music('boss', { level: 1 });
    const heal = () => { g.play.heal(p.maxHp * 0.5); g.fx('sparkle', { actor: p, scale: 2 }); g.sfx('heal'); };
    const r = await g.brawl({ text: 'Defeat the rogues', waves: ['boss_hook', 'boss_cyclops', 'boss_queen', 'boss_charming'].map((type, i) => ({ title: ['Captain Hook', 'The Cyclops', 'The Evil Queen', 'Prince Charming'][i], foes: [{ type, at: 's0' }], start: i ? heal : undefined })) });
    g.vars.result = { won: true, title: 'Champion of the glade!', stats: [['Score', g.stats.score], ['Time', Math.round(r.time) + ' s'], ['Best combo', g.stats.combo]] };
  }, { cast: [...FOES, 'hook', 'cyclops', 'evilqueen', 'charming:stage'], stage: { variant: 'dusk' } }),
  gallop: mode('gallop', 'Royal Gallop', async g => {
    const path = lap(17, 0, 25, 2, 0.05), p = g.hero(hero(g), path[0]), horse = g.spawn('steed', 'horse:bay', path[0]);
    for (const c of g.props.values()) c.show(false);
    p.attach(horse, [0, 1.62, 0.08], { base: 'ride_gallop', socket: 'seat' }); g.music('joust', { level: 0.8 });
    const r = await g.game('ride', { text: 'Ride through the gates', vehicle: horse, path, width: 2.6, speed: 13, gates: 22, ground: false, theme: 'lists', lowObstacle: 'hurdle' });
    g.vars.result = { won: r.won, title: r.score > 0.8 ? 'A royal gallop!' : 'Lap complete', stats: [['Score', g.stats.score], ['Gates', r.got], ['Crashes', r.hits]] };
  }, { cast: ['horse:bay'], stage: { variant: 'day' } }),
  flight: mode('flight', 'Dragon Flight', async g => {
    const path = lap(90, 58, 17, 1.5), p = g.hero(hero(g), 'center'), d = g.spawn('dragon', path[0], { mode: 'fly' });
    p.attach(d, [0, 4.8, 1.67], { base: 'ride', socket: 'seat' }); g.music('heroic', { level: 0.8 });
    const r = await g.game('fly', { text: 'Fly through the rings', vehicle: d, path, speed: 28, width: 12, gates: 26, camDist: 22 });
    g.vars.result = { won: r.won, title: r.score > 0.8 ? 'Top of the sky!' : 'Safe landing', stats: [['Score', g.stats.score], ['Rings', r.got], ['Bumps', r.hits]] };
  }, { cast: ['dragon'] }),
};
