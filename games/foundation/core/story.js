// Parser for the Chronicle script and the rules of a played part.
import { T } from './tuning.js';

export const SIM_KEYS = ['tech', 'faith', 'trade', 'arms', 'unity', 'wealth', 'chaos'];

function effects(src) {
  const fx = {};
  for (const m of (src || '').matchAll(/([a-z]+)([+-]\d+)/g)) fx[m[1]] = +m[2];
  return fx;
}

export function parsePart(src) {
  let part = null, ch = null, beat = null;
  for (const raw of src.split('\n')) {
    const line = raw.trim(); if (!line) continue;
    const cols = () => line.slice(1).split('|').map(x => x.trim());
    if (line.startsWith('# ')) {
      const [n, title, year, hero, a, b, c, blurb] = cols();
      part = { n: +n, title, year: +year, hero, meters: [a, b, c], blurb, chapters: [] };
    } else if (line.startsWith('= ')) {
      const [n, title, scene, at] = cols();
      ch = { n: +n, title, scene, at, beats: [], part: part.n }; part.chapters.push(ch);
    } else if (line.startsWith('@')) {
      beat = { page: +line.slice(1), lines: [], details: [], choices: [], ask: '', crisis: false, task: null }; ch.beats.push(beat);
    } else if (line.startsWith('* ')) {
      const [t, d] = line.slice(2).split(' :: '); beat.details.push({ t, d });
    } else if (line.startsWith('!! ')) { beat.ask = line.slice(3); beat.crisis = true; }
    else if (line.startsWith('? ')) beat.ask = line.slice(2);
    else if (line.startsWith('! ') || line.startsWith('!> ')) {
      // `!>` marks a task that follows the choice on its page.
      const after = line[1] === '>';
      const [head, text] = line.slice(after ? 2 : 1).split('|').map(x => x.trim()); const [kind, ...args] = head.split(/\s+/);
      beat.task = { kind, args, text, after };
    } else if (/^[+~-] /.test(line)) {
      const m = line.match(/^(.) (.+?) => (.+?)(?: \{(.+)\})?$/);
      if (!m) throw new Error('Bad choice: ' + line);
      beat.choices.push({ q: m[1] === '+' ? 2 : m[1] === '~' ? 1 : 0, t: m[2], r: m[3], fx: effects(m[4]) });
    } else {
      const m = line.match(/^([A-Z][A-Za-z' -]{1,20}): (.+)$/);
      beat.lines.push(m ? { who: m[1], t: m[2] } : { who: '', t: line });
    }
  }
  return part;
}

export function loadBook(sources) {
  const parts = sources.map(parsePart);
  const chapters = [];
  for (const p of parts) for (const c of p.chapters) { c.i = chapters.length; c.from = c.beats[0].page; c.to = c.beats[c.beats.length - 1].page; chapters.push(c); }
  return { parts, chapters };
}

// Stable shuffle so the best answer is not always first.
export function order(n, seed) {
  const o = [...Array(n).keys()];
  let h = Math.imul(seed + 1, 2654435761) >>> 0;
  for (let i = n - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; const j = (h >>> 8) % (i + 1); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}

export const newRun = () => ({ m: [T.meterStart, T.meterStart, T.meterStart], fx: {}, pts: 0, good: 0, total: 0, seen: 0, insight: 0 });

export function applyChoice(run, ch) {
  ['a', 'b', 'c'].forEach((k, i) => { if (ch.fx[k]) run.m[i] = Math.max(0, Math.min(T.meterMax, run.m[i] + ch.fx[k])); });
  for (const k of SIM_KEYS) if (ch.fx[k]) run.fx[k] = (run.fx[k] || 0) + ch.fx[k];
  run.total++;
  if (ch.q === 2) { run.good++; run.pts += 100; run.insight += T.choiceInsight; }
  else if (ch.q === 1) { run.good += 0.5; run.pts += 60; run.insight += T.choiceInsight / 2; }
  else run.pts += 20;
  return run;
}
export function grade(run) {
  const r = run.total ? run.good / run.total : 1;
  return r >= 0.85 ? 3 : r >= 0.6 ? 2 : 1;
}
export function guessScore(v, target, span) {
  const err = Math.abs(v - target);
  return err <= T.guessTolerance * Math.min(1, span / 40) + 0.01 ? 2 : err <= span * 0.2 ? 1 : 0;
}
// Year shown while a chapter is played.
export function chapterYear(part, ch) {
  const span = [0, 1, 1, 1, 1, 4][part.n] || 1;
  return Math.max(0, part.year - (part.n === 2 ? 1 : 0)) + Math.floor((ch.n - 1) / part.chapters.length * span);
}
