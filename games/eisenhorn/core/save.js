// Campaign progress and its compact checkpoint form.
import { T } from './tuning.js';
import { PERK_IDS } from './data.js';
import { validSave, WITHIN } from './net.js';

// Where inside the current beat the player stopped (step, dialogue line, mask of evidence found)
// and what this chapter has earned so far. full: the chapter was played from its first scene.
// rad0: conviction x10 when the chapter began. owed: 1 + the chapter whose doctrine is still unchosen.
// r1, t1, s1, k1, c1: conviction, trust and tallies when this beat began, so it can be replayed.
export const nowhere = (o = {}) => ({ ...Object.fromEntries(WITHIN.map(([k]) => [k, 0])), ...o });
export const fresh = () => ({ ch: 0, beat: 0, done: new Set(), rad: T.radStart, trust: 60, perks: {}, score: 0, kills: 0, clues: 0, best: 0, purge: 0, started: false, at: nowhere() });
const ci = (v, hi) => Math.max(0, Math.min(hi, Math.round(v) || 0));

export function encode(s) {
  let m = ''; const top = Math.max(-1, ...s.done);
  for (let i = 0; i <= top && i < 256; i += 4) { let n = 0; for (let b = 0; b < 4; b++) if (s.done.has(i + b)) n |= 1 << b; m += n.toString(16); }
  return { c: ci(s.ch, 255), b: ci(s.beat, 15), m, r: ci(s.rad * 10, 1000), t: ci(s.trust * 10, 1000), k: PERK_IDS.map(id => ci(s.perks[id] || 0, 3)).join(''),
    x: ci(s.score, 1e9), f: ci(s.kills, 1e8), e: ci(s.clues, 1e8), g: ci(s.best, 1e7), u: ci(s.purge, 1e6),
    w: WITHIN.map(([k, hi]) => ci(s.at[k], hi)) };
}
export function decode(d) {
  if (!validSave(d)) return null;
  const s = fresh();
  Object.assign(s, { ch: d.c, beat: d.b, rad: d.r / 10, trust: d.t / 10, score: d.x, kills: d.f, clues: d.e, best: d.g, purge: d.u, started: true });
  WITHIN.forEach(([k], i) => { s.at[k] = d.w[i]; });
  [...d.m].forEach((h, i) => { const n = parseInt(h, 16); for (let b = 0; b < 4; b++) if (n & (1 << b)) s.done.add(i * 4 + b); });
  [...d.k].forEach((r, i) => { if (+r && PERK_IDS[i]) s.perks[PERK_IDS[i]] = +r; });
  return s;
}
export const sceneId = (ch, beat) => 1 + ch * 16 + beat;
export const sceneOf = id => ({ ch: (id - 1) >> 4, beat: (id - 1) & 15 });

// ---------------------------------------------------------------- resuming inside a chapter
// A checkpoint at the start of a beat.
export function openBeat(s, ch, beat, tally) {
  const { score = 0, kills = 0, clues = 0, full = 0, rad0 = s.rad * 10 } = tally;
  s.ch = ch; s.beat = beat;
  s.at = nowhere({ score, kills, clues, full: full ? 1 : 0, rad0, owed: s.at.owed, r1: s.rad * 10, t1: s.trust * 10, s1: score, k1: kills, c1: clues });
  return s.at;
}
export function markBeat(s, step, tally, line = 0, found = 0) {
  Object.assign(s.at, { step, line, found, score: tally.score, kills: tally.kills, clues: tally.clues });
}
// Undo what this beat has changed and stand at its start again.
export function rewindBeat(s) {
  const a = s.at; s.rad = a.r1 / 10; s.trust = a.t1 / 10;
  return openBeat(s, s.ch, s.beat, { ...a, score: a.s1, kills: a.k1, clues: a.c1 });
}
export const midway = s => s.started && (s.beat > 0 || s.at.step > 0 || s.at.line > 0 || s.at.found > 0);
// The step to carry on from. A finished beat moves on to the next one.
export function resumeAt(beats, beat, at, stepsOf) {
  beat = Math.max(0, Math.min(beat, beats.length - 1));
  const n = stepsOf(beats[beat]).length;
  if (at.step >= n && beat + 1 < beats.length) return { beat: beat + 1, step: 0, line: 0, found: 0, moved: true };
  return { beat, step: Math.min(at.step, n), line: at.line, found: at.found, moved: false };
}
