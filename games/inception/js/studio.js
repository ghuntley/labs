// Renders sound off the main thread. Effects always go ahead of scores.
import { SFX, BEDS, SR, renderSong } from './synth.js';
const send = (m, ...b) => self.postMessage({ ...m, rate: SR }, b.filter(Boolean).map(x => x.buffer));
const sfx = [], songs = [];
let busy = false;
function next() {
  if (sfx.length) { const n = sfx.shift(), pcm = (SFX[n] || BEDS[n])(); send({ sfx: n, pcm }, pcm); }
  else if (songs.length) { const n = songs.shift(), r = renderSong(n); send({ song: n, ...r }, r.base, r.drive); }
  else { busy = false; return; }
  setTimeout(next, 0);
}
self.onmessage = ({ data }) => {
  if (data.sfx) sfx.push(...data.sfx);
  if (data.all) sfx.push(...[...Object.keys(SFX), ...Object.keys(BEDS)].filter(n => !data.all.includes(n)));
  if (data.song) { if (data.now) songs.unshift(data.song); else songs.push(data.song); }
  if (!busy) { busy = true; setTimeout(next, 0); }
};
