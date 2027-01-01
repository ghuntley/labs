// The checkpoint document: records, and one run in progress.
import { CLASSES, WAVES, DIFFICULTY, MAX_RANK, UPGRADES, TRINKETS, TRINKET_SLOTS, BOONS, SCROLLS, MAX_LEVEL, TALENT_LEVELS } from './data.js';
import { Arena } from './sim.js';
import { T } from './tuning.js';

const int = (n, a, b) => Number.isSafeInteger(n) && n >= a && n <= b;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every(k => Object.hasOwn(o, k));
const list = (a, min, max, f) => Array.isArray(a) && a.length >= min && a.length <= max && a.every(f);

export const blankSave = () => ({ best: 0, far: 0, wins: 0, runs: 0, kills: 0, freed: 0, run: null });
const RUN = ['cls', 'skin', 'diff', 'wave', 'level', 'score', 'gold', 'weapon', 'armor', 'draught', 'trinkets', 'boons', 'talents', 'scrolls', 'offer', 'plan', 'grades'];

export function validRun(r) {
  return exact(r, RUN) && int(r.cls, 0, CLASSES.length - 1) && int(r.skin, 0, 7) && int(r.diff, 0, DIFFICULTY.length - 1) && int(r.wave, 0, WAVES.length - 1) &&
    int(r.level, 1, MAX_LEVEL) && int(r.score, 0, T.maxScore) && int(r.gold, 0, 99999) && int(r.weapon, 0, MAX_RANK) && int(r.armor, 0, MAX_RANK) && int(r.draught, 0, UPGRADES.draught.max) &&
    list(r.trinkets, 0, TRINKET_SLOTS, i => int(i, 0, TRINKETS.length - 1)) && new Set(r.trinkets).size === r.trinkets.length &&
    list(r.boons, 0, 12, i => int(i, 0, BOONS.length - 1)) && list(r.talents, 3, 3, i => int(i, -1, 1)) && list(r.scrolls, SCROLLS.length, SCROLLS.length, i => int(i, 0, 3)) &&
    (r.offer === null || list(r.offer, 3, 3, i => int(i, 0, BOONS.length - 1))) &&
    list(r.plan, WAVES.length, WAVES.length, () => true) && r.plan.every((p, i) => int(p, 0, WAVES[i].length - 1)) && list(r.grades, 0, WAVES.length, g => int(g, 0, 3));
}
export function validSave(d) {
  return exact(d, Object.keys(blankSave())) && int(d.best, 0, T.maxScore) && int(d.far, 0, WAVES.length) && int(d.wins, 0, 1e6) && int(d.runs, 0, 1e6) &&
    int(d.kills, 0, 1e8) && int(d.freed, 0, 15) && (d.run === null || validRun(d.run));
}

export function captureRun(sim, h) {
  return {
    cls: h.cls, skin: (h.skin || 0) & 7, diff: sim.diff, wave: sim.wave, level: sim.level, score: Math.min(T.maxScore, Math.round(sim.score)), gold: Math.min(99999, h.gold),
    weapon: h.weapon, armor: h.armorR, draught: h.draught, trinkets: [...h.trinkets], boons: h.boons.slice(0, 12), talents: [...h.talents], scrolls: [...h.scrolls],
    offer: h.offer ? [...h.offer] : null, plan: [...sim.plan], grades: [...sim.grades],
  };
}
export function restoreRun(r, seed, name) {
  const sim = new Arena({ seed, diff: r.diff, wave: r.wave });
  sim.level = r.level; sim.score = r.score; sim.plan = [...r.plan]; sim.grades = [...r.grades]; sim.phaseT = T.prepS;
  const h = sim.addHero(r.cls, { name });
  Object.assign(h, { skin: r.skin, gold: r.gold, weapon: r.weapon, armorR: r.armor, draught: r.draught, trinkets: [...r.trinkets], boons: [...r.boons], scrolls: [...r.scrolls],
    talents: r.talents.map((t, i) => r.level >= TALENT_LEVELS[i] ? t : -1), offer: r.offer ? [...r.offer] : null });
  sim.recalc(h); h.hp = h.maxHp; sim.events.length = 0;
  sim.fillBots(); sim.events.length = 0;
  return { sim, me: h };
}
