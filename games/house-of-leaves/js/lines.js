// Every spoken line in the book, and who speaks it.
import { CAST, parseLine } from './cast.js';
import { hash } from './util.js';
import { BARKS } from './story/barks.js';

// Unattributed lines belong to whoever is telling this part of the book.
export const narratorOf = s => s.narr || (CAST[s.who]?.frame ? 'Johnny' : 'Zampanò');
export const voiceOf = (s, l) => l.who || narratorOf(s);
export const lineId = (scene, raw) => hash(scene.key + '|' + raw).toString(36);
export const noteId = (scene, n) => lineId(scene, '#' + n);
export const askId = (scene, q) => lineId(scene, '?' + q);
export const barkId = raw => hash('!' + raw).toString(36);
export const BARK_PACK = 99;
// A loose page: 'Title|line'. The title is shown; the line is read.
export function parseNote(s, n) {
  const i = n.indexOf('|'), l = parseLine(n.slice(i + 1));
  return { ...l, title: n.slice(0, i), voice: l.who || s.notesBy || narratorOf(s) };
}

export function sceneLines(s) {
  const out = [], seen = new Set();
  const push = (id, raw, l, kind, step) => out.push({ id, raw, text: l.text, said: l.said, mood: l.mood, dir: l.dir, fx: l.fx, voice: l.voice || voiceOf(s, l), kind, step });
  const add = (lines, step = -1) => {
    for (const raw of [].concat(lines || []).flat()) {
      if (!raw || seen.has(raw)) continue; seen.add(raw);
      push(lineId(s, raw), raw, parseLine(raw), 'line', step);
    }
  };
  add(s.intro);
  s.steps.forEach((st, i) => {
    add(st.pre, i); add(st.found, i); add(st.waveSay, i); add(st.mid, i); add(st.phaseSay, i);
    for (const it of st.items || []) add(it.say, i);
    if (st.q) push(askId(s, st.q), st.q, parseLine(st.q), 'ask', i);
    for (const o of st.opts || []) add(o.say, i);
    add(st.say, i);
  });
  add(s.outro);
  for (const n of s.notes) push(noteId(s, n), n, parseNote(s, n), 'note', -1);
  return out;
}

export function barkLines() {
  const out = [];
  for (const set of Object.values(BARKS)) for (const list of Object.values(set)) for (const raw of list) {
    const l = parseLine(raw); out.push({ id: barkId(raw), raw, text: l.text, said: l.said, mood: l.mood, dir: l.dir, fx: '', voice: l.who, kind: 'bark', step: -1 });
  }
  return out;
}
