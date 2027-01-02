// Runs a puzzle: one or more stages, each driven by an engine.
import * as talk from './talk.js';
import * as lab from './lab.js';
import * as dial from './dial.js';
import * as scan from './scan.js';
import * as path from './path.js';
import * as fly from './fly.js';
import * as beat from './beat.js';
import * as grow from './grow.js';
import { rnd, cue, milestones } from './util.js';

export const ENGINES = { talk, lab, dial, scan, path, fly, beat, grow };

/**
 * Start one stage.
 * o: { seed, duo (two people), lead, easy }
 */
export function create(d, o = {}) {
  const E = ENGINES[d.k]; if (!E) throw new Error('no engine ' + d.k);
  const s = { k: d.k, rng: (o.seed ?? 1) >>> 0, lead: o.lead ?? d.lead ?? 0, duo: o.duo ? 1 : 0, split: d.split ? 1 : 0, over: 0, why: '', hits: 0, miss: 0, pts: 0, n: 0, lives: o.easy ? 0 : d.lives || 0, ev: [] };
  if (o.human !== undefined) s.human = o.human;
  rnd(s);
  cue(s, d.cues?.[0]);
  E.init(s, d);
  return s;
}
export const turn = (s, d) => (s.over ? [] : ENGINES[s.k].turn(s, d));
export function act(s, d, role, a) {
  if (s.over || !Array.isArray(a) || (role !== 0 && role !== 1)) return false;
  const q = [a[0] | 0, a[1] | 0, a[2] | 0], before = s.hits, miss = s.miss;
  s.ev = [];
  if (!ENGINES[s.k].act(s, d, role, q)) { s.ev = []; return false; }
  s.n++;
  if (s.miss > miss && miss === 0) cue(s, d.cues?.bad);
  if (s.miss === 2 && miss === 1) cue(s, d.cues?.bad2);
  milestones(s, d, before);
  return true;
}
export const ai = (s, d, role) => (s.over ? null : ENGINES[s.k].ai(s, d, role));
export const progress = (s, d) => ENGINES[s.k].progress(s, d);
export const skill = (s, d, a) => ENGINES[s.k].skill?.(s, d, a) || null;

/** Play a stage to its end with both seats automated. */
export function autoplay(d, o = {}, limit = 600) {
  const s = create(d, o), log = [], cues = s.ev.filter(e => e.e === 'cue').map(e => e.c);
  while (!s.over && log.length < limit) {
    let moved = false;
    for (const r of [1 - s.lead, s.lead]) {
      const a = ai(s, d, r);
      if (a && act(s, d, r, a)) { log.push([r, ...a]); for (const e of s.ev) if (e.e === 'cue') cues.push(e.c); moved = true; break; }
    }
    if (!moved) break;
  }
  return { s, log, cues };
}
export function replay(d, o, log) {
  const s = create(d, o);
  for (const [r, ...a] of log) if (!act(s, d, r, a)) return null;
  s.ev = []; return s;
}

/** Every cue a stage definition can fire. */
export function cuesIn(d) {
  const out = new Set();
  const walk = (v, key) => {
    if (v === null || v === undefined) return;
    if (typeof v === 'string') { if (/^(cue|pre|miss|hurtCue|doorCue|drops)$/.test(key)) out.add(v); return; }
    if (Array.isArray(v)) { if (key === 'marks' && typeof v[0] === 'number') [].concat(v[1]).forEach(c => out.add(c)); else v.forEach(x => walk(x, key)); return; }
    if (typeof v === 'object') for (const k in v) { if (k === 'cues' || (k === 'marks' && !Array.isArray(v[k]))) Object.values(v[k]).flat().forEach(c => out.add(c)); else walk(v[k], k); }
  };
  walk(d, '');
  return [...out];
}

/** Cues that only answer a mistake. */
export const aside = (stages, c) => stages.some(d => [].concat(d.cues?.bad || [], d.cues?.bad2 || [], d.hurtCue || []).includes(c) || (d.rounds || []).some(r => r.miss === c) || (d.asks || []).some(r => r.miss === c) || Object.values(d.traps || {}).some(t => t.cue === c) || [d, ...(d.waves || [])].some(w => Object.values(w.kinds || {}).some(k => k.miss === c)));
/** The lines of a puzzle that carry the story and have not been heard, in script order. */
export const untold = (stages, cues, heard = []) => Object.keys(cues || {}).filter(c => !heard.includes(c) && !aside(stages, c)).map(c => cues[c]);

/** Stars for a finished puzzle. */
export const stars = (miss, par = 0) => (miss <= par ? 3 : miss <= par + 3 ? 2 : 1);
