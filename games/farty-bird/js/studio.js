// Background synthesis so the first flap never stutters.
import { BANK } from './synth.js';
import { renderSong } from './music.js';

self.onmessage = ({ data }) => {
  if (data.bank) {
    for (const [k, v] of Object.entries(BANK)) {
      const list = Array.isArray(v) ? v : [v];
      list.forEach((make, i) => {
        const pcm = make();
        self.postMessage({ k, i, many: Array.isArray(v), pcm }, [pcm.buffer]);
      });
    }
    self.postMessage({ bankDone: true });
  } else if (data.song !== undefined) {
    const ch = renderSong(data.song);
    self.postMessage({ song: data.song, ch }, ch.map(c => c.buffer));
  }
};
