// Standalone courses, same shape as chapters. Pure data.
// `brawl` is a short skirmish; `gauntlet` runs every shared challenge in turn (open with ?ch=gauntlet&scene=n).
export const stages = {};
export const MODES = { brawl: { title: 'Swamp Brawl', blurb: 'Knock down waves of troublemakers.' }, gauntlet: { title: 'Practice Gauntlet', blurb: 'Try every kind of challenge.' } };

const mob = (type, n, at = ['a', 'b', 'c', 'd']) => ({ type, at, n });
const course = (id, title, run, stage = 'meadow') => ({ id, title, stage, run });

export const chapters = {
  brawl: async () => ({ default: { id: 'brawl', mode: true, lines: {}, stages: ['meadow'], cast: ['shrek', 'villager', 'guard', 'guard:captain'], scenes: [
    course('fight', 'Brawl', async g => {
      g.hero('shrek', 'start', { kit: 'auto' });
      await g.brawl({ text: 'Clear the meadow', music: 'fight', waves: [{ foes: [mob('villager', 3)] }, { foes: [mob('guard', 2), mob('crossbow', 1, ['c'])] }, { foes: [{ type: 'captain', at: 'c', boss: true }, mob('elf', 2)] }] });
    })] } }),
  gauntlet: async () => ({ default: { id: 'gauntlet', mode: true, lines: {}, stages: ['meadow'], cast: ['shrek', 'fiona', 'donkey', 'puss', 'horse', 'guard', 'charming', 'godmother:red', 'witch', 'pirate'], scenes: [
    course('ride', 'Ride', async g => { const s = g.hero('shrek:human', [-30, 0, -30, 0]), h = g.spawn('horse', [-30, 0, -30, 0]); s.ride(h); await g.challenge('ride', { text: 'Ride the loop', path: [[-30, 0, 10], [-15, 0, 32], [15, 0, 32], [30, 0, 10], [30, 0, -25]], obstacles: 6, coins: true }); }),
    course('chase', 'Chase', async g => { g.hero('shrek', [0, 0, -30, 0]); g.spawn('donkey', [0, 0, -22]); await g.challenge('chase', { target: 'donkey', path: [[-20, 0, -10], [-20, 0, 20], [10, 0, 28], [25, 0, 0]] }); }),
    course('escape', 'Escape', async g => { g.hero('fiona', [0, 0, -25, 0]); await g.challenge('escape', { to: [20, 0, 30], chasers: [{ at: [-3, 0, -33] }, { at: [3, 0, -33] }] }); }),
    course('sneak', 'Sneak', async g => { g.hero('puss', [-20, 0, -20, 0]); await g.challenge('sneak', { to: [-20, 0, 20], watchers: [{ at: [-14, 0, 0], path: [[-28, 0, 0], [-12, 0, 0]] }, { at: [-26, 0, 12, 1.57], sweep: 0.8 }], lights: [{ path: [[-28, 0, -8], [-12, 0, -8]] }] }); }),
    course('rhythm', 'Rhythm', async g => { g.hero('donkey', 'center'); await g.challenge('rhythm', { text: 'Dance!', beats: 12, bpm: 120, lanes: ['act', 'jump', 'special'], moves: ['buck', 'rear', 'headbutt'] }); }),
    course('tug', 'Tug', async g => { g.hero('shrek', 'center'); await g.challenge('tug', { text: 'Win the tug of war' }); }),
    course('aim', 'Aim', async g => { const s = g.hero('shrek', [0, 0, -10, 0]); g.cam.shot({ pos: [1, 3, -14], look: [0, 1.5, 5], fov: 55 }); await g.challenge('aim', { text: 'Pie the targets', kind: 'pie', targets: [[-4, 1.5, 4], [0, 3, 6], [4, 1.5, 4], [-2, 2, 8]], need: 4 }); }),
    course('balance', 'Balance', async g => { g.hero('fiona', 'center'); await g.challenge('balance', { dur: 6 }); }),
    course('keepaway', 'Keep away', async g => { const s = g.hero('shrek', [-4, 0, -4]); g.spawn('fiona', [4, 0, -4]); g.spawn('donkey', [0, 0, 4]); g.spawn('godmother:red', [0, 0, 0]); await g.challenge('keepaway', { friends: [s, 'fiona', 'donkey'], grabber: 'godmother', passes: 4, text: 'Keep the wand away!' }); }),
    course('collect', 'Collect', async g => { g.hero('shrek', 'start'); await g.challenge('collect', { points: [[-5, 0, 0], [5, 0, 2], [-3, 0, 10], [4, 0, 12]], kind: 'onion', time: 30 }); }),
    course('dodge', 'Dodge', async g => { g.hero('shrek', 'center'); await g.challenge('dodge', { dur: 8, area: [0, 0, 8], kind: 'fireball' }); }),
    course('carry', 'Carry', async g => { g.hero('shrek', 'start'); await g.challenge('carry', { items: [{ at: [-6, 0, 0], look: 'suitcase' }, { at: [5, 0, 0], look: 'sack' }], to: [0, 0, -10] }); }),
    course('crank', 'Crank', async g => { g.hero('shrek', 'center'); await g.challenge('crank', { text: 'Stir the batter', label: 'Stir' }); }),
    course('mix', 'Mix', async g => { g.hero('shrek', 'center'); await g.challenge('mix', { text: 'Bake a giant', steps: ['Flour', 'Butter', 'Four eggs'] }); }),
    course('duel', 'Duel', async g => { g.hero('puss', 'start'); await g.brawl({ text: 'Duel the prince', foes: [{ type: 'charming_boss', at: 'c', boss: true }] }); }),
    course('witch', 'Sorcery', async g => { g.hero('fiona', 'start'); await g.brawl({ text: 'Face the Fairy Godmother', foes: [{ type: 'godmother_boss', at: 'c', boss: true }, mob('witch', 1, ['a'])], allies: [{ type: 'ally_donkey', at: [2, 0, -6] }] }); }),
  ] } }),
};
