// Background synthesis keeps the first frames smooth.
import { BANK } from './synth.js';
import { renderSong } from './music.js';

self.onmessage = ({ data }) => {
  if (data.bank) {
    const out = {}, moved = [];
    for (const [k, v] of Object.entries(BANK)) { out[k] = Array.isArray(v) ? v.map(f => f()) : v(); for (const a of [out[k]].flat()) moved.push(a.buffer); }
    self.postMessage({ bank: out }, moved);
  } else if (data.song !== undefined) {
    const s = renderSong(data.song);
    self.postMessage({ song: data.song, ...s }, [...s.base, ...s.lift].map(a => a.buffer));
  }
};
