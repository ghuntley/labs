// A sample of every activity, used by tests and by ?play=<id>. Variants open as ?play=<id>-<variant>.
export const arena = { look: 'day', bounds: [-25, -25, 25, 25], walls: [{ box: [-8, 4, 3, 3], y1: 2.5 }, { box: [9, -2, 2, 6], y1: 2.5 }], marks: { start: [0, 0, -15, 0], end: [0, 0, 18, 0], mid: [0, 0, 0, 0] }, shots: { est: { pos: [0, 3, -20], at: [0, 2, 0], fov: 55 } } };
const foes = [[-4, 6], [4, 8], [0, 12]];
const planet = (m = 'druidia') => g => g.prop('planet', { model: m, at: [-1800, -700, 4200] });
const sky = { pos: [0, 0, -40], at: [0, 0, 60], fov: 50 };

export const demos = {
  fly: { space: 1, pre: planet(), o: { len: 1500, foes: 5 } },
  chase: { space: 1, pre: planet('spaceballWorld'), o: { quarry: 'mercedes', len: 1800 } },
  escort: { space: 1, pre: planet(), o: { ally: 'mercedes', len: 1800 } },
  cockpit: { space: 1, pre: planet('vega'), o: { len: 1200, foes: 3 } },
  aim: { o: { cam: 'est', targets: [[-6, 3, 0], [0, 4, 5], [6, 3, 0], [-2, 6, 8]].map(at => ({ at, move: [2, 1, 0, 1] })) } },
  shoot: { o: { waves: [foes, [[-6, 10], [5, 10], [0, 14]]] } },
  brawl: { o: { foes: [[-2, -8], [2, -8], [0, -5]] } },
  duel: { pre: g => g.spawn('helmet', 'helmet', [0, -10]), o: { foe: 'helmet', zaps: true } },
  dodge: { pre: g => g.spawn('helmet', 'helmet', [0, -5]), o: { from: 'helmet', n: 7 } },
  tug: { pre: g => { g.player.hold('saberGold'); g.spawn('helmet', 'helmet', [0, 0, -13.4], { held: 'saber' }); }, o: { foe: 'helmet', preset: 'knot' } },
  rhythm: { pre: g => g.cam.frame(g.player, 'full'), o: { style: 'dance' } },
  focus: { pre: g => { g.prop('statue', { model: 'statue', at: [0, 0, 2], yaw: Math.PI }); g.cam.shot({ pos: [7, 3, -21], at: [0, 4, -4], fov: 55 }); }, o: { style: 'lift', dur: 7, lift: { thing: 'statue', h: 4 } } },
  balance: { o: { path: [[0, -5], [4, 5]], drops: 3 } },
  sneak: { o: { to: 'end', guards: [{ path: [[-12, 0], [6, 0]] }, { at: [10, 0, 10, -1.57], sweep: 0.8 }], caught: 'reset' } },
  search: { o: { items: [[-12, -5], [12, 8], { at: [3, 0], decoy: true }, [0, 15]], scan: true } },
  run: { o: { path: ['start', [0, 0], [5, 20]] } },
  scrub: { o: { stops: [0.8, 0.4] } },
  keypad: { o: { code: '12345' } },
  steps: { o: { steps: [{ label: 'Pull lever' }, { label: 'Flip switch', button: 'b' }, { label: 'Press button', button: 'c' }] } },
};

const cabin = g => { const c = g.seat({ starr: 'pilot', barf: 'copilot' }, 'drive'); g.possess(c.starr, { control: 'none' }); };
export const variants = {
  'fly-getaway': { id: 'fly', set: 'grounds', o: { preset: 'getaway', path: [[10, 4, -10], [12, 14, -150], [40, 40, -500], [20, 70, -1000], [0, 110, -1400]] } },
  'fly-hyper': { id: 'fly', space: 1, o: { preset: 'hyper' } },
  'fly-plaid': { id: 'fly', space: 1, o: { preset: 'plaid' } },
  'fly-descent': { id: 'fly', set: 'desert', o: { preset: 'descent' } },
  'fly-city': { id: 'fly', space: 1, o: { preset: 'city' } },
  'fly-canal': { id: 'fly', space: 1, o: { preset: 'canal', curve: 'weave' } },
  'fly-escape': { id: 'fly', space: 1, o: { preset: 'escape', curve: 'weave' } },
  'fly-uturn': { id: 'fly', space: 1, pre: planet(), o: { preset: 'uturn' } },
  'fly-cabin': { id: 'fly', set: 'rv', pre: cabin, o: { len: 1000, foes: 2, crew: ['starr', 'barf'], after: 'none' } },
  'fly-chased': { id: 'fly', space: 1, o: { chaser: 'fighter', len: 1200, fire: false } },
  'aim-warning': { id: 'aim', space: 1, pre: g => g.prop('car', { model: 'mercedes', at: [0, 0, 20], yaw: 1.4, scale: 2 }), o: { preset: 'warning', cam: sky, targets: [{ thing: 'car', move: [8, 3, 0, 0.6] }], scale: 3 } },
  'aim-jam': { id: 'aim', space: 1, o: { preset: 'jam', cam: sky, targets: [{ at: [10, 4, 160], look: 'dish', size: [30, 30, 30], move: [14, 6, 0, 0.5] }], scale: 8 } },
  'aim-zap': { id: 'aim', pre: g => { g.spawn('rico', 'rico', [0, -8], { face: g.player }); }, o: { preset: 'schwartz', cam: { pos: [1.5, 2.2, -18], at: [0, 1, -8], fov: 50 }, from: 'player', targets: [{ thing: 'rico', low: true }] } },
  'shoot-pipe': { id: 'shoot', hero: 'barf', o: { reflect: true, foes } },
  'shoot-rampage': { id: 'shoot', hero: 'vespa', o: { preset: 'rampage', waves: [foes, [[-6, 8], [6, 8], [-2, 12], [3, 12]]] } },
  'duel-zap': { id: 'duel', pre: g => g.spawn('helmet', 'helmet', [0, -8]), o: { foe: 'helmet', preset: 'unarmed', foeHp: 50 } },
  'duel-room': { id: 'duel', set: 'control', at: 'mid', pre: g => g.spawn('helmet', 'helmet', g.by('mid', 0, 4)), o: { foe: 'helmet', foeHp: 60 } },
  'rhythm-aisle': { id: 'rhythm', set: 'chapel', hero: 'vespa', at: 'vestry', pre: g => { g.spawn('roland', 'roland', 'vestry2'); g.cam.follow({ dist: 5 }); }, o: { style: 'aisle', to: 'halfway', crew: ['roland'] } },
  'rhythm-radar': { id: 'rhythm', hero: 'radar', pre: g => g.cam.frame(g.player, 'medium'), o: { style: 'radar' } },
  'rhythm-dinks': { id: 'rhythm', hero: 'dink', pre: g => { for (let i = 0; i < 4; i++) g.spawn('d' + i, 'dink', [0, -16.5 - i * 1.3]); }, o: { style: 'dinks', to: [0, 0], crew: ['d0', 'd1', 'd2', 'd3'] } },
  'rhythm-code': { id: 'rhythm', o: { style: 'code' } },
  'rhythm-hold': { id: 'rhythm', o: { pattern: 'a--.b.b.a.r.b--.r.a', bpm: 100 } },
  'focus-beam': { id: 'focus', set: 'control', hero: 'snotty', at: 'snotty', pre: g => { g.spawn('skroob', 'skroob', 'podIn'); g.cam.shot('pod'); }, o: { style: 'beam', target: 'skroob' } },
  'focus-dock': { id: 'focus', space: 1, pre: g => { g.prop('a', { model: 'eagle5', at: [0, 12, 0] }); g.prop('b', { model: 'mercedes', at: [3, -6, 0] }); g.cam.shot({ pos: [22, 4, -18], at: [0, 4, 0], fov: 50 }); }, o: { style: 'dock', slide: { thing: 'b', to: [0, 9, 0] } } },
  'focus-plain': { id: 'focus', o: { dur: 4, beam: { from: 'player', to: [0, 2, 0] } } },
};

export function demoChapter(key) {
  const d = demos[key] || variants[key]; if (!d) throw new Error(`no demo ${key}`);
  const id = d.id || key, hero = d.hero || 'starr';
  const set = d.set || (d.space ? 'space' : 'arena');
  return {
    id: 'demo', title: 'Rehearsal', cast: [...new Set([hero, 'starr', 'helmet', 'trooper', 'trooper2', 'barf', ...(d.cast || [])])], models: d.space ? ['eagle5', 'fighter', 'mercedes'] : [],
    scenes: [{ id: key, title: key, set, stage: d.stage, async run(g) {
      if (!d.space && !(d.set && !d.at)) g.hero(hero, d.at || 'start');
      d.pre?.(g);
      await g.play(id, { text: d.text || `Demo: ${key}`, ...d.o });
    } }],
  };
}
