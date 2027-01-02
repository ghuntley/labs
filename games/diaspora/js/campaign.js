// The order of scenes, how the script is staged, and the saved record of a journey.
import { CHAPTERS as ALL } from '../story/index.js';
import { SPEAKERS, nameOf, lookFor, LOOKS } from './cast.js';
import { ENGINE, CHALLENGES } from './challenges.js';
import { LIMITS, blank, validSave, N } from './net.js';

export { SPEAKERS, nameOf, LIMITS, blank, validSave };
export const CHAPTERS = ALL.filter(c => c.n <= 20);
export const SCENES = CHAPTERS.flatMap((c, ci) => c.scenes.map((s, si) => Object.assign(s, { ci, si, ch: c, key: `${c.n}-${s.id}` })));
SCENES.forEach((s, i) => { s.i = i; });
export const sceneById = id => SCENES.find(s => s.key === id || s.id === id);
export const RUN_CHAPTER = { n: 21, title: 'The Long Pursuit', where: 'Shared expedition', blurb: ALL[20]?.blurb || '', scenes: [] };

// Companions who walk with Yatima, and guides who lead the way.
const COMPANY = { '3-wake': ['ino'], '5-ape': ['ino'], '3-atlanta': ['orl', 'ino'], '9-hull': ['eni', 'bla'], '15-hall': ['pao', 'orl'], '8-garden': ['gab', 'bla'], '12-island': ['orl'] };
const GUIDE = { '3-can': 'orl' };
// Extra figures the script implies.
const EXTRA = {
  '3-foundry': [['q1', 'bri', 'q1'], ['q2', 'folk2', 'q2'], ['q3', 'folk', 'q3']], '3-stars': [['bri', 'bri', 'near4']],
  '5-ape': [['ape', 'ape', 'ape']], '5-guards': [['g2', 'gua', 'side1'], ['g3', 'folk', 'side2']], '5-arm': [['g2', 'gua', 'side1']],
  '5-convocation': [['gua', 'gua', 'near3']], '5-road': [['c1', 'bri', 'c1'], ['c2', 'folk', 'c2'], ['kid', 'child', 'swing']],
  '5-storm': [['rubble', 'folk2', 'rubble'], ['defiant', 'folk', 'defiant']], '8-count': [['cit', 'cit', 'near3']],
};
const POSE = { '4-moon': { kar: 'lie' }, '2-oak': { yat: 'ground', rad: 'lotus' }, '10-pool': { pao: 'lie' }, '11-chimes': { pao: 'lie' } };
// Cues woven in where the script leaves the staging to the scene.
const AFTER = { 'The anger drained out of him': ['pose', 'orl', 'hide'], 'I think I know what they left us': ['pose', 'orl', 'idle'], 'Yatima erased the copy': ['pose', 'yat', 'kneel'], 'What remained of Orlando': ['hide', 'orl'], 'They grappled': ['hide', 'ape'], 'Yatima waited below': ['hide', 'ino'] };
const BEFORE = { 'Where is Liana?': ['pose', 'orl', 'ground'], 'Is that all?': ['pose', 'defiant', 'reach'] };

function stage(raw, ch) {
  const key = `${ch.n}-${raw.id}`, set = raw.set;
  const look = (who, l) => lookFor(who, l, ch.n, set);
  const pose = POSE[key] || {};
  const cast = [...raw.cast, ...(EXTRA[key] || [])].map(([who, l, at, p]) => ({ who, model: look(who, l), at, pose: p || pose[who] || 'idle' }));
  const body = (b, spk) => b.flatMap(x => {
    if (x.k === 'say') {
      const l = { ...x }; if (spk && ['bri', 'mob'].includes(x.w)) l.as = spk;
      const pre = Object.entries(BEFORE).find(([t]) => x.t.startsWith(t)), post = Object.entries(AFTER).find(([t]) => x.t.startsWith(t));
      return [...(pre ? [{ c: pre[1][0], a: pre[1].slice(1) }] : []), l, ...(post ? [{ c: post[1][0], a: post[1].slice(1) }] : [])];
    }
    if (x.k === 'sfx') return [{ c: 'sfx', a: x.a }];
    const [c, ...a] = x.a;
    if (c === 'appear') return [{ c: 'show', a: [a[0], look(a[0])] }];
    if (c === 'vanish') return [{ c: 'hide', a }];
    return [{ c: 'fx', a: [c, ...a] }];
  });
  const game = (engine, id, title, cues) => ({ k: 'game', engine, id, title, cfg: CHALLENGES[id] || {}, tip: CHALLENGES[id]?.tip || '', cues });
  const steps = raw.steps.map(s => {
    // On the road to Weyl the conversation happens in flight.
    if (s.k === 'talk' && set === 'starbow') return game('fly', 'road', 'Follow the trail toward Weyl', s.b.map((l, i) => ({ ...l, at: 0.03 + 0.8 * i / s.b.length })));
    if (s.k === 'talk') return { k: 'talk', body: body(s.b) };
    if (s.k === 'ask') return { k: 'talk', body: [{ ask: s.q, opts: s.o.map(o => ({ label: o.t, body: body(o.b) })) }] };
    if (s.k === 'play') return game(ENGINE[s.eng], s.v, s.goal, s.at);
    if (s.k === 'roam') {
      const spots = s.spots.map((sp, i) => ({ kind: sp.kind, at: sp.id, label: sp.label, body: body(sp.b, sp.id), rush: sp.rush, slice: s.slices ? (i + 1) % s.slices : undefined }));
      return { k: 'explore', goal: s.goal, spots, barks: [], slices: s.slices || 0, hazard: s.hazard, chase: s.follow };
    }
    return s;
  });
  return { id: raw.id, title: raw.title, set, look: 'default', music: raw.music, opt: {}, play: { model: look('yat', raw.body), at: 'start', pose: pose.yat }, cast, steps,
    follow: COMPANY[key] || [], lead: GUIDE[key] ? { who: GUIDE[key], path: [] } : undefined };
}

const loaded = new Map();
export function loadChapter(n) {
  if (!loaded.has(n)) loaded.set(n, import(`../story/ch${n}.js`).then(m => {
    const ch = m.default; return { ...ch, raw: ch.scenes, scenes: n > 20 ? ch.scenes : ch.scenes.map(s => stage(s, ch)) };
  }).catch(e => { loaded.delete(n); throw e; }));
  return loaded.get(n);
}
export async function loadScene(i) {
  const s = SCENES[i], ch = await loadChapter(s.ch.n);
  return Object.assign(ch.scenes[s.si], { i: s.i, ci: s.ci, si: s.si, ch: s.ch, key: s.key });
}
// The co-op expedition, dressed as a scene.
export async function loadRun() {
  const ch = await loadChapter(21), barks = {};
  for (const b of ch.raw[0].steps) (barks[b.key.replace(/\d+$/, '')] ||= []).push(b);
  const sc = { id: 'pursuit', title: 'The Long Pursuit', set: 'expedition', look: 'default', music: 'ascent', opt: {}, play: { model: 'yat', at: 'start' }, cast: [], follow: [], run: true,
    steps: [{ k: 'game', engine: 'pursuit', id: 'expedition', title: 'Hold the slipping doorways', cfg: { color: '#ffd890' }, tip: 'Gather the waymarks before the doorway closes.', cues: [], barks }] };
  return Object.assign(sc, { i: N.run, ci: 20, si: 0, ch: RUN_CHAPTER, key: '21-pursuit' });
}
export const known = l => !!LOOKS[l];

export const isDone = (d, i) => i < 120 && !!(d.done[Math.floor(i / 30)] & (1 << (i % 30)));
export const countDone = d => SCENES.reduce((n, s) => n + (isDone(d, s.i) ? 1 : 0), 0);
export const chapterDone = (d, c) => c.scenes.filter(s => isDone(d, s.i)).length;
export const resumeAt = d => Math.min(d.at, SCENES.length - 1);
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v)));

export function record(d, i, score, stats = {}) {
  const done = d.done.slice();
  if (i < 120) done[Math.floor(i / 30)] |= 1 << (i % 30);
  return { ...d, at: Math.min(i + 1, SCENES.length - 1), step: 0, spots: 0, line: 0, best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score),
    secrets: cap('secrets', d.secrets + (stats.secrets || 0)), stars: cap('stars', d.stars + (stats.perfect || 0) + (stats.games || 0)), done };
}
export const recordRun = (d, score) => ({ ...d, run: cap('run', Math.max(d.run, score)) });
// The opening flight has no lines to mark, so line 1 there only records that the journey has begun.
export const bookmark = (d, i, m = {}) => ({ ...d, at: cap('at', i), step: cap('step', m.step || 0), spots: cap('spots', m.spots || 0), line: cap('line', m.line || (i === 0 && !m.step ? 1 : 0)) });
export const started = d => countDone(d) > 0 || d.at > 0 || d.step > 0 || d.spots > 0 || d.line > 0;
export const describe = d => `${countDone(d)}/${SCENES.length} scenes · Chapter ${SCENES[resumeAt(d)].ch.n}: ${SCENES[resumeAt(d)].ch.title}`;

// Every line of a scene, in reading order, for the journal.
export function linesOf(scene) {
  const out = [];
  const walk = b => { for (const x of b) { if (x.t) out.push(x); else if (x.opts) for (const o of x.opts) walk(o.body); } };
  for (const s of scene.steps) {
    if (s.body) walk(s.body);
    if (s.spots) { walk(s.barks); if (s.chase) walk(s.chase.at); for (const sp of s.spots) walk(sp.body); }
    if (s.cues) walk(s.cues);
  }
  return out;
}
