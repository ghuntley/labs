// Renders audio off the main thread.
import { BANK } from './synth.js';
import { renderSong } from './music.js';
self.onmessage = ({ data }) => {
  if (data.bank) {
    for (const [k, v] of Object.entries(BANK)) (Array.isArray(v) ? v : [v]).forEach((make, i) => { const pcm = make(); self.postMessage({ k, i, pcm }, [pcm.buffer]); });
  } else if (data.song != null) {
    const ch = renderSong(data.song);
    self.postMessage({ song: data.song, ch }, ch.map(c => c.buffer));
  }
};
