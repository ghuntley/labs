// Renders the sound bank off the main thread.
import { render, variants, SOUNDS, inst } from './synth.js';
import { notesAt } from './music.js';
const first = ['ui', 'back', 'inhale', 'sweet', 'exhale', 'clean', 'shift', 'land', 'step', 'snack', 'refuse', 'focus', 'murmur'];
const order = [...first, ...SOUNDS.filter(s => !first.includes(s))];
const send = (key, pcm) => self.postMessage({ key, pcm }, [pcm.buffer]);
const done = new Set();
function bank(mood) {
  for (let i = 0; i < 16 * 32; i++) for (const [n, m] of notesAt(i, mood)) { const k = n + ':' + m; if (!done.has(k)) { done.add(k); send(k, inst(n, m).slice()); } }
}
for (const s of first) send(s + '#0', render(s, 0));
bank({ high: 0, drive: 0.5, dims: 4, calm: 1 }); bank({ high: 0, drive: 0.5, dims: 4 });
for (const s of order) if (!first.includes(s)) send(s + '#0', render(s, 0));
self.postMessage({ ready: true });
for (const d of [4, 5, 6, 7, 8]) bank({ high: 1, drive: 0.8, dims: d });
for (const s of order) for (let v = 1; v < variants(s); v++) send(s + '#' + v, render(s, v));
self.onmessage = e => bank({ high: 1, drive: 0.8, dims: e.data });
