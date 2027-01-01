// The shape of one life: chapters, laurels, epithet offers.
import { CHAPTERS, BOONS } from './content.js';
import { SCRIPTS } from './chapters.js';
import { rng } from './util.js';
import { T } from './tuning.js';

export const PHASES = SCRIPTS.map(s => s.phases.length);

export function newRun({ seed = 1, ch = 0, cycle = 0 } = {}) {
  const r = { seed: seed >>> 0, ch, phase: 0, score: 0, chScore: 0, boons: [], ranked: ch === 0 && cycle === 0, cycle, stats: { kills: 0, dodges: 0, falls: 0, smites: 0, time: 0 }, laurels: [], falls: 0, time: 0 };
  if (ch > 0) { const g = rng(seed); for (let i = 0; i < ch; i++) r.boons.push(offer(r, g)[0].id); }
  return r;
}
export function offer(run, g = rng(run.seed + run.ch * 7919)) {
  const pool = BOONS.filter(b => !run.boons.includes(b.id)), out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(g() * pool.length), 1)[0]);
  return out;
}
export const laurelsFor = (ch, falls, time) => 1 + (falls === 0 ? 1 : 0) + (time <= CHAPTERS[ch].par ? 1 : 0);
export const chapterBonus = (ch, laurels) => 1000 + ch * 250 + (laurels - 1) * 750;

export function closeChapter(run, score, skipped = false) {
  const l = skipped ? 0 : laurelsFor(run.ch, run.falls, run.time);
  const bonus = skipped ? 0 : chapterBonus(run.ch, l);
  run.score = Math.min(T.maxScore, Math.round(score) + bonus);
  const gained = Math.max(0, run.score - run.chScore);
  run.laurels[run.ch] = l; run.stats.time += Math.round(run.time);
  const res = { ch: run.ch, laurels: l, bonus, gained, time: run.time, falls: run.falls };
  run.chScore = run.score; run.falls = 0; run.time = 0; run.phase = 0;
  return res;
}
export function addStats(run, s) { run.stats.kills += s.kills; run.stats.dodges += s.dodges; run.stats.smites += s.smites; s.kills = s.dodges = s.smites = 0; }
