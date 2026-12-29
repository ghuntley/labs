import { letter } from './night.js';
import { chart, songs } from './songs.js';
import { levels, T } from './tuning.js';

export function load(key) {
  try { return JSON.parse(localStorage.getItem(`one-more-hug.${key}`)); } catch { return null; }
}
export function save(key, data) {
  try { localStorage.setItem(`one-more-hug.${key}`, JSON.stringify(data)); } catch { /* Memory only. */ }
}

const key = 'setlist-v1';
const valid = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
export class Setlist {
  constructor() {
    const data = load(key);
    this.unlocked = valid(data?.unlocked, songs.length) && data.unlocked || 1;
    this.songIndex = valid(data?.songIndex, this.unlocked - 1) ? data.songIndex : 0;
    this.difficulty = valid(data?.difficulty, levels.length - 1) ? data.difficulty : 0;
    this.bests = {};
    for (let i = 0; i < this.unlocked; i++) for (let d = 0; d < levels.length; d++) {
      const id = `${i}:${d}`, best = data?.bests?.[id];
      if (!best) continue;
      const max = chart(i, d).cues.length;
      if (valid(best.score, max * T.maxMultiplier * T.points.perfect) && valid(best.maxCombo, max) &&
          Number.isFinite(best.accuracy) && best.accuracy >= 0 && best.accuracy <= 100 && best.grade === letter(best.accuracy)) {
        this.bests[id] = best;
      }
    }
  }
  select(i, d) {
    if (!valid(i, this.unlocked - 1) || !valid(d, levels.length - 1)) return false;
    this.songIndex = i;
    this.difficulty = d;
    save(key, this);
    return true;
  }
  best(i) { return this.bests[`${i}:${this.difficulty}`]; }
  record(game) {
    if (!game.done) return;
    const { songIndex: i, difficulty: d } = game.chart;
    const id = `${i}:${d}`, old = this.bests[id];
    const accuracy = Math.max(game.accuracy, old?.accuracy ?? 0);
    this.bests[id] = { accuracy, grade: letter(accuracy), score: Math.max(game.score, old?.score ?? 0),
      maxCombo: Math.max(game.maxCombo, old?.maxCombo ?? 0) };
    const unlocked = game.cleared && i + 1 === this.unlocked && this.unlocked < songs.length;
    if (unlocked) this.unlocked++;
    save(key, this);
    // Keep the original 20-star record meaningful for existing installations.
    if (i === 0 && d === 0) {
      const stars = load('best-v1');
      if (!valid(stars, 20) || game.stars > stars) save('best-v1', game.stars);
    }
    return { unlocked, improved: game.score > (old?.score ?? 0), best: this.bests[id] };
  }
}
