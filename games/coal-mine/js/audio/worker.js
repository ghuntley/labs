// Renders sounds off the main thread, most urgent first.
import { SOUNDS, BEDS, render, impulse, RATE } from './synth.js';
import { renderCue } from './music.js';

const FIRST = ['click', 'clank', 'chain', 'paper', 'stepRock', 'hit', 'hitHard', 'swing', 'cloth', 'breathOut', 'breathIn', 'strain', 'crumble', 'land', 'stow', 'turn', 'nope', 'lift1'];
const post = (m, chans) => self.postMessage({ ...m, chans, rate: RATE }, chans.map((c) => c.buffer));
const queue = [];
const names = [...FIRST, ...Object.keys(SOUNDS).filter((n) => !FIRST.includes(n))];
queue.push(() => post({ type: 'ir' }, impulse()));
for (const n of names) queue.push(() => post({ type: 'sfx', name: n, v: 0 }, [render(n, 0)]));
queue.splice(FIRST.length + 1, 0, ...Object.keys(BEDS).map((n) => () => post({ type: 'bed', name: n }, [BEDS[n](1), BEDS[n](11)])));
for (const n of names) for (let v = 1; v < SOUNDS[n][0]; v++) queue.push(() => post({ type: 'sfx', name: n, v }, [render(n, v)]));

let busy = false;
function pump() {
  const job = queue.shift();
  if (!job) { busy = false; return; }
  busy = true; job(); setTimeout(pump, 0);
}
self.onmessage = ({ data }) => {
  if (data.cue !== undefined) { queue.unshift(() => post({ type: 'cue', i: data.cue }, renderCue(data.cue))); if (!busy) pump(); }
};
pump();
