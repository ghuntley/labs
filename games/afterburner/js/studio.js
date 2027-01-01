// Background renderer for synthesized audio.
import { SFX, SR, renderSong } from './synth.js';

self.onmessage = ({ data }) => {
  if (data.sfx) {
    for (const name of Object.keys(SFX)) {
      const pcm = SFX[name]();
      self.postMessage({ sfx: name, pcm, rate: SR }, [pcm.buffer]);
    }
    self.postMessage({ done: true });
  } else if (data.song) {
    const r = renderSong(data.song, { transpose: data.tr || 0 });
    self.postMessage({ song: data.key, ...r }, Object.values(r.stems).map(s => s.buffer));
  }
};
