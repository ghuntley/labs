// Walking the story: beat addressing, stars and checkpoints.
import { CHAPTERS, ACTS } from '../story/chapters.js';
import { create, isAction } from './game.js';
import { NET } from './net.js';
import { speechIn } from './voice.js';

export { CHAPTERS, ACTS };
export const POV = { hiro: 'Hiro Protagonist', yt: 'Y.T.', fido: 'Fido', jason: 'Jason Breckinridge', mom: 'Y.T.’s Mom', enzo: 'Uncle Enzo', fisheye: 'Fisheye' };
export const MODE_NAME = { drive: 'Drive', skate: 'Skate', boat: 'Sail', fly: 'Fly', explore: 'Explore', hound: 'Hunt', duel: 'Duel', shoot: 'Shoot', talk: 'Talk', research: 'Research', puzzle: 'Puzzle' };

const offsets = []; let total = 0;
for (const c of CHAPTERS) { offsets.push(total); total += c.beats.length; }
export const BEATS = total;
export const beatId = (ch, b) => offsets[ch - 1] + b;
export function fromId(id) { for (let i = CHAPTERS.length - 1; i >= 0; i--) if (id >= offsets[i]) return id < total ? [i + 1, id - offsets[i]] : null; return null; }
export const chapter = n => CHAPTERS[n - 1];
export const clampBeat = (ch, b) => { ch = Math.max(1, Math.min(CHAPTERS.length, ch | 0)); return [ch, Math.max(0, Math.min(chapter(ch).beats.length - 1, b | 0))]; };
export function nextBeat(ch, b) { if (b + 1 < chapter(ch).beats.length) return [ch, b + 1]; return ch < CHAPTERS.length ? [ch + 1, 0] : null; }

export function startBeat(ch, b, o = {}) {
  const C = chapter(ch), g = create(C.beats[b], { pov: C.pov, ch, speech: speechIn(ch, b), ...o });
  g.ch = ch; g.bi = b; g.id = beatId(ch, b);
  return g;
}

// One star for finishing, one for keeping most of your health, one for a clean run.
export function stars({ fails = 0, skips = 0, hp = 100 }) { if (skips) return 1; return 1 + (hp >= 50 ? 1 : 0) + (fails === 0 && hp >= 70 ? 1 : 0); }
export const starOf = (d, ch) => +d.stars[ch - 1] || 0;
export const cleared = d => [...d.stars].filter(s => s !== '0').length;
export const totalStars = d => [...d.stars].reduce((a, s) => a + +s, 0);
export const hasAction = ch => chapter(ch).beats.some(b => isAction(b.mode));

export function at(d, ch, b) { return { ...d, ch, b }; }
export function complete(d, ch, score, n) {
  const s = d.stars.split(''); s[ch - 1] = String(Math.max(+s[ch - 1], n));
  return { ...d, stars: s.join(''), ch: Math.min(CHAPTERS.length, ch + 1), b: 0, best: Math.max(d.best, Math.min(NET.maxScore, Math.max(0, Math.round(score)))) };
}
export function ranRace(d, score, won) {
  return { ...d, run: Math.max(d.run, Math.min(NET.maxScore, Math.max(0, Math.round(score)))), runs: Math.min(1e7, d.runs + 1), wins: Math.min(1e7, d.wins + (won ? 1 : 0)) };
}
export const cardsIn = ch => chapter(ch).beats.flatMap((b, bi) => b.lines.flatMap((l, i) => (l[1][0] === '~' ? [{ title: l[1].slice(1), text: l[2], b: bi, i }] : [])));
