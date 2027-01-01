// Progress between runs: records, a rolling trio of missions, unlocks.
import { SKINS } from './skins.js';
import { BIOMES } from './course.js';

const int = (n, max, min = 0) => Number.isSafeInteger(n) && n >= min && n <= max;
const KEYS = ['best', 'far', 'chain', 'flies', 'runs', 'done', 'wins', 'missions'];
export const CAPS = { best: 9_999_999, far: 99_999, chain: 9999, flies: 10_000_000, runs: 10_000_000, done: 1_000_000, wins: 1_000_000 };

// `sum` missions accumulate across runs; the rest must happen in one run.
// Tiers scale with how many missions have been completed.
const KINDS = [
  { stat: 'flies', sum: true, n: [15, 30, 50, 80], text: n => `Gulp ${n} flies` },
  { stat: 'near', n: [3, 5, 8, 12], text: n => `Pull off ${n} near misses in one run` },
  { stat: 'leapfrogs', sum: true, n: [2, 4, 6, 10], text: n => `Leapfrog ${n} rivals` },
  { stat: 'rows', n: [40, 80, 130, 200], text: n => `Hop ${n} rows in one run` },
  { stat: 'vaults', sum: true, n: [4, 8, 14, 20], text: n => `Leap clean over ${n} vehicles` },
  { stat: 'grabs', sum: true, n: [3, 6, 10, 15], text: n => `Tongue-grab ${n} times` },
  { stat: 'gates', n: [1, 2, 3, 4], text: n => `Reach ${BIOMES[n].name}` },
  { stat: 'score', n: [1500, 4000, 8000, 15000], text: n => `Score ${n.toLocaleString('en')} in one run` },
  { stat: 'bestChain', n: [4, 6, 8, 12], text: n => `Chain ${n} stunts together` },
  { stat: 'firsts', sum: true, n: [1, 2, 3, 5], text: n => (n === 1 ? 'Cross a gate in 1st place' : `Cross ${n} gates in 1st place`) },
  { stat: 'golds', sum: true, n: [1, 2, 3, 5], text: n => (n === 1 ? 'Catch a golden dragonfly' : `Catch ${n} golden dragonflies`) },
  { stat: 'perfects', sum: true, n: [2, 4, 7, 10], text: n => `Stick ${n} perfect landings` },
  { stat: 'bowls', sum: true, n: [3, 6, 10, 15], text: n => `Bowl over ${n} cars in a Frenzy` },
];

// Mission ids count upward forever; each maps to a kind and a tier.
export function mission(id) {
  const round = Math.floor(id / KINDS.length);
  // Stride through the list so neighbours differ; 5 is coprime with 13.
  const kind = KINDS[(id * 5 + round * 3) % KINDS.length];
  const tier = Math.min(3, Math.floor(id / 6));
  const n = kind.n[tier];
  return { id, stat: kind.stat, sum: !!kind.sum, goal: n, text: kind.text(n) };
}

export function freshSave() {
  return { best: 0, far: 0, chain: 0, flies: 0, runs: 0, done: 0, wins: 0, missions: [[0, 0], [1, 0], [2, 0]] };
}
export function validSave(d) {
  return d !== null && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length &&
    KEYS.every(k => Object.prototype.hasOwnProperty.call(d, k)) &&
    Object.entries(CAPS).every(([k, max]) => int(d[k], max)) &&
    Array.isArray(d.missions) && d.missions.length === 3 &&
    d.missions.every(m => Array.isArray(m) && m.length === 2 && int(m[0], 1_000_000) && int(m[1], 1_000_000));
}
// The first release stored only a best score under different rules.
export const validLegacy = d => d !== null && typeof d === 'object' && !Array.isArray(d) &&
  Object.keys(d).length === 1 && int(d.best, 20_000_000);

export const saveFormat = {
  initial: freshSave(),
  valid: d => validSave(d) || validLegacy(d),
  version: d => (validLegacy(d) ? 1 : 2),
  legacy: () => null,
  describe: d => (validLegacy(d) ? `Earlier edition · best ${d.best}` :
    `Best ${d.best.toLocaleString('en')} · ${d.far} rows · ${d.done} missions · ${unlocked(d).length}/${SKINS.length} frogs`),
};
export const normalise = d => (validSave(d) ? d : freshSave());

export const unlocked = d => SKINS.map((s, i) => i).filter(i => d.done >= SKINS[i].need);
export const nextUnlock = d => SKINS.findIndex(s => s.need > d.done);
export const isUnlocked = (d, i) => !!SKINS[i] && d.done >= SKINS[i].need;

export function missionValue(m, base, stats) {
  const v = stats[m.stat] ?? 0;
  return Math.min(m.goal, m.sum ? base + v : Math.max(base, v));
}

// Live view of the three missions during a run.
export function track(save, stats) {
  return save.missions.map(([id, base]) => {
    const m = mission(id);
    const value = missionValue(m, base, stats);
    return { ...m, base, value, done: value >= m.goal };
  });
}

export function settle(save, stats) {
  save = normalise(save);
  const cap = (k, v) => Math.min(CAPS[k], Math.max(0, Math.floor(v)));
  const tracked = track(save, stats);
  let nextId = Math.max(...save.missions.map(m => m[0])) + 1;
  const active = new Set(tracked.filter(m => !m.done).map(m => m.stat));
  const completed = [];
  const missions = tracked.map(m => {
    if (!m.done) return [m.id, m.sum ? m.value : 0];
    completed.push(m);
    // Skip ahead past duplicates of missions still running.
    let guard = 0;
    while (active.has(mission(nextId).stat) && guard++ < 13) nextId++;
    const id = Math.min(1_000_000, nextId++);
    active.add(mission(id).stat);
    return [id, 0];
  });
  const next = {
    best: cap('best', Math.max(save.best, stats.score)),
    far: cap('far', Math.max(save.far, stats.rows)),
    chain: cap('chain', Math.max(save.chain, stats.bestChain)),
    flies: cap('flies', save.flies + stats.flies),
    runs: cap('runs', save.runs + 1),
    done: cap('done', save.done + completed.length),
    wins: cap('wins', save.wins + (stats.wins ?? 0)),
    missions,
  };
  const before = new Set(unlocked(save));
  return {
    save: next, tracked, completed,
    newBest: stats.score > save.best && stats.score > 0,
    newFar: stats.rows > save.far,
    unlocks: unlocked(next).filter(i => !before.has(i)),
  };
}
