// Joint missions: generated two-seat problems for Grace and Rocky.
// The same generator runs in the browser and on the hub.
import { rnd, ri, pick, shuffle, range } from './play/util.js';
import { ROOT_IDS, WORDS } from './eridian.js';

const EASY = ['me', 'you', 'yes', 'no', 'good', 'bad', 'star', 'eat', 'see', 'make', 'go', 'one', 'two', 'three'];
const HARD = ROOT_IDS.filter(w => !EASY.includes(w) && w !== 'ask');
const COMP = Object.keys(WORDS).filter(w => WORDS[w].parts && WORDS[w].parts.length === 2 && WORDS[w].parts.every(p => !WORDS[p].parts));

function phrase(s, pool, n) { return shuffle(s, pool.slice()).slice(0, n).join(' '); }

const GEN = {
  // One seat is told a meaning and sings it; the other works out what was meant.
  relay(s, lv, lead) {
    const pool = lv ? [...EASY, ...HARD] : EASY, n = lv > 1 ? 3 : 2;
    const rounds = range(3).map(i => {
      const set = new Set(); while (set.size < 4) set.add(phrase(s, pool, n));
      const [w, ...opts] = [...set];
      return { k: 'hear', w, opts, free: 1, by: i % 2 ? 1 - lead : lead };
    });
    return { k: 'talk', title: 'Across the wall', goal: 'One of you knows the message. Sing it; the other reads the chords.', rounds, theme: 'tunnel' };
  },
  coin(s, lv, lead) {
    const ws = shuffle(s, COMP.slice()).slice(0, 3);
    return { k: 'talk', title: 'New words', goal: 'Take turns coining words from their roots.', theme: 'tunnel', rounds: ws.map((w, i) => ({ k: 'make', w, by: i % 2 ? 1 - lead : lead, ask: `Build the word for "${WORDS[w].gloss}".`, pal: shuffle(s, ROOT_IDS.filter(r => !WORDS[w].parts.includes(r))).slice(0, 2 + lv) })) };
  },
  // Each seat owns some valves but can read only the other seat's gauges.
  mix(s, lv) {
    const names = shuffle(s, ['Nitrogen', 'Methane', 'Argon', 'CO₂', 'Ammonia', 'Helium']).slice(0, lv ? 3 : 2);
    const n = names.length, dials = names.map((name, i) => ({ name, min: 0, max: 9, at: ri(s, 10), role: i % 2 }));
    const gauges = names.map((name, i) => ({ name: name + ' level', mix: range(n).map(j => (j === i ? 5 : 0)), unit: '%', see: 1 - (i % 2) }));
    let was = dials.map(x => x.at);
    const goals = range(lv ? 2 : 1).map(() => { const t = was = was.map(v => { const x = 1 + ri(s, 7); return x >= v ? x + 1 : x; }); return { want: gauges.map(g => g.mix.reduce((a, w, j) => a + w * t[j], 0)) }; });
    return { k: 'dial', title: 'Blind mixture', goal: 'You read your partner\'s gauges and they read yours. Call up or down.', theme: 'mix', blind: 1, split: 1, dials, gauges, goals };
  },
  trim(s, lv) {
    const dials = [{ name: 'Throttle', min: 0, max: 8, at: 0, role: 0 }, { name: 'Gimbal', min: 0, max: 8, at: 8, role: 1 }];
    const gauges = [{ name: 'Thrust', mix: [10, 0], unit: 'kN', see: 1 }, { name: 'Heading', mix: [0, 5], base: -20, unit: '°', see: 0 }];
    const goals = range(2 + (lv ? 1 : 0)).map(() => ({ want: [10 * (1 + ri(s, 7)), 5 * (1 + ri(s, 7)) - 20] }));
    return { k: 'dial', title: 'Thrust trim', goal: 'Each of you holds one control and watches the other\'s needle.', theme: 'mount', blind: 1, split: 1, dials, gauges, goals };
  },
  // Rocky hears what Grace cannot see.
  listen(s, lv, lead) {
    const kinds = lead ? { t: { name: 'Faint beacon', look: 'blink', n: 3 + lv, want: 1 }, x: { name: 'a star', look: 'blink', n: 8 + lv * 3, no: 'Only a star.' } }
      : { t: { name: 'Faulty panel', look: 'hatchp', n: 3 + lv, want: 1 }, x: { name: 'a sound panel', look: 'hatchp', n: 9 + lv * 3, no: 'That panel is fine.' } };
    return { k: 'scan', title: lead ? 'Faint signals' : 'Hidden faults', goal: lead ? 'Grace spots the beacons. Rocky locks on where Grace points.' : 'Rocky hears the faults. Grace opens the panels Rocky marks.', theme: lead ? 'stars' : 'panels', layout: lead ? 'scatter' : 'grid', guide: 1, split: 1, lead, kinds };
  },
  hunt(s, lv) {
    return { k: 'scan', title: 'Specimen hunt', goal: 'Find the marked specimens together.', theme: 'scope', guide: 1, split: 1, lead: 0, kinds: { t: { name: 'Specimen', look: pick(s, ['amoeba', 'spiral', 'swimmer']), n: 3 + lv, want: 1, move: 1 }, x: { name: 'a decoy', look: 'cluster', n: 7 + lv * 2, move: 1, no: 'Wrong organism.' } } };
  },
  dark(s, lv, lead) {
    const w = lv ? 9 : 7, h = 5, g = maze(s, w, h);
    g[h - 1][0] = 'S'; g[0][w - 1] = 'G';
    const open = cells(g); shuffle(s, open);
    for (const [x, y] of open.slice(0, 1 + (lv ? 1 : 0))) g[y][x] = 'a';
    for (const [x, y] of open.slice(2, 4 + lv)) { g[y][x] = '~'; if (!solvable(g)) g[y][x] = '.'; }
    return { k: 'path', title: 'Lights out', goal: 'The walker is blind. The guide sees the way and calls each step.', theme: 'dark', dark: 1, split: 1, lead, map: g.map(r => r.join('')), items: { a: { name: 'Fuse', look: 'chip' } }, goalLook: 'hatch', goalName: 'Exit', hurt: 'Live wiring! Step around it.' };
  },
  doors(s, lv, lead) {
    const w = 9, h = 5, g = range(h).map(() => range(w).map(() => '.'));
    for (const x of [3, 6]) { for (let y = 0; y < h; y++) g[y][x] = '#'; g[ri(s, h)][x] = 'D'; if (lv < 2) g[ri(s, h)][x] = 'D'; }
    g[2][0] = 'S'; g[ri(s, h)][8] = 'G'; g[ri(s, 2) * 4][1] = 'a'; g[ri(s, h)][4 + ri(s, 2)] = 'b';
    return { k: 'path', title: 'Sealed bulkheads', goal: 'One walks and gathers. The other works the doors.', theme: lead ? 'bays' : 'cabin', split: 1, lead, map: g.map(r => r.join('')), items: { a: { name: 'Sample', look: 'sampler' }, b: { name: 'Toolkit', look: 'wrench' } }, goalLook: 'hatch', goalName: 'Airlock' };
  },
  pilot(s, lv, lead) {
    const y0 = 15 + ri(s, 30), to = [[40, 14 + ri(s, 32), 9], ...(lv ? [[62, 14 + ri(s, 32), 9]] : []), [86, 14 + ri(s, 32), 9]];
    const rocks = lv ? [[48, 30 + (ri(s, 2) ? 14 : -14), 5]].filter(r => to.every(t => Math.hypot(t[0] - r[0], t[1] - r[1]) > 16)) : [];
    return { k: 'fly', title: 'Flying by voice', goal: 'The navigator calls each burn in Eridian. The pilot fires it.', theme: 'space', relay: 1, split: 1, lead, from: [8, y0], to, rocks };
  },
  steady(s, lv) {
    return { k: 'fly', title: 'Four hands on the stick', goal: 'Grace steers left and right, Rocky up and down. Hold the ship in the band.', theme: 'atmo', mode: 'hold', split: 1, from: [30, 30], zone: [55, 28, 10 - lv], pull: [0, 1], hold: 6 + lv * 2,
      engines: [{ name: 'Left', v: [-2, 0], w: 'left', role: 0 }, { name: 'Right', v: [2, 0], w: 'right', role: 0 }, { name: 'Up', v: [0, -2], w: 'up', role: 1 }, { name: 'Down', v: [0, 2], w: 'down', role: 1 }, { name: 'Coast', v: [0, 0], w: 'wait', role: 1 }] };
  },
  spin(s, lv) {
    return { k: 'fly', title: 'Tumble', goal: 'One axis each. Bring the ship to rest.', theme: 'spin', mode: 'spin', split: 1, v: [(ri(s, 2) ? 1 : -1) * (3 + lv + ri(s, 2)), (ri(s, 2) ? 1 : -1) * (3 + lv)], limit: 16,
      engines: [{ name: 'Roll left', v: [-1, 0], w: 'left', role: 0 }, { name: 'Roll right', v: [1, 0], w: 'right', role: 0 }, { name: 'Pitch up', v: [0, -1], w: 'up', role: 1 }, { name: 'Pitch down', v: [0, 1], w: 'down', role: 1 }] };
  },
  haul(s, lv) {
    return { k: 'beat', title: 'Hand over hand', goal: 'Take turns hauling the line.', theme: 'winch', alt: 1, split: 1, rounds: [{ n: 6 + lv * 2, kind: 'tap', speed: 0.8 + lv * 0.15 }] };
  },
  breed(s, lv, lead) {
    return { k: 'grow', title: 'Breeding run', goal: 'One sets the doses, the other tends two tanks a generation.', split: 1, lead, tanks: 5, gens: 6 + lv * 2, from: 1, to: 3 + lv, unit: '%', lucky: ri(s, 5) };
  },
  repair(s, lv) {
    const parts = shuffle(s, [['p', 'Pump', 'gen'], ['v', 'Valve', 'valve'], ['c', 'Conduit', 'cable'], ['r', 'Radiator', 'cooler'], ['f', 'Filter', 'filter']]).slice(0, 3 + (lv ? 1 : 0));
    const steps = [];
    parts.forEach(([id, name], i) => {
      const first = i % 2 ? 'w' : 'd', second = i % 2 ? 'd' : 'w';
      steps.push({ do: `${first}>${id}`, id: 'a' + i, ...(i ? { if: 'b' + (i - 1) } : {}), say: first === 'd' ? `${name}: fault found.` : `${name} opened up.`, st: 'dim' });
      steps.push({ do: `${second}>${id}`, id: 'b' + i, if: 'a' + i, say: `${name} back in service.`, st: 'on', fx: 'clunk' });
    });
    return { k: 'lab', title: 'Repairs in tandem', goal: 'Follow the checklist. Each of you has one tool.', theme: 'bench', split: 1, list: 1, objs: shuffle(s, parts.map(([id, name, look]) => ({ id, name, look, st: 'bad' }))), tools: [{ id: 'd', name: 'Diagnose', look: 'ray', role: 0 }, { id: 'w', name: 'Repair', look: 'wrench', role: 1 }], steps, no: 'Check the list for the next step.' };
  },
};

function maze(s, w, h) {
  const g = range(h).map(() => range(w).map(() => '#'));
  const stack = [[0, h - 1]]; g[h - 1][0] = '.';
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const nb = shuffle(s, [[2, 0], [-2, 0], [0, 2], [0, -2]]).filter(([a, b]) => g[y + b]?.[x + a] === '#');
    if (!nb.length) { stack.pop(); continue; }
    const [a, b] = nb[0]; g[y + b / 2][x + a / 2] = '.'; g[y + b][x + a] = '.'; stack.push([x + a, y + b]);
  }
  for (let i = 0; i < 4; i++) g[1 + ri(s, h - 2)][1 + ri(s, w - 2)] = '.';
  return g;
}
const cells = g => g.flatMap((r, y) => r.map((c, x) => (c === '.' ? [x, y] : null)).filter(Boolean));
function solvable(g) {
  const h = g.length, w = g[0].length, seen = new Set(['0,' + (h - 1)]), q = [[0, h - 1]];
  while (q.length) { const [x, y] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = g[y + b]?.[x + a]; if (c && c !== '#' && c !== '~' && !seen.has(x + a + ',' + (y + b))) { seen.add(x + a + ',' + (y + b)); q.push([x + a, y + b]); } } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ('aG'.includes(g[y][x]) && !seen.has(x + ',' + y)) return false;
  return true;
}

export const KINDS = Object.keys(GEN);
// A pleasing rotation: talk, then hands, then travel.
const ORDER = ['relay', 'listen', 'mix', 'dark', 'pilot', 'repair', 'coin', 'haul', 'trim', 'doors', 'spin', 'breed', 'hunt', 'steady'];

/** The nth problem of a run. */
export function mission(seed, n) {
  const s = { rng: (seed * 2654435761 + n * 40503) >>> 0 }; rnd(s);
  const lap = Math.floor(n / ORDER.length), o = { rng: (seed + lap * 977) >>> 0 };
  const order = lap ? shuffle(o, ORDER.slice()) : ORDER;
  const kind = order[n % ORDER.length], lv = Math.min(2, Math.floor(n / 4));
  const d = GEN[kind](s, lv, (n >> 1) % 2);
  d.kind = kind; d.lv = lv;
  return d;
}
export const make = (kind, seed = 1, lv = 0, lead = 0) => ({ ...GEN[kind]({ rng: seed }, lv, lead), kind, lv });
